'use strict'

/** 扩展点注册桥：安全探测宿主上下文、逐项隔离注册并统一释放；不承载具体扩展业务。 */
const { errorText, safeGet, probeResult, missing } = require('./probe.cjs')

function ensure(target, method, label) {
  if (target === null || target === undefined) throw missing(label + '.' + method)
  const got = safeGet(target, method)
  if (!got.ok || typeof got.value !== 'function') throw missing(label + '.' + method)
  return true
}

function probeMethod(ctx, path, capability) {
  if (path.length === 0) return probeResult(false, 'invalid-path', '', { capability })
  let cursor = ctx
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index]
    if (cursor === null || cursor === undefined) return probeResult(false, 'missing-service', path.join('.'), { capability })
    const got = safeGet(cursor, key)
    if (!got.ok) return probeResult(false, 'threw', errorText(got.error), { capability })
    cursor = got.value
  }
  if (cursor === null || cursor === undefined) return probeResult(false, 'missing-service', path.join('.'), { capability })
  const leaf = safeGet(cursor, path[path.length - 1])
  if (!leaf.ok) return probeResult(false, 'threw', errorText(leaf.error), { capability })
  if (typeof leaf.value !== 'function') return probeResult(false, 'missing-method', path.join('.'), { capability })
  return probeResult(true, '', '', { capability })
}

function probe(ctx) {
  return {
    localeRegister: probeMethod(ctx, ['locale', 'register'], 'extensions.locale.register'),
    sidebarRightTabsRegister: probeMethod(ctx, ['sidebarRightTabs', 'register'], 'extensions.sidebarRightTabs.register'),
    slotsInject: probeMethod(ctx, ['slots', 'inject'], 'extensions.slots.inject'),
    slotsRegister: probeMethod(ctx, ['slots', 'register'], 'extensions.slots.register'),
    effect: probeMethod(ctx, ['effect'], 'extensions.effect'),
  }
}

function createRegistry() {
  const disposers = []
  const outcomes = []
  let disposed = false

  function add(disposer) {
    if (typeof disposer !== 'function') return
    if (disposed) {
      try {
        disposer()
      } catch {
        /* 已释放后到达的异步 disposer 立即执行，失败忽略 */
      }
      return
    }
    disposers.push(disposer)
  }

  function run(name, invoke) {
    if (disposed) {
      const entry = { name, ok: false, pending: false, reason: 'disposed', message: 'registry disposed', disposer: false }
      outcomes.push(entry)
      return entry
    }
    let value
    try {
      value = invoke()
    } catch (error) {
      const unavailable = Boolean(error && error.code === 'HOST_CAPABILITY_MISSING')
      const message = errorText(error).slice(0, 2000)
      const entry = { name, ok: false, pending: false, reason: unavailable ? 'unavailable' : 'threw', message, disposer: false }
      outcomes.push(entry)
      return entry
    }
    const then = safeGet(value, 'then')
    if (then.ok && typeof then.value === 'function') {
      const entry = { name, ok: true, pending: true, reason: '', message: '', disposer: false }
      outcomes.push(entry)
      entry.completion = Promise.resolve(value).then(
        (resolved) => {
          const disposer = typeof resolved === 'function' ? resolved : null
          add(disposer)
          entry.pending = false
          entry.disposer = Boolean(disposer)
          return { ok: true, pending: false }
        },
        (error) => {
          const message = errorText(error).slice(0, 2000)
          entry.ok = false
          entry.pending = false
          entry.reason = 'rejected'
          entry.message = message
          return { ok: false, pending: false, reason: 'rejected', message }
        },
      )
      return entry
    }
    const disposer = typeof value === 'function' ? value : null
    add(disposer)
    const entry = { name, ok: true, pending: false, reason: '', message: '', disposer: Boolean(disposer) }
    outcomes.push(entry)
    return entry
  }

  function dispose() {
    if (disposed) return { ok: true, alreadyDisposed: true, errors: [] }
    disposed = true
    const errors = []
    for (const disposer of disposers.splice(0).reverse()) {
      try {
        disposer()
      } catch (error) {
        errors.push({ message: errorText(error).slice(0, 2000) })
      }
    }
    return { ok: errors.length === 0, alreadyDisposed: false, errors }
  }

  function results() {
    return outcomes.map((entry) => Object.assign({}, entry))
  }

  return {
    run,
    dispose,
    results,
    get disposed() {
      return disposed
    },
  }
}

module.exports = { ensure, missing, probe, createRegistry }
