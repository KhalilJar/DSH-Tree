'use strict'

/** 通用纯函数：文案格式化、术语解析/ID、树路径与文本截断。不依赖 React 或 DOM。 */

function fmt(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole))
}

function errText(error) {
  return String(error && error.message ? error.message : error)
}

function uid() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function parseTerms(text) {
  return String(text || '')
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .slice(0, 50)
}

function nowIso() {
  return new Date().toISOString()
}

/** 从节点沿 parentId 上溯到根，返回「根 › … › 当前」的术语名数组。 */
function pathOf(terms, id) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const names = []
  let cursor = id
  let guard = 0
  while (cursor && guard < 200) {
    const term = byId.get(cursor)
    if (!term) break
    names.unshift(term.term)
    cursor = term.parentId
    guard += 1
  }
  return names
}

/** 当前节点及其所有祖先的 id 集合（用于高亮焦点链）。 */
function chainOf(terms, id) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const ids = new Set()
  let cursor = id
  let guard = 0
  while (cursor && guard < 500) {
    ids.add(cursor)
    const term = byId.get(cursor)
    cursor = term ? term.parentId : null
    guard += 1
  }
  return ids
}

/** 树图卡片宽度有限，按显示宽度近似截断文本。 */
function truncate(label, width) {
  const text = String(label || '')
  const max = Math.max(3, Math.floor((width - 34) / 12.4))
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1))}…`
}

module.exports = { fmt, errText, uid, parseTerms, nowIso, pathOf, chainOf, truncate }
