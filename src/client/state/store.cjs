'use strict'

/**
 * 术语客户端 Store（WS1）：纯状态容器 + 异步编排，不依赖 React / DOM / fetch / 文案表。
 *
 * 分工：
 * - data/*：HTTP 传输与仓储，返回分类结果，不抛业务异常到界面；
 * - domain/*：纯业务规则（术语、树关系、笔记、掌握状态机、收词规划）；
 * - state/workspaceReducer：纯状态迁移；
 * - 本文件：按 cwd 分桶保存状态、合并并发读取、串行化写入、把领域结果交给 reducer；
 * - runtime/terms：只创建一次浏览器端单例；测试/其他宿主可 createTermsStore 注入依赖。
 *
 * 显式保存策略（Master 决定 A）：笔记只在用户点保存 / Ctrl+S 时写入；本轮不做自动保存。
 */

const { ACTIONS, workspaceReducer, initialWorkspaceState } = require('./workspaceReducer.cjs')
const { createTermsRepository, errorText } = require('../data/termsRepository.cjs')
const { fmt, nowIso, uid } = require('../utils.cjs')
const { normalizeTermText } = require('../domain/terms.cjs')
const { stageTerm, planCollection } = require('../domain/collection.cjs')
const { applyNoteSave, applyStatusChange } = require('../domain/notes.cjs')
const { isMasteryStatus } = require('../domain/status.cjs')

