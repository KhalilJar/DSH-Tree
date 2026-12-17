import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { measureSize, measureConflict, measureEmptyInit, APPEND_TEXT } from '../tools/bench-ws3.mjs'

/**
 * WS3 自有测试：纯生命周期模型 + 纯度量/合成辅助 + Node 内存 mock 写放大数值。
 * 不依赖 React/DOM/网络，不断言任何耗时阈值（耗时只作观测）。
 */
const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const stateRequire = createRequire(path.join(root, 'src/client/state/lifecycle.cjs'))
const {
  LIFECYCLE_ACTIONS: A, WRITE_IDLE, WRITE_SAVING, WRITE_SUCCEEDED, WRITE_CONFLICT, WRITE_ERROR,
  WRITE_REQUESTS, WRITE_TRANSITIONS, initialLifecycleState, lifecycleReducer,
  draftOf, noteOfTerm, isNoteDirty, notDirty, dirtyNoteIds, orphanDraftIds, isBusy,
  canSaveNote, saveDisabled, canMarkKnown, canRequestStatus, canRequestDelete, canRequestCollect,
} = require(path.join(root, 'src/client/state/lifecycle.cjs'))
const { termKey } = stateRequire('../domain/terms.cjs')
const { utf8Bytes, compactJsonBytes, prettyDiskBytes, safeRatio, round, durationStats } = require(path.join(root, 'src/client/perf/metrics.cjs'))
const { createSyntheticDoc, describeSyntheticDoc, seededRandom, EPOCH_MS } = require(path.join(root, 'src/client/perf/estimate.cjs'))

const CWD = 'D:/synthetic/ws3-test'
const FILE = `${CWD}/.dsh/terms/terms.json`
const STAMP = '2026-12-17T00:00:00.000Z'
const t = (key) => key
const step = (state, type, patch = {}) => lifecycleReducer(state, { type, ...patch })
const term = (id, name, extra = {}) => ({
  id, term: name, aliases: [], parentId: null, note: '', status: 'draft', sources: [],
  createdAt: STAMP, updatedAt: STAMP, ...extra,
})
const makeDoc = (terms, rev = 41) => ({ version: 1, rev, updatedAt: STAMP, terms })
const source = (n = 1) => ({ sessionId: `sess-${n}`, messageId: `msg-${n}`, turn: n, quote: '测试引用' })

function loaded(terms, rev = 41) {
  let state = step(initialLifecycleState(CWD), A.LOAD_REQUEST)
  assert.equal(state.loadStatus, 'loading')
  state = step(state, A.LOAD_SUCCESS, { doc: makeDoc(terms, rev), file: FILE })
  assert.equal(state.loadStatus, 'ready')
  assert.equal(state.rev, rev)
  return state
}

function staged(state, text, id, n = 1, extra = {}) {
  return step(state, A.COLLECT_STAGE, { id, text, source: source(n), ...extra })
}

