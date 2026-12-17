#!/usr/bin/env node
/**
 * WS3 写放大 / 生命周期基准（Node ESM，无网络、无第三方依赖）。
 *
 * 测量性质：真实 createTermsStore + createTermsRepository + createHttpTransport，
 * 只把最外层 fetchImpl 换成内存 mock；数据由 src/client/perf/estimate.cjs 确定性合成。
 * 请求体字节 = 真实 transport JSON.stringify(payload) 的 UTF-8 长度；
 * 写盘字节 = 与 Host writeDoc 同公式的 JSON.stringify(nextDoc, null, 2) + '\n' 的 UTF-8 长度，
 * 不是真机文件系统 I/O，也不是真实 DOM/React 渲染测量。
 *
 * 用法：node tools/bench-ws3.mjs            打印 Markdown
 *       node tools/bench-ws3.mjs --json     打印 JSON
 */
import os from 'node:os'
import process from 'node:process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import { normalizeDoc } from '../index.js'

const require = createRequire(import.meta.url)
const { createTermsStore } = require('../src/client/state/store.cjs')
const { createTermsRepository } = require('../src/client/data/termsRepository.cjs')
const { createHttpTransport } = require('../src/client/data/httpTransport.cjs')
const { utf8Bytes, compactJsonBytes, prettyDiskBytes, safeRatio, round, durationStats } = require('../src/client/perf/metrics.cjs')
const { createSyntheticDoc, describeSyntheticDoc } = require('../src/client/perf/estimate.cjs')

const CWD = 'D:/synthetic/ws3-bench'
const FILE = `${CWD}/.dsh/terms/terms.json`
const MOCK_BASE = 'http://terms.invalid/api/dsh-terms/tree'
const STAMP = '2026-12-17T00:00:00.000Z'
const EXTERNAL_STAMP = '2026-12-17T00:00:05.000Z'
const SEED = 1600000000
const NOTE_CHARS = 160
const SIZES = [10, 100, 500, 1000]
const LAYOUT_SIZES = [1, 10, 100, 1000]
const SAVE_COUNT = 10
const APPEND_TEXT = '；新增理解：在保存边界先做纯状态判定，再验证落盘字节是否随整树线性增长。'
const BATCH_APPENDS = Array.from({ length: SAVE_COUNT }, (_, i) => `；第${i + 1}次补充：把今日的概念、例子与仍待验证的假设记在同一个节点里，稍后再回来复习。`)
const ADD_MANUAL_TEXT = '写放大观测项'
const t = (key) => key

function invariant(condition, message) {
  if (!condition) throw new Error(`bench invariant failed: ${message}`)
}

class MockResponse {
  constructor(status, body) {
    this.status = status
    this.ok = status >= 200 && status < 300
    this._body = body
  }
  async json() { return JSON.parse(this._body) }
  async text() { return this._body }
}

function emptyCounters() {
  return {
    getRequests: 0, postRequests: 0, diskWrites: 0, conflictResponses: 0,
    getResponseBytes: 0, postRequestBytes: 0, postResponseBytes: 0, diskWriteBytes: 0,
  }
}

function diffCounters(before, after) {
  const out = {}
  Object.keys(after).forEach((key) => { out[key] = after[key] - before[key] })
  return out
}

/**
 * 内存版 Host + 真实客户端 store/repository/transport。
 * mock fetch 只模拟 GET/POST 的 JSON 契约、rev 比较、normalizeDoc 与 pretty 落盘字节。
 */
