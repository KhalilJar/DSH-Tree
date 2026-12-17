import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const stateDir = path.join(root, 'src/client/state')
const { ACTIONS, LOAD_STATUS, WRITE_STATUS, initialWorkspaceState, workspaceReducer } = require(path.join(stateDir, 'workspaceReducer.cjs'))
const { createTermsStore } = require(path.join(stateDir, 'store.cjs'))

const CWD = 'D:\\demo'
const STAMP = '2026-12-17T00:00:00.000Z'
const t = (key) => key
const clone = (value) => JSON.parse(JSON.stringify(value))
const term = (id, name, extra = {}) => ({
  id,
  term: name,
  aliases: [],
  parentId: null,
  note: '',
  status: 'draft',
  sources: [],
  createdAt: 'c0',
  updatedAt: 'u0',
  ...extra,
})
const doc = (terms = [], rev = 0, updatedAt = null) => ({ version: 1, rev, updatedAt, terms })
const resolved = (value) => Promise.resolve(value)

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function fakeRepository(initial, hooks = {}) {
  let current = clone(initial)
  const calls = { load: 0, save: 0, payloads: [] }
  return {
    calls,
    get current() {
      return current
    },
    set current(next) {
      current = clone(next)
    },
    async load(cwd) {
      calls.load += 1
      if (hooks.load) return hooks.load(cwd, calls.load)
      return { ok: true, file: cwd + '\\terms.json', doc: clone(current) }
    },
    async save(payload) {
      calls.save += 1
      calls.payloads.push(clone(payload))
      if (hooks.save) return hooks.save(payload, calls.save)
      if (payload.doc.rev !== current.rev) {
        return { ok: false, kind: 'conflict', code: 'TERMS_CONFLICT', message: 'rev mismatch', doc: clone(current) }
      }
      current = { version: 1, rev: current.rev + 1, updatedAt: 'saved-' + calls.save, terms: clone(payload.doc.terms) }
      return { ok: true, file: payload.cwd + '\\terms.json', doc: clone(current) }
    },
  }
}

function makeStore(repository, ids = []) {
  const queue = ids.slice()
  return createTermsStore({
    repository,
    now: () => STAMP,
    makeId: () => queue.shift() || 'generated',
    onListenerError: () => {},
  })
}

test('state/reducer：初始状态、加载成功剪枝且不改旧状态', () => {
  const initial = initialWorkspaceState(CWD)
  assert.deepEqual(Object.keys(initial).sort(), [
    'busy', 'busyCount', 'cwd', 'error', 'file', 'focusId', 'loadError', 'loadStatus', 'loaded', 'loading', 'notice',
    'pending', 'rev', 'selectedId', 'staged', 'terms', 'updatedAt', 'writeError', 'writeErrorCode', 'writeStatus',
  ])
  assert.equal(initial.loadStatus, LOAD_STATUS.IDLE)
  assert.equal(initial.writeStatus, WRITE_STATUS.IDLE)
  const before = {
    ...initial,
    loaded: true,
    focusId: 'a',
    selectedId: 'b',
    notice: 'hi',
    pending: { sessionId: 's', messageId: 'm', turn: '2', quote: 'q' },
    staged: [
      { id: 's1', term: '索引', source: {} },
      { id: 's2', term: '新词', source: {} },
    ],
  }
  const snapshot = clone(before)
  const started = workspaceReducer(before, { type: ACTIONS.LOAD_START })
  assert.equal(started.loadStatus, LOAD_STATUS.LOADING)
  assert.equal(started.loading, true)
  const ready = workspaceReducer(started, { type: ACTIONS.LOAD_SUCCESS, doc: doc([term('a', '索引')], 3, 't3'), file: 'f.json' })
  assert.equal(ready.loadStatus, LOAD_STATUS.READY)
  assert.equal(ready.loaded, true)
  assert.equal(ready.loading, false)
  assert.equal(ready.rev, 3)
  assert.equal(ready.updatedAt, 't3')
  assert.equal(ready.file, 'f.json')
  assert.equal(ready.terms.length, 1)
  assert.equal(ready.focusId, 'a')
  assert.equal(ready.selectedId, null)
  assert.deepEqual(ready.staged.map((item) => item.id), ['s2'])
  assert.deepEqual(ready.pending, before.pending)
  assert.deepEqual(before, snapshot)

  const failed = workspaceReducer(started, { type: ACTIONS.LOAD_FAILURE, error: 'ECONNRESET' })
  assert.equal(failed.loadStatus, LOAD_STATUS.ERROR)
  assert.equal(failed.loading, false)
  assert.equal(failed.loadError, 'ECONNRESET')
  assert.equal(failed.error, 'ECONNRESET')
})

