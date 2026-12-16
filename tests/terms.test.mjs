/**
 * dsh-terms Host 端单测（node --test）
 * 覆盖：文档规整、原子读写、HTTP 处理器的读写/冲突/本机校验。
 */

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  createTreeHandler,
  emptyDoc,
  normalizeDoc,
  readDoc,
  termsFile,
  writeDoc,
} from '../index.js'

const API = '/api/dsh-terms/tree'

function makeRequest({ method, url, headers = {}, remoteAddress = '127.0.0.1' }) {
  const request = new EventEmitter()
  request.method = method
  request.url = url
  request.headers = headers
  request.socket = { remoteAddress }
  return request
}

function makeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(statusCode, headers) {
      this.statusCode = statusCode
      this.headers = headers ?? {}
    },
    end(body) {
      this.body = body === undefined || body === null ? '' : String(body)
    },
  }
}

async function invoke(handler, options, body) {
  const request = makeRequest(options)
  const response = makeResponse()
  const pending = handler(request, response)
  if (body !== undefined) {
    setImmediate(() => {
      request.emit('data', Buffer.from(JSON.stringify(body)))
      request.emit('end')
    })
  }
  await pending
  return { status: response.statusCode, json: response.body === '' ? null : JSON.parse(response.body) }
}

async function makeWorkspace() {
  return mkdtemp(join(tmpdir(), 'dsh-terms-test-'))
}

test('emptyDoc 返回空树结构', () => {
  assert.deepEqual(emptyDoc(), { version: 1, rev: 0, updatedAt: null, terms: [] })
})

test('normalizeDoc 去重、去悬空父、断环、截断超长字段', () => {
  const doc = normalizeDoc({
    rev: 3,
    terms: [
      { id: 'a', term: '  一  ', parentId: 'ghost' },
      { id: 'a', term: '重复 id 应被丢弃' },
      { id: 'b', term: '二', parentId: 'a', status: 'learning' },
      { id: 'c', term: '', parentId: null },
      { id: 'd', term: 'x'.repeat(300), note: 'y'.repeat(5000), status: 'weird', aliases: ['', ' z '] },
      { id: 'e', term: '甲', parentId: 'f' },
      { id: 'f', term: '乙', parentId: 'e' },
    ],
  })

  assert.equal(doc.version, 1)
  assert.equal(doc.rev, 3)
  const byId = new Map(doc.terms.map((term) => [term.id, term]))
  assert.equal(doc.terms.length, 5, '重复 id 与空术语应被丢弃')
  assert.equal(byId.get('a').parentId, null, '悬空父节点应被置空')
  assert.equal(byId.get('a').term, '一', '术语应 trim')
  assert.equal(byId.get('c'), undefined, '空术语应被丢弃')
  assert.equal(byId.get('d').term.length, 200, '术语超长应截断')
  assert.equal(byId.get('d').note.length, 4000, '笔记超长应截断')
  assert.equal(byId.get('d').status, 'draft', '未知状态回退 draft')
  assert.deepEqual(byId.get('d').aliases, ['z'])
  const e = byId.get('e')
  const f = byId.get('f')
  assert.ok(e.parentId === null || f.parentId === null, '环应被打断')
})

test('writeDoc / readDoc 往返，路径固定为 <cwd>/.dsh/terms/terms.json', async () => {
  const cwd = await makeWorkspace()
  const doc = {
    version: 1,
    rev: 7,
    updatedAt: '2026-12-14T00:00:00.000Z',
    terms: [
      {
        id: 't1',
        term: '逆波兰',
        aliases: [],
        parentId: null,
        note: '后缀表达式',
        status: 'learning',
        sources: [{ sessionId: 's1', messageId: 'm1', quote: '' }],
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
      },
    ],
  }

  const file = await writeDoc(cwd, doc)
  assert.equal(file, join(cwd, '.dsh', 'terms', 'terms.json'))
  assert.equal(file, termsFile(cwd))

  const listed = await fs.readdir(join(cwd, '.dsh', 'terms'))
  assert.ok(!listed.some((name) => name.endsWith('.tmp')), '临时文件应已 rename，不留残留')

  const { doc: loaded } = await readDoc(cwd)
  assert.equal(loaded.rev, 7)
  assert.equal(loaded.terms.length, 1)
  assert.equal(loaded.terms[0].term, '逆波兰')
  assert.equal(loaded.terms[0].status, 'learning')
})

test('readDoc 文件不存在时返回空文档', async () => {
  const cwd = await makeWorkspace()
  const { doc } = await readDoc(cwd)
  assert.deepEqual(doc, emptyDoc())
})

test('readDoc 坏 JSON 抛 TERMS_CORRUPT', async () => {
  const cwd = await makeWorkspace()
  const file = termsFile(cwd)
  await fs.mkdir(join(cwd, '.dsh', 'terms'), { recursive: true })
  await fs.writeFile(file, '{ not json', 'utf8')
  await assert.rejects(readDoc(cwd), (error) => error.code === 'TERMS_CORRUPT')
})

