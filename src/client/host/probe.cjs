'use strict'

/** 宿主桥共用的小工具：只做异常收敛、探测与结构化结果，不含业务规则。 */

function errorText(error) {
  if (error && typeof error === 'object' && 'message' in error) {
    try {
      return String(error.message)
    } catch {
      /* 连 message 的读取都异常时退回整体字符串化 */
    }
  }
  try {
    return String(error)
  } catch {
    return 'unknown error'
  }
}

/** 安全读属性：getter 抛错不向外冒。 */
function safeGet(target, key) {
  if (target === null || target === undefined) return { ok: true, value: undefined }
  try {
    return { ok: true, value: target[key] }
  } catch (error) {
    return { ok: false, error }
  }
}

function isThenable(value) {
  if (!value || (typeof value !== 'object' && typeof value !== 'function')) return false
  const then = safeGet(value, 'then')
  return then.ok && typeof then.value === 'function'
}

function probeResult(available, reason, detail, extra) {
  const ok = Boolean(available)
  return Object.assign(
    {
      available: ok,
      state: ok ? 'available' : 'missing',
      reason: ok ? '' : String(reason || 'unavailable'),
      detail: String(detail || ''),
    },
    extra && typeof extra === 'object' ? extra : {},
  )
}

function failure(reason, error, extra) {
  return Object.assign(
    {
      ok: false,
      reason: String(reason || 'failed'),
      message: error === undefined ? '' : errorText(error),
    },
    extra && typeof extra === 'object' ? extra : {},
  )
}

function missing(label) {
  let error
  try {
    error = new Error('missing host capability: ' + String(label || 'unknown'))
    error.code = 'HOST_CAPABILITY_MISSING'
  } catch {
    error = { code: 'HOST_CAPABILITY_MISSING', message: 'missing host capability' }
  }
  return error
}

function settleSync(run) {
  try {
    return { ok: true, value: run() }
  } catch (error) {
    return { ok: false, reason: 'threw', error }
  }
}

/** 同步结果转为 Promise，拒绝也收敛为结构化失败；返回的 Promise 永不 reject。 */
function settle(run) {
  let value
  try {
    value = run()
  } catch (error) {
    return Promise.resolve({ ok: false, reason: 'threw', error })
  }
  if (!isThenable(value)) return Promise.resolve({ ok: true, value })
  return Promise.resolve(value).then(
    (resolved) => ({ ok: true, value: resolved }),
    (error) => ({ ok: false, reason: 'rejected', error }),
  )
}

module.exports = {
  errorText,
  safeGet,
  isThenable,
  probeResult,
  failure,
  missing,
  settleSync,
  settle,
}
