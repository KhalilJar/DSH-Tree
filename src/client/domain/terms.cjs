'use strict'

/**
 * 术语领域模型 · 纯规则（WS1）
 *
 * 不依赖 React、DOM、fetch、store 或文案；只接收普通值并返回新值。
 * 术语的最终合法性仍以 Host normalizeDoc 为准，这里负责客户端输入归一化与草稿对象构造。
 */

const MAX_TERM_LENGTH = 200
const MAX_MANUAL_TERMS = 50

/** 手动收词/划词共用的分隔规则：换行、中英文逗号、顿号、分号；最多 50 个。 */
function parseTerms(text) {
  return String(text || '')
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .slice(0, MAX_MANUAL_TERMS)
}

/** 划词暂存的文本归一化：折叠空白、去首尾、最长 200 字符。空文本返回 ''。 */
function normalizeTermText(text, maxLength = MAX_TERM_LENGTH) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

/** 同名判定键：现有协议用大小写不敏感的全名相等，不做模糊匹配或别名推断。 */
function termKey(term) {
  return String(term == null ? '' : term).toLowerCase()
}

/** 来源对象归一化：字段缺失时一律用空串，未知 messageId 绝不冒填。 */
function createSource(input) {
  const src = input && typeof input === 'object' ? input : {}
  return {
    sessionId: typeof src.sessionId === 'string' ? src.sessionId : '',
    messageId: typeof src.messageId === 'string' ? src.messageId : '',
    turn: typeof src.turn === 'string' ? src.turn : '',
    quote: typeof src.quote === 'string' ? src.quote : '',
  }
}

/** 新建术语的标准形状（与 terms.json v1 字段一致）。id / stamp 由调用方注入。 */
function createTerm(input) {
  const data = input || {}
  return {
    id: data.id,
    term: data.term,
    aliases: Array.isArray(data.aliases) ? data.aliases.slice() : [],
    parentId: data.parentId == null || data.parentId === '' ? null : data.parentId,
    note: typeof data.note === 'string' ? data.note : '',
    status: data.status || 'draft',
    sources: Array.isArray(data.sources) ? data.sources.map((source) => createSource(source)) : [],
    createdAt: data.createdAt || data.stamp,
    updatedAt: data.updatedAt || data.stamp,
  }
}

module.exports = {
  MAX_TERM_LENGTH,
  MAX_MANUAL_TERMS,
  parseTerms,
  normalizeTermText,
  termKey,
  createSource,
  createTerm,
}
