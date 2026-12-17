'use strict'

/**
 * WS3 显式保存/收词生命周期模型（纯函数，不接文件、网络或界面）。
 * 从现有 store 行为提炼的「单飞 + 保存后按节点保留草稿」状态模型，供集成参考。
 * - save/status/collect/delete 写请求共享单飞锁 saving；在途时新写请求被忽略。
 * - drafts[id] 仅在文本与已落盘 note 不同时存在；保存中允许继续编辑/切换节点。
 * - 成功或冲突时以服务端 doc 为新基线，修剪失效焦点/选择与已追平的草稿。
 * - 节点消失时保留其草稿（orphanDraftIds），仅显式丢弃或成功删除该节点才移除。
 * - 收词成功只消费请求发起时的 staged 快照；在途新增暂存/手动输入/pending 改动保留。
 * - 面板卸载/重挂只切 panelMounted；草稿、收词暂存与在途写全部保留。
 * 时间戳、来源、id 均由调用方随动作传入，保证本模块确定且无副作用。
 */

const { termKey, parseTerms } = require('../domain/terms.cjs')
const { stageTerm } = require('../domain/collection.cjs')
const { isMasteryStatus } = require('../domain/status.cjs')

const LIFECYCLE_ACTIONS = Object.freeze({
  LOAD_REQUEST: 'load/request', LOAD_SUCCESS: 'load/success', LOAD_FAILURE: 'load/failure',
  NOTE_EDIT: 'note/edit', NOTE_DISCARD: 'note/discard', NOTE_NOT_DIRTY: 'note/notDirty',
  FOCUS_SET: 'focus/set', SELECT_SET: 'select/set',
  SAVE_REQUEST: 'save/request', STATUS_REQUEST: 'status/request',
  COLLECT_REQUEST: 'collect/request', DELETE_REQUEST: 'delete/request',
  COLLECT_TEXT_SET: 'collect/textSet', COLLECT_STAGE: 'collect/stage',
  COLLECT_UNSTAGE: 'collect/unstage', COLLECT_CLEAR: 'collect/clear', PENDING_SET: 'collect/pendingSet',
  WRITE_SUCCESS: 'write/success', WRITE_CONFLICT: 'write/conflict', WRITE_FAILURE: 'write/failure',
  NOTICE_SET: 'ui/noticeSet', PANEL_UNMOUNT: 'ui/unmount', PANEL_REMOUNT: 'ui/remount',
})

const WRITE_IDLE = 'idle'
const WRITE_SAVING = 'saving'
const WRITE_SUCCEEDED = 'succeeded'
const WRITE_CONFLICT = 'conflict'
const WRITE_ERROR = 'error'
const WRITE_REQUESTS = Object.freeze([
  LIFECYCLE_ACTIONS.SAVE_REQUEST, LIFECYCLE_ACTIONS.STATUS_REQUEST,
  LIFECYCLE_ACTIONS.COLLECT_REQUEST, LIFECYCLE_ACTIONS.DELETE_REQUEST,
])

function idleRow() {
  return Object.freeze({
    [LIFECYCLE_ACTIONS.SAVE_REQUEST]: WRITE_SAVING,
    [LIFECYCLE_ACTIONS.STATUS_REQUEST]: WRITE_SAVING,
    [LIFECYCLE_ACTIONS.COLLECT_REQUEST]: WRITE_SAVING,
    [LIFECYCLE_ACTIONS.DELETE_REQUEST]: WRITE_SAVING,
  })
}
/** 写状态转换表：只有 idle/终态可发起写；saving 只接受三类写结果。 */
const WRITE_TRANSITIONS = Object.freeze({
  [WRITE_IDLE]: idleRow(),
  [WRITE_SAVING]: Object.freeze({
    [LIFECYCLE_ACTIONS.WRITE_SUCCESS]: WRITE_SUCCEEDED,
    [LIFECYCLE_ACTIONS.WRITE_CONFLICT]: WRITE_CONFLICT,
    [LIFECYCLE_ACTIONS.WRITE_FAILURE]: WRITE_ERROR,
  }),
  [WRITE_SUCCEEDED]: idleRow(),
  [WRITE_CONFLICT]: idleRow(),
  [WRITE_ERROR]: idleRow(),
})

function initialLifecycleState(cwd) {
  return {
    cwd: typeof cwd === 'string' ? cwd : '', file: '', rev: 0, updatedAt: null, terms: [],
    loadStatus: 'idle', loadError: '',
    writeStatus: WRITE_IDLE, writeError: '', writeErrorCode: '', saving: null,
    drafts: {}, collectText: '', staged: [], pending: null, focusId: null, selectedId: null,
    notice: '', panelMounted: true,
  }
}

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)