test('state/reducer：并发写入按计数归零才结束 saving，失败保留错误分类', () => {
  let s = initialWorkspaceState(CWD)
  s = workspaceReducer(s, { type: ACTIONS.NOTICE_SET, text: '旧提示' })
  s = workspaceReducer(s, { type: ACTIONS.WRITE_BEGIN })
  assert.deepEqual([s.busy, s.busyCount, s.writeStatus, s.notice], [true, 1, 'saving', ''])
  s = workspaceReducer(s, { type: ACTIONS.WRITE_BEGIN })
  assert.deepEqual([s.busyCount, s.writeStatus], [2, 'saving'])
  s = workspaceReducer(s, { type: ACTIONS.WRITE_SUCCESS, doc: doc([term('a', 'A')], 1, 't1'), file: 'f' })
  assert.deepEqual([s.busy, s.busyCount, s.writeStatus, s.rev, s.loadStatus], [true, 1, 'saving', 1, 'ready'])
  s = workspaceReducer(s, { type: ACTIONS.WRITE_SUCCESS, doc: doc([term('a', 'A'), term('b', 'B')], 2, 't2'), file: 'f' })
  assert.deepEqual([s.busy, s.busyCount, s.writeStatus, s.rev, s.writeError, s.writeErrorCode], [false, 0, 'succeeded', 2, '', ''])

  let failing = workspaceReducer(initialWorkspaceState(CWD), { type: ACTIONS.WRITE_BEGIN })
  failing = workspaceReducer(failing, { type: ACTIONS.WRITE_FAILURE, error: '保存失败：超时', code: 'TERMS_NETWORK' })
  assert.deepEqual([failing.busy, failing.busyCount, failing.writeStatus, failing.writeError, failing.writeErrorCode], [false, 0, 'error', '保存失败：超时', 'TERMS_NETWORK'])
  const recovering = workspaceReducer(failing, { type: ACTIONS.WRITE_BEGIN })
  assert.deepEqual([recovering.writeError, recovering.writeErrorCode, recovering.error, recovering.writeStatus], ['', '', '', 'saving'])
})

test('state/reducer：冲突应用最新文档剪掉旧选择/已存在暂存，缺文档则保留旧树', () => {
  let s = { ...initialWorkspaceState(CWD), loaded: true, rev: 2, terms: [term('old', '旧')], focusId: 'old', selectedId: 'old', staged: [{ id: 'st', term: '外部新词' }] }
  s = workspaceReducer(s, { type: ACTIONS.WRITE_BEGIN })
  const noDoc = workspaceReducer(s, { type: ACTIONS.WRITE_CONFLICT, doc: null })
  assert.equal(noDoc.writeStatus, 'conflict')
  assert.equal(noDoc.writeErrorCode, 'TERMS_CONFLICT')
  assert.equal(noDoc.terms, s.terms)
  assert.equal(noDoc.busy, false)
  const withDoc = workspaceReducer(s, { type: ACTIONS.WRITE_CONFLICT, doc: doc([term('x', '外部新词')], 5, 't5'), file: 'f' })
  assert.equal(withDoc.rev, 5)
  assert.equal(withDoc.terms[0].id, 'x')
  assert.equal(withDoc.focusId, null)
  assert.equal(withDoc.selectedId, null)
  assert.deepEqual(withDoc.staged, [])
  assert.equal(withDoc.writeStatus, 'conflict')
})

