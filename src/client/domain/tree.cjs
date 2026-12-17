'use strict'

/** 树关系领域规则 · 纯函数：只读普通术语数组，返回新数组/新集合，不改入参、不碰界面。 */

function indexById(terms) {
  return new Map((Array.isArray(terms) ? terms : []).map((term) => [term.id, term]))
}

/** 从节点沿 parentId 上溯到根，返回「根 › … › 当前」的术语名数组。 */
function pathOf(terms, id) {
  const byId = indexById(terms)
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
  const byId = indexById(terms)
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

/** 直接子节点（保持输入顺序）。 */
function childrenOf(terms, parentId) {
  return (Array.isArray(terms) ? terms : []).filter((term) => term.parentId === parentId)
}

/**
 * 删除一个节点：直接子概念改挂到被删节点的父节点；被删节点原本在根级时，子概念随之成为根级。
 * 不改其它节点的其它字段，不修改入参数组与对象。
 */
function removeTerm(terms, id) {
  const source = Array.isArray(terms) ? terms : []
  const target = source.find((term) => term.id === id) || null
  if (!target) return { terms: source.slice(), removed: null }
  const fallbackParent = target.parentId == null || target.parentId === '' ? null : target.parentId
  const next = []
  for (const term of source) {
    if (term.id === id) continue
    next.push(term.parentId === id ? Object.assign({}, term, { parentId: fallbackParent }) : term)
  }
  return { terms: next, removed: target }
}

module.exports = { indexById, pathOf, chainOf, childrenOf, removeTerm }
