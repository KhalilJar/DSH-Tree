'use strict'

/**
 * WS3 纯度量辅助（Node 基准/测试用，不参与客户端运行时）。
 * 字节一律按 UTF-8 计：请求体用紧凑 JSON，落盘用与 Host writeDoc 相同的 pretty JSON。
 */

function utf8Bytes(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return Buffer.byteLength(text == null ? '' : text, 'utf8')
}

/** 与客户端 httpTransport.postTree 一致的请求体字节数：JSON.stringify(payload)。 */
function compactJsonBytes(value) {
  return utf8Bytes(JSON.stringify(value))
}

/** 与 Host writeDoc 一致的磁盘文件字节数：JSON.stringify(doc, null, 2) + '\n'。 */
function prettyDiskBytes(doc) {
  return utf8Bytes(JSON.stringify(doc, null, 2) + '\n')
}

function safeRatio(numerator, denominator) {
  if (typeof numerator !== 'number' || !Number.isFinite(numerator)) return null
  if (typeof denominator !== 'number' || !Number.isFinite(denominator) || denominator <= 0) return null
  return numerator / denominator
}

function round(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** 对一组耗时样本取最小值/均值/中位数/p95，便于对串行 JSON 化开销做稳定量级观察。 */
function durationStats(values) {
  const list = Array.from(values).filter((value) => typeof value === 'number' && Number.isFinite(value))
  if (list.length === 0) return null
  const sorted = list.slice().sort((a, b) => a - b)
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]
  const sum = sorted.reduce((acc, value) => acc + value, 0)
  return {
    count: sorted.length,
    minMs: sorted[0],
    meanMs: sum / sorted.length,
    medianMs: pick(0.5),
    p95Ms: pick(0.95),
    maxMs: sorted[sorted.length - 1],
  }
}

module.exports = {
  utf8Bytes,
  compactJsonBytes,
  prettyDiskBytes,
  safeRatio,
  round,
  durationStats,
}