test('state/reducer：焦点/选中/待收词/暂存的普通动作与未知动作', () => {
  const base = initialWorkspaceState(CWD)
  const focused = workspaceReducer(base, { type: ACTIONS.FOCUS_SET, id: 'a' })
  assert.equal(focused.focusId, 'a')
  assert.equal(workspaceReducer(focused, { type: ACTIONS.FOCUS_SET, id: '' }).focusId, null)
  const selected = workspaceReducer(focused, { type: ACTIONS.SELECT_SET, id: 'b' })
  assert.equal(selected.selectedId, 'b')
  const pending = workspaceReducer(selected, { type: ACTIONS.NOTICE_SET, text: '提示' })
  const requesting = workspaceReducer(pending, { type: ACTIONS.PENDING_SET, pending: { sessionId: 's', messageId: 'm', turn: '1', quote: '' } })
  assert.equal(requesting.notice, '')
  assert.equal(requesting.pending.messageId, 'm')
  const stagedInput = [{ id: 's1', term: '索引', source: {} }]
  const staged = workspaceReducer(requesting, { type: ACTIONS.STAGE_SET, staged: stagedInput, notice: '' })
  stagedInput.push({ id: 'mutated' })
  assert.equal(staged.staged.length, 1)
  assert.equal(workspaceReducer(staged, { type: ACTIONS.STAGE_SET, staged: [] }).notice, '')
  const cleared = workspaceReducer(staged, { type: ACTIONS.PENDING_CLEAR })
  assert.equal(cleared.pending, null)
  assert.deepEqual(cleared.staged, [])
  assert.equal(cleared.terms, base.terms)
  assert.equal(workspaceReducer(base, { type: 'nope' }), base)
})

test('store：同一 cwd 并发 load 共享在途 Promise，已加载命中缓存，force 才重读', async () => {
  const gate = deferred()
  let used = false
  const repo = fakeRepository(doc([term('a', 'A')], 4, 't4'), {
    load: async () => {
      if (!used) {
        used = true
        await gate.promise
      }
      return { ok: true, file: 'f', doc: doc([term('a', 'A')], 4, 't4') }
    },
  })
  const store = makeStore(repo)
  let events = 0
  const unsubscribe = store.subscribe(() => {
    events += 1
  })
  const p1 = store.load(CWD)
  const p2 = store.load(CWD, true)
  assert.equal(p1, p2)
  assert.equal(repo.calls.load, 1)
  assert.equal(store.get(CWD).loadStatus, 'loading')
  gate.resolve()
  assert.deepEqual(await Promise.all([p1, p2]), [true, true])
  assert.equal(store.get(CWD).loadStatus, 'ready')
  assert.equal(store.get(CWD).rev, 4)
  assert.equal(events >= 2, true)
  unsubscribe()
  const before = events
  assert.equal(await store.load(CWD), true)
  assert.equal(repo.calls.load, 1)
  const forced = store.load(CWD, true)
  assert.equal(repo.calls.load, 2)
  assert.equal(await forced, true)
  assert.equal(store.get(CWD).loaded, true)
  assert.equal(store.setFocus(CWD, 'zzz'), undefined)
})

test('store：加载失败进入 error 且不抛异常，后续可重试成功', async () => {
  let attempt = 0
  const repo = fakeRepository(doc(), {
    load: async () => {
      attempt += 1
      if (attempt === 1) return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: 'offline' }
      return { ok: true, file: 'f', doc: doc([term('a', 'A')], 1, 't1') }
    },
  })
  const store = makeStore(repo)
  const p = store.load(CWD)
  const again = store.load(CWD)
  assert.equal(p, again)
  assert.equal(await p, false)
  assert.deepEqual([store.get(CWD).loadStatus, store.get(CWD).loading, store.get(CWD).loaded, store.get(CWD).loadError, store.get(CWD).error], ['error', false, false, 'offline', 'offline'])
  assert.equal(await store.load(CWD), true)
  assert.equal(store.get(CWD).loadStatus, 'ready')
  assert.equal(store.get(CWD).error, '')
})

