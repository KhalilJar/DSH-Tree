'use strict'

/**
 * WS3 合成数据估计器（确定性，不用于生产）。
 * 只生成与 Host normalizeDoc 同形的术语树，供 Node 基准/纯布局规模估算使用；
 * 这些样本不代表任何真实用户的术语分布。所有调用方必须标注「合成数据」。
 */

const { termKey } = require('../domain/terms.cjs')

const EPOCH_MS = 1796947200000 // 2026-12-11T00:00:00.000Z
const STEMS = [
  'Promise', 'async', 'await', '闭包', '原型链', '事件循环', 'React.memo', 'useMemo',
  '索引', '事务', '回滚', '隔离级别', '锁', '滑翔机', '节拍', '布局', '缓存', '快照',
  '合并', '冲突', '序列化', '持久化', '幂等', '重试', '超时', '队列', '状态机',
  '生命周期', '渲染', '观测', '基准', '放大', '基线', '内核', '调度', '上下文',
  '切换', '恢复', '归档', '工作流', '管道', '注解', '反射', '代理', '令牌', '流控',
]
const STATUSES = ['draft', 'learning', 'known']

function seededRandom(seed) {
  let state = (Number(seed) >>> 0) || 1
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexToken(rng, length) {
  let out = ''
  while (out.length < length) out += Math.floor(rng() * 65536).toString(16).padStart(4, '0')
  return out.slice(0, length)
}

function uuidLike(rng) {
  const raw = hexToken(rng, 32)
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 32)}`
}

function isoAt(offsetMs) {
  return new Date(EPOCH_MS + offsetMs).toISOString()
}

function makeNote(rng, chars) {
  if (chars <= 0) return ''
  let out = ''
  for (let i = 0; i < chars; i += 1) {
    out += String.fromCharCode(0x4e00 + Math.floor(rng() * 0x5200))
  }
  return out
}

/**
 * 生成 count 个术语的确定性合成文档。
 * @param {object} [options]
 * @param {number} [options.count=100]
 * @param {number} [options.seed=1600000000]
 * @param {number} [options.noteChars=160] 每节点平均笔记字符数（汉字约 3 UTF-8 bytes）
 * @param {number} [options.rootCount=3] 根节点数量；其余按 4 叉广度优先挂树
 * @param {number} [options.rev=41]
 */
function createSyntheticDoc(options) {
  const opts = options || {}
  const count = Number.isInteger(opts.count) && opts.count >= 0 ? opts.count : 100
  const rng = seededRandom(opts.seed == null ? 1600000000 : opts.seed)
  const noteChars = Number.isFinite(opts.noteChars) && opts.noteChars >= 0 ? Math.floor(opts.noteChars) : 160
  const rootCount = Number.isInteger(opts.rootCount) && opts.rootCount > 0 ? opts.rootCount : 3
  const rev = Number.isInteger(opts.rev) && opts.rev >= 0 ? opts.rev : 41
  const terms = []
  for (let i = 0; i < count; i += 1) {
    const stem = STEMS[i % STEMS.length]
    const suffix = i.toString(36)
    let parentId = null
    if (i >= rootCount) parentId = terms[Math.floor((i - rootCount) / 4)].id
    const id = `t_${hexToken(rng, 10)}_${i.toString(36)}`
    const createdAt = isoAt(i * 61000)
    const noteLength = noteChars === 0 ? 0 : Math.max(4, Math.round(noteChars * (0.7 + 0.6 * rng())))
    const quote = `${stem} 的上下文摘录`
    const sessionId = uuidLike(rng)
    const messageId = uuidLike(rng)
    terms.push({
      id,
      term: `${stem}${suffix}${i >= STEMS.length ? `-${(i % 97).toString(36)}` : ''}`,
      aliases: [],
      parentId,
      note: makeNote(rng, noteLength),
      status: STATUSES[Math.floor(rng() * STATUSES.length)],
      sources: [{
        sessionId,
        messageId,
        turn: String(i % 7),
        quote,
      }],
      createdAt,
      updatedAt: createdAt,
    })
  }
  return {
    version: 1,
    rev,
    updatedAt: isoAt(Math.max(0, count - 1) * 61000),
    terms,
  }
}

/** 合成文档的规模/组成统计（字节均按 UTF-8）。 */
function describeSyntheticDoc(doc) {
  const terms = Array.isArray(doc && doc.terms) ? doc.terms : []
  let termChars = 0
  let noteChars = 0
  let noteBytes = 0
  let sourceCount = 0
  let statusCounts = { draft: 0, learning: 0, known: 0 }
  let emptyNotes = 0
  let distinctTerms = new Set()
  const parents = new Set()
  const depths = new Map()
  terms.forEach((term) => {
    termChars += String(term.term || '').length
    const note = String(term.note || '')
    noteChars += note.length
    noteBytes += Buffer.byteLength(note, 'utf8')
    if (!note) emptyNotes += 1
    sourceCount += Array.isArray(term.sources) ? term.sources.length : 0
    if (Object.prototype.hasOwnProperty.call(statusCounts, term.status)) statusCounts[term.status] += 1
    distinctTerms.add(termKey(term.term))
    parents.add(term.parentId == null ? '' : String(term.parentId))
  })
  // 树深：父节点先于子节点生成，按出现顺序递推。
  terms.forEach((term) => {
    const parentDepth = term.parentId == null ? -1 : (depths.get(term.parentId) || 0)
    depths.set(term.id, parentDepth + 1)
  })
  let maxDepth = 0
  depths.forEach((depth) => { if (depth > maxDepth) maxDepth = depth })
  const n = terms.length || 1
  return {
    termCount: terms.length,
    distinctTermCount: distinctTerms.size,
    parentRefCount: parents.size,
    maxDepth,
    avgTermChars: Math.round((termChars / n) * 10) / 10,
    avgNoteChars: Math.round((noteChars / n) * 10) / 10,
    avgNoteBytes: Math.round((noteBytes / n) * 10) / 10,
    emptyNoteCount: emptyNotes,
    sourceCount,
    statusCounts,
  }
}

module.exports = { createSyntheticDoc, describeSyntheticDoc, seededRandom, EPOCH_MS }
