'use strict'

/** 右栏桥：集中宿主私有 sidebarRight.openTab 调用并统一降级为结构化结果。 */
const { errorText, safeGet, probeResult, failure, settle } = require('./probe.cjs')

const CAPABILITY = 'sidebar.openTab'

function locate(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return { available: false, reason: 'missing-scope', message: '' }
  }
  const service = safeGet(scope, 'sidebarRight')
  if (!service.ok) return { available: false, reason: 'threw', message: errorText(service.error) }
  if (!service.value || typeof service.value !== 'object' && typeof service.value !== 'function') {
    return { available: false, reason: 'missing-service', message: '' }
  }
  const open = safeGet(service.value, 'openTab')
  if (!open.ok) return { available: false, reason: 'threw', message: errorText(open.error) }
  if (typeof open.value !== 'function') return { available: false, reason: 'missing-method', message: '' }
  return { available: true, service: service.value, openTab: open.value }
}

function probe(scope) {
  const located = locate(scope)
  return probeResult(located.available, located.reason, located.message, { capability: CAPABILITY })
}

/** 永不 reject：同步抛错、异步拒绝、缺方法都返回 {ok:false, reason, message}。 */
function openTab(scope, tabId) {
  const id = typeof tabId === 'string' ? tabId : ''
  if (!id) return Promise.resolve(failure('invalid-tab', 'tabId is required', { capability: CAPABILITY, tabId: id }))
  const located = locate(scope)
  if (!located.available) {
    return Promise.resolve(failure(located.reason, located.message || 'sidebarRight.openTab unavailable', { capability: CAPABILITY, tabId: id }))
  }
  return settle(() => located.openTab.call(located.service, id)).then((outcome) => {
    if (outcome.ok) return { ok: true, capability: CAPABILITY, tabId: id }
    return failure(outcome.reason, outcome.error, { capability: CAPABILITY, tabId: id })
  })
}

module.exports = { CAPABILITY, locate, probe, openTab }
