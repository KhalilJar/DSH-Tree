import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const host = require(path.join(root, 'src/client/host/index.cjs'))
const { helpers, workspace, session, selection, sidebar, extensions, capabilities } = host
// 纯函数 facade 必须在没有 React 的 Node 环境里也能直接加载（Hook 内部才懒加载 runtime.cjs）。
const sessionFacade = require(path.join(root, 'src/client/session.cjs'))
const selectionFacade = require(path.join(root, 'src/client/selection.cjs'))

function fakeStore(snapshot) {
  const listeners = new Set()
  return {
    getSnapshot() {
      if (snapshot instanceof Error) throw snapshot
      return snapshot
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    emit() {
      for (const listener of [...listeners]) listener()
    },
    listeners,
  }
}

function fakeScope(services) {
  // 贴近真实宿主：服务既可从 scope.<name> 直接取，也可经 scope.get(name) 取；未注册时返回 undefined。
  return Object.assign({ get(name) { return services[name] } }, services)
}

function sourceFixture(options = {}) {
  const excluded = Boolean(options.excluded)
  const source = {
    nodeType: 1,
    closest(selector) {
      if (selector === selection.SOURCE_SELECTOR) return options.sourceNull ? null : source
      if (selector === selection.EXCLUDE_SELECTOR) return excluded ? {} : null
      return null
    },
  }
  return source
}

function selectionFixture(options = {}) {
  const source = sourceFixture(options)
  const endSource = options.otherSource ? sourceFixture(options) : source
  const startNode = options.startNoParent ? { nodeType: 3, parentElement: null } : { nodeType: 3, parentElement: source }
  const endNode = options.endNoParent ? { nodeType: 3, parentElement: null } : { nodeType: 3, parentElement: endSource }
  const container = {
    isConnected: options.disconnected ? false : true,
    contains(node) {
      if (options.containsThrows) throw new Error('contains boom')
      if (node === startNode || node === endNode) return !options.outsideContainer
      if (node === source || node === endSource) return !options.sourceOutside
      return false
    },
    closest() {
      return null
    },
    nodeType: 1,
  }
  const range = { startContainer: startNode, endContainer: endNode }
  const live = {
    rangeCount: options.rangeCount === undefined ? 1 : options.rangeCount,
    isCollapsed: Boolean(options.collapsed),
    getRangeAt() {
      if (options.rangeThrows) throw new Error('range boom')
      return range
    },
    toString() {
      if (options.textThrows) throw new Error('text boom')
      return options.text === undefined ? '  hello \n world  ' : options.text
    },
  }
  return { source, endSource, startNode, endNode, container, range, live }
}

/* ─────────── 通用探测工具 ─────────── */

test('probe：safeGet / thenable / 结构化结果不抛错', () => {
  const throwing = {}
  Object.defineProperty(throwing, 'value', { get() { throw new Error('getter down') } })
  const got = helpers.safeGet(throwing, 'value')
  assert.equal(got.ok, false)
  assert.equal(helpers.errorText(got.error), 'getter down')
  assert.deepEqual(helpers.safeGet(null, 'x'), { ok: true, value: undefined })
  assert.equal(helpers.isThenable({ then() {} }), true)
  assert.equal(helpers.isThenable(Promise.resolve()), true)
  assert.equal(helpers.isThenable({ get then() { throw new Error('bad then') } }), false)
  assert.equal(helpers.isThenable(42), false)
  assert.equal(helpers.probeResult(true).available, true)
  assert.equal(helpers.probeResult(true).state, 'available')
  const missing = helpers.probeResult(false, 'missing-method', 'detail', { extra: 1 })
  assert.deepEqual(missing, { available: false, state: 'missing', reason: 'missing-method', detail: 'detail', extra: 1 })
  assert.deepEqual(helpers.failure('threw', new Error('boom')), { ok: false, reason: 'threw', message: 'boom' })
  assert.deepEqual(helpers.settleSync(() => { throw new Error('sync boom') }).reason, 'threw')
  assert.equal(helpers.settleSync(() => 7).value, 7)
  const missingError = helpers.missing('slots.inject')
  assert.equal(missingError.code, 'HOST_CAPABILITY_MISSING')
  assert.match(missingError.message, /slots\.inject/)
})

/* ─────────── 工作区根解析 ─────────── */

test('workspace：优先 workspaces.list，按 sessionIds 取 path/cwd', () => {
  const workspaces = fakeStore({
    items: [
      null,
      { sessionIds: 'bad', path: '/skip' },
      { sessionIds: ['s2'], path: '/other' },
      { sessionIds: ['s1'], path: '/repo', cwd: '/fallback' },
    ],
  })
  const sessions = fakeStore({ byId: { s1: { cwd: '/from-session' } } })
  const scope = fakeScope({ workspaces, sessions })
  assert.deepEqual(workspace.resolveRoot(scope, 's1'), { ok: true, root: '/repo', source: 'workspaces', reason: '', message: '' })
  const cwdOnly = fakeScope({ workspaces: fakeStore({ items: [{ sessionIds: ['s1'], cwd: '/repo-cwd' }] }) })
  assert.equal(workspace.resolveRoot(cwdOnly, 's1').root, '/repo-cwd')
  const badPath = fakeScope({ workspaces: fakeStore({ items: [{ sessionIds: ['s1'], path: 123, cwd: '/usable' }] }) })
  assert.equal(workspace.resolveRoot(badPath, 's1').root, '/usable')
  // 兼容 { list: store } 包装及数字型 sessionId 原样比较
  const wrapped = fakeScope({ workspaces: { list: fakeStore({ items: [{ sessionIds: [7], path: '/numeric' }] }) } })
  assert.equal(workspace.resolveRoot(wrapped, 7).root, '/numeric')
  // 只取第一个命中会话的工作区；它的 path/cwd 都为空时不看后续同名项。
  assert.equal(workspace.rootFromWorkspaceState({ items: [{ sessionIds: ['s1'], path: '' }, { sessionIds: ['s1'], path: '/later' }] }, 's1'), null)
  assert.equal(workspace.rootFromWorkspaceState({ items: [{ sessionIds: ['s1'], path: '/first' }, { sessionIds: ['s1'], path: '/later' }] }, 's1'), '/first')
})

test('workspace：workspaces 未命中/畸形/抛错时回退 sessions；全失败返回结构化失败', () => {
  const sessionsStore = { list: fakeStore({ byId: { s1: { cwd: '/from-session' } } }) }
  const scope = fakeScope({ workspaces: fakeStore({ items: [{ sessionIds: ['s2'], path: '/other' }] }), sessions: sessionsStore })
  assert.deepEqual(workspace.resolveRoot(scope, 's1'), { ok: true, root: '/from-session', source: 'sessions', reason: '', message: '' })
  const malformed = fakeScope({ workspaces: fakeStore({ items: 'nope' }), sessions: fakeStore({ byId: { s1: { cwd: '' } } }) })
  assert.deepEqual(workspace.resolveRoot(malformed, 's1'), { ok: false, reason: 'not-found', message: '', root: null, source: null })
  const workspacesThrow = fakeScope({
    workspaces: fakeStore(new Error('ws snapshot down')),
    sessions: fakeStore({ byId: { s1: { cwd: '/still-here' } } }),
  })
  assert.equal(workspace.resolveRoot(workspacesThrow, 's1').root, '/still-here')
  const sessionsThrow = fakeScope({
    workspaces: fakeStore({ items: [] }),
    sessions: fakeStore(new Error('session snapshot down')),
  })
  const failed = workspace.resolveRoot(sessionsThrow, 's1')
  assert.equal(failed.ok, false)
  assert.equal(failed.reason, 'snapshot-threw')
  assert.match(failed.message, /session snapshot down/)
  assert.equal(failed.root, null)
  const getThrows = { get() { throw new Error('getter boom') } }
  assert.equal(workspace.resolveRoot(getThrows, 's1').reason, 'service-unavailable')
  assert.equal(workspace.resolveRoot(null, 's1').reason, 'service-unavailable')
  assert.equal(workspace.resolveRoot({}, 's1').reason, 'service-unavailable')
  const throwingStore = {}
  Object.defineProperty(throwingStore, 'getSnapshot', { get() { throw new Error('bad getter') } })
  assert.equal(workspace.pickStore(throwingStore), null)
  assert.equal(workspace.resolveRoot(fakeScope({ workspaces: throwingStore }), 's1').reason, 'service-unavailable')
})

test('workspace：probe 安全检测服务/store，不因缺失抛错', () => {
  const both = fakeScope({ workspaces: fakeStore({ items: [] }), sessions: fakeStore({ byId: {} }) })
  assert.equal(workspace.probe(both).available, true)
  assert.equal(workspace.probe(both).capability, 'workspace.root')
  assert.deepEqual(workspace.probe(both).sources, ['workspaces:ok', 'sessions:ok'])
  const one = fakeScope({ sessions: fakeStore({ byId: {} }) })
  assert.equal(workspace.probe(one).available, true)
  assert.equal(workspace.probe(one).sources[0], 'workspaces:missing')
  assert.equal(workspace.probe(null).available, false)
  assert.equal(workspace.probe(null).reason, 'missing-scope')
  assert.equal(workspace.probe({}).reason, 'missing-get')
  assert.equal(workspace.probe({ get() { throw new Error('bad') } }).reason, 'threw')
  assert.equal(workspace.probe(fakeScope({})).reason, 'unavailable')
})

test('workspace：subscribeStore / readSnapshot 吞掉宿主异常并保证幂等释放', () => {
  let listener = null
  let disposed = 0
  const store = {
    subscribe(fn) {
      listener = fn
      return () => {
        disposed += 1
        throw new Error('unsubscribe failed')
      }
    },
  }
  const off = workspace.subscribeStore(store, () => {})
  let notified = 0
  // 原 store 的回调仍可安全触发
  listener.call(store)
  void notified
  assert.doesNotThrow(() => off())
  assert.doesNotThrow(() => off())
  assert.equal(disposed, 1)
  const noop = workspace.subscribeStore({ subscribe() { throw new Error('subscribe boom') } }, () => {})
  assert.doesNotThrow(() => noop())
  assert.doesNotThrow(() => workspace.subscribeStore(null, () => {})())
  const badGetter = {}
  Object.defineProperty(badGetter, 'subscribe', { get() { throw new Error('getter boom') } })
  assert.doesNotThrow(() => workspace.subscribeStore(badGetter, () => {})())

  const good = fakeStore({ items: [{ sessionIds: ['s'], path: '/x' }] })
  assert.equal(workspace.readSnapshot(good).items.length, 1)
  assert.equal(workspace.readSnapshot(fakeStore(new Error('snapshot boom'))), workspace.EMPTY_SNAPSHOT)
  assert.equal(workspace.readSnapshot(null), workspace.EMPTY_SNAPSHOT)
  assert.equal(workspace.readSnapshot({ getSnapshot: 1 }), workspace.EMPTY_SNAPSHOT)
  assert.equal(workspace.readSnapshot({ get getSnapshot() { throw new Error('boom') } }), workspace.EMPTY_SNAPSHOT)
  const received = []
  const unsub = workspace.subscribeStore(fakeStore({}), () => received.push(1))
  assert.equal(typeof unsub, 'function')
  unsub()
})

/* ─────────── 会话标题 / 跳转 ─────────── */

test('session：labelFrom 保留 displayTitle 优先、trim 与 16 字符截短规则', () => {
  assert.equal(session.labelFrom({ s1: { displayTitle: '  My Chat  ', title: 'Other' } }, 's1'), 'My Chat')
  assert.equal(session.labelFrom({ s1: { displayTitle: '   ', title: ' Fallback ' } }, 's1'), 's1')
  assert.equal(session.labelFrom({ s1: { displayTitle: 42, title: 'Number title' } }, 's1'), 's1')
  assert.equal(session.labelFrom({ s1: { title: '   ' } }, 's1'), 's1')
  assert.equal(session.labelFrom({}, 's1'), 's1')
  assert.equal(session.labelFrom(null, '1234567890123456'), '1234567890123456')
  assert.equal(session.labelFrom(null, '12345678901234567'), '123456789012345…')
  assert.equal(session.labelFrom(null, 'abcdefghijklmnopq'), 'abcdefghijklmno…')
  assert.equal(session.labelFrom(null, ''), '')
  assert.equal(session.labelFrom(null, null), '')
  assert.equal(session.labelFrom({ s1: { get title() { throw new Error('getter') } } }, 's1'), 's1')
  assert.equal(session.labelFrom({ get s1() { throw new Error('getter') } }, 's1'), 's1')
  assert.equal(session.labelFrom(42, 's1'), 's1')
  assert.equal(session.readTitle({ title: '  ok  ' }), 'ok')
  assert.equal(session.readTitle(null), '')
  assert.deepEqual(session.byIdFrom({ byId: { a: 1 } }), { a: 1 })
  assert.equal(session.byIdFrom(null), null)
  assert.equal(session.byIdFrom({ byId: 'bad' }), null)
})

test('session：probeTitle / probeJump / probe 对缺失、畸形、getter 抛错安全', () => {
  const sessionsStore = fakeStore({ byId: {} })
  const ui = { openSession() {} }
  const full = fakeScope({ sessions: sessionsStore, uiWorkspace: ui })
  assert.equal(session.probeTitle(full).available, true)
  assert.equal(session.probeJump(full).available, true)
  assert.equal(session.probe(full).available, true)
  assert.equal(session.probeTitle(null).reason, 'missing-scope')
  assert.equal(session.probeTitle({}).reason, 'missing-get')
  assert.equal(session.probeTitle({ get get() { throw new Error('bad') } }).reason, 'threw')
  assert.equal(session.probeTitle(fakeScope({ sessions: { subscribe() {} } })).reason, 'unavailable')
  assert.equal(session.probeJump(fakeScope({ uiWorkspace: {} })).reason, 'missing-method')
  assert.equal(session.probeJump(fakeScope({ uiWorkspace: { openSession: 'nope' } })).reason, 'missing-method')
  assert.equal(session.probeJump(fakeScope({})).reason, 'unavailable')
  assert.equal(session.probeJump({ get() { throw new Error('get thrown') } }).reason, 'threw')
  assert.equal(session.probeJump(fakeScope({ uiWorkspace: { get openSession() { throw new Error('getter thrown') } } })).reason, 'threw')
  assert.equal(session.probe(fakeScope({})).available, false)
})

test('session：jump 正常、缺服务、同步抛错与异步拒绝全部结构化', async () => {
  let received = null
  let thisValue = null
  const ui = {
    openSession(id) {
      received = id
      thisValue = this
      return 'started'
    },
  }
  assert.deepEqual(session.jump(fakeScope({ uiWorkspace: ui }), 's1'), { ok: true })
  assert.equal(received, 's1')
  assert.equal(thisValue, ui)
  assert.deepEqual(session.jump(fakeScope({ uiWorkspace: ui }), ''), { ok: false, reason: 'no-session', error: 'NO_SESSION', message: 'NO_SESSION' })
  assert.deepEqual(session.jump(null, null), { ok: false, reason: 'no-session', error: 'NO_SESSION', message: 'NO_SESSION' })
  const missing = session.jump(fakeScope({}), 's1')
  assert.equal(missing.ok, false)
  assert.equal(missing.error, 'uiWorkspace unavailable')
  const noMethod = session.jump(fakeScope({ uiWorkspace: { openSession: 1 } }), 's1')
  assert.equal(noMethod.error, 'uiWorkspace unavailable')
  const getThrows = session.jump({ get() { throw new Error('get boom') } }, 's1')
  assert.equal(getThrows.ok, false)
  assert.equal(getThrows.reason, 'threw')
  assert.equal(getThrows.error, 'get boom')
  const openThrows = session.jump(fakeScope({ uiWorkspace: { openSession() { throw new Error('open boom') } } }), 's1')
  assert.equal(openThrows.ok, false)
  assert.equal(openThrows.reason, 'threw')
  assert.equal(openThrows.error, 'open boom')
  const getterThrows = session.jump(fakeScope({ uiWorkspace: { get openSession() { throw new Error('getter boom') } } }), 's1')
  assert.equal(getterThrows.ok, false)
  assert.equal(getterThrows.error, 'getter boom')

  const resolved = session.jump(fakeScope({ uiWorkspace: { openSession() { return Promise.resolve('done') } } }), 's2')
  assert.equal(resolved.ok, true)
  assert.equal(resolved.pending, true)
  assert.equal(resolved.async, true)
  assert.deepEqual(await resolved.completion, { ok: true, pending: false, async: true })

  let asyncCalls = 0
  const rejected = session.jump(fakeScope({ uiWorkspace: { openSession() { asyncCalls += 1; return Promise.reject(new Error('denied')) } } }), 's3')
  assert.equal(rejected.ok, true)
  assert.equal(rejected.pending, true)
  assert.equal(asyncCalls, 1)
  assert.deepEqual(await rejected.completion, {
    ok: false,
    pending: false,
    async: true,
    reason: 'rejected',
    error: 'denied',
    message: 'denied',
  })
  await new Promise((resolve) => setImmediate(resolve))
})

/* ─────────── 右栏打开 ─────────── */

test('sidebar：openTab 正常、this 绑定、异步拒绝、同步抛错和缺能力均返回结构化 Promise', async () => {
  let calls = []
  const service = {
    label: 'right',
    openTab(tabId) {
      calls.push({ tabId, self: this })
      return tabId + ':' + this.label
    },
  }
  const ok = await sidebar.openTab(fakeScope({ sidebarRight: service }), 'dsh-terms')
  assert.deepEqual(ok, { ok: true, capability: 'sidebar.openTab', tabId: 'dsh-terms' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].self, service)
  calls = []
  const invalid = await sidebar.openTab(fakeScope({ sidebarRight: service }), '')
  assert.equal(invalid.ok, false)
  assert.equal(invalid.reason, 'invalid-tab')
  assert.equal(calls.length, 0)
  assert.equal((await sidebar.openTab(fakeScope({ sidebarRight: service }), null)).reason, 'invalid-tab')

  const asyncOk = await sidebar.openTab(fakeScope({ sidebarRight: { openTab: async () => true } }), 'tab')
  assert.equal(asyncOk.ok, true)
  const asyncRejected = await sidebar.openTab(fakeScope({ sidebarRight: { openTab: () => Promise.reject(new Error('tab denied')) } }), 'tab')
  assert.equal(asyncRejected.ok, false)
  assert.equal(asyncRejected.reason, 'rejected')
  assert.equal(asyncRejected.message, 'tab denied')
  assert.equal(asyncRejected.capability, 'sidebar.openTab')
  assert.equal(asyncRejected.tabId, 'tab')
  const syncThrown = await sidebar.openTab(fakeScope({ sidebarRight: { openTab() { throw new Error('sync tab boom') } } }), 'tab')
  assert.equal(syncThrown.ok, false)
  assert.equal(syncThrown.reason, 'threw')
  assert.equal(syncThrown.message, 'sync tab boom')
  const nonPromise = await sidebar.openTab(fakeScope({ sidebarRight: { openTab: () => 42 } }), 'tab')
  assert.equal(nonPromise.ok, true)

  const cases = [
    [null, 'missing-scope'],
    [{}, 'missing-service'],
    [fakeScope({}), 'missing-service'],
    [fakeScope({ sidebarRight: {} }), 'missing-method'],
    [fakeScope({ sidebarRight: { openTab: 'not-function' } }), 'missing-method'],
    [fakeScope({ sidebarRight: { get openTab() { throw new Error('getter boom') } } }), 'threw'],
  ]
  for (const [scope, reason] of cases) {
    const result = await sidebar.openTab(scope, 'tab')
    assert.equal(result.ok, false, reason)
    assert.equal(result.reason, reason)
  }
  const scopeGetterThrows = {}
  Object.defineProperty(scopeGetterThrows, 'sidebarRight', { get() { throw new Error('scope getter boom') } })
  assert.equal((await sidebar.openTab(scopeGetterThrows, 'tab')).reason, 'threw')
  const probe = sidebar.probe(fakeScope({ sidebarRight: service }))
  assert.equal(probe.available, true)
  assert.equal(probe.capability, 'sidebar.openTab')
  assert.equal(sidebar.probe(fakeScope({})).reason, 'missing-service')
  assert.equal(sidebar.probe(null).reason, 'missing-scope')
  await new Promise((resolve) => setImmediate(resolve))
})

/* ─────────── 回复锚点与选区归属 ─────────── */

test('selection：readReplyAnchor 正常读取 data-turn-tail，缺容器/异常不抛错', () => {
  const turn = { getAttribute(name) { return name === 'data-turn-tail' ? 'turn-7' : null } }
  const button = {
    closest(selector) {
      assert.equal(selector, '[data-turn-tail]')
      return turn
    },
  }
  assert.deepEqual(selection.readReplyAnchor(button), { container: turn, turn: 'turn-7', ok: true, hasTurn: true, reason: 'ok' })
  const withoutTurn = { closest: () => ({ getAttribute: () => null }) }
  const missingTurn = selection.readReplyAnchor(withoutTurn)
  assert.equal(missingTurn.ok, true)
  assert.equal(missingTurn.turn, '')
  assert.equal(missingTurn.hasTurn, false)
  assert.equal(missingTurn.reason, 'missing-turn')
  const attrContainer = { getAttribute() { throw new Error('attr boom') } }
  assert.deepEqual(selection.readReplyAnchor({ closest: () => attrContainer }), { container: attrContainer, turn: '', ok: true, hasTurn: false, reason: 'missing-turn' })
  assert.equal(selection.readReplyAnchor({ closest: () => null }).reason, 'missing-anchor')
  assert.equal(selection.readReplyAnchor({ closest: () => null }).container, null)
  assert.equal(selection.readReplyAnchor({ closest: () => 'not-an-element' }).reason, 'missing-anchor')
  assert.equal(selection.readReplyAnchor({ closest() { throw new Error('closest boom') } }).reason, 'threw')
  assert.equal(selection.readReplyAnchor({}).reason, 'invalid-target')
  assert.equal(selection.readReplyAnchor(null).reason, 'invalid-target')
  assert.equal(selection.readReplyAnchor({ get closest() { throw new Error('getter boom') } }).reason, 'invalid-target')
})

test('selection：pendingSelectionText 只在选区完全属于指定回复正文时返回归一化文本', () => {
  const valid = selectionFixture()
  assert.equal(selection.pendingSelectionText({ container: valid.container }, valid.live), 'hello world')
  assert.equal(selection.sourceContainerOf(valid.source), valid.source)
  assert.equal(selection.sourceContainerOf(valid.startNode), valid.source)
  assert.equal(selection.sourceContainerOf(null), null)
  assert.equal(selection.sourceContainerOf({ nodeType: 3, parentElement: null }), null)
  assert.equal(selection.sourceContainerOf({ closest: 'nope' }), null)
  assert.equal(selection.sourceContainerOf({ closest() { throw new Error('boom') } }), null)
  assert.equal(selection.sourceContainerOf({ get nodeType() { throw new Error('boom') } }), null)

  const rejected = (options, message) => {
    const fixture = selectionFixture(options)
    assert.equal(selection.pendingSelectionText({ container: fixture.container }, fixture.live), null, message)
  }
  assert.equal(selection.pendingSelectionText(null, valid.live), null)
  assert.equal(selection.pendingSelectionText({ container: null }, valid.live), null)
  assert.equal(selection.pendingSelectionText({ container: {} }, valid.live), null)
  rejected({ disconnected: true }, '容器未连接')
  assert.equal(selection.pendingSelectionText({ container: valid.container }, null), null)
  rejected({ rangeCount: 0 }, 'rangeCount 0')
  rejected({ rangeCount: 2 }, 'rangeCount 2')
  rejected({ collapsed: true }, '选区折叠')
  rejected({ rangeThrows: true }, 'getRangeAt 抛错')
  rejected({ outsideContainer: true }, '端点越界')
  rejected({ startNoParent: true }, '起点无来源')
  rejected({ endNoParent: true }, '终点无来源')
  rejected({ sourceNull: true }, '无来源容器')
  rejected({ otherSource: true }, '跨来源')
  rejected({ sourceOutside: true }, '来源不在回复容器内')
  rejected({ excluded: true }, '面板/按钮排除区')
  rejected({ text: '   \n\t ' }, '空白文本')
  rejected({ textThrows: true }, 'toString 抛错')
  rejected({ containsThrows: true }, 'contains 抛错')
  const malformedContainer = selectionFixture()
  malformedContainer.container.contains = 'not-function'
  assert.equal(selection.pendingSelectionText({ container: malformedContainer.container }, malformedContainer.live), null)
})

test('selection：readLiveSelection / probe 对无 DOM、缺 API、抛错安全', () => {
  const live = { rangeCount: 0 }
  assert.equal(selection.readLiveSelection({ window: { getSelection: () => live } }), live)
  assert.equal(selection.readLiveSelection({ window: { getSelection() { throw new Error('live boom') } } }), null)
  assert.equal(selection.readLiveSelection({ window: { getSelection: 'nope' } }), null)
  assert.equal(selection.readLiveSelection({ window: { get getSelection() { throw new Error('getter boom') } } }), null)
  assert.equal(selection.readLiveSelection({}), null)

  const doc = {
    querySelectorAll(selector) {
      if (selector === '[data-turn-tail]') return [1, 2]
      if (selector === '[data-text-interaction-source]') return [1, 2, 3]
      throw new Error('unexpected selector')
    },
  }
  const probe = selection.probe({ document: doc, window: { getSelection() {} } })
  assert.equal(probe.available, true)
  assert.equal(probe.capability, 'selection.dom')
  assert.equal(probe.liveSelection, true)
  assert.deepEqual(probe.markers, { turnTail: 2, source: 3 })
  const bare = selection.probe({ document: {}, window: null })
  assert.equal(bare.available, true)
  assert.equal(bare.liveSelection, false)
  assert.equal(bare.markers, null)
  const noDoc = selection.probe({})
  assert.equal(noDoc.available, false)
  assert.equal(noDoc.reason, 'missing-document')
  const throwingDoc = { querySelectorAll() { throw new Error('dom boom') } }
  assert.equal(selection.probe({ document: throwingDoc }).markers, null)
})

/* ─────────── 扩展点注册表 ─────────── */

test('extensions：ensure / missing / probe 安全判断宿主能力', () => {
  assert.equal(extensions.ensure({ register() {} }, 'register', 'locale'), true)
  assert.throws(() => extensions.ensure(null, 'register', 'locale'), (error) => error.code === 'HOST_CAPABILITY_MISSING')
  assert.throws(() => extensions.ensure({}, 'register', 'locale'), (error) => error.code === 'HOST_CAPABILITY_MISSING')
  assert.throws(() => extensions.ensure({ register: 1 }, 'register', 'locale'), (error) => error.code === 'HOST_CAPABILITY_MISSING')
  assert.throws(
    () => extensions.ensure({ get register() { throw new Error('getter boom') } }, 'register', 'locale'),
    (error) => error.code === 'HOST_CAPABILITY_MISSING',
  )
  const full = {
    locale: { register() {} },
    sidebarRightTabs: { register() {} },
    slots: { inject() {}, register() {} },
    effect() {},
  }
  const probed = extensions.probe(full)
  for (const key of ['localeRegister', 'sidebarRightTabsRegister', 'slotsInject', 'slotsRegister', 'effect']) {
    assert.equal(probed[key].available, true, key)
    assert.equal(probed[key].state, 'available')
  }
  assert.equal(probed.localeRegister.capability, 'extensions.locale.register')
  const partial = extensions.probe({ slots: { inject() {} }, effect: 'nope' })
  assert.equal(partial.slotsInject.available, true)
  assert.equal(partial.slotsRegister.available, false)
  assert.equal(partial.slotsRegister.reason, 'missing-method')
  assert.equal(partial.effect.reason, 'missing-method')
  assert.equal(partial.localeRegister.reason, 'missing-service')
  const getterCtx = { get locale() { throw new Error('locale getter') } }
  assert.equal(extensions.probe(getterCtx).localeRegister.reason, 'threw')
  const empty = extensions.probe(null)
  assert.equal(empty.slotsInject.reason, 'missing-service')
})

test('extensions：createRegistry 隔离失败、逆序释放、重复 dispose 幂等', async () => {
  const registry = extensions.createRegistry()
  const disposed = []
  const disabled = []
  const cancellers = []
  const okEntry = registry.run('locale', () => () => disposed.push('locale'))
  const asyncEntry = registry.run('tabs', () => Promise.resolve(() => disposed.push('tabs-async')))
  assert.equal(okEntry.ok, true)
  assert.equal(okEntry.disposer, true)
  assert.equal(asyncEntry.ok, true)
  assert.equal(asyncEntry.pending, true)
  assert.deepEqual(await asyncEntry.completion, { ok: true, pending: false })
  assert.equal(asyncEntry.pending, false)
  assert.equal(asyncEntry.disposer, true)
  const nonFunction = registry.run('odd-return', () => 123)
  assert.equal(nonFunction.ok, true)
  assert.equal(nonFunction.disposer, false)
  const missingEntry = registry.run('missing', () => { throw extensions.missing('slots.register') })
  assert.equal(missingEntry.ok, false)
  assert.equal(missingEntry.reason, 'unavailable')
  assert.match(missingEntry.message, /slots\.register/)
  const threwEntry = registry.run('threw', () => { throw new Error('register boom') })
  assert.equal(threwEntry.ok, false)
  assert.equal(threwEntry.reason, 'threw')
  assert.equal(threwEntry.message, 'register boom')
  const rejectedEntry = registry.run('rejected', () => Promise.reject(new Error('async register boom')))
  assert.equal(rejectedEntry.ok, true)
  assert.equal(rejectedEntry.pending, true)
  assert.deepEqual(await rejectedEntry.completion, { ok: false, pending: false, reason: 'rejected', message: 'async register boom' })
  assert.equal(rejectedEntry.ok, false)
  assert.equal(rejectedEntry.reason, 'rejected')
  const badDisposer = registry.run('bad-disposer', () => () => { disposed.push('bad'); throw new Error('dispose failed') })
  assert.equal(badDisposer.ok, true)
  const third = registry.run('slot', () => () => disposed.push('slot'))

  const firstDispose = registry.dispose()
  assert.equal(firstDispose.ok, false)
  assert.equal(firstDispose.alreadyDisposed, false)
  assert.equal(firstDispose.errors.length, 1)
  assert.equal(firstDispose.errors[0].message, 'dispose failed')
  // 逆序：slot → bad-disposer → tabs-async → locale；单个失败不阻断其余
  assert.deepEqual(disposed, ['slot', 'bad', 'tabs-async', 'locale'])
  assert.equal(registry.disposed, true)
  const secondDispose = registry.dispose()
  assert.deepEqual(secondDispose, { ok: true, alreadyDisposed: true, errors: [] })
  assert.deepEqual(disposed, ['slot', 'bad', 'tabs-async', 'locale'])
  let invoked = 0
  const afterDispose = registry.run('after', () => { invoked += 1; return () => {} })
  assert.equal(invoked, 0)
  assert.equal(afterDispose.ok, false)
  assert.equal(afterDispose.reason, 'disposed')
  const snapshot = registry.results()
  assert.ok(snapshot.some((entry) => entry.name === 'rejected' && entry.reason === 'rejected'))
  snapshot[0].ok = false
  assert.equal(registry.results()[0].ok, true, 'results 返回副本')
  void disabled
  void cancellers
  void third
})

test('extensions：异步 disposer 在释放后才到达会立即执行且吞掉异常', async () => {
  const registry = extensions.createRegistry()
  const calls = []
  const entry = registry.run('late', () => Promise.resolve(() => calls.push('late')))
  assert.deepEqual(registry.dispose(), { ok: true, alreadyDisposed: false, errors: [] })
  assert.deepEqual(await entry.completion, { ok: true, pending: false })
  assert.deepEqual(calls, ['late'])
  const registry2 = extensions.createRegistry()
  const lateBad = registry2.run('late-bad', () => new Promise((resolve) => setTimeout(() => resolve(() => { throw new Error('late boom') }), 1)))
  registry2.dispose()
  assert.deepEqual(await lateBad.completion, { ok: true, pending: false })
  const registry3 = extensions.createRegistry()
  registry3.run('ok', () => () => {})
  assert.equal(registry3.dispose().ok, true)
})

/* ─────────── 能力聚合 ─────────── */

test('capabilities：probeAll / diagnose 聚合正常与缺失矩阵且不抛错', () => {
  const ctx = {
    locale: { register() {} },
    sidebarRightTabs: { register() {} },
    slots: { inject() {}, register() {} },
    effect() {},
    get(name) {
      if (name === 'workspaces') return fakeStore({ items: [{ sessionIds: ['s'], path: '/w' }] })
      if (name === 'sessions') return fakeStore({ byId: { s: { cwd: '/w', title: 't' } } })
      if (name === 'uiWorkspace') return { openSession() {} }
      throw new Error('unknown ' + name)
    },
    sidebarRight: { openTab() {} },
  }
  const env = {
    document: { querySelectorAll: () => [] },
    window: { getSelection() {} },
  }
  const expectedKeys = [
    'workspace.root', 'session.title', 'session.jump', 'sidebar.openTab', 'selection.dom',
    'extensions.locale.register', 'extensions.sidebarRightTabs.register', 'extensions.slots.inject',
    'extensions.slots.register', 'extensions.effect',
  ]
  const all = capabilities.probeAll(ctx, env)
  assert.deepEqual(Object.keys(all).sort(), [...expectedKeys].sort())
  for (const key of expectedKeys) {
    assert.equal(all[key].available, true, key)
    assert.equal(all[key].state, 'available', key)
  }
  const healthy = capabilities.diagnose(ctx, env)
  assert.equal(healthy.ok, true)
  assert.deepEqual(healthy.unavailable, [])

  const empty = capabilities.diagnose(null, {})
  assert.equal(empty.ok, false)
  assert.equal(empty.unavailable.length, expectedKeys.length)
  for (const key of expectedKeys) {
    assert.equal(empty.capabilities[key].available, false, key)
    assert.equal(empty.capabilities[key].state, 'missing', key)
    assert.equal(typeof empty.capabilities[key].reason, 'string')
    assert.notEqual(empty.capabilities[key].reason, '')
  }
  const partial = capabilities.diagnose({ slots: { inject() {} }, get() { return null } }, {})
  assert.equal(partial.ok, false)
  assert.equal(partial.capabilities['extensions.slots.inject'].available, true)
  assert.ok(partial.unavailable.some((item) => item.capability === 'extensions.slots.register' && item.reason === 'missing-method'))
  assert.ok(partial.unavailable.some((item) => item.capability === 'sidebar.openTab'))
})

/* ─────────── facade 兼容 ─────────── */

test('facade：session.cjs / selection.cjs 保留既有导出并委托给宿主桥', () => {
  assert.deepEqual(Object.keys(sessionFacade).sort(), [
    'jumpToSession', 'pickStore', 'resolveWorkspaceRoot', 'sessionLabel', 'useSessionsById', 'useTermsDoc', 'useWorkspaceRoot',
  ])
  for (const key of Object.keys(sessionFacade)) assert.equal(typeof sessionFacade[key], 'function', key)
  const sessions = fakeStore({ byId: { s1: { cwd: '/session-root', title: 'Title from row' } } })
  const workspaces = fakeStore({ items: [{ sessionIds: ['s1'], path: '/workspace-root' }] })
  const scope = fakeScope({ workspaces, sessions, uiWorkspace: { openSession() {} } })
  assert.equal(sessionFacade.pickStore(workspaces), workspaces)
  assert.equal(sessionFacade.pickStore({ list: sessions }), sessions)
  assert.equal(sessionFacade.pickStore(null), null)
  assert.equal(sessionFacade.resolveWorkspaceRoot(scope, 's1'), '/workspace-root')
  assert.equal(sessionFacade.resolveWorkspaceRoot(fakeScope({ sessions }), 's1'), '/session-root')
  assert.equal(sessionFacade.resolveWorkspaceRoot(null, 's1'), null)
  assert.equal(sessionFacade.resolveWorkspaceRoot({ get() { throw new Error('bad') } }, 's1'), null)
  assert.equal(sessionFacade.sessionLabel({ s1: { displayTitle: ' 名称 ', title: 'x' } }, 's1'), '名称')
  assert.equal(sessionFacade.sessionLabel((key) => key, { s1: { title: '标题' } }, 's1'), '标题')
  assert.equal(sessionFacade.sessionLabel({}, '12345678901234567'), '123456789012345…')
  assert.deepEqual(sessionFacade.jumpToSession(scope, 's1'), { ok: true })
  // 新面板可能传翻译函数作首参：兼容并忽略它，仍返回 {ok,error} 供面板弹 toast。
  assert.deepEqual(sessionFacade.jumpToSession((key) => key, scope, 's1'), { ok: true })
  assert.equal(sessionFacade.jumpToSession((key) => key, fakeScope({}), 's1').error, 'uiWorkspace unavailable')
  assert.equal(sessionFacade.jumpToSession(scope, '').error, 'NO_SESSION')
  assert.equal(sessionFacade.jumpToSession(fakeScope({}), 's1').error, 'uiWorkspace unavailable')
  assert.equal(sessionFacade.jumpToSession(fakeScope({ uiWorkspace: { openSession() { throw new Error('nope') } } }), 's1').error, 'nope')

  assert.deepEqual(Object.keys(selectionFacade).sort(), ['pendingSelectionText', 'sourceContainerOf'])
  for (const key of Object.keys(selectionFacade)) assert.equal(typeof selectionFacade[key], 'function', key)
  const fixture = selectionFixture()
  assert.equal(selectionFacade.sourceContainerOf(fixture.startNode), fixture.source)
  assert.equal(selectionFacade.sourceContainerOf(null), null)
  assert.equal(selectionFacade.pendingSelectionText({ container: fixture.container }, fixture.live), 'hello world')
  assert.equal(selectionFacade.pendingSelectionText({ container: null }, fixture.live), null)
})

test('facade：useWorkspaceRoot / useSessionsById 经宿主桥读取，快照异常不打断渲染', () => {
  const runtimePath = path.join(root, 'src/client/runtime.cjs')
  const previous = require.cache[runtimePath]
  // 用无 React 的钩子替身直接执行 hook 主体，专门验证宿主桥接线与容错。
  require.cache[runtimePath] = {
    id: runtimePath,
    filename: runtimePath,
    loaded: true,
    exports: { useMemo: (factory) => factory(), useSyncExternalStore: (subscribe, getSnapshot) => getSnapshot() },
  }
  try {
    const live = { items: [{ sessionIds: ['s1'], path: '/ws/a' }], byId: {} }
    const sessions = { byId: { s1: { displayTitle: 'Live title' } } }
    const scope = fakeScope({ workspaces: fakeStore(live), sessions: fakeStore(sessions) })
    assert.equal(sessionFacade.useWorkspaceRoot(scope, 's1'), '/ws/a')
    assert.deepEqual(sessionFacade.useSessionsById(scope), sessions.byId)
    assert.equal(sessionFacade.useWorkspaceRoot(fakeScope({ workspaces: fakeStore(live) }), 's2'), null)
    const badStore = {
      getSnapshot() { throw new Error('snapshot boom') },
      subscribe() { throw new Error('subscribe boom') },
    }
    const bad = fakeScope({ workspaces: badStore, sessions: badStore })
    assert.equal(sessionFacade.useWorkspaceRoot(bad, 's1'), null)
    assert.deepEqual(sessionFacade.useSessionsById(bad), {})
    assert.equal(sessionFacade.useWorkspaceRoot(null, 's1'), null)
  } finally {
    if (previous) require.cache[runtimePath] = previous
    else delete require.cache[runtimePath]
  }
})

test('facade：无 DOM / 缺容器时悬浮条仍可暂存（不自动冒记来源）', async () => {
  const { createTermsStore } = require(path.join(root, 'src/client/state/store.cjs'))
  const store = createTermsStore({ now: () => '2026-01-01T00:00:00.000Z', makeId: () => 'id-1' })
  const source = { sessionId: 's1', messageId: '', turn: '', quote: '选中的词' }
  const result = store.stage('/w', '选中的词', source, (key) => key)
  assert.equal(result, 'ok')
  const doc = store.get('/w')
  assert.equal(doc.staged.length, 1)
  assert.equal(doc.staged[0].source.sessionId, 's1')
  assert.equal(doc.staged[0].source.messageId, '')
  assert.equal(selection.pendingSelectionText({ container: null }, null), null)
  assert.equal(selection.pendingSelectionText({ container: { isConnected: true, contains() { return true } } }, null), null)
  // 清旧 pending 保留已暂存词：供 CollectAction 缺锚点降级使用
  store.requestCollect('/w', { sessionId: 's1', messageId: 'm-old', turn: 't-old', container: { isConnected: true } })
  store.threshold = undefined
  store.requestCollect('/w', null)
  store.notify('/w', '当前宿主版本不支持自动带出来源')
  const after = store.get('/w')
  assert.equal(after.pending, null)
  assert.equal(after.staged.length, 1)
  assert.equal(after.notice, '当前宿主版本不支持自动带出来源')
})

/* ─────────── 入口 index.cjs：容错注册（mock React，不安装依赖） ─────────── */

function createMockReact() {
  return {
    Component: class Component {},
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useMemo: (factory) => factory(),
    useRef: (value) => ({ current: value }),
    useSyncExternalStore: (subscribe, getSnapshot) => getSnapshot(),
    useCallback: (fn) => fn,
    memo: (component) => component,
  }
}

function loadClientEntry() {
  const Module = require('node:module')
  const originalLoad = Module._load
  Module._load = function (request) {
    if (request === 'react') return createMockReact()
    return originalLoad.apply(this, arguments)
  }
  try {
    const entryPath = path.join(root, 'src/client/index.cjs')
    delete require.cache[require.resolve(entryPath)]
    const runtimePath = path.join(root, 'src/client/runtime.cjs')
    delete require.cache[require.resolve(runtimePath)]
    const beaconPath = path.join(root, 'src/client/beacon.cjs')
    delete require.cache[require.resolve(beaconPath)]
    return require(entryPath)
  } finally {
    Module._load = originalLoad
  }
}

function createFakeHost(options = {}) {
  const log = []
  const slots = []
  const effectCleanups = []
  const dicts = {}
  let disposeCalls = 0
  const ctx = {
    locale: {
      register(ns, value) {
        log.push(['locale.register', ns])
        dicts[ns] = value
        if (options.localeThrows) throw new Error('locale register boom')
        if (options.localeRejects) return Promise.reject(new Error('locale async boom'))
        return () => {
          disposeCalls += 1
          log.push(['dispose', 'locale'])
        }
      },
      bind(ns) {
        return (key) => (dicts[ns] && dicts[ns].zh && dicts[ns].zh[key]) || key
      },
    },
    sidebarRightTabs: {
      register(def) {
        log.push(['tabs.register', def])
        if (options.tabsThrows) throw new Error('tabs register boom')
        return () => {
          disposeCalls += 1
          log.push(['dispose', 'tabs'])
        }
      },
    },
    slots: {
      inject(name, factory) {
        log.push(['slots.inject', name])
        if (options.injectThrows && options.injectThrows.includes(name)) throw new Error('inject boom: ' + name)
        return factory()
      },
      register(opts, component) {
        log.push(['slots.register', opts, component])
        slots.push({ opts, component })
        if (options.registerThrows && options.registerThrows.includes(opts.name)) throw new Error('slot register boom: ' + opts.name)
        return () => {
          disposeCalls += 1
          log.push(['dispose', opts.name])
        }
      },
    },
    effect(setup) {
      log.push(['effect'])
      if (options.effectThrows) throw new Error('effect boom')
      effectCleanups.push(setup())
    },
    get(name) {
      if (name === 'workspaces') return fakeStore({ items: [{ sessionIds: ['s1'], path: '/w' }] })
      if (name === 'sessions') return fakeStore({ byId: { s1: { cwd: '/w', title: '会话一' } } })
      if (name === 'uiWorkspace') return { openSession() {} }
      throw new Error('unknown service ' + name)
    },
    sidebarRight: { openTab() {} },
  }
  if (options.noSidebarRight) delete ctx.sidebarRight
  if (options.noSidebarRightTabs) delete ctx.sidebarRightTabs
  if (options.noEffect) delete ctx.effect
  return {
    ctx,
    log,
    slots,
    dicts,
    cleanup() {
      // 模拟宿主卸载：逆序执行所有已登记 cleanup（重复调用无副作用）
      for (const fn of effectCleanups.slice().reverse()) fn()
    },
    get cleanupCount() {
      return disposeCalls
    },
  }
}

async function withMockFetch(run) {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = (url, init) => {
    let body = null
    try {
      body = JSON.parse(init && init.body)
    } catch {
      body = null
    }
    calls.push({ url, body })
    return Promise.resolve({ ok: true })
  }
  try {
    return await run(calls)
  } finally {
    globalThis.fetch = originalFetch
  }
}

test('index：正常宿主注册全部扩展点、保持 inject/slots 语义，清理逆序且幂等', async () => {
  const client = loadClientEntry()
  assert.deepEqual(client.inject, ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])
  assert.equal(typeof client.apply, 'function')
  const hostEnv = createFakeHost()
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document')
  const previousDocument = globalThis.document
  globalThis.document = { querySelectorAll: () => [] }
  try {
    await withMockFetch(async (calls) => {
    const returned = client.apply(hostEnv.ctx)
    assert.equal(returned, undefined, '有 ctx.effect 时保持原契约返回 undefined')
    assert.equal(hostEnv.dicts['dsh-terms'].zh['tab.title'] !== undefined, true)
    assert.equal(hostEnv.dicts['dsh-terms'].en['tab.title'] !== undefined, true)
    assert.equal(hostEnv.log.filter((item) => item[0] === 'tabs.register').length, 1)
    const tabDef = hostEnv.log.find((item) => item[0] === 'tabs.register')[1]
    assert.equal(tabDef.id, 'dsh-terms')
    assert.equal(tabDef.kind, 'dsh-terms')
    assert.equal(tabDef.priority, 'extension')
    assert.equal(typeof tabDef.title(), 'string')
    assert.equal(typeof tabDef.guide[0].title(), 'string')
    assert.equal(typeof tabDef.guide[0].description(), 'string')
    assert.equal(tabDef.guide[0].order, 30)
    assert.equal(tabDef.guide[0].id, 'dsh-terms.open')
    assert.deepEqual(
      hostEnv.slots.map((slot) => slot.opts.name),
      [
        'sidebar.right.pane.tab',
        'sidebar.right.pane.tab.title',
        'conversation.chat.assistant-actions',
        'conversation.composer.dock',
        'conversation.chat.selection-actions',
      ],
    )
    for (const slot of hostEnv.slots) {
      if (slot.opts.name !== 'conversation.chat.selection-actions') assert.equal(slot.opts.locale, 'dsh-terms')
      assert.equal(typeof slot.component, 'function')
    }
    assert.equal(hostEnv.slots[0].opts.key, 'dsh-terms')
    assert.deepEqual(hostEnv.slots[0].opts.inject('s1'), { sessionId: 's1', scope: hostEnv.ctx })
    assert.equal(hostEnv.slots[1].opts.key, 'dsh-terms')
    assert.equal(typeof hostEnv.slots[1].component(), 'object')
    assert.equal(hostEnv.slots[2].opts.id, 'dsh-terms/collect')
    assert.equal(hostEnv.slots[2].opts.order, 80)
    assert.equal(hostEnv.slots[3].opts.id, 'dsh-terms/dock')
    assert.equal(hostEnv.slots[3].opts.order, 60)
    assert.equal(hostEnv.slots[4].opts.id, 'dsh-terms/collect-selection')
    assert.equal(hostEnv.slots[4].opts.order, 40)
    assert.equal(typeof hostEnv.slots[4].opts.label(), 'string')
    await new Promise((resolve) => setImmediate(resolve))
    const labels = calls.map((call) => call.body && call.body.label)
    assert.ok(labels.includes('apply.start'))
    assert.ok(labels.includes('apply.ok'))
    assert.ok(labels.includes('apply.capabilities'))
    assert.equal(labels.includes('register.failed'), false)
    for (const call of calls) {
      assert.equal(call.url, '/api/dsh-terms/beacon')
      assert.equal(typeof call.body.build, 'string')
      assert.ok(call.body.build.length > 0)
    }
    const capBody = calls.find((call) => call.body && call.body.label === 'apply.capabilities').body
    assert.equal(capBody.data.ok, true)
    assert.equal(capBody.data.registrations.length, 7)
    assert.ok(capBody.data.registrations.every((item) => item.ok === true))

    // 模拟回收：按注册顺序的逆序释放，且重复 cleanup 幂等
    hostEnv.cleanup()
    assert.equal(hostEnv.cleanupCount, 7)
    const disposals = hostEnv.log.filter((item) => item[0] === 'dispose')
    assert.equal(disposals[0][1], 'conversation.chat.selection-actions')
    assert.equal(disposals[1][1], 'conversation.composer.dock')
    assert.equal(disposals[2][1], 'conversation.chat.assistant-actions')
    assert.equal(disposals[3][1], 'sidebar.right.pane.tab.title')
    assert.equal(disposals[4][1], 'sidebar.right.pane.tab')
    assert.equal(disposals[5][1], 'tabs')
    assert.equal(disposals[6][1], 'locale')
    hostEnv.cleanup()
      assert.equal(hostEnv.cleanupCount, 7)
    })
  } finally {
    if (hadDocument) globalThis.document = previousDocument
    else delete globalThis.document
  }
})