test('WS3 静态约束：lifecycle ≤420 行且为纯状态模块；度量辅助不触网络/时钟/随机', () => {
  const lifecycle = read('src/client/state/lifecycle.cjs')
  assert.ok(lifecycle.trimEnd().split(/\r?\n/).length <= 420)
  for (const banned of [/\bDate\b/, /\bMath\.random\b/, /console\./, /\bfetch\s*\(/, /\bwindow\b/, /\bdocument\b/, /require\(\s*['"]react['"]\s*\)/]) {
    assert.equal(banned.test(lifecycle), false, `lifecycle 不应出现 ${banned}`)
  }
  const deps = Array.from(lifecycle.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g), (m) => m[1])
  assert.deepEqual(deps, ['../domain/terms.cjs', '../domain/collection.cjs', '../domain/status.cjs'])
  const metrics = read('src/client/perf/metrics.cjs')
  for (const banned of [/\bDate\b/, /\bMath\.random\b/, /console\./, /\bfetch\s*\(/, /\bwindow\b/, /\bdocument\b/]) {
    assert.equal(banned.test(metrics), false, `metrics 不应出现 ${banned}`)
  }
})

test('metrics：UTF-8/紧凑 JSON/pretty 盘格式与统计辅助', () => {
  assert.equal(utf8Bytes('abc'), 3)
  assert.equal(utf8Bytes('术语'), 6)
  assert.equal(utf8Bytes('😀'), 4)
  const sample = { a: '中', b: [1, 2], ok: true }
  assert.equal(utf8Bytes(sample), Buffer.byteLength(JSON.stringify(sample), 'utf8'))
  assert.equal(compactJsonBytes(sample), utf8Bytes('{"a":"中","b":[1,2],"ok":true}'))
  assert.equal(prettyDiskBytes({ version: 1, terms: [] }), utf8Bytes('{\n  "version": 1,\n  "terms": []\n}\n'))
  assert.equal(prettyDiskBytes({ a: 1 }), utf8Bytes('{\n  "a": 1\n}\n'))
  assert.equal(safeRatio(6, 3), 2)
  assert.equal(safeRatio(0, 2), 0)
  for (const bad of [[1, 0], [1, -1], [Infinity, 2], [1, NaN], ['1', 2]]) assert.equal(safeRatio(bad[0], bad[1]), null)
  assert.equal(round(1.23456, 3), 1.235)
  assert.equal(round(12.3456, 1), 12.3)
  assert.equal(round(0, 2), 0)
  assert.equal(round(NaN), null)
  assert.equal(round(Infinity), null)
  const stats = durationStats([5, 1, 3, 2, 4])
  assert.deepEqual(stats, { count: 5, minMs: 1, meanMs: 3, medianMs: 3, p95Ms: 5, maxMs: 5 })
  assert.deepEqual(durationStats([7]), { count: 1, minMs: 7, meanMs: 7, medianMs: 7, p95Ms: 7, maxMs: 7 })
  assert.equal(durationStats([2, 'x', NaN, Infinity, null]).count, 1)
  assert.equal(durationStats([]), null)
  assert.equal(durationStats(['x', NaN, Infinity]), null)
  const filtered = durationStats([2, 'x', NaN, Infinity, null, 4])
  assert.equal(filtered.count, 2)
  assert.equal(filtered.medianMs, 2)
  assert.equal(filtered.p95Ms, 4)
})

test('estimate：确定性合成树、固定种子与规模统计（合成数据不代表真实用户）', () => {
  const a = createSyntheticDoc({ count: 100, seed: 1600000000, noteChars: 160, rev: 41 })
  const b = createSyntheticDoc({ count: 100, seed: 1600000000, noteChars: 160, rev: 41 })
  assert.deepEqual(a, b)
  assert.notEqual(a.terms[0].id, createSyntheticDoc({ count: 100, seed: 7, noteChars: 160 }).terms[0].id)
  assert.equal(EPOCH_MS, 1796947200000)
  assert.equal(seededRandom(42)(), seededRandom(42)())
  for (let i = 0; i < 20; i += 1) {
    const value = seededRandom(99)()
    assert.ok(value >= 0 && value < 1)
  }
  const shape = describeSyntheticDoc(a)
  assert.deepEqual(shape, {
    termCount: 100, distinctTermCount: 100, parentRefCount: 26, maxDepth: 3,
    avgTermChars: 6.2, avgNoteChars: 158.1, avgNoteBytes: 474.4, emptyNoteCount: 0,
    sourceCount: 100, statusCounts: { draft: 24, learning: 40, known: 36 },
  })
  for (let i = 0; i < a.terms.length; i += 1) {
    const item = a.terms[i]
    if (i < 3) assert.equal(item.parentId, null)
    else assert.equal(item.parentId, a.terms[Math.floor((i - 3) / 4)].id)
    assert.equal(item.version, undefined)
    assert.ok(item.note.length > 0)
    assert.equal(item.sources.length, 1)
    assert.ok(item.sources[0].quote.endsWith(' 的上下文摘录'))
  }
  const empty = describeSyntheticDoc(createSyntheticDoc({ count: 0, seed: 1 }))
  assert.equal(empty.termCount, 0)
  assert.equal(empty.avgNoteChars, 0)
  assert.equal(empty.emptyNoteCount, 0)
  const ten = describeSyntheticDoc(createSyntheticDoc({ count: 10, seed: 1600000000, noteChars: 160, rev: 41 }))
  assert.deepEqual(ten.statusCounts, { draft: 2, learning: 3, known: 5 })
  assert.equal(ten.avgTermChars, 5.7)
  assert.equal(ten.avgNoteChars, 154.9)
  assert.equal(ten.parentRefCount, 3)
  assert.equal(ten.maxDepth, 1)
})

test('写状态转换表：四个写动作共享单飞，saving 只接受三类结算', () => {
  assert.ok(Object.isFrozen(WRITE_TRANSITIONS))
  for (const state of [WRITE_IDLE, WRITE_SUCCEEDED, WRITE_CONFLICT, WRITE_ERROR]) {
    assert.ok(Object.isFrozen(WRITE_TRANSITIONS[state]))
    for (const action of WRITE_REQUESTS) assert.equal(WRITE_TRANSITIONS[state][action], WRITE_SAVING, `${state} + ${action}`)
  }
  assert.deepEqual(Object.keys(WRITE_TRANSITIONS[WRITE_SAVING]).sort(), [A.WRITE_SUCCESS, A.WRITE_CONFLICT, A.WRITE_FAILURE].sort())
  assert.equal(WRITE_TRANSITIONS[WRITE_SAVING][A.WRITE_SUCCESS], WRITE_SUCCEEDED)
  assert.equal(WRITE_TRANSITIONS[WRITE_SAVING][A.WRITE_CONFLICT], WRITE_CONFLICT)
  assert.equal(WRITE_TRANSITIONS[WRITE_SAVING][A.WRITE_FAILURE], WRITE_ERROR)
  for (const action of WRITE_REQUESTS) assert.equal(WRITE_TRANSITIONS[WRITE_SAVING][action], undefined)
  const initial = initialLifecycleState(CWD)
  assert.deepEqual(initial, {
    cwd: CWD, file: '', rev: 0, updatedAt: null, terms: [], loadStatus: 'idle', loadError: '',
    writeStatus: WRITE_IDLE, writeError: '', writeErrorCode: '', saving: null, drafts: {},
    collectText: '', staged: [], pending: null, focusId: null, selectedId: null, notice: '', panelMounted: true,
  })
  assert.equal(initialLifecycleState(null).cwd, '')
  assert.equal(lifecycleReducer(initial, null), initial)
  assert.equal(lifecycleReducer(initial, { type: 'unknown/action' }), initial)
  assert.equal(lifecycleReducer(null, { type: A.LOAD_REQUEST }), null)
})

test('笔记 dirty/notDirty、自动追平与切节点草稿保留（纯状态、不可变）', () => {
  const base = [term('t1', 'Alpha', { note: '基线一' }), term('t2', 'Beta'), term('t3', 'Gamma', { status: 'known', note: '已知' })]
  let s = loaded(base)
  assert.deepEqual(s.drafts, {})
  assert.equal(draftOf(s, 't1'), '基线一')
  assert.equal(draftOf(s, 't2'), '')
  assert.equal(draftOf(s, 'missing'), '')
  assert.equal(noteOfTerm(null), null)
  assert.equal(draftOf(s, 't1'), '基线一')
  assert.equal(isNoteDirty(s, 't1'), false)
  assert.equal(dirtyNoteIds(s).length, 0)
  assert.equal(canSaveNote(s, 't1'), false)
  assert.equal(saveDisabled(s, 't1'), true)
  // 输入与基线相同：不生成草稿，返回原引用。
  assert.equal(step(s, A.NOTE_EDIT, { id: 't1', text: '基线一' }), s)
  assert.equal(step(s, A.NOTE_EDIT, { id: 'missing', text: 'x' }), s)
  assert.equal(step(s, A.NOTE_EDIT, { id: '', text: 'x' }), s)
  // 清空已存在的笔记是有效改动（草稿为空串仍算 dirty）。
  const cleared = step(s, A.NOTE_EDIT, { id: 't1', text: '' })
  assert.equal(cleared.drafts.t1, '')
  assert.equal(draftOf(cleared, 't1'), '')
  assert.equal(isNoteDirty(cleared, 't1'), true)
  assert.equal(draftOf(step(cleared, A.NOTE_DISCARD, { id: 't1' }), 't1'), '基线一')
  const froze = JSON.stringify(s)

  // 切到别的节点后仍按节点保留草稿。
  const d1 = step(s, A.NOTE_EDIT, { id: 't1', text: '本地一' })
  assert.equal(step(d1, A.NOTE_EDIT, { id: 't1', text: '本地一' }), d1)
  assert.equal(canSaveNote(d1, 't1'), true)
  assert.equal(saveDisabled(d1, 't1'), false)
  const sw1 = step(d1, A.SELECT_SET, { id: 't2' })
  const sw2 = step(sw1, A.FOCUS_SET, { id: 't2' })
  const d2 = step(sw2, A.NOTE_EDIT, { id: 't2', text: '本地二' })
  assert.equal(d2.selectedId, 't2')
  assert.equal(d2.focusId, 't2')
  assert.equal(draftOf(d2, 't1'), '本地一')
  assert.equal(draftOf(d2, 't2'), '本地二')
  assert.deepEqual(dirtyNoteIds(d2), ['t1', 't2'])
  assert.equal(draftOf(step(d2, A.SELECT_SET, { id: 't3' }), 't1'), '本地一')
  assert.equal(draftOf(step(d2, A.FOCUS_SET, { id: 't3' }), 't2'), '本地二')
  // 未知 id 不改变选择/焦点；同 id 幂等；空串/null 清空。
  assert.equal(step(d2, A.SELECT_SET, { id: 'missing' }), d2)
  assert.equal(step(d2, A.SELECT_SET, { id: 't2' }), d2)
  assert.equal(step(d2, A.FOCUS_SET, { id: 'missing' }), d2)
  assert.equal(step(d2, A.FOCUS_SET, { id: 't2' }), d2)
  assert.equal(step(d2, A.SELECT_SET, { id: '' }).selectedId, null)
  assert.equal(step(d2, A.FOCUS_SET, { id: null }).focusId, null)
  assert.equal(draftOf(step(d2, A.SELECT_SET, { id: 't3' }), 't2'), '本地二')
  // 两种显式丢弃都只移除目标草稿，不碰别的节点。
  const discard1 = step(d2, A.NOTE_DISCARD, { id: 't1' })
  assert.equal(Object.hasOwn(discard1.drafts, 't1'), false)
  assert.equal(draftOf(discard1, 't1'), '基线一')
  assert.equal(draftOf(discard1, 't2'), '本地二')
  assert.equal(Object.hasOwn(notDirty(discard1, 't2').drafts, 't2'), false)
  assert.equal(notDirty(d1, 'missing'), d1)
  assert.deepEqual(dirtyNoteIds(step(discard1, A.NOTE_NOT_DIRTY, { id: 't2' })), [])
  // 干净节点可显式「保存并标记已掌握」；干净 known 或脏 known 按 save 模式保存。
  assert.equal(canMarkKnown(s, 't1'), true)
  assert.equal(canMarkKnown(s, 't2'), true)
  assert.equal(canMarkKnown(s, 't3'), false)
  assert.equal(canMarkKnown(d1, 't3'), false)
  assert.equal(canMarkKnown(step(d1, A.NOTE_EDIT, { id: 't3', text: '已知节点也有脏草稿' }), 't3'), true)
  assert.equal(canMarkKnown(s, 'missing'), false)
  const knownPromote = step(s, A.SAVE_REQUEST, { id: 't3', mode: 'known' })
  assert.equal(knownPromote, s)
  const promote = step(s, A.SAVE_REQUEST, { id: 't1', mode: 'known' })
  assert.equal(promote.saving.mode, 'known')
  assert.equal(promote.saving.sentText, '基线一')
  const knownDirty = step(step(s, A.NOTE_EDIT, { id: 't3', text: '新笔记' }), A.SAVE_REQUEST, { id: 't3' })
  assert.equal(knownDirty.saving.mode, 'save')
  assert.equal(step(s, A.SAVE_REQUEST, { id: 'missing' }), s)
  assert.equal(JSON.stringify(s), froze)
})

test('保存中继续编辑/切节点：同一次保存只消费发出时的快照，成功后保留更新的草稿', () => {
  const base = [term('t1', 'Alpha', { note: '基线一' }), term('t2', 'Beta', { note: '基线二' })]
  let s = loaded(base)
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '第一版' })
  s = staged(s, '新词', 's1', 3)
  s = step(s, A.SAVE_REQUEST, { id: 't1' })
  assert.deepEqual(s.saving, { kind: 'note', targetId: 't1', mode: 'save', sentText: '第一版' })
  assert.equal(s.writeStatus, WRITE_SAVING)
  assert.equal(isBusy(s), true)
  assert.equal(canSaveNote(s, 't1'), false)
  assert.equal(saveDisabled(s, 't1'), true)
  assert.equal(canMarkKnown(s, 't1'), false)
  assert.equal(canRequestStatus(s, 't1', 'learning'), false)
  assert.equal(canRequestDelete(s, 't1'), false)
  assert.equal(canRequestCollect(s, ''), false)
  const snapshot = JSON.stringify(s)
  // 同 tick 并发点击与其它写请求全部被忽略（返回原引用），不会入队第二次保存。
  assert.equal(step(s, A.SAVE_REQUEST, { id: 't1' }), s)
  assert.equal(step(s, A.SAVE_REQUEST, { id: 't1', mode: 'known' }), s)
  assert.equal(step(s, A.STATUS_REQUEST, { id: 't2', status: 'learning' }), s)
  assert.equal(step(s, A.DELETE_REQUEST, { id: 't2' }), s)
  assert.equal(step(s, A.COLLECT_REQUEST, { parentId: '' }), s)
  assert.equal(step(s, A.LOAD_REQUEST, { force: true }), s)
  assert.equal(JSON.stringify(s), snapshot)

  // 保存中仍可编辑同一节点、编辑其它节点、切节点/焦点、调收词暂存与 pending。
  const edited = step(s, A.NOTE_EDIT, { id: 't1', text: '保存中又改' })
  const other = step(edited, A.NOTE_EDIT, { id: 't2', text: '另一节点草稿' })
  const sel = step(other, A.SELECT_SET, { id: 't2' })
  const foc = step(sel, A.FOCUS_SET, { id: 't2' })
  const lateStage = staged(foc, '另一暂存', 's2', 4)
  const texted = step(lateStage, A.COLLECT_TEXT_SET, { text: '稍后输入' })
  assert.equal(texted.saving.sentText, '第一版')
  assert.equal(texted.saving.kind, 'note')
  assert.equal(draftOf(texted, 't1'), '保存中又改')
  assert.equal(texted.selectedId, 't2')
  assert.equal(texted.focusId, 't2')
  assert.deepEqual(texted.staged.map((item) => item.id), ['s1', 's2'])

  const nextDoc = makeDoc([term('t1', 'Alpha', { note: '第一版' }), term('t2', 'Beta', { note: '基线二' })], 42)
  const done = step(texted, A.WRITE_SUCCESS, { doc: nextDoc, file: FILE, notice: '已保存' })
  assert.equal(done.saving, null)
  assert.equal(done.writeStatus, WRITE_SUCCEEDED)
  assert.equal(done.rev, 42)
  assert.equal(done.notice, '已保存')
  assert.equal(done.terms[0].note, '第一版')
  assert.equal(done.drafts.t1, '保存中又改')
  assert.equal(done.drafts.t2, '另一节点草稿')
  assert.equal(draftOf(done, 't1'), '保存中又改')
  assert.equal(isNoteDirty(done, 't1'), true)
  assert.equal(canSaveNote(done, 't1'), true)
  assert.equal(saveDisabled(done, 't1'), false)
  assert.equal(done.selectedId, 't2')
  assert.equal(done.focusId, 't2')
  assert.deepEqual(done.staged.map((item) => item.id), ['s1', 's2'])
  assert.equal(done.collectText, '稍后输入')
  assert.equal(isBusy(done), false)
  assert.equal(JSON.stringify(s), snapshot)

  // 干净保存被忽略；响应与本地草稿相等时自动清草稿；再次保存重试成功。
  const clean = loaded(base)
  assert.equal(step(clean, A.SAVE_REQUEST, { id: 't1' }), clean)
  let same = step(clean, A.NOTE_EDIT, { id: 't1', text: '恰好一致' })
  same = step(same, A.SAVE_REQUEST, { id: 't1' })
  const sameDoc = step(same, A.WRITE_SUCCESS, { doc: makeDoc([term('t1', 'Alpha', { note: '恰好一致' }), base[1]], 42) })
  assert.equal(Object.hasOwn(sameDoc.drafts, 't1'), false)
  assert.equal(isNoteDirty(sameDoc, 't1'), false)
  assert.equal(canSaveNote(sameDoc, 't1'), false)
  assert.equal(sameDoc.notice, '')
})

test('保存失败：保留草稿与旧基线，错误分类可见，前后台写结算门控，可重试', () => {
  const base = [term('t1', 'Alpha'), term('t2', 'Beta', { status: 'learning' })]
  let s = loaded(base)
  s = step(s, A.NOTE_EDIT, { id: 't2', text: '第一版草稿' })
  s = step(s, A.SAVE_REQUEST, { id: 't2' })
  s = step(s, A.NOTE_EDIT, { id: 't2', text: '失败后的新版本' })
  const failed = step(s, A.WRITE_FAILURE, { error: 'offline', code: 'E_NETWORK', notice: '保存失败，请重试' })
  assert.equal(failed.saving, null)
  assert.equal(failed.writeStatus, WRITE_ERROR)
  assert.equal(failed.writeError, 'offline')
  assert.equal(failed.writeErrorCode, 'E_NETWORK')
  assert.equal(failed.notice, '保存失败，请重试')
  assert.equal(failed.rev, 41)
  assert.equal(failed.terms[1].note, '')
  assert.equal(failed.drafts.t2, '失败后的新版本')
  assert.equal(canSaveNote(failed, 't2'), true)
  assert.equal(canRequestStatus(failed, 't2', 'known'), true)
  // 迟到的成功/冲突/失败结果不在 saving 状态时一律忽略。
  assert.equal(step(failed, A.WRITE_SUCCESS, { doc: makeDoc(base, 42) }), failed)
  assert.equal(step(failed, A.WRITE_CONFLICT, { notice: '迟到冲突' }), failed)
  assert.equal(step(failed, A.WRITE_FAILURE, { error: '再次失败' }), failed)
  // 重试：开始写时清理旧错误/通知，仍发送最新草稿；成功后按服务端基线追平。
  const retry = step(failed, A.SAVE_REQUEST, { id: 't2' })
  assert.equal(retry.writeStatus, WRITE_SAVING)
  assert.equal(retry.writeError, '')
  assert.equal(retry.writeErrorCode, '')
  assert.equal(retry.notice, '')
  assert.equal(retry.saving.sentText, '失败后的新版本')
  const next = makeDoc([base[0], term('t2', 'Beta', { status: 'learning', note: '失败后的新版本' })], 42)
  const ok = step(retry, A.WRITE_SUCCESS, { doc: next })
  assert.equal(ok.writeStatus, WRITE_SUCCEEDED)
  assert.equal(ok.rev, 42)
  assert.deepEqual(ok.drafts, {})
  assert.equal(ok.saving, null)
  // 非字符串错误字段按字符串暴露；通知/错误缺省为空。
  let bad = step(loaded(base), A.NOTE_EDIT, { id: 't1', text: 'x' })
  bad = step(bad, A.SAVE_REQUEST, { id: 't1' })
  const numeric = step(bad, A.WRITE_FAILURE, { error: 500, code: 7 })
  assert.equal(numeric.writeError, '500')
  assert.equal(numeric.writeErrorCode, '7')
  assert.equal(numeric.notice, '')
  const idle = loaded(base)
  assert.equal(step(idle, A.WRITE_FAILURE, { error: 'idle' }), idle)
  assert.equal(step(idle, A.WRITE_SUCCESS, { doc: makeDoc(base, 42) }), idle)
})

test('409 冲突：从响应 doc 刷新 rev/terms，不丢新草稿/孤儿草稿，保留有效选择，可显式重试', () => {
  const old = [
    term('t1', 'Alpha', { note: '基线一', status: 'learning' }),
    term('t2', 'Beta', { note: '基线二' }),
    term('t3', 'Gamma', { note: '基线三' }),
  ]
  let s = loaded(old)
  s = step(s, A.SELECT_SET, { id: 't1' })
  s = step(s, A.FOCUS_SET, { id: 't2' })
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '我的版本' })
  s = step(s, A.NOTE_EDIT, { id: 't2', text: 't2 草稿' })
  s = step(s, A.NOTE_EDIT, { id: 't3', text: 't3 草稿' })
  s = step(s, A.SAVE_REQUEST, { id: 't1' })
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '我的版本 + 保存中续写' })
  const conflictDoc = makeDoc([term('t1', 'Alpha', { note: '对方版本', status: 'known' }), term('t4', 'Delta', { note: '对方新增' })], 45)
  const conflict = step(s, A.WRITE_CONFLICT, { doc: conflictDoc, notice: '术语树已在别处修改' })
  assert.equal(conflict.saving, null)
  assert.equal(conflict.writeStatus, WRITE_CONFLICT)
  assert.equal(conflict.writeErrorCode, 'TERMS_CONFLICT')
  assert.equal(conflict.writeError, '')
  assert.equal(conflict.notice, '术语树已在别处修改')
  assert.equal(conflict.rev, 45)
  assert.deepEqual(conflict.terms.map((item) => item.id), ['t1', 't4'])
  assert.equal(conflict.terms[0].note, '对方版本')
  assert.equal(conflict.terms[0].status, 'known')
  assert.equal(conflict.drafts.t1, '我的版本 + 保存中续写')
  assert.equal(conflict.drafts.t2, 't2 草稿')
  assert.equal(conflict.drafts.t3, 't3 草稿')
  assert.equal(conflict.selectedId, 't1')
  assert.equal(conflict.focusId, null)
  assert.deepEqual(orphanDraftIds(conflict).sort(), ['t2', 't3'])
  assert.equal(draftOf(conflict, 't2'), 't2 草稿')
  assert.equal(draftOf(conflict, 't3'), 't3 草稿')
  assert.equal(isNoteDirty(conflict, 't2'), true)
  assert.equal(canSaveNote(conflict, 't2'), false)
  assert.equal(saveDisabled(conflict, 't2'), true)
  assert.equal(canSaveNote(conflict, 't1'), true)
  assert.deepEqual(dirtyNoteIds(conflict).sort(), ['t1', 't2', 't3'])
  const dropped = step(conflict, A.NOTE_DISCARD, { id: 't2' })
  assert.deepEqual(orphanDraftIds(dropped), ['t3'])
  // 显式重试：重试成功只移除追平的 t1 草稿；仍无主的 t3 草稿保留。
  const retry = step(dropped, A.SAVE_REQUEST, { id: 't1' })
  assert.deepEqual(retry.saving, { kind: 'note', targetId: 't1', mode: 'save', sentText: '我的版本 + 保存中续写' })
  const retryDoc = makeDoc([term('t1', 'Alpha', { note: '我的版本 + 保存中续写', status: 'known' }), term('t4', 'Delta', { note: '对方新增' })], 46)
  const final = step(retry, A.WRITE_SUCCESS, { doc: retryDoc, notice: '已保存' })
  assert.equal(final.rev, 46)
  assert.equal(final.writeStatus, WRITE_SUCCEEDED)
  assert.equal(Object.hasOwn(final.drafts, 't1'), false)
  assert.deepEqual(orphanDraftIds(final), ['t3'])
  assert.equal(final.selectedId, 't1')

  // 冲突新基线恰好等于本地草稿：自动追平，不保留伪脏草稿。
  let same = loaded([term('t1', 'Alpha', { note: '旧' })])
  same = step(same, A.NOTE_EDIT, { id: 't1', text: '新版本' })
  same = step(same, A.SAVE_REQUEST, { id: 't1' })
  const sameConflict = step(same, A.WRITE_CONFLICT, { doc: makeDoc([term('t1', 'Alpha', { note: '新版本' })], 43) })
  assert.deepEqual(sameConflict.drafts, {})
  assert.equal(isNoteDirty(sameConflict, 't1'), false)
  assert.equal(sameConflict.writeStatus, WRITE_CONFLICT)
  assert.equal(sameConflict.rev, 43)

  // 无 doc 的 409：保持本地树/草稿，仅标记冲突并释放 saving；畸形 doc 不应错误结算。
  let nodoc = loaded([term('t1', 'Alpha', { note: '旧' })])
  nodoc = step(nodoc, A.NOTE_EDIT, { id: 't1', text: '本地保留' })
  nodoc = step(nodoc, A.SAVE_REQUEST, { id: 't1' })
  assert.equal(step(nodoc, A.WRITE_CONFLICT, { doc: { terms: 'bad' }, notice: '坏载荷' }), nodoc)
  const nodocConflict = step(nodoc, A.WRITE_CONFLICT, { notice: '冲突，无新文档' })
  assert.equal(nodocConflict.saving, null)
  assert.equal(nodocConflict.writeStatus, WRITE_CONFLICT)
  assert.equal(nodocConflict.writeErrorCode, 'TERMS_CONFLICT')
  assert.equal(nodocConflict.rev, 41)
  assert.equal(nodocConflict.drafts.t1, '本地保留')
  assert.equal(nodocConflict.terms[0].note, '旧')
  assert.equal(nodocConflict.notice, '冲突，无新文档')
  assert.equal(step(nodocConflict, A.WRITE_CONFLICT, { notice: '迟到' }), nodocConflict)
})

