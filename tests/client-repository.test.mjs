import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { API_TREE } = require(path.join(root, 'src/client/constants.cjs'))
const { createHttpTransport } = require(path.join(root, 'src/client/data/httpTransport.cjs'))
const { createTermsRepository, errorText } = require(path.join(root, 'src/client/data/termsRepository.cjs'))

const WIRE_DOC = { version: 1, rev: 7, updatedAt: 't7', terms: [{ id: 'a', term: 'A', parentId: null }], extra: 'ignored' }

function scriptedTransport(script) {
  const queue = script.slice()
  const calls = { get: [], post: [] }
  return {
    calls,
    async getTree(cwd, signal) {
      calls.get.push({ cwd, signal })
      const next = queue.shift()
      if (next instanceof Error) throw next
      return next
    },
    async postTree(payload, signal) {
      calls.post.push({ payload, signal })
      const next = queue.shift()
      if (next instanceof Error) throw next
      return next
    },
  }
}

test('httpTransport：GET 编码 cwd、只带鉴权头；POST 带 JSON 与同源头；透传 AbortSignal', async () => {
  const requests = []
  const fetchImpl = async (url, init) => {
    requests.push({ url, init })
    return { status: 200, ok: true, json: async () => ({ ok: true, doc: WIRE_DOC }) }
  }
  const transport = createHttpTransport({ fetchImpl })
  const controller = new AbortController()
  const cwd = 'D:\\我的 项目\\a&b=c'
  const got = await transport.getTree(cwd, controller.signal)
  assert.deepEqual(got, { status: 200, ok: true, json: { ok: true, doc: WIRE_DOC } })
  assert.equal(requests[0].url, `${API_TREE}?cwd=${encodeURIComponent(cwd)}`)
  assert.equal(requests[0].url.startsWith('/api/dsh-terms/tree?cwd='), true)
  assert.deepEqual(requests[0].init, { method: 'GET', headers: { 'x-dsh-terms': '1' }, signal: controller.signal })

  const payload = { cwd, doc: { version: 1, rev: 7, updatedAt: 't7', terms: [] } }
  await transport.postTree(payload)
  assert.equal(requests[1].url, API_TREE)
  assert.deepEqual(requests[1].init, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
    body: JSON.stringify(payload),
  })
  assert.equal('signal' in requests[1].init, false)
  assert.deepEqual(JSON.parse(requests[1].init.body), payload)
})

test('httpTransport：非 JSON 响应降级为 json=null，非 2xx 保留 HTTP 状态', async () => {
  const responses = [
    { status: 204, ok: true, json: async () => { throw new SyntaxError('Unexpected token <') } },
    { status: 502, ok: false, json: async () => ({ ok: false, error: { code: 'TERMS_IO', message: 'gateway' } }) },
  ]
  const transport = createHttpTransport({ baseUrl: '/custom', fetchImpl: async () => responses.shift() })
  assert.deepEqual(await transport.getTree('D:\\x'), { status: 204, ok: true, json: null })
  assert.deepEqual(await transport.postTree({}), { status: 502, ok: false, json: { ok: false, error: { code: 'TERMS_IO', message: 'gateway' } } })
})

test('termsRepository.load：成功归一化为领域文档，保留文件路径', async () => {
  const transport = scriptedTransport([{ status: 200, ok: true, json: { ok: true, file: 'D:\\x\\.dsh\\terms\\terms.json', doc: WIRE_DOC } }])
  const repo = createTermsRepository({ transport })
  const signal = new AbortController().signal
  const result = await repo.load('D:\\x', signal)
  assert.deepEqual(result, { ok: true, file: 'D:\\x\\.dsh\\terms\\terms.json', doc: { version: 1, rev: 7, updatedAt: 't7', terms: WIRE_DOC.terms } })
  assert.notEqual(result.doc.terms, WIRE_DOC.terms)
  assert.equal('extra' in result.doc, false)
  assert.deepEqual(transport.calls.get, [{ cwd: 'D:\\x', signal }])
  const defaults = await createTermsRepository({ transport: scriptedTransport([{ status: 200, ok: true, json: { ok: true, doc: { terms: [] } } }]) }).load('D:\\x')
  assert.deepEqual(defaults, { ok: true, file: '', doc: { version: 1, rev: 0, updatedAt: null, terms: [] } })
})