function makeHarness(initialDoc) {
  const counters = emptyCounters()
  const server = { doc: structuredClone(normalizeDoc(initialDoc)), file: FILE }
  const timings = { parseRequestMs: [], normalizeMs: [], diskStringifyMs: [], responseStringifyMs: [] }
  let seq = 0

  async function mockFetch(url, init) {
    invariant(typeof url === 'string' && url.startsWith('http://terms.invalid/'), 'mock fetch must never hit a real URL')
    invariant(init && init.method, 'request init required')
    if (init.method === 'GET') {
      invariant(url === `${MOCK_BASE}?cwd=${encodeURIComponent(CWD)}`, 'GET url/cwd shape')
      counters.getRequests += 1
      const body = JSON.stringify({ ok: true, file: server.file, doc: server.doc })
      counters.getResponseBytes += utf8Bytes(body)
      return new MockResponse(200, body)
    }
    invariant(init.method === 'POST', 'only GET/POST are expected')
    invariant(url === MOCK_BASE, 'POST url shape')
    invariant(typeof init.body === 'string', 'transport must pass a serialized body')
    const t0 = performance.now()
    const raw = init.body
    const payload = JSON.parse(raw)
    const t1 = performance.now()
    const incoming = normalizeDoc(payload.doc)
    const t2 = performance.now()
    counters.postRequests += 1
    counters.postRequestBytes += utf8Bytes(raw)
    if (incoming.rev !== server.doc.rev) {
      counters.conflictResponses += 1
      const body = JSON.stringify({
        ok: false,
        error: { code: 'TERMS_CONFLICT', message: '术语树已在别处被修改，请以返回的当前版本为准' },
        doc: server.doc,
      })
      counters.postResponseBytes += utf8Bytes(body)
      return new MockResponse(409, body)
    }
    const next = { version: 1, rev: server.doc.rev + 1, updatedAt: STAMP, terms: incoming.terms }
    const diskText = JSON.stringify(next, null, 2) + '\n'
    const diskBytes = utf8Bytes(diskText)
    const t3 = performance.now()
    counters.diskWrites += 1
    counters.diskWriteBytes += diskBytes
    server.doc = structuredClone(next)
    const body = JSON.stringify({ ok: true, file: server.file, doc: next })
    counters.postResponseBytes += utf8Bytes(body)
    const t4 = performance.now()
    timings.parseRequestMs.push(t1 - t0)
    timings.normalizeMs.push(t2 - t1)
    timings.diskStringifyMs.push(t3 - t2)
    timings.responseStringifyMs.push(t4 - t3)
    return new MockResponse(200, body)
  }

  const transport = createHttpTransport({ baseUrl: MOCK_BASE, fetchImpl: mockFetch })
  const repository = createTermsRepository({ transport })
  const store = createTermsStore({
    repository,
    now: () => STAMP,
    makeId: () => `t_mock_${(++seq).toString(36).padStart(4, '0')}`,
  })
  return { store, server, counters, timings, transport, repository }
}

async function measured(harness, fn) {
  const before = Object.assign({}, harness.counters)
  const started = performance.now()
  const value = await fn()
  const ms = performance.now() - started
  return { value, ms, usage: diffCounters(before, harness.counters) }
}

async function loadFresh(harness) {
  const load = await measured(harness, () => harness.store.load(CWD, true))
  invariant(load.value === true, 'load should succeed')
  invariant(load.usage.getRequests === 1 && load.usage.postRequests === 0, 'initial load is exactly one GET')
  return load
}

function pickNoteTarget(doc) {
  const terms = doc.terms
  return terms.find((term) => term.status !== 'draft') || terms[0]
}

function pickStatusTarget(doc) {
  const draft = doc.terms.find((term) => term.status === 'draft')
  if (draft) return { term: draft, toStatus: 'learning' }
  const learning = doc.terms.find((term) => term.status === 'learning')
  if (learning) return { term: learning, toStatus: 'known' }
  const known = doc.terms.find((term) => term.status === 'known')
  if (known) return { term: known, toStatus: 'learning' }
  return null
}

function pct(part, whole) {
  const ratio = safeRatio(part, whole)
  return ratio == null ? null : round(ratio * 100, 1)
}

