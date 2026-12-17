'use strict'

/**
 * 收词领域规则 · 纯函数（WS1）
 * - 划词只暂存，不落盘、不自动挂节点；
 * - 统一收词时把「待收词框里的 staged」与「手动输入框的 manual」一起挂到明确父节点；
 * - 同名术语不重复创建，只合并来源；同一条来源按 sessionId + messageId + quote 去重，仅保留最后 20 条；
 * - 未知 messageId（空串）不写入已有术语的来源，避免冒领；手动来源 quote 为空。
 */

const {
  MAX_TERM_LENGTH,
  parseTerms,
  normalizeTermText,
  termKey,
  createSource,
  createTerm,
} = require('./terms.cjs')

const MAX_SOURCES_PER_TERM = 20

/**
 * 把一个选中文本放入待收词框（纯规则）。
 * @param {{terms: any[], staged: any[]}} state 当前已落盘术语与本地暂存
 * @param {string} text 划词文本
 * @param {object} source 真实来源 {sessionId,messageId,turn,quote}
 * @param {{id: string, normalize?: typeof normalizeTermText}} options id 为本次新暂存项准备的唯一 id
 * @returns {{result:'ok'|'exists'|'staged'|'invalid', staged:any[], existingId?:string, existingTerm?:string}}
 */
function stageTerm(state, text, source, options) {
  const current = state && typeof state === 'object' ? state : {}
  const terms = Array.isArray(current.terms) ? current.terms : []
  const staged = Array.isArray(current.staged) ? current.staged : []
  const cleaned = normalizeTermText(text, MAX_TERM_LENGTH)
  if (!cleaned) return { result: 'invalid', staged }
  const key = termKey(cleaned)
  const existing = terms.find((term) => termKey(term.term) === key)
  if (existing) return { result: 'exists', staged, existingId: existing.id, existingTerm: existing.term }
  if (staged.some((item) => termKey(item.term) === key)) return { result: 'staged', staged }
  const src = createSource(source)
  src.quote = cleaned
  const item = { id: options && options.id, term: cleaned, source: src }
  return { result: 'ok', staged: staged.concat([item]) }
}

function isDuplicateSource(sources, incoming) {
  return sources.some(
    (old) =>
      old.messageId === incoming.messageId &&
      String(old.quote || '') === String(incoming.quote || '') &&
      String(old.sessionId || '') === String(incoming.sessionId || ''),
  )
}

function cloneTermForDraft(term) {
  return Object.assign({}, term, {
    sources: Array.isArray(term.sources) ? term.sources.slice() : [],
  })
}

/**
 * 规划统一收词后的新术语树（不修改入参）。
 * @param {object} input
 * @param {any[]} input.terms 当前真源术语
 * @param {any[]} input.staged 待收词框
 * @param {string} input.manualText 手动输入文本
 * @param {object|null} input.pending 当前待收词来源上下文 {sessionId,messageId,turn}
 * @param {string|null|''|undefined} input.parentId '' / null / undefined 表示根级
 * @param {string} input.stamp ISO 时间
 * @param {() => string} input.nextId 为手动新词生成 id 的函数
 * @returns {{nextTerms:any[], newIds:string[], createdCount:number, incomingCount:number}}
 */
function planCollection(input) {
  const data = input || {}
  const staged = Array.isArray(data.staged) ? data.staged.slice() : []
  const pending = data.pending || null
  const manual = parseTerms(data.manualText).map((text) => ({
    id: data.nextId(),
    term: text,
    source: pending
      ? {
          sessionId: pending.sessionId || '',
          messageId: pending.messageId || '',
          turn: pending.turn || '',
          quote: '',
        }
      : null,
  }))
  const incoming = staged.concat(manual)
  const draft = (Array.isArray(data.terms) ? data.terms : []).map(cloneTermForDraft)
  const parentId = data.parentId === '' || data.parentId === null || data.parentId === undefined ? null : data.parentId
  const stamp = data.stamp
  const newIds = []
  let createdCount = 0
  for (const item of incoming) {
    const key = termKey(item.term)
    const hit = draft.find((term) => termKey(term.term) === key)
    if (hit) {
      const src = item.source ? createSource(item.source) : null
      if (src && src.messageId) {
        if (!isDuplicateSource(hit.sources, src)) {
          hit.sources = hit.sources.concat([src]).slice(-MAX_SOURCES_PER_TERM)
          hit.updatedAt = stamp
        }
      } else if (!Array.isArray(hit.sources) || hit.sources.length === 0) {
        hit.sources = []
      }
      newIds.push(hit.id)
      continue
    }
    const created = createTerm({
      id: item.id,
      term: item.term,
      aliases: [],
      parentId,
      note: '',
      status: 'draft',
      sources: item.source ? [item.source] : [],
      createdAt: stamp,
      updatedAt: stamp,
    })
    draft.push(created)
    newIds.push(created.id)
    createdCount += 1
  }
  return { nextTerms: draft, newIds, createdCount, incomingCount: incoming.length }
}

module.exports = { MAX_SOURCES_PER_TERM, stageTerm, planCollection }