test('加载生命周期与 LOAD_SUCCESS 基线清理（失效选择、重复 staged、相等草稿）', () => {
  let s = initialLifecycleState(CWD)
  s = step(s, A.LOAD_REQUEST)
  assert.equal(s.loadStatus, 'loading')
  assert.equal(step(s, A.LOAD_REQUEST), s)
  const failed = step(s, A.LOAD_FAILURE, { error: 'disk down' })
  assert.equal(failed.loadStatus, 'error')
  assert.equal(failed.loadError, 'disk down')
  assert.equal(step(failed, A.LOAD_FAILURE, {}).loadError, 'load failed')
  const again = step(failed, A.LOAD_REQUEST)
  assert.equal(again.loadStatus, 'loading')
  assert.equal(again.loadError, '')
  assert.equal(step(again, A.LOAD_SUCCESS, { doc: { version: 1 } }), again)
  let ready = step(again, A.LOAD_SUCCESS, { doc: makeDoc([term('t1', 'Alpha')], 7), file: FILE })
  assert.equal(ready.loadStatus, 'ready')
  assert.equal(ready.rev, 7)
  assert.equal(ready.file, FILE)
  assert.equal(step(ready, A.LOAD_REQUEST), ready)
  const forced = step(ready, A.LOAD_REQUEST, { force: true })
  assert.equal(forced.loadStatus, 'loading')
  const staleLoading = step(forced, A.LOAD_SUCCESS, { doc: makeDoc([term('t1', 'Alpha')], 8) })
  assert.equal(staleLoading.rev, 8)

  // 旧状态里选中/聚焦 t3/t2，暂存与 incoming 重名或保留；草稿相等则追平。
  let old = loaded([term('t1', 'Alpha', { note: '旧一' }), term('t2', 'Beta', { note: '旧二' }), term('t3', 'Gamma')], 41)
  old = step(old, A.SELECT_SET, { id: 't3' })
  old = step(old, A.FOCUS_SET, { id: 't2' })
  old = step(old, A.NOTE_EDIT, { id: 't1', text: '服务端新一' })
  old = step(old, A.NOTE_EDIT, { id: 't2', text: '仍不同的本地二' })
  old = staged(old, 'zeta', 's1', 1)
  old = staged(old, 'Delta', 's2', 2)
  old = staged(old, 'Epsilon', 's3', 3)
  assert.deepEqual(old.staged.map((item) => item.term), ['zeta', 'Delta', 'Epsilon'])
  const incoming = makeDoc([
    term('t1', 'Alpha', { note: '服务端新一' }),
    term('t2', 'Beta', { note: '服务端新二' }),
    term('t4', 'Delta'),
    term('t5', 'Zeta'),
  ], 43)
  const refreshed = step(old, A.LOAD_SUCCESS, { doc: incoming, file: FILE })
  assert.deepEqual(refreshed.terms.map((item) => item.id), ['t1', 't2', 't4', 't5'])
  assert.equal(refreshed.rev, 43)
  assert.deepEqual(Object.keys(refreshed.drafts), ['t2'])
  assert.equal(refreshed.drafts.t2, '仍不同的本地二')
  assert.deepEqual(refreshed.staged.map((item) => item.id), ['s3'])
  assert.equal(refreshed.selectedId, null)
  assert.equal(refreshed.focusId, 't2')
  assert.equal(JSON.stringify(old.terms.map((item) => item.id)), '["t1","t2","t3"]')
})

