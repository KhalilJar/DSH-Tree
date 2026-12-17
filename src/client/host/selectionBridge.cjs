'use strict'

/**
 * 选区/回复归属桥：宿主私有 DOM 标记只在这里出现，组件只拿语义化结果。
 * 所有读取都容忍缺失与异常，校验失败只返回 null/false，不打断渲染。
 */
const { safeGet, probeResult } = require('./probe.cjs')

const CAPABILITY = 'selection.dom'
const TURN_SELECTOR = '[data-turn-tail]'
const TURN_ATTR = 'data-turn-tail'
const SOURCE_SELECTOR = '[data-text-interaction-source]'
const EXCLUDE_SELECTOR = '[data-dsh-terms-panel], [data-text-interaction-exclude], button, input, textarea, [contenteditable="true"]'

/** 从助手回复操作栏按钮找到所在轮次尾节点；容器缺失或标记畸形都明确返回未命中。 */
function readReplyAnchor(target) {
  if (!target || (typeof target !== 'object' && typeof target !== 'function')) {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'invalid-target' }
  }
  const closest = safeGet(target, 'closest')
  if (!closest.ok || typeof closest.value !== 'function') {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'invalid-target' }
  }
  let container = null
  try {
    container = closest.value.call(target, TURN_SELECTOR)
  } catch {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'threw' }
  }
  if (!container || (typeof container !== 'object' && typeof container !== 'function')) {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'missing-anchor' }
  }
  let turn = ''
  try {
    const getAttribute = safeGet(container, 'getAttribute')
    if (getAttribute.ok && typeof getAttribute.value === 'function') {
      const raw = getAttribute.value.call(container, TURN_ATTR)
      turn = raw === null || raw === undefined ? '' : String(raw)
    }
  } catch {
    turn = ''
  }
  return { container, turn, ok: true, hasTurn: turn !== '', reason: turn !== '' ? 'ok' : 'missing-turn' }
}

/** 找到选区端点所属的 data-text-interaction-source 聊天正文容器。 */
function sourceContainerOf(node) {
  try {
    if (!node || (typeof node !== 'object' && typeof node !== 'function')) return null
    const element = node.nodeType === 1 ? node : safeGet(node, 'parentElement').value
    if (!element) return null
    const closest = safeGet(element, 'closest')
    if (!closest.ok || typeof closest.value !== 'function') return null
    return closest.value.call(element, SOURCE_SELECTOR) || null
  } catch {
    return null
  }
}

/**
 * 校验当前选区是否完全落在「点了 ✎ 的那条回复」的正文容器里。
 * 通过时返回归一化文本；否则 null（绝不把别的回复或面板里的选区算到这条消息头上）。
 */
function pendingSelectionText(pending, selection) {
  try {
    if (!pending || !pending.container || !pending.container.isConnected) return null
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null
    const getRangeAt = safeGet(selection, 'getRangeAt')
    if (!getRangeAt.ok || typeof getRangeAt.value !== 'function') return null
    const range = getRangeAt.value.call(selection, 0)
    if (!range) return null
    const container = pending.container
    const contains = (node) => typeof container.contains === 'function' && container.contains(node)
    if (!contains(range.startContainer) || !contains(range.endContainer)) return null
    const startSource = sourceContainerOf(range.startContainer)
    const endSource = sourceContainerOf(range.endContainer)
    if (!startSource || startSource !== endSource || !container.contains(startSource)) return null
    const exclude = safeGet(startSource, 'closest')
    if (!exclude.ok || typeof exclude.value !== 'function' || exclude.value.call(startSource, EXCLUDE_SELECTOR)) return null
    const text = String(selection.toString() || '').replace(/\s+/g, ' ').trim()
    return text || null
  } catch {
    return null
  }
}

function defaultEnv() {
  const env = {}
  if (typeof document !== 'undefined') env.document = document
  if (typeof window !== 'undefined') env.window = window
  return env
}

/** 读取宿主实时选区；无 DOM 环境或宿主异常时返回 null。 */
function readLiveSelection(env) {
  try {
    const source = env && typeof env === 'object' ? env : defaultEnv()
    const win = source.window
    if (!win) return null
    const getSelection = safeGet(win, 'getSelection')
    if (!getSelection.ok || typeof getSelection.value !== 'function') return null
    return getSelection.value.call(win) || null
  } catch {
    return null
  }
}

/** 探测 DOM 环境（只读）：不要求消息标记此刻已存在，只作为诊断参考。 */
function probe(env) {
  const source = env && typeof env === 'object' ? env : defaultEnv()
  const doc = safeGet(source, 'document').value || null
  const win = safeGet(source, 'window').value || null
  const available = Boolean(doc)
  const extra = { capability: CAPABILITY, dom: available, liveSelection: false, markers: null }
  try {
    const getSelection = safeGet(win, 'getSelection')
    extra.liveSelection = Boolean(getSelection.ok && typeof getSelection.value === 'function')
  } catch {
    extra.liveSelection = false
  }
  try {
    if (doc && typeof doc.querySelectorAll === 'function') {
      extra.markers = {
        turnTail: doc.querySelectorAll(TURN_SELECTOR).length,
        source: doc.querySelectorAll(SOURCE_SELECTOR).length,
      }
    }
  } catch {
    extra.markers = null
  }
  return probeResult(available, available ? '' : 'missing-document', '', extra)
}

module.exports = {
  CAPABILITY,
  TURN_SELECTOR,
  TURN_ATTR,
  SOURCE_SELECTOR,
  EXCLUDE_SELECTOR,
  readReplyAnchor,
  sourceContainerOf,
  pendingSelectionText,
  readLiveSelection,
  probe,
}