test('store：写入按 cwd 串行，第二次提交读取第一次成功后的最新 rev 与术语', async () => {
  const firstSave = deferred()
  const repo = fakeRepository(doc([], 0), {
    save: async (payload, nth) => {
      if (nth === 1) await firstSave.promise
      if (payload.doc.rev !== nth - 1) return { ok: false, kind: 'conflict', code: 'TERMS_CONFLICT', message: 'rev mismatch', doc: repo.current }
      repo.current = { version: 1, rev: payload.doc.rev + 1, updatedAt: 'saved-' + nth, terms: clone(payload.doc.terms) }
      return { ok: true, file: 'f', doc: clone(repo.current) }
    },
  })
  const store = makeStore(repo)
  await store.load(CWD)
  const p1 = store.commit(CWD, (draft) => draft.concat([term('a', 'A')]), t)
  const p2 = store.commit(CWD, (draft) => draft.concat([term('b', 'B')]), t)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(repo.calls.save, 1)
  assert.equal(store.get(CWD).busyCount, 1)
  firstSave.resolve()
  assert.deepEqual(await Promise.all([p1, p2]), [true, true])
  assert.equal(repo.calls.save, 2)
  assert.deepEqual(repo.calls.payloads.map((p) => p.doc.rev), [0, 1])
  assert.deepEqual(repo.calls.payloads[1].doc.terms.map((x) => x.id), ['a', 'b'])
  const state = store.get(CWD)
  assert.deepEqual([state.rev, state.busy, state.busyCount, state.writeStatus], [2, false, 0, 'succeeded'])
  assert.deepEqual(state.terms.map((x) => x.id), ['a', 'b'])
})

test('store：冲突刷新到服务器最新文档并提示失败，后续写入用新 rev 恢复', async () => {
  const repo = fakeRepository(doc([term('mine', '我的')], 1, 't1'))
  const store = makeStore(repo)
  await store.load(CWD)
  store.setFocus(CWD, 'mine')
  store.select(CWD, 'mine')
  repo.current = doc([term('theirs', '别人的')], 2, 't2')
  const ok = await store.commit(CWD, (draft) => draft.concat([term('staged', '新词')]), t)
  assert.equal(ok, false)
  let state = store.get(CWD)
  assert.deepEqual([state.rev, state.writeStatus, state.writeErrorCode, state.error, state.notice, state.busy], [2, 'conflict', 'TERMS_CONFLICT', '', 'error.conflict', false])
  assert.deepEqual(state.terms.map((x) => x.id), ['theirs'])
  assert.equal(state.focusId, null)
  assert.equal(state.selectedId, null)
  assert.equal(await store.commit(CWD, (draft) => draft.concat([term('next', '重试')]), t), true)
  state = store.get(CWD)
  assert.equal(state.rev, 3)
  assert.equal(state.writeStatus, 'succeeded')
  assert.equal(state.notice, '')
  assert.deepEqual(repo.calls.payloads[1].doc.rev, 2)
})

test('store：写入失败保留旧树并显示格式化错误，可再次提交恢复', async () => {
  let failOnce = true
  const repo = fakeRepository(doc([term('a', 'A')], 1, 't1'), {
    save: async (payload) => {
      if (failOnce) {
        failOnce = false
        return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: 'fetch failed' }
      }
      repo.current = { version: 1, rev: payload.doc.rev + 1, updatedAt: 't2', terms: clone(payload.doc.terms) }
      return { ok: true, file: 'f', doc: clone(repo.current) }
    },
  })
  const store = makeStore(repo)
  await store.load(CWD)
  const tSave = (key) => (key === 'error.save' ? '保存失败：{detail}' : key)
  const ok = await store.commit(CWD, (draft) => draft.concat([term('b', 'B')]), tSave)
  assert.equal(ok, false)
  let state = store.get(CWD)
  assert.deepEqual([state.rev, state.busy, state.busyCount, state.writeStatus, state.writeErrorCode], [1, false, 0, 'error', 'TERMS_NETWORK'])
  assert.deepEqual(state.terms.map((x) => x.id), ['a'])
  assert.equal(state.writeError, '保存失败：fetch failed')
  assert.equal(state.error, state.writeError)
  assert.equal(await store.commit(CWD, (draft) => draft.concat([term('b', 'B')]), tSave), true)
  state = store.get(CWD)
  assert.deepEqual([state.rev, state.writeStatus, state.writeError, state.error], [2, 'succeeded', '', ''])
})