function findTerm(state, id) {
  if (typeof id !== 'string' || !id) return null
  for (let i = 0; i < state.terms.length; i += 1) {
    if (state.terms[i] && state.terms[i].id === id) return state.terms[i]
  }
  return null
}

function noteOfTerm(term) {
  if (!term) return null
  return typeof term.note === 'string' ? term.note : term.note == null ? '' : String(term.note)
}

/** 文本控件应显示的文本：本地脏草稿优先，否则为已落盘 note（无节点为空串）。 */
function draftOf(state, id) {
  if (hasOwn(state.drafts, id)) return state.drafts[id]
  const base = noteOfTerm(findTerm(state, id))
  return base === null ? '' : base
}

function isNoteDirty(state, id) {
  if (!hasOwn(state.drafts, id)) return false
  const base = noteOfTerm(findTerm(state, id))
  return base === null || state.drafts[id] !== base
}

function dirtyNoteIds(state) {
  return Object.keys(state.drafts).filter((id) => isNoteDirty(state, id))
}

/** 服务端已无此节点、但仍有未保存草稿的节点（只保留，不自动丢弃）。 */
function orphanDraftIds(state) {
  return Object.keys(state.drafts).filter((id) => !findTerm(state, id))
}

function discardDraft(state, id) {
  if (!hasOwn(state.drafts, id)) return state
  const drafts = Object.assign({}, state.drafts)
  delete drafts[id]
  return Object.assign({}, state, { drafts })
}

function pendingOf(pending) {
  return pending && typeof pending === 'object' ? Object.assign({}, pending) : null
}

function samePending(a, b) {
  if (!a && !b) return true
  if (!a || !b) return false
  return a.sessionId === b.sessionId && a.messageId === b.messageId &&
    String(a.turn == null ? '' : a.turn) === String(b.turn == null ? '' : b.turn) &&
    String(a.quote == null ? '' : a.quote) === String(b.quote == null ? '' : b.quote)
}

/**
 * 以最新落盘文档为基线：修剪失效焦点/选择、去掉服务端已存在的 staged 重复词、
 * 移除「草稿恰好等于新 note」的条目；不等的新草稿与孤儿草稿原样保留。
 */
function applyServerDoc(state, doc, file) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.terms)) return null
  const terms = doc.terms.slice()
  const ids = new Set(terms.map((term) => term.id))
  const keys = new Set(terms.map((term) => termKey(term.term)))
  const staged = state.staged.filter((item) => !keys.has(termKey(item.term)))
  const drafts = {}
  let draftsChanged = false
  Object.keys(state.drafts).forEach((id) => {
    const term = terms.find((item) => item.id === id)
    if (term && state.drafts[id] === noteOfTerm(term)) { draftsChanged = true; return }
    drafts[id] = state.drafts[id]
  })
  const rev = typeof doc.rev === 'number' && Number.isFinite(doc.rev) ? doc.rev : Number(doc.rev) || 0
  return Object.assign({}, state, {
    file: typeof file === 'string' && file ? file : state.file,
    rev,
    updatedAt: doc.updatedAt == null ? null : doc.updatedAt,
    terms, staged,
    drafts: draftsChanged ? drafts : state.drafts,
    focusId: state.focusId && ids.has(state.focusId) ? state.focusId : null,
    selectedId: state.selectedId && ids.has(state.selectedId) ? state.selectedId : null,
  })
}

function beginWrite(state, descriptor) {
  return Object.assign({}, state, {
    saving: descriptor, writeStatus: WRITE_SAVING, writeError: '', writeErrorCode: '', notice: '',
  })
}

function finishWrite(state, patch) {
  return Object.assign({}, state, { saving: null, writeError: '', writeErrorCode: '', notice: '' }, patch)
}

function isBusy(state) { return Boolean(state && state.saving) }

function canSaveNote(state, id) {
  return !isBusy(state) && Boolean(findTerm(state, id)) && isNoteDirty(state, id)
}
function saveDisabled(state, id) { return !canSaveNote(state, id) }

/** 「已掌握」可把干净笔记的状态提升为 known；已 known 且干净时禁用。 */
function canMarkKnown(state, id) {
  const term = findTerm(state, id)
  if (isBusy(state) || !term) return false
  return isNoteDirty(state, id) || term.status !== 'known'
}

function canRequestStatus(state, id, status) {
  const term = findTerm(state, id)
  return !isBusy(state) && Boolean(term) && isMasteryStatus(status) && term.status !== status
}
function canRequestDelete(state, id) { return !isBusy(state) && Boolean(findTerm(state, id)) }

function hasCollectable(state) {
  return state.staged.length > 0 || parseTerms(state.collectText).length > 0
}
function validParent(state, parentId) {
  return parentId === '' || (typeof parentId === 'string' && Boolean(findTerm(state, parentId)))
}
function canRequestCollect(state, parentId) {
  return !isBusy(state) && validParent(state, parentId) && hasCollectable(state)
}