test('面板卸载/重挂只切 panelMounted：草稿、暂存、pending 与在途保存全部保留', () => {
  let s = loaded([term('t1', 'Alpha', { note: '基线一' }), term('t2', 'Beta')])
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '卸载前草稿' })
  s = staged(s, '卸载前暂存', 's1', 2, { notice: '已暂存' })
  s = step(s, A.COLLECT_TEXT_SET, { text: '手动输入' })
  s = step(s, A.PENDING_SET, { pending: { sessionId: 'sess-a', messageId: 'msg-a', turn: 2, quote: '引用' }, notice: '待收词' })
  s = step(s, A.SAVE_REQUEST, { id: 't1' })
  const unmounted = step(s, A.PANEL_UNMOUNT)
  assert.notEqual(unmounted, s)
  assert.equal(unmounted.panelMounted, false)
  assert.deepEqual({ ...unmounted, panelMounted: true }, s)
  assert.equal(step(unmounted, A.PANEL_UNMOUNT), unmounted)
  const remounted = step(unmounted, A.PANEL_REMOUNT)
  assert.equal(remounted.panelMounted, true)
  assert.deepEqual(remounted, s)
  assert.equal(step(remounted, A.PANEL_REMOUNT), remounted)

  // 卸载期间在途响应照常结算；保存中续写的更新草稿保留；暂存/pending 不动。
  const hiddenEdit = step(unmounted, A.NOTE_EDIT, { id: 't1', text: '卸载期间续写' })
  assert.equal(hiddenEdit.panelMounted, false)
  const response = step(hiddenEdit, A.WRITE_SUCCESS, {
    doc: makeDoc([term('t1', 'Alpha', { note: '卸载前草稿' }), term('t2', 'Beta')], 42),
    file: FILE, notice: '已保存',
  })
  assert.equal(response.panelMounted, false)
  assert.equal(response.saving, null)
  assert.equal(response.rev, 42)
  assert.equal(response.drafts.t1, '卸载期间续写')
  assert.equal(response.notice, '已保存')
  assert.equal(response.staged.length, 1)
  assert.equal(response.pending.sessionId, 'sess-a')
  assert.equal(response.collectText, '手动输入')
  const reopened = step(response, A.PANEL_REMOUNT)
  assert.equal(reopened.panelMounted, true)
  assert.equal(draftOf(reopened, 't1'), '卸载期间续写')
  assert.equal(isNoteDirty(reopened, 't1'), true)
  assert.equal(canSaveNote(reopened, 't1'), true)
})