async function measureSize(n) {
  const synthetic = createSyntheticDoc({ count: n, seed: SEED, noteChars: NOTE_CHARS, rev: 41 })
  const shape = describeSyntheticDoc(synthetic)
  const appendBytes = utf8Bytes(APPEND_TEXT)

  // A. 单次笔记保存（追加固定文本）
  const hNote = makeHarness(synthetic)
  const initialDiskBytes = prettyDiskBytes(hNote.server.doc)
  const loadNote = await loadFresh(hNote)
  const target = pickNoteTarget(hNote.store.get(CWD))
  invariant(target && target.status !== 'draft', 'note target should not auto-promote status')
  const oldNote = target.note
  const newNote = oldNote + APPEND_TEXT
  const noteSave = await measured(hNote, () => hNote.store.saveNote(CWD, target.id, newNote, { mode: 'save', t }))
  invariant(noteSave.value && noteSave.value.ok === true && noteSave.value.found === true, `note save at N=${n} must succeed`)
  invariant(noteSave.usage.postRequests === 1 && noteSave.usage.getRequests === 0 && noteSave.usage.diskWrites === 1, 'one note save is one POST + one disk write')
  const noteDocAfter = hNote.store.get(CWD)
  invariant(noteDocAfter.rev === 42 && noteDocAfter.terms.find((term) => term.id === target.id).note === newNote, 'note save applies doc')
  const noteSingle = {
    targetId: target.id,
    effectiveBytes: appendBytes,
    requestBytes: noteSave.usage.postRequestBytes,
    diskBytes: noteSave.usage.diskWriteBytes,
    responseBytes: noteSave.usage.postResponseBytes,
    getRequests: noteSave.usage.getRequests,
    postRequests: noteSave.usage.postRequests,
    diskWrites: noteSave.usage.diskWrites,
    requestAmplification: round(safeRatio(noteSave.usage.postRequestBytes, appendBytes), 1),
    diskAmplification: round(safeRatio(noteSave.usage.diskWriteBytes, appendBytes), 1),
    totalMs: round(noteSave.ms, 3),
  }

  // B. 单次改状态（draft -> learning 等，选实际状态差）
  const hStatus = makeHarness(synthetic)
  await loadFresh(hStatus)
  const statusPick = pickStatusTarget(hStatus.store.get(CWD))
  invariant(statusPick, 'a status target exists')
  const statusFrom = statusPick.term.status
  const statusEffective = Math.abs(utf8Bytes(statusPick.toStatus) - utf8Bytes(statusFrom))
  const statusSave = await measured(hStatus, () => hStatus.store.setStatus(CWD, statusPick.term.id, statusPick.toStatus, t))
  invariant(statusSave.value && statusSave.value.ok === true && statusSave.value.found === true, `status save at N=${n} must succeed`)
  invariant(statusSave.usage.postRequests === 1 && statusSave.usage.diskWrites === 1 && statusSave.usage.getRequests === 0, 'one status change is one POST + one disk write')
  const statusSingle = {
    targetId: statusPick.term.id,
    from: statusFrom,
    to: statusPick.toStatus,
    effectiveBytes: statusEffective,
    requestBytes: statusSave.usage.postRequestBytes,
    diskBytes: statusSave.usage.diskWriteBytes,
    responseBytes: statusSave.usage.postResponseBytes,
    getRequests: statusSave.usage.getRequests,
    postRequests: statusSave.usage.postRequests,
    diskWrites: statusSave.usage.diskWrites,
    requestAmplification: round(safeRatio(statusSave.usage.postRequestBytes, statusEffective), 1),
    diskAmplification: round(safeRatio(statusSave.usage.diskWriteBytes, statusEffective), 1),
    totalMs: round(statusSave.ms, 3),
  }

  // C. 手动收词新增 1 个术语（single-flight 整树保存）
  const hCollect = makeHarness(synthetic)
  await loadFresh(hCollect)
  const beforeIds = new Set(hCollect.server.doc.terms.map((term) => term.id))
  const collectSave = await measured(hCollect, () => hCollect.store.addCollected(CWD, '', ADD_MANUAL_TEXT, t))
  invariant(collectSave.value === true, `addCollected at N=${n} must succeed`)
  invariant(collectSave.usage.postRequests === 1 && collectSave.usage.diskWrites === 1 && collectSave.usage.getRequests === 0, 'one collect add is one POST + one disk write')
  const addedTerms = hCollect.server.doc.terms.filter((term) => !beforeIds.has(term.id))
  invariant(addedTerms.length === 1, 'exactly one synthetic term is created')
  const addedBytes = compactJsonBytes(addedTerms[0])
  const collectSingle = {
    newTermId: addedTerms[0].id,
    effectiveBytes: addedBytes,
    manualInputBytes: utf8Bytes(ADD_MANUAL_TEXT),
    requestBytes: collectSave.usage.postRequestBytes,
    diskBytes: collectSave.usage.diskWriteBytes,
    responseBytes: collectSave.usage.postResponseBytes,
    getRequests: collectSave.usage.getRequests,
    postRequests: collectSave.usage.postRequests,
    diskWrites: collectSave.usage.diskWrites,
    requestAmplification: round(safeRatio(collectSave.usage.postRequestBytes, addedBytes), 1),
    diskAmplification: round(safeRatio(collectSave.usage.diskWriteBytes, addedBytes), 1),
    totalMs: round(collectSave.ms, 3),
  }

  // D. 连续 10 次显式保存（同一节点逐次追加，整树重写累计）
  const hBatch = makeHarness(synthetic)
  const batchLoad = await loadFresh(hBatch)
  const batchTarget = pickNoteTarget(hBatch.store.get(CWD))
  invariant(batchTarget && batchTarget.status !== 'draft', 'batch target should stay non-draft')
  let cumulativeNote = batchTarget.note
  let totalEffectiveBytes = 0
  const batchDurations = []
  const perSaveRequestBytes = []
  const perSaveDiskBytes = []
  const beforeBatch = Object.assign({}, hBatch.counters)
  for (let i = 0; i < SAVE_COUNT; i += 1) {
    const piece = BATCH_APPENDS[i]
    cumulativeNote += piece
    totalEffectiveBytes += utf8Bytes(piece)
    const call = await measured(hBatch, () => hBatch.store.saveNote(CWD, batchTarget.id, cumulativeNote, { mode: 'save', t }))
    invariant(call.value && call.value.ok === true, `batch save #${i + 1} at N=${n} must succeed`)
    invariant(call.usage.postRequests === 1 && call.usage.diskWrites === 1 && call.usage.getRequests === 0, 'each batch save is one POST + one disk write')
    batchDurations.push(call.ms)
    perSaveRequestBytes.push(call.usage.postRequestBytes)
    perSaveDiskBytes.push(call.usage.diskWriteBytes)
  }
  const batchUsage = diffCounters(beforeBatch, hBatch.counters)
  invariant(batchUsage.postRequests === SAVE_COUNT && batchUsage.diskWrites === SAVE_COUNT && batchUsage.getRequests === 0, 'batch does not refetch')
  const batchDuration = durationStats(batchDurations)
  const cumulative = {
    saves: SAVE_COUNT,
    effectiveBytes: totalEffectiveBytes,
    requestBytes: batchUsage.postRequestBytes,
    diskBytes: batchUsage.diskWriteBytes,
    responseBytes: batchUsage.postResponseBytes,
    initialDiskBytes,
    finalDiskBytes: perSaveDiskBytes[perSaveDiskBytes.length - 1],
    requestAmplification: round(safeRatio(batchUsage.postRequestBytes, totalEffectiveBytes), 1),
    diskAmplification: round(safeRatio(batchUsage.diskWriteBytes, totalEffectiveBytes), 1),
    totalRequestOverFinalFile: round(safeRatio(batchUsage.postRequestBytes, perSaveDiskBytes[perSaveDiskBytes.length - 1]), 2),
    totalDiskWrittenOverFinalFile: round(safeRatio(batchUsage.diskWriteBytes, perSaveDiskBytes[perSaveDiskBytes.length - 1]), 2),
    totalGetRequests: batchLoad.usage.getRequests + batchUsage.getRequests,
    batchGetRequests: batchUsage.getRequests,
    batchPostRequests: batchUsage.postRequests,
    batchDiskWrites: batchUsage.diskWrites,
    perSaveRequestBytes,
    perSaveDiskBytes,
    saveMs: {
      medianMs: round(batchDuration.medianMs, 3), p95Ms: round(batchDuration.p95Ms, 3),
      minMs: round(batchDuration.minMs, 3), maxMs: round(batchDuration.maxMs, 3),
    },
  }
  const diskTiming = durationStats(hBatch.timings.diskStringifyMs)
  const saveTiming = {
    saveMs: cumulative.saveMs,
    hostMockDiskStringifyMs: { medianMs: round(diskTiming.medianMs, 3), p95Ms: round(diskTiming.p95Ms, 3) },
  }

  const initial = {
    diskBytes: initialDiskBytes,
    getResponseBytes: loadNote.usage.getResponseBytes,
    getRequests: loadNote.usage.getRequests,
    noteBytes: shape.avgNoteBytes * shape.termCount,
    noteShareOfDiskPct: pct(shape.avgNoteBytes * shape.termCount, initialDiskBytes),
  }
  return { N: n, shape, initial, noteSingle, statusSingle, collectSingle, cumulative, saveTiming }
}