test('index：单个扩展点缺失/抛错/异步拒绝/缺失槽位不影响其余注册', async () => {
  const client = loadClientEntry()
  const hostEnv = createFakeHost({
    localeRejects: true,
    tabsThrows: true,
    injectThrows: ['sidebar.right.pane.tab.title'],
    registerThrows: ['conversation.chat.assistant-actions'],
  })
  await withMockFetch(async (calls) => {
    assert.doesNotThrow(() => client.apply(hostEnv.ctx))
    await new Promise((resolve) => setImmediate(resolve))
    // 其余槽位照常注册
    assert.deepEqual(
      hostEnv.slots.map((slot) => slot.opts.name),
      [
        'sidebar.right.pane.tab',
        'conversation.chat.assistant-actions',
        'conversation.composer.dock',
        'conversation.chat.selection-actions',
      ],
    )
    const failed = calls.filter((call) => call.body && call.body.label === 'register.failed').map((call) => call.body.data)
    const byName = Object.fromEntries(failed.map((item) => [item.name, item]))
    assert.equal(byName['locale.register'].reason, 'rejected')
    assert.equal(byName['locale.register'].message, 'locale async boom')
    assert.equal(byName['sidebarRightTabs.register'].reason, 'threw')
    assert.equal(byName['sidebarRightTabs.register'].message, 'tabs register boom')
    assert.equal(byName['slots.inject sidebar.right.pane.tab.title'].reason, 'threw')
    assert.match(byName['slots.inject sidebar.right.pane.tab.title'].message, /inject boom/)
    assert.equal(byName['slots.inject conversation.chat.assistant-actions'].reason, 'threw')
    assert.match(byName['slots.inject conversation.chat.assistant-actions'].message, /slot register boom/)
    assert.equal(failed.length, 4)
    const capBody = calls.find((call) => call.body && call.body.label === 'apply.capabilities').body
    assert.equal(capBody.data.ok, false)
    const registrations = capBody.data.registrations
    // apply.capabilities 是同步信标：此时异步注册尚在 pending，随后 register.failed 才报告 rejected。
    assert.ok(registrations.some((item) => item.name === 'locale.register' && item.pending === true))
    assert.ok(registrations.some((item) => item.name === 'slots.inject conversation.chat.selection-actions' && item.ok === true))
    // 即使部分失败，宿主 cleanup 仍正常登记且可释放其余成功项
    hostEnv.cleanup()
    const disposals = hostEnv.log.filter((item) => item[0] === 'dispose').map((item) => item[1])
    assert.equal(disposals.length, 3) // selection-actions, composer.dock, sidebar pane tab
    hostEnv.cleanup()
    assert.equal(hostEnv.log.filter((item) => item[0] === 'dispose').length, 3)
  })
})