test('termsRepository.load：网络异常、HTTP 错误、协议错误给出稳定分类且不抛', async () => {
  const transport = scriptedTransport([
    new TypeError('fetch failed'),
    { status: 500, ok: false, json: { ok: false, error: { code: 'TERMS_IO', message: 'disk full' } } },
    { status: 200, ok: true, json: { ok: true } },
    { status: 200, ok: true, json: null },
    { status: 403, ok: false, json: { ok: false, error: { code: 'TERMS_FORBIDDEN', message: 'forbidden' } } },
  ])
  const repo = createTermsRepository({ transport })
  assert.deepEqual(await repo.load('a'), { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: 'fetch failed' })
  assert.deepEqual(await repo.load('b'), { ok: false, kind: 'http', code: 'TERMS_IO', message: 'disk full' })
  assert.deepEqual(await repo.load('c'), { ok: false, kind: 'protocol', code: 'TERMS_PROTOCOL', message: 'invalid terms response' })
  assert.deepEqual(await repo.load('d'), { ok: false, kind: 'protocol', code: 'TERMS_PROTOCOL', message: 'invalid terms response' })
  assert.deepEqual(await repo.load('e'), { ok: false, kind: 'http', code: 'TERMS_FORBIDDEN', message: 'forbidden' })
})

test('termsRepository.save：成功、409 冲突（带/不带最新文档）、HTTP 失败与网络异常', async () => {
  const transport = scriptedTransport([
    { status: 200, ok: true, json: { ok: true, file: 'f', doc: { ...WIRE_DOC, rev: 8 } } },
    { status: 409, ok: false, json: { ok: false, error: { code: 'TERMS_CONFLICT', message: 'rev mismatch' }, doc: WIRE_DOC } },
    { status: 409, ok: false, json: null },
    { status: 200, ok: true, json: { ok: false, error: { code: 'TERMS_CONFLICT', message: 'lost race' }, doc: WIRE_DOC } },
    { status: 403, ok: false, json: { ok: false, error: { code: 'TERMS_FORBIDDEN', message: 'bad header' } } },
    new TypeError('socket hang up'),
  ])
  const repo = createTermsRepository({ transport })
  const payload = { cwd: 'D:\\x', doc: { version: 1, rev: 7, updatedAt: 't7', terms: [] } }
  const saved = await repo.save(payload)
  assert.deepEqual(saved, { ok: true, file: 'f', doc: { version: 1, rev: 8, updatedAt: 't7', terms: WIRE_DOC.terms } })
  assert.deepEqual(transport.calls.post[0].payload, payload)
  assert.deepEqual(await repo.save(payload), {
    ok: false,
    kind: 'conflict',
    code: 'TERMS_CONFLICT',
    message: 'rev mismatch',
    doc: { version: 1, rev: 7, updatedAt: 't7', terms: WIRE_DOC.terms },
  })
  const noDoc = await repo.save(payload)
  assert.deepEqual([noDoc.ok, noDoc.kind, noDoc.code, 'doc' in noDoc], [false, 'conflict', 'TERMS_CONFLICT', false])
  const lostRace = await repo.save(payload)
  assert.deepEqual([lostRace.kind, lostRace.message, lostRace.doc.rev], ['conflict', 'lost race', 7])
  assert.deepEqual(await repo.save(payload), { ok: false, kind: 'http', code: 'TERMS_FORBIDDEN', message: 'bad header' })
  assert.deepEqual(await repo.save(payload), { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: 'socket hang up' })
  assert.equal(errorText(null), 'unknown error')
  assert.equal(errorText('plain'), 'plain')
})