async function measureEmptyInit() {
  const emptyDoc = { version: 1, rev: 0, updatedAt: null, terms: [] }
  const harness = makeHarness(emptyDoc)
  const diskBytes = prettyDiskBytes(harness.server.doc)
  const load = await loadFresh(harness)
  return { diskBytes, getResponseBytes: load.usage.getResponseBytes, getRequests: load.usage.getRequests }
}

async function measureConflict(n) {
  const synthetic = createSyntheticDoc({ count: n, seed: SEED, noteChars: NOTE_CHARS, rev: 41 })
  const harness = makeHarness(synthetic)
  const load = await loadFresh(harness)
  const clientTarget = pickNoteTarget(harness.store.get(CWD))
  invariant(clientTarget && clientTarget.status !== 'draft', 'conflict target should not auto-promote')
  const other = harness.server.doc.terms.find((term) => term.id !== clientTarget.id)
  invariant(other, 'another term exists for the external writer')
  // 另一个写入者：直接改服务端 mock 状态并让 rev 前进；不计入本客户端测量。
  const external = structuredClone(harness.server.doc)
  external.rev += 1
  external.updatedAt = EXTERNAL_STAMP
  const altered = external.terms.find((term) => term.id === other.id)
  altered.note = `${altered.note}[另一窗口追加]`
  altered.updatedAt = EXTERNAL_STAMP
  harness.server.doc = external
  const externalRev = external.rev

  const newNote = clientTarget.note + APPEND_TEXT
  const attempt = await measured(harness, () => harness.store.saveNote(CWD, clientTarget.id, newNote, { mode: 'save', t }))
  invariant(attempt.value && attempt.value.ok === false && attempt.value.found === true, 'stale rev save must report conflict')
  invariant(attempt.usage.getRequests === 0 && attempt.usage.postRequests === 1 && harness.counters.conflictResponses === 1, 'conflict is one POST, zero GET')
  invariant(attempt.usage.diskWrites === 0 && attempt.usage.diskWriteBytes === 0, 'conflict must not write disk')
  const afterConflict = harness.store.get(CWD)
  invariant(afterConflict.rev === externalRev && afterConflict.writeStatus === 'conflict', 'conflict refreshes doc from 409 payload without refetch')
  invariant(afterConflict.writeErrorCode === 'TERMS_CONFLICT', 'conflict error code surfaces')
  invariant(afterConflict.terms.find((term) => term.id === other.id).note === altered.note, 'client doc is the refreshed server doc')
  const clientRevAfterConflict = afterConflict.rev
  const getsBeforeRetry = harness.counters.getRequests

  const retry = await measured(harness, () => harness.store.saveNote(CWD, clientTarget.id, newNote, { mode: 'save', t }))
  invariant(retry.value && retry.value.ok === true, 'retry after refresh must succeed')
  invariant(retry.usage.getRequests === 0 && retry.usage.postRequests === 1 && retry.usage.diskWrites === 1, 'retry is one POST + one disk write, no GET')
  invariant(harness.counters.getRequests === getsBeforeRetry, 'no extra GET between conflict and retry')
  const finalDoc = harness.store.get(CWD)
  invariant(finalDoc.rev === externalRev + 1 && finalDoc.writeStatus === 'succeeded', 'retry advances rev and succeeds')
  return {
    N: n,
    loadGetRequests: load.usage.getRequests,
    loadGetResponseBytes: load.usage.getResponseBytes,
    conflictPostRequests: attempt.usage.postRequests,
    conflictGetRequests: attempt.usage.getRequests,
    conflictRequestBytes: attempt.usage.postRequestBytes,
    conflictResponseBytes: attempt.usage.postResponseBytes,
    conflictDiskWrites: attempt.usage.diskWrites,
    conflictDiskBytes: attempt.usage.diskWriteBytes,
    externalRev,
    clientRevAfterConflict,
    refreshedFromConflictPayload: clientRevAfterConflict === externalRev,
    getsBeforeRetry,
    retryPostRequests: retry.usage.postRequests,
    retryGetRequests: retry.usage.getRequests,
    retryRequestBytes: retry.usage.postRequestBytes,
    retryDiskBytes: retry.usage.diskWriteBytes,
    retryResponseBytes: retry.usage.postResponseBytes,
    retryEffectiveBytes: utf8Bytes(APPEND_TEXT),
    totalGetRequests: harness.counters.getRequests,
    totalPostRequests: harness.counters.postRequests,
    totalDiskWrites: harness.counters.diskWrites,
    totalConflictResponses: harness.counters.conflictResponses,
    finalClientRev: finalDoc.rev,
    finalServerRev: harness.server.doc.rev,
  }
}

