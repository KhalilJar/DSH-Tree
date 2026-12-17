'use strict'

/**
 * HTTP 传输层（WS1）：整个客户端唯一直接调用 fetch 的模块。
 * 职责只有「发请求 + 读 JSON」；不解释业务错误，不读写 store，不依赖 React。
 */

const { API_TREE } = require('../constants.cjs')

/**
 * @param {{baseUrl?: string, fetchImpl?: typeof fetch}} [options]
 */
function createHttpTransport(options) {
  const opts = options || {}
  const baseUrl = opts.baseUrl || API_TREE
  const doFetch = opts.fetchImpl || ((url, init) => fetch(url, init))

  async function readJson(response) {
    let json = null
    try {
      json = await response.json()
    } catch (ignored) {
      json = null
    }
    return { status: response.status, ok: Boolean(response.ok), json }
  }

  return {
    async getTree(cwd, signal) {
      const init = { method: 'GET', headers: { 'x-dsh-terms': '1' } }
      if (signal) init.signal = signal
      const response = await doFetch(`${baseUrl}?cwd=${encodeURIComponent(cwd)}`, init)
      return readJson(response)
    },

    async postTree(payload, signal) {
      const init = {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
        body: JSON.stringify(payload),
      }
      if (signal) init.signal = signal
      const response = await doFetch(baseUrl, init)
      return readJson(response)
    },
  }
}

module.exports = { createHttpTransport }
