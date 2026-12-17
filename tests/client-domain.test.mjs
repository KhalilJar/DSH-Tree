import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const domain = (name) => require(path.join(root, 'src/client/domain', name))
const terms = domain('terms.cjs')
const tree = domain('tree.cjs')
const status = domain('status.cjs')
const notes = domain('notes.cjs')
const collection = domain('collection.cjs')

const STAMP = '2026-12-17T00:00:00.000Z'

test('domain/terms：解析、归一化、同名键与默认对象都不改入参', () => {
  assert.deepEqual(terms.parseTerms(' 索引, 隔离级别，回表、B+树; 覆盖索引；事务\n\n'), ['索引', '隔离级别', '回表', 'B+树', '覆盖索引', '事务'])
  assert.equal(terms.parseTerms('a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z,A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y').length, 50)
  assert.deepEqual(terms.parseTerms(' ,，、； \n'), [])
  assert.equal(terms.normalizeTermText('  隔离   级别\tMVCC '), '隔离 级别 MVCC')
  assert.equal(terms.normalizeTermText('x'.repeat(300)).length, 200)
  assert.equal(terms.normalizeTermText(null), '')
  assert.equal(terms.normalizeTermText('abcdef', 3), 'abc')
  assert.equal(terms.termKey('MVCC'), 'mvcc')
  assert.equal(terms.termKey(null), '')

  const rawSource = { sessionId: 1, messageId: 'm1', turn: 't1', quote: '原文' }
  const src = terms.createSource(rawSource)
  assert.deepEqual(src, { sessionId: '', messageId: 'm1', turn: 't1', quote: '原文' })
  assert.deepEqual(terms.createSource(null), { sessionId: '', messageId: '', turn: '', quote: '' })

  const aliases = ['隔离']
  const sources = [{ sessionId: 's1', messageId: 'm1', turn: '3', quote: '隔离级别' }]
  const created = terms.createTerm({ id: 't1', term: '隔离级别', aliases, parentId: '', status: 'draft', sources, stamp: STAMP })
  assert.deepEqual(created, {
    id: 't1',
    term: '隔离级别',
    aliases: ['隔离'],
    parentId: null,
    note: '',
    status: 'draft',
    sources: [{ sessionId: 's1', messageId: 'm1', turn: '3', quote: '隔离级别' }],
    createdAt: STAMP,
    updatedAt: STAMP,
  })
  aliases.push('别的')
  sources[0].quote = '被改了'
  assert.deepEqual(created.aliases, ['隔离'])
  assert.equal(created.sources[0].quote, '隔离级别')
})

test('domain/tree：路径、焦点链、子节点与删除重挂都是纯函数', () => {
  const original = [
    { id: 'db', term: '数据库', parentId: null },
    { id: 'idx', term: '索引', parentId: 'db' },
    { id: 'btree', term: 'B+树', parentId: 'idx' },
    { id: 'tx', term: '事务', parentId: 'db' },
  ]
  const frozen = JSON.parse(JSON.stringify(original))
  assert.deepEqual(tree.pathOf(original, 'btree'), ['数据库', '索引', 'B+树'])
  assert.deepEqual(tree.pathOf(original, 'missing'), [])
  assert.deepEqual([...tree.chainOf(original, 'btree')], ['btree', 'idx', 'db'])
  assert.equal(tree.chainOf(original, 'missing').size, 1)
  assert.deepEqual(tree.childrenOf(original, 'db').map((t) => t.id), ['idx', 'tx'])
  assert.deepEqual(tree.childrenOf(original, 'missing'), [])

  const removed = tree.removeTerm(original, 'idx')
  assert.equal(removed.removed.id, 'idx')
  assert.deepEqual(removed.terms.map((t) => [t.id, t.parentId]), [['db', null], ['btree', 'db'], ['tx', 'db']])
  assert.equal(original[2].parentId, 'idx')

  const rootRemoved = tree.removeTerm(original, 'db')
  assert.deepEqual(rootRemoved.terms.map((t) => [t.id, t.parentId]), [['idx', null], ['btree', 'idx'], ['tx', null]])

  const untouched = tree.removeTerm(original, 'missing')
  assert.notEqual(untouched.terms, original)
  assert.deepEqual(untouched.terms, frozen)
  assert.equal(untouched.removed, null)
})