function requestSave(state, act) {
  const term = findTerm(state, act.id)
  if (isBusy(state) || !term) return state
  const mode = act.mode === 'known' ? 'known' : 'save'
  const dirty = isNoteDirty(state, act.id)
  if (!dirty && (mode === 'save' || term.status === 'known')) return state
  return beginWrite(state, { kind: 'note', targetId: act.id, mode, sentText: draftOf(state, act.id) })
}

function requestStatus(state, act) {
  if (!canRequestStatus(state, act.id, act.status)) return state
  return beginWrite(state, { kind: 'status', targetId: act.id, status: act.status })
}

function requestDelete(state, act) {
  if (!canRequestDelete(state, act.id)) return state
  return beginWrite(state, { kind: 'delete', targetId: act.id })
}

function requestCollect(state, act) {
  if (!canRequestCollect(state, act.parentId) || !hasCollectable(state)) return state
  const manual = parseTerms(state.collectText)
  const firstRaw = state.staged.length > 0 ? state.staged[0].term : manual[0]
  return beginWrite(state, {
    kind: 'collect',
    targetId: act.parentId === '' ? null : act.parentId,
    stagedIds: state.staged.map((item) => item.id),
    pending: pendingOf(state.pending),
    manualText: state.collectText,
    firstKey: termKey(firstRaw),
  })
}

function settleSuccess(state, act) {
  const inflight = state.saving
  const applied = applyServerDoc(state, act.doc, act.file)
  if (!applied) return state
  const notice = typeof act.notice === 'string' ? act.notice : ''
  if (inflight.kind === 'collect') {
    const consumed = new Set(inflight.stagedIds)
    const staged = applied.staged.filter((item) => !consumed.has(item.id))
    let pending = applied.pending
    if (staged.length === 0 && samePending(pending, inflight.pending)) pending = null
    const collectText = applied.collectText === inflight.manualText ? '' : applied.collectText
    let { focusId, selectedId } = applied
    const hit = applied.terms.find((term) => termKey(term.term) === inflight.firstKey)
    if (hit) { focusId = hit.id; selectedId = hit.id }
    return finishWrite(Object.assign({}, applied, { staged, pending, collectText, focusId, selectedId }),
      { writeStatus: WRITE_SUCCEEDED, notice })
  }
  if (inflight.kind === 'delete') {
    const drafts = Object.assign({}, applied.drafts)
    delete drafts[inflight.targetId]
    return finishWrite(Object.assign({}, applied, { drafts }), { writeStatus: WRITE_SUCCEEDED, notice })
  }
  return finishWrite(applied, { writeStatus: WRITE_SUCCEEDED, notice })
}

function settleConflict(state, act) {
  let base = state
  if (act.doc) {
    const applied = applyServerDoc(state, act.doc, act.file)
    if (applied) base = applied
  }
  return finishWrite(base, {
    writeStatus: WRITE_CONFLICT, writeError: '', writeErrorCode: 'TERMS_CONFLICT',
    notice: typeof act.notice === 'string' ? act.notice : '',
  })
}

function settleFailure(state, act) {
  return finishWrite(state, {
    writeStatus: WRITE_ERROR,
    writeError: act.error == null ? '' : String(act.error),
    writeErrorCode: act.code == null ? '' : String(act.code),
    notice: typeof act.notice === 'string' ? act.notice : '',
  })
}

function setAnchor(state, field, id) {
  let target = null
  if (id != null && id !== '') {
    if (!findTerm(state, id)) return state
    target = id
  }
  if (state[field] === target) return state
  return Object.assign({}, state, { [field]: target })
}

/**
 * @param {object} state initialLifecycleState() 产生的状态
 * @param {{type:string}} action LIFECYCLE_ACTIONS 中的一种动作
 * @returns {object} 新状态；被忽略或无效的动作返回原引用
 */
