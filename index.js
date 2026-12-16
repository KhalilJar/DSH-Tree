/**
 * dsh-terms Host 端
 *
 * 职责：在工作区里读写术语树数据文件 <工作区>/.dsh/terms/terms.json。
 * 数据在磁盘上是唯一真源；Client 通过本机 HTTP 接口读写（同一来源，无需跨域授权）。
 *
 * 接口：
 *   GET  /api/dsh-terms/tree?cwd=<工作区绝对路径>  读取整棵树
 *   POST /api/dsh-terms/tree                        带版本号写入整棵树（冲突返回 409）
 */

import { promises as fs } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, isAbsolute, join } from 'node:path'
import { tmpdir } from 'node:os'

export const name = 'dsh-terms'
export const inject = ['webServer']

const API_TREE = '/api/dsh-terms/tree'
const BODY_LIMIT = 2 * 1024 * 1024
const MAX_TERMS = 5000
const MAX_TEXT = 4000

export function termsFile(cwd) {
  return join(cwd, '.dsh', 'terms', 'terms.json')
}

export function emptyDoc() {
  return { version: 1, rev: 0, updatedAt: null, terms: [] }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clipText(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return ''
  return value.length > max ? value.slice(0, max) : value
}

function isLoopback(address) {
  if (typeof address !== 'string' || address === '') return false
  const host = address.startsWith('::ffff:') ? address.slice(7) : address
  return host === '127.0.0.1' || host === '::1' || host === 'localhost'
}

/** 把任意输入规整成合法文档；非法字段丢弃而不是抛错。 */
export function normalizeDoc(value) {
  const doc = isPlainObject(value) ? value : {}
  const rawTerms = Array.isArray(doc.terms) ? doc.terms.slice(0, MAX_TERMS) : []
  const terms = []
  const seen = new Set()
  for (const raw of rawTerms) {
    if (!isPlainObject(raw)) continue
    const id = clipText(raw.id, 128)
    const term = clipText(raw.term, 200).trim()
    if (id === '' || term === '' || seen.has(id)) continue
    seen.add(id)
    terms.push({
      id,
      term,
      aliases: Array.isArray(raw.aliases)
        ? raw.aliases
            .filter((alias) => typeof alias === 'string' && alias.trim() !== '')
            .slice(0, 20)
            .map((alias) => clipText(alias, 200).trim())
        : [],
      parentId: typeof raw.parentId === 'string' && raw.parentId !== '' ? clipText(raw.parentId, 128) : null,
      note: clipText(raw.note),
      status: raw.status === 'learning' || raw.status === 'known' ? raw.status : 'draft',
      sources: Array.isArray(raw.sources)
        ? raw.sources
            .filter(isPlainObject)
            .slice(0, 50)
            .map((source) => ({
              sessionId: clipText(source.sessionId, 200),
              messageId: clipText(source.messageId, 200),
              turn: clipText(source.turn, 64),
              quote: clipText(source.quote, 500),
            }))
        : [],
      createdAt: typeof raw.createdAt === 'string' ? clipText(raw.createdAt, 64) : null,
      updatedAt: typeof raw.updatedAt === 'string' ? clipText(raw.updatedAt, 64) : null,
    })
  }
  // 去掉悬空父节点，打断环
  const byId = new Map(terms.map((term) => [term.id, term]))
  for (const term of terms) {
    if (term.parentId !== null && !byId.has(term.parentId)) term.parentId = null
  }
  for (const term of terms) {
    let cursor = term.parentId
    let guard = 0
    while (cursor !== null && guard < 10000) {
      if (cursor === term.id) {
        term.parentId = null
        break
      }
      cursor = byId.get(cursor)?.parentId ?? null
      guard += 1
    }
  }
  const rev = Number.isSafeInteger(doc.rev) && doc.rev >= 0 ? doc.rev : 0
  return {
    version: 1,
    rev,
    updatedAt: typeof doc.updatedAt === 'string' ? clipText(doc.updatedAt, 64) : null,
    terms,
  }
}

/** 读取文档；文件不存在时返回空文档。 */
export async function readDoc(cwd) {
  const file = termsFile(cwd)
  let raw
  try {
    raw = await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return { file, doc: emptyDoc() }
    throw error
  }
  try {
    return { file, doc: normalizeDoc(JSON.parse(raw)) }
  } catch {
    const error = new Error(`术语树文件不是合法 JSON：${file}`)
    error.code = 'TERMS_CORRUPT'
    throw error
  }
}

/** 原子写：先写临时文件再 rename，避免写一半留下坏文件。 */
export async function writeDoc(cwd, doc) {
  const file = termsFile(cwd)
  await fs.mkdir(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`
  await fs.writeFile(temp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
  await fs.rename(temp, file)
  return file
}

/**
 * 同一工作区的写入互斥队列：把「读当前 rev → 比较 → 写回」整段串行化，
 * 避免两个同 rev 的请求都通过校验、后写者悄悄覆盖先写者（验证者 P1-5）。
 * 不同工作区互不阻塞；进程内串行（单 Host 进程是数据唯一写入方）。
 */
const workspaceLocks = new Map()

function lockKey(cwd) {
  return process.platform === 'win32' ? cwd.toLowerCase() : cwd
}

export function withWorkspaceLock(cwd, task) {
  const key = lockKey(cwd)
  const previous = workspaceLocks.get(key) ?? Promise.resolve()
  const run = previous.then(task, task)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  workspaceLocks.set(key, tail)
  tail.then(() => {
    if (workspaceLocks.get(key) === tail) workspaceLocks.delete(key)
  })
  return run
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

function readBody(request) {
  return new Promise((resolve) => {
    const chunks = []
    let bytes = 0
    request.on('data', (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      bytes += buffer.length
      if (bytes > BODY_LIMIT) {
        resolve(null)
        return
      }
      chunks.push(buffer)
    })
    request.on('end', () => {
      if (bytes > BODY_LIMIT) {
        resolve(null)
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        resolve(undefined)
      }
    })
    request.on('error', () => resolve(undefined))
  })
}

async function assertWorkspace(cwd) {
  if (typeof cwd !== 'string' || cwd === '' || !isAbsolute(cwd)) {
    const error = new Error('缺少合法的 cwd（工作区绝对路径）')
    error.statusCode = 400
    throw error
  }
  const stat = await fs.stat(cwd).catch(() => null)
  if (!stat || !stat.isDirectory()) {
    const error = new Error(`工作区目录不存在：${cwd}`)
    error.statusCode = 400
    throw error
  }
  return cwd
}

function fail(response, error) {
  const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
  sendJson(response, statusCode, { ok: false, error: { code: error?.code ?? 'TERMS_ERROR', message: String(error?.message ?? error) } })
}

export function createTreeHandler() {
  return async function handleTree(request, response) {
    try {
      const url = new URL(request.url ?? API_TREE, 'http://127.0.0.1')
      if (request.method === 'GET' || request.method === 'HEAD') {
        const cwd = await assertWorkspace(url.searchParams.get('cwd') ?? '')
        const { file, doc } = await readDoc(cwd)
        sendJson(response, 200, { ok: true, file, doc })
        return
      }
      if (request.method !== 'POST') {
        response.writeHead(405, { allow: 'GET, HEAD, POST' })
        response.end()
        return
      }
      if (!isLoopback(request.socket?.remoteAddress)) {
        sendJson(response, 403, { ok: false, error: { code: 'TERMS_LOCAL_ONLY', message: '只接受本机请求' } })
        return
      }
      if (request.headers?.['x-dsh-terms'] !== '1') {
        sendJson(response, 403, { ok: false, error: { code: 'TERMS_BAD_REQUEST', message: '缺少 x-dsh-terms 请求头' } })
        return
      }
      const body = await readBody(request)
      if (body === undefined || !isPlainObject(body)) {
        sendJson(response, 400, { ok: false, error: { code: 'TERMS_BAD_BODY', message: '请求体必须是 JSON 对象' } })
        return
      }
      const cwd = await assertWorkspace(body.cwd)
      const incoming = normalizeDoc(body.doc)
      const outcome = await withWorkspaceLock(cwd, async () => {
        const { doc: current } = await readDoc(cwd)
        if (incoming.rev !== current.rev) {
          return {
            status: 409,
            payload: {
              ok: false,
              error: { code: 'TERMS_CONFLICT', message: '术语树已在别处被修改，请以返回的当前版本为准' },
              doc: current,
            },
          }
        }
        const next = {
          version: 1,
          rev: current.rev + 1,
          updatedAt: new Date().toISOString(),
          terms: incoming.terms,
        }
        const file = await writeDoc(cwd, next)
        return { status: 200, payload: { ok: true, file, doc: next } }
      })
      sendJson(response, outcome.status, outcome.payload)
    } catch (error) {
      fail(response, error)
    }
  }
}

const BEACON_PATH = '/api/dsh-terms/beacon'

export function createBeaconHandler() {
  return async function handleBeacon(request, response) {
    if (request.method !== 'POST') {
      response.writeHead(405, { allow: 'POST' })
      response.end()
      return
    }
    if (!isLoopback(request.socket?.remoteAddress)) {
      sendJson(response, 403, { ok: false, error: { code: 'TERMS_LOCAL_ONLY', message: '只接受本机请求' } })
      return
    }
    try {
      const body = await readBody(request)
      const line =
        JSON.stringify({
          at: new Date().toISOString(),
          body: isPlainObject(body) ? body : { raw: String(body) },
        }) + '\n'
      const target = join(tmpdir(), 'dsh-terms-beacon.jsonl')
      await fs.mkdir(dirname(target), { recursive: true })
      await fs.appendFile(target, line, 'utf8')
      sendJson(response, 200, { ok: true, file: target })
    } catch (error) {
      fail(response, error)
    }
  }
}

export function apply(ctx) {
  const server = ctx.webServer
  const dispose = server.register({ kind: 'exact', path: API_TREE, handler: createTreeHandler() })
  const disposeBeacon = server.register({ kind: 'exact', path: BEACON_PATH, handler: createBeaconHandler() })
  ctx.effect(() => () => {
    try {
      disposeBeacon?.()
    } catch {
      // 卸载时忽略
    }
    try {
      dispose?.()
    } catch {
      // 卸载时忽略
    }
  })
  return undefined
}