test('domain/status 与 notes：掌握状态机、显式保存与不修改旧树', () => {
  assert.deepEqual([...status.MASTERY_STATUSES], ['draft', 'learning', 'known'])
  assert.equal(status.isMasteryStatus('published'), false)
  assert.equal(status.nextStatusAfterNote('draft', '', 'save'), 'draft')
  assert.equal(status.nextStatusAfterNote('draft', '   \n', 'save'), 'draft')
  assert.equal(status.nextStatusAfterNote('draft', '我的理解', 'save'), 'learning')
  assert.equal(status.nextStatusAfterNote('learning', '', 'save'), 'learning')
  assert.equal(status.nextStatusAfterNote('known', '补充', 'save'), 'known')
  assert.equal(status.nextStatusAfterNote('draft', '直接掌握', 'known'), 'known')
  assert.equal(status.nextStatusAfterNote('draft', '', 'known'), 'known')
  assert.equal(status.nextStatusAfterStatusChange('learning'), 'learning')
  assert.equal(status.nextStatusAfterStatusChange('invalid'), null)

  const old = [
    { id: 'a', term: 'A', note: '', status: 'draft', updatedAt: 'old' },
    { id: 'b', term: 'B', note: '已有', status: 'learning', updatedAt: 'old' },
  ]
  const snapshot = JSON.parse(JSON.stringify(old))
  const promoted = notes.applyNoteSave(old, 'a', '第一版理解', { mode: 'save', stamp: STAMP })
  assert.equal(promoted.found, true)
  assert.equal(promoted.promoted, true)
  assert.equal(promoted.savedStatus, 'learning')
  assert.equal(promoted.terms[0].note, '第一版理解')
  assert.equal(promoted.terms[0].status, 'learning')
  assert.equal(promoted.terms[0].updatedAt, STAMP)
  assert.equal(promoted.terms[1], old[1])
  assert.deepEqual(old, snapshot)

  const keptLearning = notes.applyNoteSave(old, 'b', '继续补充', { mode: 'save', stamp: STAMP })
  assert.equal(keptLearning.terms[1].status, 'learning')
  assert.equal(keptLearning.terms[1].note, '继续补充')
  assert.equal(keptLearning.promoted, false)

  const known = notes.applyNoteSave(old, 'a', '', { mode: 'known', stamp: STAMP })
  assert.equal(known.terms[0].status, 'known')
  assert.equal(known.savedStatus, 'known')
  assert.equal(known.promoted, false)
  const knownStays = notes.applyNoteSave(known.terms, 'a', '再补充一点', { mode: 'save', stamp: STAMP })
  assert.equal(knownStays.terms[0].status, 'known')
  assert.equal(knownStays.promoted, false)

  assert.equal(notes.applyNoteSave(old, 'missing', 'x', { stamp: STAMP }).found, false)
  const changed = notes.applyStatusChange(old, 'b', 'known', STAMP)
  assert.equal(changed.found, true)
  assert.equal(changed.terms[1].status, 'known')
  assert.equal(old[1].status, 'learning')
  const invalid = notes.applyStatusChange(old, 'a', 'published', STAMP)
  assert.equal(invalid.found, false)
  assert.equal(invalid.status, null)
  assert.deepEqual(invalid.terms, old)
})

test('domain/collection：划词只暂存，已有/重复/空白/新词四种结果正确', () => {
  const state = { terms: [{ id: 't_idx', term: '索引', sources: [] }], staged: [] }
  const source = { sessionId: 's1', messageId: 'm1', turn: '7', quote: '索引' }
  const existing = collection.stageTerm(state, ' 索引 ', source, { id: 'x1' })
  assert.equal(existing.result, 'exists')
  assert.equal(existing.existingId, 't_idx')
  assert.equal(existing.existingTerm, '索引')
  assert.equal(state.staged.length, 0)

  assert.equal(collection.stageTerm(state, '  ', source, { id: 'x2' }).result, 'invalid')
  const added = collection.stageTerm(state, '  隔离   级别 ', { ...source, quote: '隔离级别' }, { id: 'x3' })
  assert.equal(added.result, 'ok')
  assert.equal(added.staged.length, 1)
  assert.deepEqual(added.staged[0], {
    id: 'x3',
    term: '隔离 级别',
    source: { sessionId: 's1', messageId: 'm1', turn: '7', quote: '隔离 级别' },
  })
  assert.equal(state.staged.length, 0)

  const next = { terms: state.terms, staged: added.staged }
  const again = collection.stageTerm(next, '隔离 级别', source, { id: 'x4' })
  assert.equal(again.result, 'staged')
  assert.equal(again.staged.length, 1)

  // 未验证归属的划词（messageId 为空）仍可新建术语，但来源字段不冒填。
  const unverified = collection.stageTerm(state, '回表', { sessionId: 's1', messageId: '', turn: '', quote: '回表' }, { id: 'x5' })
  assert.equal(unverified.result, 'ok')
  assert.equal(unverified.staged[0].source.messageId, '')
  assert.equal(unverified.staged[0].source.turn, '')
})

