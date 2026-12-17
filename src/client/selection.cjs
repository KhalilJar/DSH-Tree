'use strict'

/* 选区来源兼容 facade：宿主私有 DOM 标记与校验规则集中在 host/selectionBridge.cjs。 */
const { selection } = require('./host/index.cjs')

function sourceContainerOf(node) {
  return selection.sourceContainerOf(node)
}

function pendingSelectionText(pending, liveSelection) {
  return selection.pendingSelectionText(pending, liveSelection)
}

module.exports = { sourceContainerOf, pendingSelectionText }
