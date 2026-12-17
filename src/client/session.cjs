'use strict'

const { store } = require('./runtime/terms.cjs')
const host = require('./host/index.cjs')

/* 宿主能力兼容 facade：导出保持不变，具体协议集中在 host/ 适配层。 */

const { pickStore, EMPTY_SNAPSHOT } = host.workspace

/** 只有真正调用 Hook 时才加载 React；纯函数 facade 可在 Node 契约测试里直接 require。 */
function runtime() {
  return require('./runtime.cjs')
}

/** 同步解析当前会话的工作区根目录；失败返回 null，结果不抛错。 */
function resolveWorkspaceRoot(scope, sessionId) {
  const result = host.workspace.resolveRoot(scope, sessionId)
  return result.ok ? result.root : null
}

function useWorkspaceRoot(scope, sessionId) {
  const { useMemo, useSyncExternalStore } = runtime()
  const stores = useMemo(() => host.workspace.selectStores(scope), [scope])
  const wsSubscribe = useMemo(
    () => (stores.workspaces ? (listener) => host.workspace.subscribeStore(stores.workspaces, listener) : () => () => {}),
    [stores],
  )
  const wsSnapshot = useMemo(
    () => (stores.workspaces ? () => host.workspace.readSnapshot(stores.workspaces) : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const sessSubscribe = useMemo(
    () => (stores.sessions ? (listener) => host.workspace.subscribeStore(stores.sessions, listener) : () => () => {}),
    [stores],
  )
  const sessSnapshot = useMemo(
    () => (stores.sessions ? () => host.workspace.readSnapshot(stores.sessions) : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const wsState = useSyncExternalStore(wsSubscribe, wsSnapshot)
  const sessState = useSyncExternalStore(sessSubscribe, sessSnapshot)
  return useMemo(() => host.workspace.rootFromStates(wsState, sessState, sessionId).root, [wsState, sessState, sessionId])
}

function useTermsDoc(cwd) {
  const { useSyncExternalStore } = runtime()
  useSyncExternalStore(store.subscribe, store.getVersion)
  return cwd ? store.ensure(cwd) : null
}

/** 订阅会话目录，拿到每个会话面向用户的标题（用于展示「来源会话」）。 */
function useSessionsById(scope) {
  const { useMemo, useSyncExternalStore } = runtime()
  const sessionsStore = useMemo(() => host.workspace.selectStores(scope).sessions, [scope])
  const subscribe = useMemo(
    () => (sessionsStore ? (listener) => host.workspace.subscribeStore(sessionsStore, listener) : () => () => {}),
    [sessionsStore],
  )
  const getSnapshot = useMemo(
    () => (sessionsStore ? () => host.workspace.readSnapshot(sessionsStore) : () => EMPTY_SNAPSHOT),
    [sessionsStore],
  )
  const state = useSyncExternalStore(subscribe, getSnapshot)
  return host.session.byIdFrom(state) || EMPTY_SNAPSHOT.byId
}

function sessionLabel(sessionsByIdOrTranslate, idOrSessionsById, maybeId) {
  // 同样容忍面板先传翻译函数；标题只依赖会话目录，与语言无关。
  if (typeof sessionsByIdOrTranslate === 'function') return host.session.labelFrom(idOrSessionsById, maybeId)
  return host.session.labelFrom(sessionsByIdOrTranslate, idOrSessionsById)
}

/**
 * 跳转到某个会话；失败返回 {ok:false,error} 供界面提示，不影响术语树。
 * 兼容旧签名 (scope, sessionId) 与新面板的 (t, scope, sessionId)：首参为翻译函数时忽略它。
 */
function jumpToSession(scopeOrTranslate, scopeOrSessionId, maybeSessionId) {
  const translatedCall = typeof scopeOrTranslate === 'function'
  const scope = translatedCall ? scopeOrSessionId : scopeOrTranslate
  const sessionId = translatedCall ? maybeSessionId : scopeOrSessionId
  return host.session.jump(scope, sessionId)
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