function createTermsStore(deps) {
  const options = deps || {}
  const repository = options.repository || createTermsRepository()
  const now = options.now || nowIso
  const makeId = options.makeId || uid
  const onListenerError = options.onListenerError || ((error) => console.error('[dsh-terms] listener failed', error))

  const docs = new Map()
  const listeners = new Set()
  const inflightLoads = new Map()
  const writeQueues = new Map()
  let version = 0

  function emit() {
    version += 1
    for (const listener of Array.from(listeners)) {
      try {
        listener()
      } catch (error) {
        onListenerError(error)
      }
    }
  }

  function ensure(cwd) {
    const key = typeof cwd === 'string' ? cwd : ''
    let state = docs.get(key)
    if (!state) {
      state = initialWorkspaceState(key)
      docs.set(key, state)
    }
    return state
  }

  function dispatch(cwd, action) {
    const previous = ensure(cwd)
    const next = workspaceReducer(previous, action)
    if (next !== previous) {
      docs.set(previous.cwd, next)
      emit()
    }
    return next
  }

  function get(cwd) {
    return ensure(cwd)
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {}
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  function getVersion() {
    return version
  }

  function setFocus(cwd, id) {
    dispatch(cwd, { type: ACTIONS.FOCUS_SET, id: id || null })
  }

  function select(cwd, id) {
    dispatch(cwd, { type: ACTIONS.SELECT_SET, id: id || null })
  }

  function requestCollect(cwd, pending) {
    dispatch(cwd, { type: ACTIONS.PENDING_SET, pending: pending || null })
  }

  function clearPending(cwd) {
    dispatch(cwd, { type: ACTIONS.PENDING_CLEAR })
  }

  function notify(cwd, text) {
    dispatch(cwd, { type: ACTIONS.NOTICE_SET, text: String(text == null ? '' : text) })
  }

  function translate(t, key) {
    return typeof t === 'function' ? t(key) : key
  }

  /** 划词暂存：只改内存待收词框，绝不触网。 */
  function stage(cwd, text, source, t) {
    const current = ensure(cwd)
    const outcome = stageTerm({ terms: current.terms, staged: current.staged }, text, source, { id: makeId() })
    if (outcome.result === 'invalid') return 'invalid'
    if (outcome.result === 'exists') {
      select(cwd, outcome.existingId)
      dispatch(cwd, {
        type: ACTIONS.NOTICE_SET,
        text: fmt(translate(t, 'selection.exists'), { term: outcome.existingTerm }),
      })
      return 'exists'
    }
    if (outcome.result === 'staged') return 'staged'
    dispatch(cwd, {
      type: ACTIONS.STAGE_SET,
      staged: outcome.staged,
      notice: String(translate(t, 'selection.staged') || ''),
    })
    return 'ok'
  }

  function unstage(cwd, id) {
    const current = ensure(cwd)
    const next = current.staged.filter((item) => item.id !== id)
    if (next.length !== current.staged.length) dispatch(cwd, { type: ACTIONS.STAGE_SET, staged: next })
    return next.length
  }

  /** 读取文档；同一 cwd 并发调用共享同一个 Promise（包括强制刷新）。 */
  function load(cwd, force) {
    const current = ensure(cwd)
    if (current.loaded && !force) return Promise.resolve(true)
    const running = inflightLoads.get(current.cwd)
    if (running) return running
    dispatch(current.cwd, { type: ACTIONS.LOAD_START })
    const task = repository
      .load(current.cwd)
      .then((result) => {
        if (result.ok) {
          dispatch(current.cwd, { type: ACTIONS.LOAD_SUCCESS, doc: result.doc, file: result.file })
          return true
        }
        dispatch(current.cwd, { type: ACTIONS.LOAD_FAILURE, error: result.message || result.code || 'load failed' })
        return false
      })
      .catch((error) => {
        dispatch(current.cwd, { type: ACTIONS.LOAD_FAILURE, error: errorText(error) })
        return false
      })
      .finally(() => {
        if (inflightLoads.get(current.cwd) === task) inflightLoads.delete(current.cwd)
      })
    inflightLoads.set(current.cwd, task)
    return task
  }

  /**
   * 串行写入单个 cwd。mutate(draftTerms) 读取执行时刻的最新术语并返回新数组（也兼容原地修改返回 undefined）。
   * 成功返回 true；冲突/失败返回 false，并把最新树或错误原因写进状态机，调用方只需处理 UI 提示。
   */
  function commit(cwd, mutate, t) {
    const key = ensure(cwd).cwd
    const previous = writeQueues.get(key) || Promise.resolve()
    const task = previous
      .catch(() => undefined)
      .then(async () => {
        let state = ensure(key)
        if (!state.loaded) {
          const ok = await load(key)
          if (!ok) return false
          state = ensure(key)
        }
        dispatch(key, { type: ACTIONS.WRITE_BEGIN })
        let ok = false
        try {
          const draft = state.terms.slice()
          const produced = typeof mutate === 'function' ? mutate(draft) : draft
          const nextTerms = produced === undefined ? draft : produced
          if (!Array.isArray(nextTerms)) throw new Error('commit mutate must return a terms array')
          const payload = {
            cwd: key,
            doc: { version: 1, rev: state.rev, updatedAt: state.updatedAt || null, terms: nextTerms },
          }
          const result = await repository.save(payload)
          if (result.ok) {
            dispatch(key, { type: ACTIONS.WRITE_SUCCESS, doc: result.doc, file: result.file })
            ok = true
          } else if (result.kind === 'conflict') {
            dispatch(key, { type: ACTIONS.WRITE_CONFLICT, doc: result.doc || null, file: result.file })
            dispatch(key, { type: ACTIONS.NOTICE_SET, text: translate(t, 'error.conflict') || 'conflict' })
            ok = false
          } else {
            const shown = fmt(translate(t, 'error.save'), { detail: result.message || result.code || 'save failed' })
            dispatch(key, { type: ACTIONS.WRITE_FAILURE, error: shown, code: result.code || '' })
            ok = false
          }
        } catch (error) {
          const shown = fmt(translate(t, 'error.save'), { detail: errorText(error) })
          dispatch(key, { type: ACTIONS.WRITE_FAILURE, error: shown, code: 'TERMS_UNEXPECTED' })
          ok = false
        }
        return ok
      })
    const tail = task.then(
      () => undefined,
      () => undefined,
    )
    writeQueues.set(key, tail)
    tail.finally(() => {
      if (writeQueues.get(key) === tail) writeQueues.delete(key)
    })
    return task
  }

  /** 显式保存笔记。mode='known' 是「保存并标记已掌握」。 */
  function saveNote(cwd, id, value, options) {
    const opts = options || {}
    const mode = opts.mode === 'known' ? 'known' : 'save'
    let plan = null
    return commit(
      cwd,
      (draft) => {
        plan = applyNoteSave(draft, id, value, { mode, stamp: now() })
        return plan.terms
      },
      opts.t,
    ).then((ok) => ({ ok, found: Boolean(plan && plan.found), status: plan ? plan.savedStatus : '', promoted: Boolean(plan && plan.promoted) }))
  }

  function setStatus(cwd, id, status, t) {
    // 非法掌握状态在触网前直接拒绝，不产生一次无意义的写入。
    if (!isMasteryStatus(status)) return Promise.resolve({ ok: false, found: false, status: null })
    let plan = null
    return commit(
      cwd,
      (draft) => {
        plan = applyStatusChange(draft, id, status, now())
        return plan.terms
      },
      t,
    ).then((ok) => ({ ok, found: Boolean(plan && plan.found), status: plan ? plan.status : null }))
  }

  /** 统一收词：待收词框 staged + 手动输入一起挂到明确父节点；只提交一次，只产生一次写入状态迁移。 */
  async function addCollected(cwd, parentId, manualText, t) {
    const before = ensure(cwd)
    const hasIncoming = before.staged.length > 0 || String(manualText || '').trim() !== ''
    if (!hasIncoming) return false
    let plan = null
    const ok = await commit(
      cwd,
      (draft) => {
        const state = ensure(cwd)
        plan = planCollection({
          terms: draft,
          staged: state.staged,
          manualText,
          pending: state.pending,
          parentId,
          stamp: now(),
          nextId: () => makeId(),
        })
        return plan.nextTerms
      },
      t,
    )
    if (!ok || !plan) return false
    dispatch(cwd, { type: ACTIONS.PENDING_CLEAR })
    const first = plan.newIds[0]
    if (first) {
      dispatch(cwd, { type: ACTIONS.FOCUS_SET, id: first })
      dispatch(cwd, { type: ACTIONS.SELECT_SET, id: first })
    }
    dispatch(cwd, { type: ACTIONS.NOTICE_SET, text: fmt(translate(t, 'collect.added'), { n: plan.createdCount }) })
    return true
  }

  return {
    subscribe,
    getVersion,
    ensure,
    get,
    setFocus,
    select,
    requestCollect,
    clearPending,
    notify,
    stage,
    unstage,
    load,
    commit,
    saveNote,
    setStatus,
    addCollected,
  }
}

module.exports = { createTermsStore }