test('store：saveNote 只走显式保存，草稿有空/非空、学习中、已掌握与保存并掌握路径正确', async () => {
  const repo = fakeRepository(doc([term('a', 'A'), term('b', 'B', { status: 'learning', note: '已有' })], 5, 't5'))
  const store = makeStore(repo)
  await store.load(CWD)
  const savedEmpty = await store.saveNote(CWD, 'a', '   ', { t })
  assert.deepEqual(savedEmpty, { ok: true, found: true, status: 'draft', promoted: false })
  assert.equal(repo.calls.save, 1)
  assert.equal(store.get(CWD).terms[0].status, 'draft')
  const savedText = await store.saveNote(CWD, 'a', '这是理解', { t })
  assert.deepEqual(savedText, { ok: true, found: true, status: 'learning', promoted: true })
  assert.equal(store.get(CWD).terms[0].note, '这是理解')
  const savedLearning = await store.saveNote(CWD, 'b', '继续写', { t })
  assert.deepEqual(savedLearning, { ok: true, found: true, status: 'learning', promoted: false })
  const known = await store.saveNote(CWD, 'a', '已经懂了', { t, mode: 'known' })
  assert.deepEqual(known, { ok: true, found: true, status: 'known', promoted: false })
  const stays = await store.saveNote(CWD, 'a', '懂了再补充', { t })
  assert.deepEqual(stays, { ok: true, found: true, status: 'known', promoted: false })
  const missing = await store.saveNote(CWD, 'missing', 'x', { t })
  assert.deepEqual(missing, { ok: true, found: false, status: '', promoted: false })
  assert.equal(repo.calls.save, 6)
  assert.equal(store.get(CWD).rev, 11)
})

test('store：setStatus 显式切换三态，非法状态在触网前被拒绝', async () => {
  const repo = fakeRepository(doc([term('a', 'A')], 1, 't1'))
  const store = makeStore(repo)
  await store.load(CWD)
  const invalid = await store.setStatus(CWD, 'a', 'mastered', t)
  assert.deepEqual(invalid, { ok: false, found: false, status: null })
  assert.equal(repo.calls.save, 0)
  const learning = await store.setStatus(CWD, 'a', 'learning', t)
  assert.deepEqual(learning, { ok: true, found: true, status: 'learning' })
  const draft = await store.setStatus(CWD, 'a', 'draft', t)
  assert.deepEqual(draft, { ok: true, found: true, status: 'draft' })
  const known = await store.setStatus(CWD, 'a', 'known', t)
  assert.deepEqual(known, { ok: true, found: true, status: 'known' })
  const missing = await store.setStatus(CWD, 'missing', 'known', t)
  assert.deepEqual(missing, { ok: true, found: false, status: null })
  assert.equal(repo.calls.save, 4)
  assert.equal(store.get(CWD).terms[0].status, 'known')
})

test('store：addCollected 一次提交暂存+手动输入，成功后清空待收词并聚焦首个新术语', async () => {
  const repo = fakeRepository(doc([term('db', '数据库'), term('idx', '索引', { parentId: 'db' })], 1, 't1'))
  const store = makeStore(repo, ['stg_1', 'id_1', 'id_2', 'id_3'])
  await store.load(CWD)
  store.setFocus(CWD, 'db')
  store.requestCollect(CWD, { sessionId: 's1', messageId: 'm1', turn: '7', quote: '' })
  assert.equal(store.stage(CWD, '隔离级别', { sessionId: 's1', messageId: 'm1', turn: '7', quote: '隔离级别' }, t), 'ok')
  assert.equal(store.get(CWD).staged.length, 1)
  assert.equal(repo.calls.save, 0)
  assert.equal(store.get(CWD).notice, 'selection.staged')
  const ok = await store.addCollected(CWD, 'db', '回表, MVCC', t)
  assert.equal(ok, true)
  assert.equal(repo.calls.save, 1)
  const payload = repo.calls.payloads[0]
  assert.equal(payload.cwd, CWD)
  assert.equal(payload.doc.rev, 1)
  assert.deepEqual(payload.doc.terms.map((x) => [x.id, x.parentId]), [['db', null], ['idx', 'db'], ['stg_1', 'db'], ['id_1', 'db'], ['id_2', 'db']])
  assert.deepEqual(payload.doc.terms[2].sources, [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '隔离级别' }])
  assert.deepEqual(payload.doc.terms[3].sources, [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '' }])
  assert.equal(payload.doc.terms[3].note, '')
  assert.equal(payload.doc.terms[3].status, 'draft')
  const state = store.get(CWD)
  assert.equal(state.rev, 2)
  assert.equal(state.pending, null)
  assert.deepEqual(state.staged, [])
  assert.equal(state.focusId, 'stg_1')
  assert.equal(state.selectedId, 'stg_1')
  assert.equal(state.notice, 'collect.added')
  assert.deepEqual([state.busy, state.busyCount, state.writeStatus], [false, 0, 'succeeded'])
})

