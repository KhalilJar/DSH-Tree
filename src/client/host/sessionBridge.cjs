'use strict'

/** 会话桥：会话标题格式化与 uiWorkspace.openSession 跳转（含异步拒绝收敛）。 */
const { errorText, safeGet, isThenable, probeResult, failure, settleSync } = require('./probe.cjs')
const workspaceBridge = require('./workspaceBridge.cjs')

const TITLE = 'session.title'
const JUMP = 'session.jump'

function readTitle(row) {
  try {
    if (!row || typeof row !== 'object') return ''
    const displayTitle = safeGet(row, 'displayTitle')
    const title = safeGet(row, 'title')
    const candidate = displayTitle.ok ? displayTitle.value : undefined
    const fallback = title.ok ? title.value : undefined
    const raw = candidate || fallback
    return typeof raw === 'string' ? raw.trim() : ''
  } catch {
    return ''
  }
}

function byIdFrom(state) {
  try {
    if (!state || typeof state !== 'object') return null
    const byId = safeGet(state, 'byId')
    return byId.ok && byId.value && typeof byId.value === 'object' ? byId.value : null
  } catch {
    return null
  }
}

/** 浅格式化：优先显示标题，无标题时截短会话 ID；不承担业务状态。 */
function labelFrom(sessionsById, id) {
  const sid = String(id === null || id === undefined ? '' : id)
  if (!sid) return ''
  let row = null
  try {
    if (sessionsById && typeof sessionsById === 'object') {
      const got = safeGet(sessionsById, sid)
      row = got.ok ? got.value : null
    }
  } catch {
    row = null
  }
  const title = readTitle(row)
  if (title) return title
  return sid.length > 16 ? sid.slice(0, 15) + '…' : sid
}

function probeTitle(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return probeResult(false, 'missing-scope', '', { capability: TITLE })
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return probeResult(false, 'threw', errorText(get.error), { capability: TITLE })
  if (typeof get.value !== 'function') return probeResult(false, 'missing-get', '', { capability: TITLE })
  const service = settleSync(() => get.value.call(scope, 'sessions'))
  const store = service.ok ? workspaceBridge.pickStore(service.value) : null
  const available = Boolean(store)
  return probeResult(available, available ? '' : 'unavailable', '', { capability: TITLE })
}

function locateUiWorkspace(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return { available: false, reason: 'missing-scope', message: '' }
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return { available: false, reason: 'threw', message: errorText(get.error) }
  if (typeof get.value !== 'function') return { available: false, reason: 'missing-get', message: '' }
  const got = settleSync(() => get.value.call(scope, 'uiWorkspace'))
  if (!got.ok) return { available: false, reason: 'threw', message: errorText(got.error) }
  const ui = got.value
  if (!ui) return { available: false, reason: 'unavailable', message: '' }
  const open = safeGet(ui, 'openSession')
  if (!open.ok) return { available: false, reason: 'threw', message: errorText(open.error) }
  if (typeof open.value !== 'function') return { available: false, reason: 'missing-method', message: '' }
  return { available: true, service: ui, openSession: open.value }
}

function probeJump(scope) {
  const located = locateUiWorkspace(scope)
  return probeResult(located.available, located.reason, located.message, { capability: JUMP })
}

function probe(scope) {
  const title = probeTitle(scope)
  const jump = probeJump(scope)
  const available = title.available || jump.available
  return {
    capability: 'session',
    available,
    state: available ? 'available' : 'missing',
    reason: available ? '' : 'unavailable',
    detail: '',
    title,
    jump,
  }
}

function jump(scope, sessionId) {
  const id = String(sessionId === null || sessionId === undefined ? '' : sessionId)
  if (!id) return { ok: false, reason: 'no-session', error: 'NO_SESSION', message: 'NO_SESSION' }
  const located = locateUiWorkspace(scope)
  if (!located.available) {
    // 缺服务保持旧 facade 文案；读取/getter 抛错时保留真实错误文本。
    const detail = located.reason === 'threw' && located.message ? located.message : 'uiWorkspace unavailable'
    return failure(located.reason, detail, { error: detail })
  }
  const result = settleSync(() => located.openSession.call(located.service, id))
  if (!result.ok) {
    const message = errorText(result.error)
    return { ok: false, reason: 'threw', error: message, message }
  }
  const value = result.value
  // 异步结果：同步先返回 ok，同时给出永不 reject 的 completion 供调用方/测试等待。
  if (isThenable(value)) {
    const completion = Promise.resolve(value).then(
      () => ({ ok: true, pending: false, async: true }),
      (error) => {
        const message = errorText(error)
        return { ok: false, pending: false, async: true, reason: 'rejected', error: message, message }
      },
    )
    return { ok: true, pending: true, async: true, completion }
  }
  return { ok: true }
}

module.exports = {
  TITLE,
  JUMP,
  readTitle,
  byIdFrom,
  labelFrom,
  sessionLabel: labelFrom,
  probeTitle,
  probeJump,
  probe,
  jump,
}