test('GET 读取空树', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const { status, json } = await invoke(handler, {
    method: 'GET',
    url: `${API}?cwd=${encodeURIComponent(cwd)}`,
  })
  assert.equal(status, 200)
  assert.equal(json.ok, true)
  assert.equal(json.doc.rev, 0)
  assert.deepEqual(json.doc.terms, [])
  assert.equal(json.file, termsFile(cwd))
})

test('GET 缺少 cwd 返回 400', async () => {
  const handler = createTreeHandler()
  const { status, json } = await invoke(handler, { method: 'GET', url: API })
  assert.equal(status, 400)
  assert.equal(json.ok, false)
  assert.equal(json.error.code, 'TERMS_ERROR')
})

test('POST 写入后 rev 递增并落盘', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const first = await invoke(
    handler,
    { method: 'POST', url: API, headers: { 'x-dsh-terms': '1' } },
    {
      cwd,
      doc: {
        version: 1,
        rev: 0,
        terms: [{ id: 't1', term: '闭包', parentId: null, note: '', status: 'draft' }],
      },
    },
  )
  assert.equal(first.status, 200)
  assert.equal(first.json.doc.rev, 1)
  assert.equal(first.json.doc.terms[0].term, '闭包')

  const { doc } = await readDoc(cwd)
  assert.equal(doc.rev, 1)
  assert.equal(doc.terms.length, 1)
})

test('POST rev 过期返回 409 与当前文档', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const post = (rev, terms) =>
    invoke(
      handler,
      { method: 'POST', url: API, headers: { 'x-dsh-terms': '1' } },
      { cwd, doc: { version: 1, rev, terms } },
    )

  const first = await post(0, [{ id: 't1', term: 'A' }])
  assert.equal(first.status, 200)

  const stale = await post(0, [{ id: 't1', term: 'A' }, { id: 't2', term: 'B' }])
  assert.equal(stale.status, 409)
  assert.equal(stale.json.ok, false)
  assert.equal(stale.json.error.code, 'TERMS_CONFLICT')
  assert.equal(stale.json.doc.rev, 1, '应返回当前最新文档')
  assert.equal(stale.json.doc.terms.length, 1, '冲突写入不应生效')
})

test('POST 非本机地址返回 403', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const { status, json } = await invoke(
    handler,
    {
      method: 'POST',
      url: API,
      headers: { 'x-dsh-terms': '1' },
      remoteAddress: '10.0.0.8',
    },
    { cwd, doc: emptyDoc() },
  )
  assert.equal(status, 403)
  assert.equal(json.error.code, 'TERMS_LOCAL_ONLY')
})

test('POST 缺少 x-dsh-terms 请求头返回 403', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const { status, json } = await invoke(
    handler,
    { method: 'POST', url: API, headers: {} },
    { cwd, doc: emptyDoc() },
  )
  assert.equal(status, 403)
  assert.equal(json.error.code, 'TERMS_BAD_REQUEST')
})

test('非法工作区路径返回 400', async () => {
  const handler = createTreeHandler()
  const { status, json } = await invoke(handler, {
    method: 'GET',
    url: `${API}?cwd=${encodeURIComponent('D:\\definitely-not-exist-xyz')}`,
  })
  assert.equal(status, 400)
  assert.equal(json.ok, false)
})

test('normalizeDoc 保留来源的 turn 字段（超长截到 64）', () => {
  const doc = normalizeDoc({
    rev: 3,
    terms: [
      {
        id: 't1',
        term: '句柄',
        sources: [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '像句柄一样' }, { sessionId: 's2', messageId: 'm2' }],
      },
    ],
  })
  assert.equal(doc.terms[0].sources[0].turn, '7')
  assert.equal(doc.terms[0].sources[1].turn, '')
  assert.equal(normalizeDoc({ terms: [{ id: 't', term: 'x', sources: [{ turn: 'y'.repeat(100) }] }] }).terms[0].sources[0].turn.length, 64)
})

test('同 rev 并发 POST：一个 200、一个 409，磁盘保留胜者且无残留临时文件', async () => {
  const cwd = await makeWorkspace()
  const handler = createTreeHandler()
  const post = (term) =>
    invoke(handler, { method: 'POST', url: API, headers: { 'x-dsh-terms': '1' } }, {
      cwd,
      doc: {
        version: 1,
        rev: 0,
        updatedAt: null,
        terms: [
          {
            id: 't1',
            term,
            aliases: [],
            parentId: null,
            note: '',
            status: 'draft',
            sources: [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '原文' }],
          },
        ],
      },
    })
  const [a, b] = await Promise.all([post('甲'), post('乙')])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const winner = a.status === 200 ? a : b
  const loser = a.status === 200 ? b : a
  assert.equal(loser.json.error.code, 'TERMS_CONFLICT')
  const { doc } = await readDoc(cwd)
  assert.equal(doc.rev, 1)
  assert.equal(doc.terms[0].term, winner.json.doc.terms[0].term)
  assert.equal(doc.terms[0].sources[0].turn, '7')
  assert.equal(loser.json.doc.rev, 1)
  const files = await fs.readdir(join(cwd, '.dsh', 'terms'))
  assert.deepEqual(files, ['terms.json'])
})