function measureLayout() {
  let buildLayout
  try {
    ;({ buildLayout } = require('../src/client/layout.cjs'))
  } catch (error) {
    return { available: false, error: String((error && error.message) || error), rows: [] }
  }
  if (typeof buildLayout !== 'function') return { available: false, error: 'buildLayout export missing', rows: [] }
  const iterations = 41
  const rows = []
  let sink = 0
  for (const n of LAYOUT_SIZES) {
    const doc = createSyntheticDoc({ count: n, seed: SEED, noteChars: NOTE_CHARS, rev: 41 })
    const sample = buildLayout(doc.terms)
    const durations = []
    for (let i = 0; i < iterations; i += 1) {
      const started = performance.now()
      const layout = buildLayout(doc.terms)
      const elapsed = performance.now() - started
      durations.push(elapsed)
      sink += layout.nodes.length + layout.edges.length + layout.width + layout.height + (i & 0)
    }
    const stats = durationStats(durations)
    rows.push({
      N: n,
      inputTerms: doc.terms.length,
      returnedNodes: sample.nodes.length,
      virtualNodes: sample.nodes.filter((node) => node.virtual).length,
      termNodes: sample.nodes.filter((node) => !node.virtual).length,
      edges: sample.edges.length,
      rootCount: sample.rootCount,
      width: round(sample.width, 2),
      height: round(sample.height, 2),
      iterations,
      medianMs: round(stats.medianMs, 4),
      p95Ms: round(stats.p95Ms, 4),
      minMs: round(stats.minMs, 4),
      maxMs: round(stats.maxMs, 4),
    })
  }
  if (!Number.isFinite(sink)) throw new Error('layout sink invalid')
  return { available: true, iterations, rows }
}

