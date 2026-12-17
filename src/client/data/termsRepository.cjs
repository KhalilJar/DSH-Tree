'use strict'

/**
 * 术语仓储（WS1）：把 HTTP 响应翻译为稳定的领域结果，不抛业务异常、不污染界面状态。
 *
 * load(cwd) -> { ok:true, file, doc } | { ok:false, kind, code, message }
 * save(draft) -> { ok:true, file, doc }
 *              | { ok:false, kind:'conflict', code:'TERMS_CONFLICT', message, doc? }
 *              | { ok:false, kind:'http'|'network'|'protocol', code, message }
 *
 * kind 是给状态机/调用方的分类；code 保留 Host 的稳定错误码；message 只用于展示或测试断言。
 */

const { createHttpTransport } = require('./httpTransport.cjs')

function errorText(error) {
  if (!error) return 'unknown error'
  if (typeof error === 'string') return error
  if (typeof error.message === 'string' && error.message) return error.message
  return String(error)
}

function isDoc(value) {
  return Boolean(value && typeof value === 'object' && Array.isArray(value.terms))
}

function wireDoc(doc) {
  return {
    version: doc.version == null ? 1 : doc.version,
    rev: typeof doc.rev === 'number' ? doc.rev : Number(doc.rev) || 0,
    updatedAt: doc.updatedAt == null ? null : doc.updatedAt,
    terms: doc.terms.slice(),
  }
}

function interpret(response, mode) {
  const json = response && response.json
  const okStatus = Boolean(response && response.ok)
  if (okStatus && json && json.ok !== false && isDoc(json.doc)) {
    return { ok: true, file: typeof json.file === 'string' ? json.file : '', doc: wireDoc(json.doc) }
  }
  const info = json && json.error && typeof json.error === 'object' ? json.error : {}
  const code = typeof info.code === 'string' && info.code ? info.code : 'TERMS_HTTP'
  const status = response && response.status ? response.status : 0
  const message = errorText(info.message || `HTTP ${status}`)
  if (mode === 'save' && (code === 'TERMS_CONFLICT' || status === 409)) {
    return {
      ok: false,
      kind: 'conflict',
      code: 'TERMS_CONFLICT',
      message,
      ...(isDoc(json && json.doc) ? { doc: wireDoc(json.doc) } : {}),
    }
  }
  if (okStatus && !(json && isDoc(json.doc))) {
    return { ok: false, kind: 'protocol', code: 'TERMS_PROTOCOL', message: 'invalid terms response' }
  }
  return { ok: false, kind: 'http', code, message }
}

function createTermsRepository(options) {
  const opts = options || {}
  const transport = opts.transport || createHttpTransport()
  return {
    async load(cwd, signal) {
      try {
        const response = await transport.getTree(cwd, signal)
        return interpret(response, 'load')
      } catch (error) {
        return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: errorText(error) }
      }
    },

    async save(draft, signal) {
      try {
        const response = await transport.postTree(draft, signal)
        return interpret(response, 'save')
      } catch (error) {
        return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: errorText(error) }
      }
    },
  }
}

module.exports = { createTermsRepository, errorText }