test('掌握状态请求：非法/同态忽略、在途单飞、与注意草稿互不覆盖、失败保留原状态', () => {
  let s = loaded([term('t1', 'Alpha', { status: 'draft' }), term('t2', 'Beta', { status: 'known' }), term('t3', 'Gamma', { status: 'learning' })])
  assert.equal(canRequestStatus(s, 't1', 'draft'), false)
  assert.equal(canRequestStatus(s, 't1', 'learning'), true)
  assert.equal(canRequestStatus(s, 't1', 'mastered'), false)
  assert.equal(canRequestStatus(s, 'missing', 'known'), false)
  assert.equal(step(s, A.STATUS_REQUEST, { id: 't1', status: 'mastered' }), s)
  assert.equal(step(s, A.STATUS_REQUEST, { id: 't1', status: 'draft' }), s)
  assert.equal(step(s, A.STATUS_REQUEST, { id: 'missing', status: 'known' }), s)
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '改状态时保留的草稿' })
  const pending = step(s, A.STATUS_REQUEST, { id: 't1', status: 'learning' })
  assert.deepEqual(pending.saving, { kind: 'status', targetId: 't1', status: 'learning' })
  assert.equal(pending.writeStatus, WRITE_SAVING)
  assert.equal(pending.drafts.t1, '改状态时保留的草稿')
  assert.equal(step(pending, A.STATUS_REQUEST, { id: 't1', status: 'known' }), pending)
  assert.equal(step(pending, A.SAVE_REQUEST, { id: 't1' }), pending)
  // 成功响应改状态，同时保留本地脏草稿（响应 note 与之前一致）。
  const learned = step(pending, A.WRITE_SUCCESS, {
    doc: makeDoc([term('t1', 'Alpha', { status: 'learning' }), term('t2', 'Beta', { status: 'known' }), term('t3', 'Gamma', { status: 'learning' })], 42),
    file: FILE, notice: '状态已更新',
  })
  assert.equal(learned.saving, null)
  assert.equal(learned.writeStatus, WRITE_SUCCEEDED)
  assert.equal(learned.terms[0].status, 'learning')
  assert.equal(learned.drafts.t1, '改状态时保留的草稿')
  assert.equal(learned.notice, '状态已更新')
  assert.equal(canRequestStatus(learned, 't1', 'learning'), false)
  assert.equal(canRequestStatus(learned, 't1', 'known'), true)
  assert.equal(canMarkKnown(learned, 't1'), true)
  // 失败：旧掌握状态不动、草稿保留、错误可见、可再次请求。
  let retryState = step(learned, A.STATUS_REQUEST, { id: 't1', status: 'draft' })
  const failed = step(retryState, A.WRITE_FAILURE, { error: 'timeout', code: 'ETIMEDOUT', notice: '状态更新失败' })
  assert.equal(failed.terms[0].status, 'learning')
  assert.equal(failed.drafts.t1, '改状态时保留的草稿')
  assert.equal(failed.writeStatus, WRITE_ERROR)
  assert.equal(failed.writeError, 'timeout')
  assert.equal(failed.writeErrorCode, 'ETIMEDOUT')
  assert.equal(failed.notice, '状态更新失败')
  assert.equal(canRequestStatus(failed, 't1', 'draft'), true)
  assert.equal(canMarkKnown(failed, 't1'), true)
  // 非法/空状态由领域规则兜底（手动构造仍发请求，但 reducer 忽略）。
  assert.equal(step(learned, A.STATUS_REQUEST, { id: 't1', status: 'mastered' }), learned)
})

