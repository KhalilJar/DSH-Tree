'use strict'

const { API_TREE } = require('./constants.cjs')

/* ─────────── 与 Host 通信 ─────────── */

async function callApi(path, init) {
  const headers = Object.assign(
    { 'content-type': 'application/json', 'x-dsh-terms': '1' },
    init && init.headers,
  )
  const response = await fetch(API_TREE + path, Object.assign({}, init, { headers }))
  const json = await response.json().catch(() => null)
  if (!response.ok || !json || json.ok === false) {
    const info = json && json.error ? json.error : null
    const error = new Error(info && info.message ? info.message : `HTTP ${response.status}`)
    if (info && info.code) error.code = info.code
    if (json && json.doc) error.doc = json.doc
    throw error
  }
  return json
}

module.exports = { callApi }
