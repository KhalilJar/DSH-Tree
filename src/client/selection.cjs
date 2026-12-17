'use strict'

/* ─────────── 选区来源校验 ─────────── */

/** 找到选区端点所属的、带 data-text-interaction-source 的聊天内容容器（与宿主 readTextSelection 同一判定）。 */
function sourceContainerOf(node) {
  const element = node && (node.nodeType === 1 ? node : node.parentElement)
  if (!element || typeof element.closest !== 'function') return null
  return element.closest('[data-text-interaction-source]')
}

/**
 * 校验当前选区是否完全落在「点了 ✎ 的那条回复」的正文容器里（容器 = 该回复操作栏所在的 [data-turn-tail] 节点）。
 * 只有校验通过才返回归一化后的文本；否则返回 null —— 绝不把别的回复或面板里的选区算到这条消息头上。
 */
function pendingSelectionText(pending, selection) {
  if (!pending || !pending.container || !pending.container.isConnected) return null
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null
  let range = null
  try {
    range = selection.getRangeAt(0)
  } catch {
    return null
  }
  const container = pending.container
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null
  const startSource = sourceContainerOf(range.startContainer)
  const endSource = sourceContainerOf(range.endContainer)
  if (!startSource || startSource !== endSource || !container.contains(startSource)) return null
  if (startSource.closest('[data-dsh-terms-panel], [data-text-interaction-exclude], button, input, textarea, [contenteditable="true"]')) return null
  const text = String(selection.toString() || '').replace(/\s+/g, ' ').trim()
  return text || null
}

module.exports = { sourceContainerOf, pendingSelectionText }