async function main() {
  const args = process.argv.slice(2)
  const jsonOnly = args.includes('--json')
  const meta = {
    measurementKind: 'Node synthetic data + in-memory mock transport (NOT real disk, NOT real DOM/React)',
    generatedAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: (os.cpus()[0] && os.cpus()[0].model) || 'unknown',
    seed: SEED,
    appendText: APPEND_TEXT,
    appendTextBytes: utf8Bytes(APPEND_TEXT),
    collectManualText: ADD_MANUAL_TEXT,
    saveCount: SAVE_COUNT,
    stamp: STAMP,
    assumptions: {
      noteEncoding: 'UTF-8; synthetic Chinese chars mostly 3 bytes each',
      avgNoteCharsTarget: NOTE_CHARS,
      terms: 'deterministic stems + base36 suffix; 1 synthetic source per term; status mixed draft/learning/known',
      parents: 'up to 3 roots then 4-ary breadth-first tree',
      bytesScope: 'request = compact JSON body only; disk = pretty JSON + newline; HTTP headers/compression/fsync excluded',
    },
  }
  const emptyInit = await measureEmptyInit()
  const sizes = []
  const conflicts = []
  for (const n of SIZES) {
    sizes.push(await measureSize(n))
    conflicts.push(await measureConflict(n))
  }
  const layout = measureLayout()
  const result = { meta, emptyInit, sizes, conflicts, layout }
  if (jsonOnly) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  } else {
    process.stdout.write(renderMarkdown(result) + '\n')
  }
}

