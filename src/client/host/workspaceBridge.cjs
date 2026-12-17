'use strict'

/**
 * 工作区根解析桥：只封装宿主 workspaces/sessions store 的读取协议。
 * 优先 workspaces.list 按 sessionIds 命中的 path/cwd；否则回退 sessions.byId[sessionId].cwd。
 */
const { errorText, safeGet, probeResult, failure, settleSync } = require('./probe.cjs')

const CAPABILITY = 'workspace.root'
const EMPTY_SNAPSHOT = Object.freeze({ items: [], byId: Object.freeze({}) })

function isStore(candidate) {
  if (!candidate || typeof candidate !== 'object') return false
  const getSnapshot = safeGet(candidate, 'getSnapshot')
  const subscribe = safeGet(candidate, 'subscribe')
  return Boolean(getSnapshot.ok && typeof getSnapshot.value === 'function' && subscribe.ok && typeof subscribe.value === 'function')
}

/** 兼容宿主 store 的不同包装：本身是 store，或 { list: store }。 */
function pickStore(candidate) {
  if (isStore(candidate)) return candidate
  const list = safeGet(candidate, 'list')
  if (list.ok && isStore(list.value)) return list.value
  return null
}

function getService(scope, name) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) return null
  const get = safeGet(scope, 'get')
  if (!get.ok || typeof get.value !== 'function') return null
  const result = settleSync(() => get.value.call(scope, name))
  return result.ok ? result.value : null
}

function selectStores(scope) {
  let workspaces = null
  let sessions = null
  try {
    workspaces = pickStore(getService(scope, 'workspaces'))
  } catch {
    workspaces = null
  }
  try {
    sessions = pickStore(getService(scope, 'sessions'))
  } catch {
    sessions = null
  }
  return { workspaces, sessions }
}

function usableRoot(value) {
  return typeof value === 'string' && value !== '' ? value : null
}

function rootFromWorkspaceState(state, sessionId) {
  try {
    if (!state || typeof state !== 'object') return null
    const items = safeGet(state, 'items')
    if (!items.ok || !Array.isArray(items.value)) return null
    // 保持旧语义：只认第一个包含该会话的工作区；它的 path/cwd 都不可用则回退 sessions。
    const hit = items.value.find((item) => {
      if (!item || typeof item !== 'object') return false
      const sessionIds = safeGet(item, 'sessionIds')
      return sessionIds.ok && Array.isArray(sessionIds.value) && sessionIds.value.includes(sessionId)
    })
    if (!hit) return null
    const path = safeGet(hit, 'path')
    const cwd = safeGet(hit, 'cwd')
    return usableRoot(path.ok ? path.value : undefined) || usableRoot(cwd.ok ? cwd.value : undefined)
  } catch {
    return null
  }
}

function rootFromSessionsState(state, sessionId) {
  try {
    if (!state || typeof state !== 'object') return null
    const byId = safeGet(state, 'byId')
    if (!byId.ok || !byId.value || typeof byId.value !== 'object') return null
    const row = safeGet(byId.value, sessionId)
    if (!row.ok || !row.value || typeof row.value !== 'object') return null
    const cwd = safeGet(row.value, 'cwd')
    return cwd.ok ? usableRoot(cwd.value) : null
  } catch {
    return null
  }
}

function rootFromStates(workspaceState, sessionsState, sessionId) {
  const fromWorkspaces = rootFromWorkspaceState(workspaceState, sessionId)
  if (fromWorkspaces) return { ok: true, root: fromWorkspaces, source: 'workspaces' }
  const fromSessions = rootFromSessionsState(sessionsState, sessionId)
  if (fromSessions) return { ok: true, root: fromSessions, source: 'sessions' }
  return { ok: false, root: null, source: null }
}

function resolveRoot(scope, sessionId) {
  const stores = selectStores(scope)
  let workspaceSnapshotError = null
  let sessionsSnapshotError = null
  let workspaceState
  let sessionsState

  if (stores.workspaces) {
    const result = settleSync(() => stores.workspaces.getSnapshot())
    if (result.ok) {
      workspaceState = result.value
      const root = rootFromWorkspaceState(workspaceState, sessionId)
      if (root) return { ok: true, root, source: 'workspaces', reason: '', message: '' }
    } else {
      workspaceSnapshotError = result.error
    }
  }
  if (stores.sessions) {
    const result = settleSync(() => stores.sessions.getSnapshot())
    if (result.ok) {
      sessionsState = result.value
      const root = rootFromSessionsState(sessionsState, sessionId)
      if (root) return { ok: true, root, source: 'sessions', reason: '', message: '' }
    } else {
      sessionsSnapshotError = result.error
    }
  }

  if (!stores.workspaces && !stores.sessions) {
    return failure('service-unavailable', 'workspaces/sessions store unavailable', { root: null, source: null })
  }
  const snapshotError = workspaceSnapshotError || sessionsSnapshotError
  if (snapshotError) {
    return failure('snapshot-threw', snapshotError, { root: null, source: null })
  }
  return failure('not-found', undefined, { root: null, source: null })
}

function probe(scope) {
  const extra = { capability: CAPABILITY }
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return probeResult(false, 'missing-scope', '', Object.assign(extra, { sources: [] }))
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return probeResult(false, 'threw', errorText(get.error), Object.assign(extra, { sources: [] }))
  if (typeof get.value !== 'function') return probeResult(false, 'missing-get', '', Object.assign(extra, { sources: [] }))

  const sources = []
  let getError = null
  for (const name of ['workspaces', 'sessions']) {
    const service = settleSync(() => get.value.call(scope, name))
    if (!service.ok && !getError) getError = service.error
    const store = service.ok ? pickStore(service.value) : null
    sources.push({ name, available: Boolean(store) })
  }
  const available = sources.some((source) => source.available)
  const reason = available ? '' : getError ? 'threw' : 'unavailable'
  return probeResult(available, reason, available ? '' : getError ? errorText(getError) : '', Object.assign(extra, { sources: sources.map((s) => s.name + ':' + (s.available ? 'ok' : 'missing')) }))
}

/** 包容宿主订阅失败：React 订阅回调不外抛，disposer 幂等。 */
function subscribeStore(store, listener) {
  if (!store || typeof listener !== 'function') return () => {}
  const subscribe = safeGet(store, 'subscribe')
  if (!subscribe.ok || typeof subscribe.value !== 'function') return () => {}
  const result = settleSync(() => subscribe.value.call(store, listener))
  if (!result.ok || typeof result.value !== 'function') return () => {}
  const dispose = result.value
  let released = false
  return () => {
    if (released) return
    released = true
    settleSync(() => dispose.call(store))
  }
}

function readSnapshot(store) {
  if (!store) return EMPTY_SNAPSHOT
  const getSnapshot = safeGet(store, 'getSnapshot')
  if (!getSnapshot.ok || typeof getSnapshot.value !== 'function') return EMPTY_SNAPSHOT
  const result = settleSync(() => getSnapshot.value.call(store))
  return result.ok ? result.value : EMPTY_SNAPSHOT
}

module.exports = {
  CAPABILITY,
  EMPTY_SNAPSHOT,
  getService,
  pickStore,
  selectStores,
  rootFromWorkspaceState,
  rootFromSessionsState,
  rootFromStates,
  resolveRoot,
  probe,
  subscribeStore,
  readSnapshot,
}
