'use strict'

/**
 * 掌握状态机 · 纯规则（WS1）
 *
 * 掌握状态只有三种，和「保存中 / 失败 / 冲突」这类过程状态分开：
 *   draft（草稿）── 保存了非空笔记（普通保存）──► learning（学习中）
 *   draft / learning ── 保存并标记已掌握 ──► known（已掌握）
 *   learning（非空或继续编辑）/ known 普通保存后保持原掌握状态
 * 用户随时可以显式切换三种状态（包括退回草稿），这是现有合法行为，不擅自收紧。
 */

const MASTERY_STATUSES = Object.freeze(['draft', 'learning', 'known'])

function isMasteryStatus(value) {
  return value === 'draft' || value === 'learning' || value === 'known'
}

/**
 * 保存笔记后的掌握状态。
 * @param {string} current 当前掌握状态
 * @param {string} note 笔记正文（判断是否非空）
 * @param {'save'|'known'} mode 普通保存，或保存并标记已掌握
 */
function nextStatusAfterNote(current, note, mode) {
  if (mode === 'known') return 'known'
  if (current === 'draft' && String(note == null ? '' : note).trim() !== '') return 'learning'
  return isMasteryStatus(current) ? current : 'draft'
}

function nextStatusAfterStatusChange(next) {
  return isMasteryStatus(next) ? next : null
}

module.exports = { MASTERY_STATUSES, isMasteryStatus, nextStatusAfterNote, nextStatusAfterStatusChange }