test('删除节点：成功只丢弃目标草稿；失败保留节点与草稿', () => {
  let s = loaded([term('t1', 'Alpha', { note: 'A' }), term('t2', 'Beta', { note: 'B' })])
  s = step(s, A.NOTE_EDIT, { id: 't1', text: '随节点删除' })
  s = step(s, A.NOTE_EDIT, { id: 't2', text: '别的节点草稿' })
  assert.equal(step(s, A.DELETE_REQUEST, { id: 'missing' }), s)
  const pending = step(s, A.DELETE_REQUEST, { id: 't1' })
  assert.deepEqual(pending.saving, { kind: 'delete', targetId: 't1' })
  assert.equal(canRequestDelete(pending, 't2'), false)
  assert.equal(step(pending, A.DELETE_REQUEST, { id: 't2' }), pending)
  const done = step(pending, A.WRITE_SUCCESS, { doc: makeDoc([term('t2', 'Beta', { note: 'B' })], 42), file: FILE, notice: '已删除' })
  assert.equal(done.saving, null)
  assert.equal(done.writeStatus, WRITE_SUCCEEDED)
  assert.equal(done.rev, 42)
  assert.deepEqual(done.terms.map((item) => item.id), ['t2'])
  assert.equal(Object.hasOwn(done.drafts, 't1'), false)
  assert.equal(done.drafts.t2, '别的节点草稿')
  assert.equal(done.notice, '已删除')
  assert.equal(canRequestDelete(done, 't2'), true)

  const failBase = step(s, A.DELETE_REQUEST, { id: 't2' })
  const failed = step(failBase, A.WRITE_FAILURE, { error: 'denied', code: 'EACCES', notice: '删除失败' })
  assert.deepEqual(failed.terms.map((item) => item.id), ['t1', 't2'])
  assert.equal(failed.drafts.t1, '随节点删除')
  assert.equal(failed.drafts.t2, '别的节点草稿')
  assert.equal(failed.rev, 41)
  assert.equal(failed.writeStatus, WRITE_ERROR)
  assert.equal(failed.writeErrorCode, 'EACCES')
  assert.equal(canRequestDelete(failed, 't2'), true)
  const conflict = step(failBase, A.WRITE_CONFLICT, { notice: '冲突' })
  assert.equal(conflict.terms.length, 2)
  assert.equal(conflict.drafts.t1, '随节点删除')
  assert.equal(conflict.drafts.t2, '别的节点草稿')
  assert.equal(conflict.writeStatus, WRITE_CONFLICT)
  assert.equal(conflict.writeErrorCode, 'TERMS_CONFLICT')
})

test('收词 staged/pending：去重、已存在选中、移出、清空与 pending 快照', () => {
  let s = loaded([term('t1', 'Alpha'), term('t2', 'Beta', { parentId: 't1' })])
  assert.equal(canRequestCollect(s, ''), false)
  assert.equal(canRequestCollect(s, 't1'), false)
  assert.equal(step(s, A.COLLECT_REQUEST, { parentId: '' }), s)
  s = step(s, A.COLLECT_TEXT_SET, { text: '手动甲，手动乙' })
  assert.equal(s.collectText, '手动甲，手动乙')
  assert.equal(step(s, A.COLLECT_TEXT_SET, { text: '手动甲，手动乙' }), s)
  assert.equal(step(s, A.COLLECT_TEXT_SET, { text: null }).collectText, '')
  assert.equal(canRequestCollect(s, ''), true)
  assert.equal(canRequestCollect(s, 't1'), true)
  assert.equal(canRequestCollect(s, 'missing'), false)
  assert.equal(canRequestCollect(s, null), false)

  // 暂存：空文本无效；首次 ok；同名（大小写不敏感）已暂存忽略；与已有术语同名选中它。
  assert.equal(step(s, A.COLLECT_STAGE, { text: '   ', source: source(1), id: 'bad' }), s)
  const first = staged(s, '  Gamma  ', 's1', 1, { notice: '已暂存 Gamma' })
  assert.equal(first.staged.length, 1)
  assert.equal(first.staged[0].id, 's1')
  assert.equal(first.staged[0].term, 'Gamma')
  assert.equal(first.staged[0].source.quote, 'Gamma')
  assert.equal(first.notice, '已暂存 Gamma')
  assert.equal(step(first, A.COLLECT_STAGE, { text: 'gamma', source: source(2), id: 'dup' }), first)
  const existing = step(first, A.COLLECT_STAGE, { text: ' alpha ', source: source(3), id: 'e1', existsNotice: '已存在，已选中 Alpha' })
  assert.equal(existing.selectedId, 't1')
  assert.equal(existing.notice, '已存在，已选中 Alpha')
  assert.deepEqual(existing.staged.map((item) => item.id), ['s1'])
  assert.equal(step(existing, A.COLLECT_STAGE, { text: 'ALPHA', source: source(4), id: 'e2', existsNotice: '已存在，已选中 Alpha' }), existing)
  assert.equal(step(existing, A.COLLECT_STAGE, { text: 'Beta', source: source(5), id: 'e3' }).selectedId, 't2')
  const second = staged(first, 'Delta', 's2', 2)
  assert.deepEqual(second.staged.map((item) => item.id), ['s1', 's2'])
  assert.equal(second.notice, '已暂存 Gamma')
  // 移出暂存；未知 id 幂等忽略。
  assert.equal(step(second, A.COLLECT_UNSTAGE, { id: 'missing' }), second)
  const removed = step(second, A.COLLECT_UNSTAGE, { id: 's1' })
  assert.deepEqual(removed.staged.map((item) => item.id), ['s2'])
  // pending 只能通过 PENDING_SET/null 清理；入参对象被浅拷贝。
  const inputPending = { sessionId: 'sess-1', messageId: 'msg-1', turn: 3, quote: '原引用' }
  let pset = step(removed, A.PENDING_SET, { pending: inputPending, notice: '待收词来源' })
  assert.deepEqual(pset.pending, inputPending)
  assert.notEqual(pset.pending, inputPending)
  inputPending.sessionId = 'mutated'
  assert.equal(pset.pending.sessionId, 'sess-1')
  assert.equal(pset.notice, '待收词来源')
  assert.equal(step(pset, A.PENDING_SET, { pending: undefined }).pending, null)
  pset = step(pset, A.PENDING_SET, { pending: { sessionId: 'sess-2', messageId: 'msg-2', turn: '4', quote: '二' }, notice: '新来源' })
  assert.equal(pset.pending.sessionId, 'sess-2')
  // COLLECT_CLEAR 清 staged 与 pending，但不清 collectText；无事可清时保持原引用。
  const cleared = step(pset, A.COLLECT_CLEAR)
  assert.equal(cleared.pending, null)
  assert.deepEqual(cleared.staged, [])
  assert.equal(cleared.collectText, '手动甲，手动乙')
  assert.equal(step(cleared, A.COLLECT_CLEAR), cleared)
  const onlyText = loaded([term('t1', 'Alpha')])
  const textSet = step(onlyText, A.COLLECT_TEXT_SET, { text: '只有手动文本' })
  assert.equal(step(textSet, A.COLLECT_CLEAR), textSet)
})

