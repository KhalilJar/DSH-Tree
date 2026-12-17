'use strict'

/**
 * 工作区术语文档状态机（WS1）：纯 reducer。
 *
 * 关注点分离：
 * - 数据真源：file / rev / updatedAt / terms（与 Host 落盘文档同形）
 * - 读取生命周期：loadStatus = idle | loading | ready | error
 * - 写入生命周期：writeStatus = idle | saving | succeeded | conflict | error
 *   四类写结果一一对应成功 / 冲突（可恢复，已刷新最新树）/ 失败（保留未保存草稿供重试）
 * - 草稿与选择：focusId / selectedId / pending / staged
 * - 兼容展示字段：loaded / loading / busy / busyCount / error / notice
 *
 * 所有更新都返回新对象，不修改旧 state；时间、id、文案由调用方注入。
 */

const { termKey } = require('../domain/terms.cjs')

const LOAD_STATUS = Object.freeze({ IDLE: 'idle', LOADING: 'loading', READY: 'ready', ERROR: 'error' })
const WRITE_STATUS = Object.freeze({
  IDLE: 'idle',
  SAVING: 'saving',
  SUCCEEDED: 'succeeded',
  CONFLICT: 'conflict',
  ERROR: 'error',
})

const ACTIONS = Object.freeze({
  LOAD_START: 'doc/loadStart',
  LOAD_SUCCESS: 'doc/loadSuccess',
  LOAD_FAILURE: 'doc/loadFailure',
  WRITE_BEGIN: 'write/begin',
  WRITE_SUCCESS: 'write/success',
  WRITE_CONFLICT: 'write/conflict',
  WRITE_FAILURE: 'write/failure',
  STAGE_SET: 'collect/stageSet',
  NOTICE_SET: 'ui/noticeSet',
  FOCUS_SET: 'focus/set',
  SELECT_SET: 'select/set',
  PENDING_SET: 'collect/pendingSet',
  PENDING_CLEAR: 'collect/pendingClear',
})

function initialWorkspaceState(cwd) {
  return {
    cwd: typeof cwd === 'string' ? cwd : '',
    file: '',
    rev: 0,
    updatedAt: null,
    terms: [],
    loadStatus: LOAD_STATUS.IDLE,
    loadError: '',
    writeStatus: WRITE_STATUS.IDLE,
    writeError: '',
    writeErrorCode: '',
    loaded: false,
    loading: false,
    busy: false,
    busyCount: 0,
    error: '',
    notice: '',
    focusId: null,
    selectedId: null,
    pending: null,
    staged: [],
  }
}

/** 只保留当前文档里仍存在的焦点/选中/待收词，防止写入/冲突刷新后悬挂。 */
function applyDocument(state, nextDoc, nextFile) {
  const incoming = nextDoc && typeof nextDoc === 'object' ? nextDoc : {}
  const terms = Array.isArray(incoming.terms) ? incoming.terms.slice() : []
  const ids = new Set(terms.map((term) => term.id))
  const keys = new Set(terms.map((term) => termKey(term.term)))
  return Object.assign({}, state, {
    file: typeof nextFile === 'string' && nextFile ? nextFile : state.file,
    rev: typeof incoming.rev === 'number' ? incoming.rev : Number(incoming.rev) || 0,
    updatedAt: incoming.updatedAt == null ? null : incoming.updatedAt,
    terms,
    loaded: true,
    loading: false,
    loadStatus: LOAD_STATUS.READY,
    loadError: '',
    error: '',
    focusId: state.focusId && ids.has(state.focusId) ? state.focusId : null,
    selectedId: state.selectedId && ids.has(state.selectedId) ? state.selectedId : null,
    staged: state.staged.filter((item) => !keys.has(termKey(item.term))),
  })
}

function finishWrite(state, patch) {
  const remaining = Math.max(0, state.busyCount - 1)
  return Object.assign({}, state, patch, {
    busyCount: remaining,
    busy: remaining > 0,
    writeStatus: remaining > 0 ? WRITE_STATUS.SAVING : patch.writeStatus,
  })
}

function workspaceReducer(state, action) {
  const act = action || {}
  switch (act.type) {
    case ACTIONS.LOAD_START:
      return Object.assign({}, state, {
        loadStatus: LOAD_STATUS.LOADING,
        loading: true,
        loadError: '',
      })

    case ACTIONS.LOAD_SUCCESS:
      return applyDocument(state, act.doc, act.file)

    case ACTIONS.LOAD_FAILURE:
      return Object.assign({}, state, {
        loadStatus: LOAD_STATUS.ERROR,
        loading: false,
        loadError: String(act.error || ''),
        error: String(act.error || ''),
      })

    case ACTIONS.WRITE_BEGIN: {
      const nextCount = state.busyCount + 1
      return Object.assign({}, state, {
        busyCount: nextCount,
        busy: true,
        writeStatus: WRITE_STATUS.SAVING,
        writeError: '',
        writeErrorCode: '',
        error: '',
        notice: '',
      })
    }

    case ACTIONS.WRITE_SUCCESS: {
      const updated = applyDocument(state, act.doc, act.file)
      return finishWrite(updated, {
        writeStatus: WRITE_STATUS.SUCCEEDED,
        writeError: '',
        writeErrorCode: '',
        error: '',
      })
    }

    case ACTIONS.WRITE_CONFLICT: {
      const updated = act.doc ? applyDocument(state, act.doc, act.file) : state
      return finishWrite(updated, {
        writeStatus: WRITE_STATUS.CONFLICT,
        writeError: '',
        writeErrorCode: 'TERMS_CONFLICT',
        error: '',
      })
    }

    case ACTIONS.WRITE_FAILURE:
      return finishWrite(state, {
        writeStatus: WRITE_STATUS.ERROR,
        writeError: String(act.error || ''),
        writeErrorCode: String(act.code || ''),
        error: String(act.error || ''),
      })

    case ACTIONS.STAGE_SET:
      return Object.assign({}, state, {
        staged: Array.isArray(act.staged) ? act.staged.slice() : state.staged.slice(),
        notice: typeof act.notice === 'string' ? act.notice : state.notice,
      })

    case ACTIONS.NOTICE_SET:
      return Object.assign({}, state, { notice: String(act.text || '') })

    case ACTIONS.FOCUS_SET:
      return Object.assign({}, state, { focusId: act.id || null })

    case ACTIONS.SELECT_SET:
      return Object.assign({}, state, { selectedId: act.id || null })

    case ACTIONS.PENDING_SET:
      return Object.assign({}, state, { pending: act.pending || null, notice: '' })

    case ACTIONS.PENDING_CLEAR:
      return Object.assign({}, state, { pending: null, staged: [] })

    default:
      return state
  }
}

module.exports = {
  LOAD_STATUS,
  WRITE_STATUS,
  ACTIONS,
  initialWorkspaceState,
  applyDocument,
  workspaceReducer,
}