test('index：缺服务、ctx.effect 缺失或抛错时仍可释放且不抛错', async () => {
  const client = loadClientEntry()
  await withMockFetch(async (calls) => {
    const missing = createFakeHost({ noSidebarRight: true, noSidebarRightTabs: true })
    delete missing.ctx.slots.inject
    const returned = client.apply(missing.ctx)
    assert.equal(returned, undefined)
    const failed = calls.filter((call) => call.body && call.body.label === 'register.failed').map((call) => call.body.data)
    assert.equal(failed.some((item) => item.name === 'locale.register'), false)
    assert.ok(failed.some((item) => item.name === 'sidebarRightTabs.register' && item.reason === 'unavailable'))
    assert.equal(failed.filter((item) => item.name.startsWith('slots.inject ')).length, 5)
    assert.ok(failed.every((item) => item.reason === 'unavailable' || item.reason === 'threw' || item.reason === 'rejected'))
    const cap = calls.find((call) => call.body && call.body.label === 'apply.capabilities').body
    assert.ok(cap.data.unavailable.some((item) => item.capability === 'sidebar.openTab'))
    assert.ok(cap.data.unavailable.some((item) => item.capability === 'extensions.slots.inject'))

    const noEffect = createFakeHost({ noEffect: true })
    const dispose = client.apply(noEffect.ctx)
    assert.equal(typeof dispose, 'function')
    dispose()
    assert.equal(noEffect.cleanupCount, 7)
    assert.doesNotThrow(() => dispose())
    assert.equal(noEffect.cleanupCount, 7)

    const effectThrows = createFakeHost({ effectThrows: true })
    const dispose2 = client.apply(effectThrows.ctx)
    assert.equal(typeof dispose2, 'function')
    dispose2()
    assert.equal(effectThrows.cleanupCount, 7)
    const effectFailure = calls.filter((call) => call.body && call.body.label === 'register.failed').map((call) => call.body.data).find((item) => item.name === 'ctx.effect')
    assert.equal(effectFailure.reason, 'threw')
    await new Promise((resolve) => setImmediate(resolve))
  })
})