function lifecycleReducer(state, action) {
  if (!state || typeof state !== 'object') return state
  const act = action && typeof action === 'object' ? action : null
  if (!act || typeof act.type !== 'string') return state
  switch (act.type) {
    case LIFECYCLE_ACTIONS.LOAD_REQUEST: {
      if (isBusy(state) || state.loadStatus === 'loading') return state
      if (state.loadStatus === 'ready' && !act.force) return state
      return Object.assign({}, state, { loadStatus: 'loading', loadError: '' })
    }
    case LIFECYCLE_ACTIONS.LOAD_SUCCESS: {
      const applied = applyServerDoc(state, act.doc, act.file)
      if (!applied) return state
      return Object.assign({}, applied, { loadStatus: 'ready', loadError: '' })
    }
    case LIFECYCLE_ACTIONS.LOAD_FAILURE: {
      return Object.assign({}, state, {
        loadStatus: 'error', loadError: String(act.error || 'load failed'),
      })
    }
    case LIFECYCLE_ACTIONS.NOTE_EDIT: {
      if (typeof act.id !== 'string' || !act.id) return state
      const term = findTerm(state, act.id)
      if (!term) return state
      const text = act.text == null ? '' : String(act.text)
      if (hasOwn(state.drafts, act.id) && state.drafts[act.id] === text) return state
      if (text === noteOfTerm(term)) return discardDraft(state, act.id)
      const drafts = Object.assign({}, state.drafts)
      drafts[act.id] = text
      return Object.assign({}, state, { drafts })
    }
    case LIFECYCLE_ACTIONS.NOTE_DISCARD:
    case LIFECYCLE_ACTIONS.NOTE_NOT_DIRTY:
      return discardDraft(state, act.id)
    case LIFECYCLE_ACTIONS.FOCUS_SET:
      return setAnchor(state, 'focusId', act.id)
    case LIFECYCLE_ACTIONS.SELECT_SET:
      return setAnchor(state, 'selectedId', act.id)
    case LIFECYCLE_ACTIONS.SAVE_REQUEST:
      return requestSave(state, act)
    case LIFECYCLE_ACTIONS.STATUS_REQUEST:
      return requestStatus(state, act)
    case LIFECYCLE_ACTIONS.COLLECT_REQUEST:
      return requestCollect(state, act)
    case LIFECYCLE_ACTIONS.DELETE_REQUEST:
      return requestDelete(state, act)
    case LIFECYCLE_ACTIONS.COLLECT_TEXT_SET: {
      const text = act.text == null ? '' : String(act.text)
      if (text === state.collectText) return state
      return Object.assign({}, state, { collectText: text })
    }
    case LIFECYCLE_ACTIONS.COLLECT_STAGE: {
      const outcome = stageTerm({ terms: state.terms, staged: state.staged }, act.text, act.source, { id: act.id })
      if (outcome.result === 'ok') {
        return Object.assign({}, state, {
          staged: outcome.staged,
          notice: typeof act.notice === 'string' ? act.notice : state.notice,
        })
      }
      if (outcome.result === 'exists') {
        const notice = typeof act.existsNotice === 'string' ? act.existsNotice : state.notice
        if (state.selectedId === outcome.existingId && state.notice === notice) return state
        return Object.assign({}, state, { selectedId: outcome.existingId, notice })
      }
      return state
    }
    case LIFECYCLE_ACTIONS.COLLECT_UNSTAGE: {
      const staged = state.staged.filter((item) => item.id !== act.id)
      return staged.length === state.staged.length ? state : Object.assign({}, state, { staged })
    }
    case LIFECYCLE_ACTIONS.COLLECT_CLEAR: {
      if (state.pending === null && state.staged.length === 0) return state
      return Object.assign({}, state, { pending: null, staged: [] })
    }
    case LIFECYCLE_ACTIONS.PENDING_SET: {
      return Object.assign({}, state, {
        pending: pendingOf(act.pending),
        notice: typeof act.notice === 'string' ? act.notice : '',
      })
    }
    case LIFECYCLE_ACTIONS.WRITE_SUCCESS: {
      return isBusy(state) ? settleSuccess(state, act) : state
    }
    case LIFECYCLE_ACTIONS.WRITE_CONFLICT: {
      if (!isBusy(state)) return state
      if (act.doc && !applyServerDoc(state, act.doc, act.file)) return state
      return settleConflict(state, act)
    }
    case LIFECYCLE_ACTIONS.WRITE_FAILURE: {
      return isBusy(state) ? settleFailure(state, act) : state
    }
    case LIFECYCLE_ACTIONS.NOTICE_SET: {
      const notice = act.notice == null ? '' : String(act.notice)
      return notice === state.notice ? state : Object.assign({}, state, { notice })
    }
    case LIFECYCLE_ACTIONS.PANEL_UNMOUNT:
      return state.panelMounted === false ? state : Object.assign({}, state, { panelMounted: false })
    case LIFECYCLE_ACTIONS.PANEL_REMOUNT:
      return state.panelMounted === true ? state : Object.assign({}, state, { panelMounted: true })
    default:
      return state
  }
}

module.exports = {
  LIFECYCLE_ACTIONS, WRITE_IDLE, WRITE_SAVING, WRITE_SUCCEEDED, WRITE_CONFLICT, WRITE_ERROR,
  WRITE_REQUESTS, WRITE_TRANSITIONS, initialLifecycleState, lifecycleReducer,
  draftOf, noteOfTerm, isNoteDirty, notDirty: discardDraft, dirtyNoteIds, orphanDraftIds,
  isBusy, canSaveNote, saveDisabled, canMarkKnown, canRequestStatus, canRequestDelete,
  canRequestCollect,
}
