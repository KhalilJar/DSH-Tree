'use strict'

const { useMemo, useSyncExternalStore } = require('./runtime.cjs')
const { store } = require('./runtime/terms.cjs')
const { errText } = require('./utils.cjs')

/* 工作区 / 会话读取：解析当前会话的 cwd、会话标题，以及界面跳转。 */

function pickStore(candidate) {
  if (!candidate || typeof candidate !== 'object') return null
  if (typeof candidate.getSnapshot === 'function' && typeof candidate.subscribe === 'function') return candidate
  const inner = candidate.list
  if (inner && typeof inner.getSnapshot === 'function' && typeof inner.subscribe === 'function') return inner
  return null
}

/** 同步解析当前会话的工作区根目录（供点击回调使用；Hook 版本复用同一套回退）。 */
function resolveWorkspaceRoot(scope, sessionId) {
  try {
    const wsStore = pickStore(scope.get('workspaces'))
    if (wsStore) {
      const state = wsStore.getSnapshot()
      const items = state && Array.isArray(state.items) ? state.items : []
      const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
      const root = hit ? hit.path || hit.cwd : null
      if (typeof root === 'string' && root !== '') return root
    }
  } catch {}
  try {
    const sessStore = pickStore(scope.get('sessions'))
    if (sessStore) {
      const state = sessStore.getSnapshot()
      const session = state && state.byId ? state.byId[sessionId] : null
      if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
    }
  } catch {}
  return null
}

const EMPTY_SNAPSHOT = { items: [], byId: {} }

function useWorkspaceRoot(scope, sessionId) {
  const stores = useMemo(
    () => ({
      workspaces: (() => {
        try {
          return pickStore(scope.get('workspaces'))
        } catch {
          return null
        }
      })(),
      sessions: (() => {
        try {
          return pickStore(scope.get('sessions'))
        } catch {
          return null
        }
      })(),
    }),
    [scope],
  )
  const wsSubscribe = useMemo(
    () => (stores.workspaces ? (listener) => stores.workspaces.subscribe(listener) : () => () => {}),
    [stores],
  )
  const wsSnapshot = useMemo(
    () => (stores.workspaces ? () => stores.workspaces.getSnapshot() : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const sessSubscribe = useMemo(
    () => (stores.sessions ? (listener) => stores.sessions.subscribe(listener) : () => () => {}),
    [stores],
  )
  const sessSnapshot = useMemo(
    () => (stores.sessions ? () => stores.sessions.getSnapshot() : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const wsState = useSyncExternalStore(wsSubscribe, wsSnapshot)
  const sessState = useSyncExternalStore(sessSubscribe, sessSnapshot)
  return useMemo(() => {
    const items = Array.isArray(wsState.items) ? wsState.items : []
    const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
    const root = hit ? hit.path || hit.cwd : null
    if (typeof root === 'string' && root !== '') return root
    const session = sessState.byId ? sessState.byId[sessionId] : null
    if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
    return null
  }, [wsState, sessState, sessionId])
}

function useTermsDoc(cwd) {
  useSyncExternalStore(store.subscribe, store.getVersion)
  return cwd ? store.ensure(cwd) : null
}

/** 订阅会话目录，拿到每个会话面向用户的标题（用于展示「来源会话」）。 */
function useSessionsById(scope) {
  const sessionsStore = useMemo(() => {
    try {
      return pickStore(scope.get('sessions'))
    } catch {
      return null
    }
  }, [scope])
  const subscribe = useMemo(
    () => (sessionsStore ? (listener) => sessionsStore.subscribe(listener) : () => () => {}),
    [sessionsStore],
  )
  const getSnapshot = useMemo(
    () => (sessionsStore ? () => sessionsStore.getSnapshot() : () => EMPTY_SNAPSHOT),
    [sessionsStore],
  )
  const state = useSyncExternalStore(subscribe, getSnapshot)
  return state && state.byId ? state.byId : EMPTY_SNAPSHOT.byId
}

function sessionLabel(sessionsById, id) {
  const sid = String(id || '')
  if (!sid) return ''
  const row = sessionsById ? sessionsById[sid] : null
  const title = row ? row.displayTitle || row.title : ''
  if (typeof title === 'string' && title.trim() !== '') return title.trim()
  return sid.length > 16 ? sid.slice(0, 15) + '…' : sid
}

/**
 * 跳转到某个会话：调用界面工作区的 openSession。
 * 只依赖公开的界面服务，拿不到或跳转失败时返回错误供界面提示，不影响术语树本身。
 */
function jumpToSession(scope, sessionId) {
  const id = String(sessionId || '')
  if (!id) return { ok: false, error: 'NO_SESSION' }
  try {
    const ui = scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : null
    if (!ui || typeof ui.openSession !== 'function') return { ok: false, error: 'uiWorkspace unavailable' }
    ui.openSession(id)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errText(error) }
  }
}

module.exports = {
  pickStore,
  resolveWorkspaceRoot,
  useWorkspaceRoot,
  useTermsDoc,
  useSessionsById,
  sessionLabel,
  jumpToSession,
}