test('domain/collection：统一收词把待选词与手动输入一起挂到明确父节点、带真实来源且不重复建同名', () => {
  const old = [{ id: 'root', term: '数据库', parentId: null, aliases: ['DB'], note: '旧笔记', status: 'known', sources: [{ sessionId: 's0', messageId: 'm0', turn: '1', quote: '数据库' }], createdAt: 'c0', updatedAt: 'u0' }]
  const snapshot = JSON.parse(JSON.stringify(old))
  let counter = 0
  const nextId = () => `new_${++counter}`
  const plan = collection.planCollection({
    terms: old,
    staged: [{ id: 'stg1', term: '隔离级别', source: { sessionId: 's1', messageId: 'm1', turn: '7', quote: '隔离级别' } }],
    manualText: '回表, MVCC\n回表',
    pending: { sessionId: 's1', messageId: 'm1', turn: '7' },
    parentId: 'root',
    stamp: STAMP,
    nextId,
  })
  assert.equal(plan.incomingCount, 4)
  assert.equal(plan.createdCount, 3)
  // newIds 是本次提交触及/新建的术语 id（含原有命中项），供 store 选中第一个新词。
  assert.deepEqual(plan.newIds, ['stg1', 'new_1', 'new_2', 'new_1'])
  assert.deepEqual(old, snapshot)
  assert.equal(plan.nextTerms.length, 4)
  assert.deepEqual(plan.nextTerms.map((t) => [t.term, t.parentId, t.status]), [
    ['数据库', null, 'known'],
    ['隔离级别', 'root', 'draft'],
    ['回表', 'root', 'draft'],
    ['MVCC', 'root', 'draft'],
  ])
  assert.deepEqual(plan.nextTerms[1].sources, [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '隔离级别' }])
  assert.deepEqual(plan.nextTerms[2].sources, [{ sessionId: 's1', messageId: 'm1', turn: '7', quote: '' }])
  assert.equal(plan.nextTerms[2].createdAt, STAMP)
  assert.equal(plan.nextTerms[2].updatedAt, STAMP)
  assert.deepEqual(plan.nextTerms[2].aliases, [])

  const rootPlan = collection.planCollection({ terms: [], staged: [], manualText: '索引', pending: null, parentId: '', stamp: STAMP, nextId })
  assert.equal(rootPlan.nextTerms[0].parentId, null)
  assert.deepEqual(rootPlan.nextTerms[0].sources, [])
})

test('domain/collection：已有术语只合并非空 messageId 的来源，重复来源不追加且最多保留最近 20 条', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ sessionId: 's', messageId: `m${i}`, turn: '1', quote: i === 19 ? '' : `q${i}` }))
  const existing = { id: 't1', term: '索引', parentId: 'root', aliases: [], note: '', status: 'learning', sources: many, createdAt: 'c', updatedAt: 'u' }
  const nextId = () => 'unused'
  const duplicate = collection.planCollection({
    terms: [existing],
    staged: [],
    manualText: '索引',
    pending: { sessionId: 's', messageId: 'm19', turn: '1' },
    parentId: 'root',
    stamp: STAMP,
    nextId,
  })
  assert.equal(duplicate.createdCount, 0)
  assert.equal(duplicate.nextTerms.length, 1)
  assert.equal(duplicate.nextTerms[0].sources.length, 20)
  assert.equal(duplicate.nextTerms[0].updatedAt, 'u')
  assert.equal(duplicate.nextTerms[0].updatedAt, 'u')

  const overflow = collection.planCollection({
    terms: [existing],
    staged: [],
    manualText: '索引',
    pending: { sessionId: 's', messageId: 'new', turn: '9' },
    parentId: 'root',
    stamp: STAMP,
    nextId,
  })
  assert.equal(overflow.nextTerms[0].sources.length, 20)
  assert.deepEqual(overflow.nextTerms[0].sources[0], many[1])
  assert.deepEqual(overflow.nextTerms[0].sources[19], { sessionId: 's', messageId: 'new', turn: '9', quote: '' })
  assert.equal(overflow.nextTerms[0].updatedAt, STAMP)
  assert.equal(existing.sources.length, 20)

  const unverified = collection.planCollection({
    terms: [existing],
    staged: [],
    manualText: '索引',
    pending: { sessionId: 's', messageId: '', turn: '' },
    parentId: 'root',
    stamp: STAMP,
    nextId,
  })
  assert.equal(unverified.nextTerms[0].sources.length, 20)
  assert.equal(unverified.nextTerms[0].updatedAt, 'u')
})
