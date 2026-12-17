'use strict'

/** 笔记与掌握状态写操作 · 纯函数：接收旧术语数组，返回新数组与结果，不触网、不读时间。 */

const { nextStatusAfterNote, nextStatusAfterStatusChange } = require('./status.cjs')

/**
 * 规划一次显式保存。
 * mode='save'：保存笔记；草稿且写了非空内容 -> 学习中。
 * mode='known'：保存笔记并标记已掌握。
 * 返回 { terms, found, savedStatus, promoted }；promoted 仅表示本次由草稿自动转为学习中。
 */
function applyNoteSave(terms, id, value, options) {
  const opts = options || {}
  const mode = opts.mode === 'known' ? 'known' : 'save'
  const note = typeof value === 'string' ? value : String(value == null ? '' : value)
  let found = false
  let promoted = false
  let savedStatus = ''
  const next = (Array.isArray(terms) ? terms : []).map((term) => {
    if (term.id !== id) return term
    found = true
    const before = term.status === 'draft' || term.status === 'learning' || term.status === 'known' ? term.status : 'draft'
    const status = nextStatusAfterNote(before, note, mode)
    if (status === 'learning' && before === 'draft') promoted = true
    savedStatus = status
    return Object.assign({}, term, { note, status, updatedAt: opts.stamp || term.updatedAt })
  })
  return { terms: next, found, savedStatus, promoted }
}

/** 规划一次显式的三态切换；非法状态直接拒绝（terms 原样返回，found=false）。 */
function applyStatusChange(terms, id, status, stamp) {
  const accepted = nextStatusAfterStatusChange(status)
  if (!accepted) return { terms: Array.isArray(terms) ? terms.slice() : [], found: false, status: null }
  let found = false
  const next = (Array.isArray(terms) ? terms : []).map((term) => {
    if (term.id !== id) return term
    found = true
    return Object.assign({}, term, { status: accepted, updatedAt: stamp || term.updatedAt })
  })
  return { terms: next, found, status: found ? accepted : null }
}

module.exports = { applyNoteSave, applyStatusChange }