test('收词请求：快照与在途操作；成功只消费快照、保留新暂存/pending/输入；失败/冲突不丢', () => {
  const base = [term('t1', 'Alpha'), term('t2', 'Beta', { parentId: 't1' })]
  let s = loaded(base)
  s = staged(s, 'Gamma', 's1', 1)
  s = staged(s, 'Delta', 's2', 2)
  s = step(s, A.COLLECT_TEXT_SET, { text: '手动甲，手动乙' })
  const p1 = { sessionId: 'sess-1', messageId: 'msg-1', turn: 1, quote: '原引用' }
  s = step(s, A.PENDING_SET, { pending: p1, notice: '待收词' })
  assert.equal(step(s, A.COLLECT_REQUEST, { parentId: 'missing' }), s)
  assert.equal(step(s, A.COLLECT_REQUEST, { parentId: null }), s)
  const savingCollect = step(s, A.COLLECT_REQUEST, { parentId: 't1' })
  assert.equal(savingCollect.writeStatus, WRITE_SAVING)
  assert.equal(savingCollect.notice, '')
  assert.deepEqual(savingCollect.saving, {
    kind: 'collect', targetId: 't1', stagedIds: ['s1', 's2'],
    pending: { sessionId: 'sess-1', messageId: 'msg-1', turn: 1, quote: '原引用' },
    manualText: '手动甲，手动乙', firstKey: termKey('Gamma'),
  })
  assert.equal(savingCollect.saving.pending === p1, false)
  const snap = JSON.stringify(savingCollect)
  // 收词在途：同类及跨类写请求都被单飞忽略；暂存框/pending/手动输入/草稿操作允许。
  assert.equal(step(savingCollect, A.COLLECT_REQUEST, { parentId: '' }), savingCollect)
  assert.equal(step(savingCollect, A.STATUS_REQUEST, { id: 't1', status: 'learning' }), savingCollect)
  assert.equal(step(savingCollect, A.DELETE_REQUEST, { id: 't2' }), savingCollect)
  assert.equal(step(savingCollect, A.SAVE_REQUEST, { id: 't1' }), savingCollect)
  let inflight = staged(savingCollect, 'Epsilon', 's3', 3)
  inflight = step(inflight, A.COLLECT_TEXT_SET, { text: '稍后新输入' })
  const p2 = { sessionId: 'sess-2', messageId: 'msg-2', turn: 2, quote: '新引用' }
  inflight = step(inflight, A.PENDING_SET, { pending: p2, notice: '新来源' })
  inflight = step(inflight, A.NOTE_EDIT, { id: 't2', text: '收词期间草稿' })
  assert.equal(JSON.stringify(savingCollect), snap)
  assert.equal(inflight.saving.manualText, '手动甲，手动乙')
  const serverTerms = [
    base[0], base[1],
    term('t3', 'Gamma', { parentId: 't1' }),
    term('t4', 'Delta', { parentId: 't1' }),
    term('t5', '手动甲', { parentId: 't1' }),
    term('t6', '手动乙', { parentId: 't1' }),
  ]
  const done = step(inflight, A.WRITE_SUCCESS, { doc: makeDoc(serverTerms, 42), file: FILE, notice: '已收词' })
  assert.equal(done.saving, null)
  assert.equal(done.writeStatus, WRITE_SUCCEEDED)
  assert.equal(done.rev, 42)
  assert.equal(done.notice, '已收词')
  assert.deepEqual(done.staged.map((item) => item.id), ['s3'])
  assert.equal(done.staged[0].term, 'Epsilon')
  assert.equal(done.pending.sessionId, 'sess-2')
  assert.equal(done.pending.turn, 2)
  assert.equal(done.pending.quote, '新引用')
  assert.equal(done.collectText, '稍后新输入')
  assert.equal(done.focusId, 't3')
  assert.equal(done.selectedId, 't3')
  assert.equal(done.drafts.t2, '收词期间草稿')
  assert.equal(JSON.stringify(savingCollect), snap)

  // 无暂存、只有手动文本：成功后 pending 等于快照且暂存为空 → 自动清 pending/collectText；首词手动词被选中。
  let manual = loaded(base)
  manual = step(manual, A.COLLECT_TEXT_SET, { text: '手动甲，手动乙' })
  manual = step(manual, A.PENDING_SET, { pending: p1, notice: '待收词' })
  const manualSaving = step(manual, A.COLLECT_REQUEST, { parentId: '' })
  assert.deepEqual(manualSaving.saving, {
    kind: 'collect', targetId: null, stagedIds: [],
    pending: { sessionId: 'sess-1', messageId: 'msg-1', turn: 1, quote: '原引用' },
    manualText: '手动甲，手动乙', firstKey: termKey('手动甲'),
  })
  const manualDone = step(manualSaving, A.WRITE_SUCCESS, {
    doc: makeDoc([...base, term('m1', '手动甲'), term('m2', '手动乙')], 42), file: FILE, notice: '已收词',
  })
  assert.deepEqual(manualDone.staged, [])
  assert.equal(manualDone.pending, null)
  assert.equal(manualDone.collectText, '')
  assert.equal(manualDone.focusId, 'm1')
  assert.equal(manualDone.selectedId, 'm1')
  assert.equal(manualDone.notice, '已收词')
  // 暂存为空但 pending 已被在途改成不等的新值：保留新 pending（不能按旧快照清掉）。
  let newPending = step(manual, A.COLLECT_REQUEST, { parentId: '' })
  newPending = step(newPending, A.PENDING_SET, { pending: p2, notice: '新来源' })
  const keptPending = step(newPending, A.WRITE_SUCCESS, { doc: makeDoc([...base, term('m1', '手动甲'), term('m2', '手动乙')], 42), file: FILE })
  assert.equal(keptPending.pending.sessionId, 'sess-2')
  assert.deepEqual(keptPending.staged, [])
  assert.equal(keptPending.collectText, '')
  assert.equal(keptPending.notice, '')

  // 收词失败：不应用任何服务端 doc、保留全部本地暂存/pending/输入/草稿、不自动重试。
  let fail = step(manualSaving, A.WRITE_FAILURE, { error: 'offline', code: 'E_NET', notice: '收词失败' })
  assert.equal(fail.saving, null)
  assert.equal(fail.writeStatus, WRITE_ERROR)
  assert.equal(fail.rev, 41)
  assert.deepEqual(fail.terms.map((item) => item.id), ['t1', 't2'])
  assert.equal(fail.pending.sessionId, 'sess-1')
  assert.equal(fail.collectText, '手动甲，手动乙')
  assert.equal(fail.notice, '收词失败')
  assert.equal(canRequestCollect(fail, ''), true)
  // 收词冲突：409 带最新 doc，重复项（t2 已存在）从暂存剔除；不发自动重试，保留其余暂存与输入。
  let conflictBase = loaded([term('t1', 'Alpha'), term('t2', 'Beta')])
  conflictBase = staged(conflictBase, 'Gamma', 's1', 1)
  conflictBase = staged(conflictBase, 'Delta', 's2', 2)
  conflictBase = step(conflictBase, A.COLLECT_TEXT_SET, { text: '手动甲' })
  conflictBase = step(conflictBase, A.PENDING_SET, { pending: p1, notice: '待收词' })
  const conflictSaving = step(conflictBase, A.COLLECT_REQUEST, { parentId: '' })
  const conflict = step(conflictSaving, A.WRITE_CONFLICT, {
    doc: makeDoc([term('t1', 'Alpha'), term('t2', 'Beta'), term('t3', 'Gamma')], 46),
    file: FILE, notice: '冲突，请确认后重试',
  })
  assert.equal(conflict.saving, null)
  assert.equal(conflict.writeStatus, WRITE_CONFLICT)
  assert.equal(conflict.writeErrorCode, 'TERMS_CONFLICT')
  assert.equal(conflict.rev, 46)
  assert.equal(conflict.notice, '冲突，请确认后重试')
  assert.deepEqual(conflict.terms.map((item) => item.id), ['t1', 't2', 't3'])
  assert.deepEqual(conflict.staged.map((item) => item.id), ['s2'])
  assert.equal(conflict.pending.sessionId, 'sess-1')
  assert.equal(conflict.collectText, '手动甲')
  assert.equal(canRequestCollect(conflict, ''), true)
})

