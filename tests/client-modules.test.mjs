import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const utils = require('../src/client/utils.cjs')
const layout = require('../src/client/layout.cjs')
const { store } = require('../src/client/runtime/terms.cjs')

test('utils：fmt / parseTerms / pathOf / chainOf', () => {
  assert.equal(utils.fmt('共 {n} 个 {what}', { n: 3, what: '术语' }), '共 3 个 术语')
  assert.equal(utils.fmt('保留 {missing}', { n: 1 }), '保留 {missing}')
  assert.deepEqual(utils.parseTerms(' 索引, 隔离级别，回表、B+树; 覆盖索引；事务\n\n'), ['索引', '隔离级别', '回表', 'B+树', '覆盖索引', '事务'])
  assert.deepEqual(utils.parseTerms('a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z,A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y').length, 50)

  const terms = [
    { id: 'db', term: '数据库', parentId: null },
    { id: 'idx', term: '索引', parentId: 'db' },
    { id: 'btree', term: 'B+树', parentId: 'idx' },
  ]
  assert.deepEqual(utils.pathOf(terms, 'btree'), ['数据库', '索引', 'B+树'])
  assert.deepEqual([...utils.chainOf(terms, 'btree')], ['btree', 'idx', 'db'])
  assert.deepEqual(utils.chainOf(terms, 'missing').size, 1)
  assert.equal(utils.nowIso().endsWith('Z'), true)
  assert.match(utils.uid(), /^t_/)
  assert.ok(utils.truncate('abcdefghijklmnopqrstuvwxyz', 100).endsWith('…'))
})

test('layout：纵向树从虚拟根向下分层，父节点居中于子节点', () => {
  const terms = [
    { id: 'a', term: '数据库', parentId: null, createdAt: '2026-01-01' },
    { id: 'b', term: '索引', parentId: 'a', createdAt: '2026-01-02' },
    { id: 'c', term: '事务', parentId: 'a', createdAt: '2026-01-03' },
    { id: 'd', term: 'B+树', parentId: 'b', createdAt: '2026-01-04' },
  ]
  const { nodes, edges, rootCount } = layout.buildLayout(terms)
  const byId = new Map(nodes.map((node) => [node.id, node]))
  assert.equal(rootCount, 1)
  assert.equal(edges.length, 4)
  assert.equal(byId.get(layout.ROOT_ID).virtual, true)
  assert.equal(byId.get(layout.ROOT_ID).depth, 0)
  for (const id of ['a', 'b', 'd']) {
    assert.equal(byId.get(id).depth, id === 'a' ? 1 : id === 'b' ? 2 : 3)
  }
  assert.equal(byId.get('a').x, (byId.get('b').x + byId.get('c').x) / 2)
  assert.ok(byId.get('b').x < byId.get('c').x)
  assert.ok(layout.edgePath(byId.get(layout.ROOT_ID), byId.get('a')).startsWith('M '))
  assert.equal(layout.buildLayout([]).nodes.length, 0)
})

test('store.stage：已有术语只提示并选中，不再抛 ReferenceError；新词只进待收框', async () => {
  const originalFetch = globalThis.fetch
  const cwd = path.join(os.tmpdir(), `dsh-terms-client-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  const serverDoc = {
    version: 1,
    rev: 2,
    updatedAt: '2026-01-01T00:00:00.000Z',
    terms: [
      {
        id: 't_existing',
        term: '索引',
        aliases: [],
        parentId: null,
        note: '',
        status: 'draft',
        sources: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  }
  let fetchCount = 0
  globalThis.fetch = async (url) => {
    fetchCount += 1
    assert.match(String(url), /\/api\/dsh-terms\/tree\?cwd=/)
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, file: path.join(cwd, '.dsh', 'terms', 'terms.json'), doc: serverDoc }),
    }
  }
  try {
    assert.equal(await store.load(cwd), true)
    const notices = []
    const t = (key) => {
      notices.push(key)
      return key === 'selection.exists' ? '「{term}」已在树里，已选中该节点' : key
    }
    const source = { sessionId: 's1', messageId: 'm1', turn: 'turn-1', quote: '索引' }

    const exists = store.stage(cwd, '索引', source, t)
    assert.equal(exists, 'exists')
    assert.equal(store.get(cwd).selectedId, 't_existing')
    assert.equal(store.get(cwd).staged.length, 0)
    assert.equal(notices.length, 1)
    assert.equal(notices[0], 'selection.exists')
    assert.equal(store.get(cwd).notice, '「索引」已在树里，已选中该节点')

    // 没有翻译函数时走兜底 key，不抛错也不误写盘
    assert.equal(store.stage(cwd, '索引', source), 'exists')
    assert.equal(store.get(cwd).notice, 'selection.exists')

    const added = store.stage(cwd, '  隔离   级别 ', source, t)
    assert.equal(added, 'ok')
    assert.equal(store.get(cwd).staged.length, 1)
    assert.equal(store.get(cwd).staged[0].term, '隔离 级别')
    assert.equal(store.stage(cwd, '隔离 级别', source, t), 'staged')
    assert.equal(store.get(cwd).staged.length, 1)
    assert.equal(store.stage(cwd, '   ', source, t), 'invalid')
    assert.equal(store.get(cwd).terms.length, 1)

    store.unstage(cwd, store.get(cwd).staged[0].id)
    assert.equal(store.get(cwd).staged.length, 0)
    assert.equal(fetchCount, 1) // 暂存/取消暂存都不触网，只有首次 load 拉过一次
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('client.js 是与 src/client 同步的构建产物（含拆分模块）', () => {
  const result = spawnSync(process.execPath, ['tools/build-client.mjs', '--check'], { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const bundle = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  assert.match(bundle, /自动生成产物，请勿直接修改本文件/)
  assert.match(bundle, /window\.__ModuleLoader__\.load\(\{\s*id: 'dsh-terms'/)
  for (const id of [
    'index.cjs',
    'runtime/terms.cjs',
    'state/store.cjs',
    'data/termsRepository.cjs',
    'domain/tree.cjs',
    'session.cjs',
    'layout.cjs',
    'components/TermsPanel.cjs',
    'components/TermGraph.cjs',
    'components/CollectSection.cjs',
    'components/TermDetailSection.cjs',
    'components/ToastFeedback.cjs',
  ]) {
    assert.ok(bundle.includes(`${JSON.stringify(id)}: function (module, exports, require)`), `missing module ${id}`)
  }
  // 源码源码目录不应残留旧式 factory 包装；每个模块只允许 require('react') 作为外部依赖
  const sourceFiles = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.cjs')) sourceFiles.push(full)
    }
  }
  walk(path.join(root, 'src', 'client'))
  assert.ok(sourceFiles.length >= 20)
  for (const file of sourceFiles) {
    const body = fs.readFileSync(file, 'utf8')
    for (const match of body.matchAll(/\brequire\(\s*(['"])([^'"]+)\1\s*\)/g)) {
      assert.ok(match[2] === 'react' || match[2].startsWith('.'), `${path.basename(file)} has unexpected external require(${match[2]})`)
    }
  }
})