test('store：addCollected 无输入不触网；冲突或失败时保留待收词草稿可重试', async () => {
  const repo = fakeRepository(doc([term('db', '数据库')], 1, 't1'))
  const store = makeStore(repo, ['stg_1', 'stg_2'])
  assert.equal(await store.addCollected(CWD, 'db', '   ', t), false)
  assert.equal(repo.calls.load, 0)
  await store.load(CWD)
  // 另一个窗口先写入了 rev2，导致本窗口暂存时看到的 rev1 过期。
  repo.current = doc([term('db', '数据库'), term('other', '外部新增')], 2, 't2')
  store.requestCollect(CWD, { sessionId: 's1', messageId: 'm1', turn: '7', quote: '' })
  assert.equal(store.stage(CWD, '锁', { sessionId: 's1', messageId: 'm1', turn: '7', quote: '锁' }, t), 'ok')
  assert.equal(await store.addCollected(CWD, 'db', '', t), false)
  let state = store.get(CWD)
  assert.deepEqual([state.rev, state.writeStatus, state.notice, state.pending.messageId, state.focusId], [2, 'conflict', 'error.conflict', 'm1', null])
  assert.deepEqual(state.staged.map((item) => item.term), ['锁'])
  assert.equal(state.staged[0].id, 'stg_1')
  assert.equal(repo.calls.save, 1)
  // 用户重试：用刷新后的 rev2 与新树再提交一次，锁正常挂到 db 下。
  assert.equal(await store.addCollected(CWD, 'db', '', t), true)
  state = store.get(CWD)
  assert.equal(state.rev, 3)
  assert.ok(state.terms.some((item) => item.id === 'stg_1' && item.parentId === 'db' && item.term === '锁'))
  assert.deepEqual(state.staged, [])
  assert.equal(state.pending, null)
})

test('store：按 cwd 隔离状态，订阅可取消且监听器异常不破坏其他订阅者', async () => {
  const repo = fakeRepository(doc([term('a', 'A')], 1, 't1'))
  const errors = []
  const store = createTermsStore({ repository: repo, now: () => STAMP, makeId: () => 'x', onListenerError: (e) => errors.push(e.message) })
  let good = 0
  store.subscribe(() => {
    throw new Error('bad listener')
  })
  const off = store.subscribe(() => {
    good += 1
  })
  assert.equal(await store.load('D:\\one'), true)
  assert.equal(await store.load('D:\\two'), true)
  assert.equal(store.get('D:\\one').cwd, 'D:\\one')
  assert.equal(store.get('D:\\one').terms[0].id, 'a')
  assert.notEqual(store.get('D:\\one'), store.get('D:\\two'))
  store.setFocus('D:\\one', 'a')
  assert.equal(store.get('D:\\two').focusId, null)
  assert.ok(good > 0)
  assert.ok(errors.length > 0)
  off()
  const frozen = good
  store.setFocus('D:\\one', 'a')
  assert.equal(store.getVersion() > 0, true)
  assert.equal(good, frozen)
  assert.deepEqual(store.get('D:\\one').staged, [])
  assert.equal(store.unstage('D:\\one', 'nope'), 0)
  const version = store.getVersion()
  store.setFocus('D:\\one', 'a')
  assert.ok(store.getVersion() > version)
})

test('store：未加载时 commit 会先读取，load 失败则不进入写入状态', async () => {
  const repo = fakeRepository(doc(), { load: async () => ({ ok: false, kind: 'network', code: 'TERMS_NETWORK', message: 'offline' }) })
  const store = makeStore(repo)
  assert.equal(await store.commit(CWD, (draft) => draft, t), false)
  assert.equal(repo.calls.load, 1)
  assert.equal(repo.calls.save, 0)
  const state = store.get(CWD)
  assert.equal(state.loadStatus, 'error')
  assert.equal(state.writeStatus, 'idle')
  assert.equal(state.busy, false)
})