function n(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '—'
}
function x(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}×` : '—'
}
function table(headers, rows) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n')
}

function renderMarkdown(result) {
  const { meta } = result
  const lines = []
  lines.push('# WS3 画布性能基线与写放大实测（Node 合成数据 + 内存 mock 传输）')
  lines.push('')
  lines.push('> **测量性质（必读）**：本报告由 `tools/bench-ws3.mjs` 实际运行生成。使用真实 `createTermsStore` + `createTermsRepository` + `createHttpTransport`，只在最外层注入内存 `mock fetchImpl`；输入是确定性合成数据。')
  lines.push('> 写盘字节是按 Host `writeDoc` 相同公式序列化的 UTF-8 字节数，**不是真机磁盘 I/O**；请求字节仅为紧凑 JSON 请求体，**不含 HTTP 头、压缩、TLS、网络**；本报告**不是**真实 DOM/React 渲染或真机耗时测量。')
  lines.push('')
  lines.push(`- 生成时间（UTC）：${meta.generatedAt}`)
  lines.push(`- 环境：Node ${meta.node} · ${meta.platform}/${meta.arch} · ${meta.cpu}`)
  lines.push(`- 合成参数：seed=${meta.seed}；平均笔记目标 ${meta.assumptions.avgNoteCharsTarget} 字（合成汉字/中文标点，每字约 3 UTF-8 bytes）；术语 = 英文/中文 stem + base36 序号；每词 1 条合成来源；三态混合；≤3 个根 + 4 叉树。**不代表真实用户分布**。`)
  lines.push(`- 固定写入时间：${meta.stamp}；单次笔记保存有效变更 = 追加固定中文片段 ${meta.appendTextBytes} UTF-8 bytes；连续保存每轮追加不同句子。`)
  lines.push(`- 请求/响应计数只含 mock 传输层的 GET/POST；写盘次数只含 rev 校验通过后的整树落盘。`)
  lines.push('')
  lines.push('## 1. 初始化与整树规模（每 N 新建 store，只触发一次 GET）')
  lines.push('')
  lines.push(table(
    ['术语数 N', '实际平均术语字符', '实际平均笔记字符', '平均笔记 KB', '初始落盘 KB（pretty）', '笔记字节占落盘', '初始化 GET 响应 KB'],
    result.sizes.map((row) => [
      n(row.N), row.shape.avgTermChars, row.shape.avgNoteChars, (row.shape.avgNoteBytes / 1024).toFixed(1),
      (row.initial.diskBytes / 1024).toFixed(1), `${row.initial.noteShareOfDiskPct}%`, (row.initial.getResponseBytes / 1024).toFixed(1),
    ]),
  ))
  lines.push('')
  lines.push(`空工作区初始化 GET：响应体 **${n(result.emptyInit.getResponseBytes)} B**（GET ${result.emptyInit.getRequests} 次；对应 pretty 空文件 ${n(result.emptyInit.diskBytes)} B）。`)
  lines.push('')
  lines.push('## 2. 单次显式操作写放大（整树 payload，POST 1 次、盘写 1 次、额外 GET 0 次）')
  lines.push('')
  const singleRows = []
  for (const row of result.sizes) {
    const note = row.noteSingle
    singleRows.push([
      n(row.N), '笔记追加', `${n(note.effectiveBytes)} B`,
      `${n(note.requestBytes)} B`, `${n(note.diskBytes)} B`,
      x(note.requestAmplification), x(note.diskAmplification),
    ])
    const st = row.statusSingle
    singleRows.push([
      n(row.N), `状态 ${st.from}→${st.to}`, `${n(st.effectiveBytes)} B`,
      `${n(st.requestBytes)} B`, `${n(st.diskBytes)} B`,
      x(st.requestAmplification), x(st.diskAmplification),
    ])
  }
  lines.push(table(
    ['N', '操作', '有效变更', 'POST 请求体', '写盘字节', '请求体/变更', '写盘/变更'],
    singleRows,
  ))
  lines.push('')
  lines.push('说明：笔记追加只追加固定片段，不改状态（目标预选为非 draft）；「状态」的有效变更是替换状态枚举后的 UTF-8 字节差，语义很小而整树写固定成本不变，所以比笔记追加的倍率更高。')
  lines.push('')
  lines.push('手动收词新增 1 个术语（`store.addCollected(cwd, "", manualText)`，同样一次整树 POST + 一次写盘）：')
  lines.push('')
  lines.push(table(
    ['N', '新增词条紧凑 JSON', '手动输入 UTF-8', 'POST 请求体', '写盘字节', '请求体/新增词条', '写盘/新增词条'],
    result.sizes.map((row) => {
      const c = row.collectSingle
      return [n(row.N), `${n(c.effectiveBytes)} B`, `${n(c.manualInputBytes)} B`, `${n(c.requestBytes)} B`, `${n(c.diskBytes)} B`, x(c.requestAmplification), x(c.diskAmplification)]
    }),
  ))
  lines.push('')
  lines.push(`## 3. 连续 ${meta.saveCount} 次显式保存累计（同一节点逐次追加；每次都是整树 POST + 整树写盘）`)
  lines.push('')
  lines.push(table(
    ['N', `次数`, '累计有效追加', '累计 POST 请求体', '累计写盘字节', '累计请求/有效', '累计写盘/有效', '最终落盘 KB', '累计请求/最终文件', 'GET / POST / 盘写'],
    result.sizes.map((row) => {
      const c = row.cumulative
      return [
        n(row.N), c.saves, `${n(c.effectiveBytes)} B`, `${n(c.requestBytes)} B`, `${n(c.diskBytes)} B`,
        x(c.requestAmplification), x(c.diskAmplification), (c.finalDiskBytes / 1024).toFixed(1),
        x(c.totalRequestOverFinalFile), `${c.totalGetRequests} / ${c.batchPostRequests} / ${c.batchDiskWrites}`,
      ]
    }),
  ))
  lines.push('')
  lines.push('即：一批连续保存只发 1 次初始化 GET，但每次保存的请求体与写盘字节都约等于「当前整棵树大小」，累计字节随保存次数线性放大，而有效追加只有几十字节。')
  lines.push('')
  lines.push('## 4. rev 冲突路径（另一写入者把 mock 服务端 rev +1 并改了另一节点，不计入本客户端测量）')
  lines.push('')
  lines.push(table(
    ['N', '初始化 GET', '冲突 POST', '409 响应体', '冲突时额外 GET', '冲突时盘写', '重试 POST', '重试请求体', '重试写盘', '重试额外 GET', '全程 GET / POST / 盘写', '409 后 rev 同步'],
    result.conflicts.map((c) => [
      n(c.N), c.loadGetRequests, c.conflictPostRequests, `${n(c.conflictResponseBytes)} B`, c.conflictGetRequests, c.conflictDiskWrites,
      c.retryPostRequests, `${n(c.retryRequestBytes)} B`, `${n(c.retryDiskBytes)} B`, c.retryGetRequests,
      `${c.totalGetRequests} / ${c.totalPostRequests} / ${c.totalDiskWrites}`,
      c.refreshedFromConflictPayload && c.finalClientRev === c.finalServerRev ? `是（rev ${c.clientRevAfterConflict}→${c.finalClientRev}）` : '否',
    ]),
  ))
  lines.push('')
  lines.push('说明：冲突的第一次 POST 不改盘；409 响应自带当前完整 doc，store 直接用它刷新 rev/terms，不需要再 GET。第二次带同一条新笔记重试成功，恰好 1 次盘写。')
  lines.push('')
  lines.push('## 5. Node 进程内耗时观测（仅量级参考，非真机渲染/非严格性能承诺）')
  lines.push('')
  lines.push(table(
    ['N', `${meta.saveCount} 次保存每次总耗时中位数`, 'p95', '其中 mock Host pretty 序列化中位数', '保存总耗时含 mock 解析/归一化/序列化'],
    result.sizes.map((row) => [
      n(row.N), `${row.saveTiming.saveMs.medianMs} ms`, `${row.saveTiming.saveMs.p95Ms} ms`,
      `${row.saveTiming.hostMockDiskStringifyMs.medianMs} ms`, '是',
    ]),
  ))
  lines.push('')
  if (result.layout.available) {
    lines.push(`## 6. 纯布局算术规模估算（\`buildLayout\`，合成术语树，无 React/DOM/SVG；预热后重复 ${result.layout.iterations} 次）`)
    lines.push('')
    lines.push(table(
      ['输入 N', '返回节点数（含虚拟根）', '真实术语节点', '边数', '根数', '宽 × 高', '中位数耗时', 'p95', 'min–max'],
      result.layout.rows.map((row) => [
        row.N, row.returnedNodes, row.termNodes, row.edges, row.rootCount, `${row.width} × ${row.height}`,
        `${row.medianMs} ms`, `${row.p95Ms} ms`, `${row.minMs}–${row.maxMs} ms`,
      ]),
    ))
    lines.push('')
    lines.push('说明：仅测 `buildLayout(terms)` 纯函数的节点数/宽高与 Node 内耗时，不代表浏览器绘制、React 重渲染或交互帧耗；真实 UI 重绘隔离需主代理用浏览器 profiler 验证。')
  } else {
    lines.push(`## 6. 纯布局算术规模估算：当前无法运行（${result.layout.error}）`)
  }
  lines.push('')
  lines.push('## 未验证 / 限制')
  lines.push('')
  lines.push('- 未在浏览器或真实插件宿主里测 React commit / SVG layout / paint；不能从本报告推断重绘隔离后的帧率。')
  lines.push('- 未测真实磁盘写入耗时（含杀毒、NTFS、rename、fsync）；未测真实 HTTP 头/压缩/TLS；未测大 DOM。')
  lines.push('- 合成数据含每词 1 条合成来源、固定平均笔记 160 字；真实 `terms.json` 的来源数、笔记长度与术语分布可能不同，结论仅用于揭示整树保存的线性写放大与状态边界。')
  lines.push('- Node 耗时数字包含 mock 的 JSON.parse/序列化与当前机器负载，仅作量级观测。')
  return lines.join('\n')
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch((error) => {
    process.stderr.write(`${error && error.stack ? error.stack : error}\n`)
    process.exitCode = 1
  })
}

export {
  measureSize,
  measureConflict,
  measureEmptyInit,
  measureLayout,
  makeHarness,
  SIZES,
  APPEND_TEXT,
  CWD,
  STAMP,
}
