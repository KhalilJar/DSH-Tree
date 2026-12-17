'use strict'

/* ─────────── 诊断信标（排查客户端加载/渲染问题用，可随时删） ─────────── */
const BEACON = '/api/dsh-terms/beacon'
const BUILD = 'v9-atelier'
if (typeof window !== 'undefined') beacon('module.load')
function beacon(label, data) {
  try {
    fetch(BEACON, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
      body: JSON.stringify({ build: BUILD, label, at: new Date().toISOString(), data: data || null }),
    }).catch(() => {})
  } catch {
    /* 信标失败不影响功能 */
  }
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('error', (event) => {
    const message = String((event && event.message) || '')
    if (message.includes('ResizeObserver loop')) return
    const error = event && event.error
    beacon('window.error', {
      message,
      source: String((event && event.filename) || ''),
      line: (event && event.lineno) || 0,
      stack: String((error && error.stack) || (error && error.message) || '').slice(0, 1500),
    })
  })
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason
      beacon('window.rejection', {
        message: String((reason && (reason.stack || reason.message)) || reason || '').slice(0, 4000),
      })
    })
  }

module.exports = { BUILD, beacon }