test('写放大实测（Node 合成数据 + 内存 mock；稳定字节/计数，不断言耗时）', async () => {
  assert.equal(utf8Bytes(APPEND_TEXT), 108)
  const empty = await measureEmptyInit()
  assert.deepEqual(empty, { diskBytes: 67, getResponseBytes: 121, getRequests: 1 })

  const sizes = [10, 100, 500, 1000]
  const bands = {
    10: { notePost: [8300, 8420], noteDisk: [9820, 9980], statusPost: [8200, 8330], statusDisk: [9720, 9870], collectPost: [8400, 8510], collectDisk: [9990, 10150], cumPost: [88500, 90100], cumDisk: [103500, 105500] },
    100: { notePost: [82700, 83700], noteDisk: [98100, 99300], statusPost: [82600, 83600], statusDisk: [98000, 99200], collectPost: [82800, 83800], collectDisk: [98200, 99500], cumPost: [832000, 844000], cumDisk: [986000, 999000] },
    500: { notePost: [415000, 421000], noteDisk: [492000, 498000], statusPost: [414000, 420000], statusDisk: [491000, 498000], collectPost: [415000, 421000], collectDisk: [492000, 498000], cumPost: [4.15e6, 4.21e6], cumDisk: [4.92e6, 4.99e6] },
    1000: { notePost: [832000, 843000], noteDisk: [987000, 998000], statusPost: [832000, 843000], statusDisk: [987000, 998000], collectPost: [832000, 843000], collectDisk: [987000, 998000], cumPost: [8.32e6, 8.43e6], cumDisk: [9.87e6, 9.98e6] },
  }
  const rows = []
  for (const n of sizes) rows.push(await measureSize(n))
  rows.forEach((row, index) => {
    const n = sizes[index]
    const band = bands[n]
    const inBand = (value, [lo, hi], label) => assert.ok(value >= lo && value <= hi, `N=${n} ${label}=${value} 不在稳定范围 ${lo}..${hi}`)
    assert.equal(row.N, n)
    assert.equal(row.shape.termCount, n)
    assert.equal(row.shape.distinctTermCount, n)
    assert.equal(row.shape.sourceCount, n)
    assert.equal(row.shape.avgNoteChars > 150 && row.shape.avgNoteChars < 170, true)
    assert.equal(row.initial.getRequests, 1)
    assert.equal(row.initial.diskBytes, prettyDiskBytes(createSyntheticDoc({ count: n, seed: 1600000000, noteChars: 160, rev: 41 })))
    assert.equal(row.initial.getResponseBytes < row.initial.diskBytes, true)
    assert.equal(row.initial.noteShareOfDiskPct > 46 && row.initial.noteShareOfDiskPct < 50, true)

    const note = row.noteSingle
    assert.equal(note.effectiveBytes, 108)
    assert.equal(note.getRequests, 0)
    assert.equal(note.postRequests, 1)
    assert.equal(note.diskWrites, 1)
    inBand(note.requestBytes, band.notePost, 'note POST')
    inBand(note.diskBytes, band.noteDisk, 'note disk')
    assert.equal(note.diskBytes > note.requestBytes, true)
    assert.ok(Math.abs(note.requestAmplification - note.requestBytes / 108) < 0.051)
    assert.ok(Math.abs(note.diskAmplification - note.diskBytes / 108) < 0.051)
    assert.ok(note.requestAmplification > 75)

    const status = row.statusSingle
    assert.equal(status.effectiveBytes, 3)
    assert.equal(status.getRequests, 0)
    assert.equal(status.postRequests, 1)
    assert.equal(status.diskWrites, 1)
    inBand(status.requestBytes, band.statusPost, 'status POST')
    inBand(status.diskBytes, band.statusDisk, 'status disk')
    assert.ok(status.requestBytes < note.requestBytes)
    assert.ok(status.requestAmplification > note.requestAmplification * 30)

    const collect = row.collectSingle
    assert.equal(collect.effectiveBytes, 195)
    assert.equal(collect.manualInputBytes, 18)
    assert.equal(collect.getRequests, 0)
    assert.equal(collect.postRequests, 1)
    assert.equal(collect.diskWrites, 1)
    inBand(collect.requestBytes, band.collectPost, 'collect POST')
    inBand(collect.diskBytes, band.collectDisk, 'collect disk')
    assert.ok(collect.requestAmplification > 40)

    const cum = row.cumulative
    assert.equal(cum.saves, 10)
    assert.equal(cum.effectiveBytes, 1211)
    assert.equal(cum.totalGetRequests, 1)
    assert.equal(cum.batchGetRequests, 0)
    assert.equal(cum.batchPostRequests, 10)
    assert.equal(cum.batchDiskWrites, 10)
    assert.equal(cum.perSaveRequestBytes.length, 10)
    assert.equal(cum.perSaveDiskBytes.length, 10)
    assert.equal(cum.requestBytes, cum.perSaveRequestBytes.reduce((sum, value) => sum + value, 0))
    assert.equal(cum.diskBytes, cum.perSaveDiskBytes.reduce((sum, value) => sum + value, 0))
    assert.equal(cum.diskBytes > cum.requestBytes, true)
    assert.equal(cum.finalDiskBytes, cum.perSaveDiskBytes[cum.perSaveDiskBytes.length - 1])
    assert.equal(cum.finalDiskBytes, row.initial.diskBytes + 1211)
    assert.equal(cum.initialDiskBytes, row.initial.diskBytes)
    for (let i = 1; i < 10; i += 1) {
      assert.ok(cum.perSaveRequestBytes[i] > cum.perSaveRequestBytes[i - 1])
      assert.ok(cum.perSaveDiskBytes[i] > cum.perSaveDiskBytes[i - 1])
    }
    inBand(cum.requestBytes, band.cumPost, 'cumulative POST')
    inBand(cum.diskBytes, band.cumDisk, 'cumulative disk')
    assert.ok(cum.requestAmplification > 70)
    assert.ok(cum.totalRequestOverFinalFile >= 8 && cum.totalRequestOverFinalFile <= 8.6)
    assert.ok(cum.totalDiskWrittenOverFinalFile >= 9.4 && cum.totalDiskWrittenOverFinalFile <= 10.2)
  })
  // 整树字节随 N 近似线性；4 个量级样本的倍率不应异常。
  const ratioPost = rows[3].noteSingle.requestBytes / rows[1].noteSingle.requestBytes
  const ratioDisk = rows[3].noteSingle.diskBytes / rows[1].noteSingle.diskBytes
  const ratioInit = rows[3].initial.diskBytes / rows[1].initial.diskBytes
  for (const ratio of [ratioPost, ratioDisk, ratioInit]) assert.ok(ratio > 9.7 && ratio < 10.4, `N1000/N100 倍率=${ratio}`)

  // rev 冲突：409 自带当前 doc → 刷新基线与重试都不额外 GET；409 不写盘；重试才写一次。
  for (const n of [10, 1000]) {
    const c = await measureConflict(n)
    const expected = rows[sizes.indexOf(n)]
    assert.equal(c.N, n)
    assert.equal(c.loadGetRequests, 1)
    assert.equal(c.conflictPostRequests, 1)
    assert.equal(c.conflictGetRequests, 0)
    assert.equal(c.conflictDiskWrites, 0)
    assert.equal(c.conflictDiskBytes, 0)
    assert.equal(c.conflictRequestBytes, expected.noteSingle.requestBytes)
    assert.equal(c.conflictResponseBytes > c.conflictRequestBytes, true)
    assert.equal(c.refreshedFromConflictPayload, true)
    assert.equal(c.clientRevAfterConflict, c.externalRev)
    assert.equal(c.externalRev, 42)
    assert.equal(c.getsBeforeRetry, 1)
    assert.equal(c.retryPostRequests, 1)
    assert.equal(c.retryGetRequests, 0)
    assert.equal(c.retryEffectiveBytes, 108)
    assert.equal(c.retryRequestBytes > c.conflictRequestBytes, true)
    assert.equal(c.retryDiskBytes, expected.noteSingle.diskBytes + 20)
    assert.equal(c.totalGetRequests, 1)
    assert.equal(c.totalPostRequests, 2)
    assert.equal(c.totalDiskWrites, 1)
    assert.equal(c.totalConflictResponses, 1)
    assert.equal(c.finalClientRev, c.externalRev + 1)
    assert.equal(c.finalServerRev, c.finalClientRev)
    assert.ok(c.retryRequestBytes > 8000)
  }
})
