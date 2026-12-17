'use strict'

const { h, useState, useEffect, useRef } = require('../runtime.cjs')
const { NS } = require('../constants.cjs')
const { BUILD, beacon } = require('../beacon.cjs')
const { store } = require('../runtime/terms.cjs')
const { DESIGN_CSS } = require('../design.cjs')
const { fmt } = require('../utils.cjs')
const { removeTerm, ROOT_ID } = require('../domain/tree.cjs')
const { pendingSelectionText } = require('../selection.cjs')
const {
  useWorkspaceRoot,
  useTermsDoc,
  useSessionsById,
  sessionLabel,
  jumpToSession,
} = require('../session.cjs')
const { Icon } = require('./Icon.cjs')
const { TermGraph } = require('./TermGraph.cjs')
const { PanelBoundary } = require('./PanelBoundary.cjs')
const { OverviewBar } = require('./OverviewBar.cjs')
const { TermIndex } = require('./TermIndex.cjs')
const { CollectPopover } = require('./CollectPopover.cjs')
const { TermDetailSection } = require('./TermDetailSection.cjs')
const { ToastFeedback } = require('./ToastFeedback.cjs')

/* ─────────── 右侧「术语树」面板 · 工作台容器（WS4） ───────────
 * 顶部：OverviewBar（品牌/三态统计/掌握率/刷新/收词/侧栏开关）。
 * 主体：左 = 画布区（TermGraph + TermIndex 索引栏 + 可拖拽 resizer + 详情/收词侧栏），右 = 详情侧栏（TermDetailSection）。
 * 专注写作模式：详情占满整个面板。收词表单浮层（CollectPopover）盖在主体之上。
 * 容器只负责：订阅 store/会话、维护纯界面草稿、调用 store 编排、toast 与 beacon；不直接读写网络。
 */

const MODE_NARROW = 860
const ASIDE_MIN = 236
const ASIDE_MAX = 460
const ASIDE_DEFAULT = 304

function TermsPanelSafe(props) {
  return h(PanelBoundary, null, h(TermsPanel, props))
}

function TermsPanel(props) {
  const { sessionId, scope } = props
  const t = scope.locale.bind(NS)
  const cwd = useWorkspaceRoot(scope, sessionId)
  const doc = useTermsDoc(cwd)
  const sessionsById = useSessionsById(scope)
  const [collectOpen, setCollectOpen] = useState(false)
  const [collectText, setCollectText] = useState('')
  const [parentId, setParentId] = useState(null)
  const [parentTouched, setParentTouched] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [detailOpen, setDetailOpen] = useState(true)
  const [noteFocus, setNoteFocus] = useState(false)
  const [asideOpen, setAsideOpen] = useState(true)
  const [asideWidth, setAsideWidth] = useState(ASIDE_DEFAULT)
  const [resizing, setResizing] = useState(false)
  const [mode, setMode] = useState('wide')
  const [toast, setToast] = useState(null)
  const noteForRef = useRef(null)
  const panelRef = useRef(null)
  const noteAreaRef = useRef(null)
  const collectAreaRef = useRef(null)
  const toastTimer = useRef(null)
  const prevPendingRef = useRef(null)
  const prevSelectedRef = useRef(null)
  const modeRef = useRef('wide')
  const resizeCleanupRef = useRef(null)

  useEffect(() => {
    beacon('panel.mount', { cwd: cwd || null, terms: doc ? doc.terms.length : -1 })
  }, [])

  useEffect(() => {
    if (cwd) store.load(cwd)
  }, [cwd])

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
      if (resizeCleanupRef.current) resizeCleanupRef.current()
    },
    [],
  )

  // 容器宽度 → wide / narrow（窄时侧栏变抽屉并先收起，保证画布优先）。
  useEffect(() => {
    const el = panelRef.current
    if (!el) return undefined
    const measure = () => {
      const width = el.clientWidth || 0
      const next = width > 0 && width < MODE_NARROW ? 'narrow' : 'wide'
      if (next === modeRef.current) return
      modeRef.current = next
      setMode(next)
      if (next === 'narrow') setAsideOpen(false)
    }
    measure()
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure)
      ro.observe(el)
      return () => ro.disconnect()
    }
    return undefined
  }, [])

  /** 醒目的保存提示：固定在面板可视区顶部居中，停留 4.5s（保存类）/2.8s（状态类）后再淡出。 */
  const showToast = (text, holdMs) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    let rect = null
    try {
      const el = panelRef.current
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null
      if (r && r.width > 0) rect = { left: r.left, top: r.top, width: r.width }
    } catch {}
    setToast({ id: Date.now(), text, leaving: false, rect })
    beacon('toast.show', { text: String(text).slice(0, 80) })
    toastTimer.current = setTimeout(() => {
      setToast((cur) => (cur ? Object.assign({}, cur, { leaving: true }) : cur))
      toastTimer.current = setTimeout(() => {
        setToast(null)
        toastTimer.current = null
      }, 300)
    }, typeof holdMs === 'number' ? holdMs : 2800)
  }

  const selected = doc && doc.selectedId ? doc.terms.find((term) => term.id === doc.selectedId) : null
  const focusTerm = doc && doc.focusId ? doc.terms.find((term) => term.id === doc.focusId) : null

  // 新点了某条回复的「收词」时自动展开一次收词浮层；树还空着时也展开（引导第一次收词），并把「挂到」预置为根节点。
  useEffect(() => {
    if (!doc) return
    const hasPending = Boolean(doc.pending)
    if (hasPending && prevPendingRef.current !== true) setCollectOpen(true)
    prevPendingRef.current = hasPending
  }, [doc && doc.pending])

  useEffect(() => {
    // 只有首次读取完成且确实空树时才自动展开引导；读取中的初始空状态不能误触。
    if (doc && doc.loaded && doc.terms.length === 0) {
      setCollectOpen(true)
      setParentId((cur) => (cur === null ? '' : cur))
    }
  }, [doc && doc.loaded, doc && doc.terms.length === 0])

  // 选中的节点换了就展开详情卡；换成另一个节点时退出专注写；没有选中时也退出专注写。
  useEffect(() => {
    const id = selected ? selected.id : null
    if (id && prevSelectedRef.current !== id) {
      setDetailOpen(true)
      if (prevSelectedRef.current) setNoteFocus(false)
    }
    if (!id) setNoteFocus(false)
    prevSelectedRef.current = id
  }, [selected && selected.id])

  // 「挂到」默认跟随当前焦点节点：用户没手动改过下拉框时，焦点变了就跟着变。
  // 没有焦点节点时保持「未选择」，必须由用户在下拉框里明确选一个挂点（根节点也要自己选）。
  useEffect(() => {
    if (parentTouched) return
    const desired = doc && doc.focusId ? doc.focusId : null
    setParentId((current) => (current === desired ? current : desired))
  }, [doc && doc.focusId, parentTouched])

  // 待收词状态下：在那条回复正文里拖选文字，停约 0.55s 后只「暂存」进待收框，不落盘、不自动挂节点；
  // 挂到哪个节点由用户在下拉框里选好后再点添加。每次选区变化都重置计时器，触发时重新核对当前选区。
  useEffect(() => {
    const pending = doc && doc.pending
    if (!pending || !pending.container || typeof document === 'undefined') return undefined
    let timer = null
    let scheduledText = ''
    const cancel = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      scheduledText = ''
    }
    const onSelectionChange = () => {
      cancel()
      const text = pendingSelectionText(pending, typeof window !== 'undefined' ? window.getSelection() : null)
      if (!text || text.length > 200) return
      scheduledText = text
      timer = setTimeout(() => {
        timer = null
        if (!pending.container || !pending.container.isConnected) return
        const latest = pendingSelectionText(pending, window.getSelection())
        if (!latest || latest !== scheduledText) return
        const result = store.stage(
          cwd,
          latest,
          { sessionId: pending.sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: latest },
          t,
        )
        beacon('selection.staged', { chars: latest.length, result })
      }, 550)
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange)
      cancel()
    }
  }, [doc && doc.pending && doc.pending.container, doc && doc.pending && doc.pending.messageId, cwd])

  useEffect(() => {
    if (!selected) {
      noteForRef.current = null
      setNoteDraft('')
      return
    }
    if (noteForRef.current !== selected.id) {
      noteForRef.current = selected.id
      setNoteDraft(selected.note || '')
    }
  }, [selected && selected.id, selected && selected.note])

  // 「我的理解」随内容自动长高（常规视图 190–520px）；专注写时交给 CSS flex 撑满整个面板。
  useEffect(() => {
    const el = noteAreaRef.current
    if (!el) return
    if (noteFocus || !detailOpen) {
      el.style.height = ''
      return
    }
    el.style.height = 'auto'
    const maxH = typeof window !== 'undefined' && window.innerHeight >= 980 ? 520 : 460
    const next = Math.min(maxH, Math.max(190, el.scrollHeight + 2))
    el.style.height = next + 'px'
  }, [noteDraft, noteFocus, detailOpen, selected && selected.id])

  // 进入专注模式后把键盘焦点放进笔记编辑器；退出时归还给树图区域（由浏览器焦点管理）。
  useEffect(() => {
    if (!noteFocus) return
    const el = noteAreaRef.current
    if (el && typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true })
      } catch {}
    }
  }, [noteFocus])

  // 收词输入框也随内容自动长高（92–220px）。
  useEffect(() => {
    const el = collectAreaRef.current
    if (!el) return
    el.style.height = 'auto'
    const next = Math.min(220, Math.max(92, el.scrollHeight + 2))
    el.style.height = next + 'px'
  }, [collectText, collectOpen, noteFocus])

  if (!cwd) {
    return h('div', { className: 'dt-shell', 'data-dsh-terms-panel': 'true', ref: panelRef }, h('style', null, DESIGN_CSS), h('div', { className: 'dt-error', style: { margin: '16px' } }, t('error.noWorkspace')))
  }
  if (!doc) return h('div', { className: 'dt-shell', 'data-dsh-terms-panel': 'true', ref: panelRef }, h('style', null, DESIGN_CSS))

  const openCollectFor = (target) => {
    setCollectOpen(true)
    if (target !== undefined && target !== null) {
      setParentTouched(true)
      setParentId(target === ROOT_ID ? '' : target)
    }
    store.notify(cwd, '')
  }

  const addTerms = async () => {
    if (doc.staged.length === 0 && String(collectText || '').trim() === '') return
    if (parentId === null) {
      store.notify(cwd, t('collect.pickParent'))
      return
    }
    const ok = await store.addCollected(cwd, parentId === '' ? '' : parentId, collectText, t)
    if (ok) {
      setParentTouched(false)
      setCollectText('')
      setCollectOpen(false)
    }
  }

  /**
   * 保存我的理解（显式保存，Master 决定 A：本轮不自动保存）。
   * mode='save'：普通保存；若术语还是「草稿」且这次写了非空内容，保存成功后自动转为「学习中」。
   * mode='known'：保存的同时把状态标记为「已掌握」。
   */
  const persistNote = async (modeArg) => {
    if (!selected) return
    if (doc.busy) return
    const value = noteDraft
    const markKnown = modeArg === 'known'
    const result = await store.saveNote(cwd, selected.id, value, { mode: markKnown ? 'known' : 'save', t })
    if (result && result.ok) {
      beacon('note.saved', { chars: value.length, mode: markKnown ? 'known' : 'save', status: result.status })
      if (markKnown) showToast(t('toast.knownSaved'), 4500)
      else if (result.promoted) showToast(t('toast.noteSavedLearning'), 4500)
      else showToast(t('toast.noteSaved'), 4500)
    }
  }

  const setStatus = async (status) => {
    if (!selected) return
    const result = await store.setStatus(cwd, selected.id, status, t)
    if (result && result.ok) showToast(fmt(t('toast.statusSaved'), { status: t(`status.${status}`) }))
  }

  const deleteSelected = async () => {
    if (!selected) return
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(t('node.deleteConfirm'))) return
    const targetId = selected.id
    const ok = await store.commit(cwd, (draft) => removeTerm(draft, targetId).terms, t)
    if (!ok) return
    const latest = store.get(cwd)
    if (latest.focusId === targetId) store.setFocus(cwd, null)
    if (latest.selectedId === targetId) store.select(cwd, null)
  }

  /** 点击「来源会话」胶囊：跳到那条会话，回看当时完整的解释。 */
  const jumpSource = (sid) => {
    const id = sid ? String(sid) : ''
    if (!id) {
      showToast(t('toast.noSession'))
      return
    }
    const result = jumpToSession(scope, id)
    beacon('source.jump', { sessionId: id, ok: result.ok, error: result.error || '' })
    if (result.ok) showToast(fmt(t('toast.jumped'), { title: sessionLabel(sessionsById, id) }))
    else showToast(fmt(t('toast.jumpFailed'), { detail: result.error || '' }))
  }

  /** 面板内快捷键：Ctrl/⌘+S 保存；Ctrl/⌘+Alt+S 保存并标记已掌握。 */
  const handlePanelKeyDown = (event) => {
    if (!event || event.isComposing) return
    const key = String(event.key || '').toLowerCase()
    if (key !== 's') return
    if (!(event.ctrlKey || event.metaKey)) return
    if (event.shiftKey) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    if (event.altKey) persistNote('known')
    else persistNote('save')
  }

  const toggleNoteFocus = (next) => {
    if (typeof next === 'boolean') setNoteFocus(next)
    else setNoteFocus(!noteFocus)
  }

  const startResize = (event) => {
    if (event.button !== undefined && event.button !== 0) return
    event.preventDefault()
    if (resizeCleanupRef.current) resizeCleanupRef.current()
    const startX = event.clientX
    const startWidth = asideWidth
    const hostWidth = panelRef.current && panelRef.current.clientWidth ? panelRef.current.clientWidth : 1200
    const maxAllowed = Math.max(ASIDE_MIN, Math.min(ASIDE_MAX, hostWidth - 380))
    setResizing(true)
    const onMove = (ev) => {
      const next = Math.max(ASIDE_MIN, Math.min(maxAllowed, startWidth + (startX - ev.clientX)))
      setAsideWidth(Math.round(next))
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      resizeCleanupRef.current = null
      setResizing(false)
    }
    resizeCleanupRef.current = stop
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  const onResizerKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    setAsideWidth((cur) => Math.max(ASIDE_MIN, Math.min(ASIDE_MAX, cur + (event.key === 'ArrowLeft' ? 16 : -16))))
  }

  const detail = h(TermDetailSection, {
    t,
    doc,
    selected,
    detailOpen,
    noteFocus,
    noteDraft,
    sessionsById,
    noteAreaRef,
    onNoteChange: setNoteDraft,
    onToggleNoteFocus: toggleNoteFocus,
    onSaveNote: persistNote,
    onSetStatus: setStatus,
    onToggleFocus: (id) => store.setFocus(cwd, doc.focusId === id ? null : id),
    onJumpSource: jumpSource,
    onStartAddChild: () => openCollectFor(selected ? selected.id : undefined),
    onDelete: deleteSelected,
    onCollapse: () => {
      setDetailOpen(false)
      setNoteFocus(false)
    },
    onExpand: () => setDetailOpen(true),
  })

  const notices =
    doc.error || doc.notice
      ? h(
          'div',
          { className: 'dt-notices' },
          doc.error ? h('div', { className: 'dt-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, doc.error)) : null,
          doc.notice ? h('div', { className: 'dt-notice', role: 'status' }, h(Icon, { name: 'info', size: 14 }), h('span', null, doc.notice)) : null,
        )
      : null

  // 窄栏里详情是从右侧覆盖画布的抽屉：选中节点后自动展开，用户不用再猜要去点侧栏开关。
  const selectTerm = (id) => {
    store.select(cwd, id)
    if (mode === 'narrow') setAsideOpen(true)
  }

  const graphCanvas = noteFocus
    ? null
    : h(
        'div',
        { className: 'dt-canvas', 'data-dsh-terms-canvas': 'true' },
        h(TermIndex, { t, terms: doc.terms, selectedId: doc.selectedId || null, onSelect: selectTerm, onCollect: () => openCollectFor() }),
        h(
          'div',
          { className: 'dt-stage', 'data-dsh-terms-stage': 'true' },
          notices,
          h(TermGraph, {
            doc,
            t,
            onSelect: selectTerm,
            onToggleFocus: (id) => store.setFocus(cwd, doc.focusId === id ? null : id),
            onQuickAdd: (id) => openCollectFor(id),
          }),
        ),
      )

  const aside = noteFocus
    ? null
    : asideOpen
      ? h(
          'aside',
          { className: 'dt-side', 'data-dsh-terms-aside': 'true', style: { width: asideWidth + 'px' }, 'aria-label': t('detail.asideAria') },
          h('div', { className: 'dt-side-scroll' }, detail),
        )
      : null

  const resizer = !noteFocus && asideOpen && mode !== 'narrow'
    ? h('div', {
        className: `dt-resizer${resizing ? ' is-dragging' : ''}`,
        role: 'separator',
        'aria-orientation': 'vertical',
        'aria-label': t('detail.resizeAria'),
        'aria-valuemin': ASIDE_MIN,
        'aria-valuemax': ASIDE_MAX,
        'aria-valuenow': asideWidth,
        tabIndex: 0,
        'data-dsh-terms-resizer': 'true',
        onPointerDown: startResize,
        onKeyDown: onResizerKeyDown,
      })
    : null

  const popover = !noteFocus && collectOpen
    ? h(CollectPopover, {
        t,
        doc,
        open: true,
        text: collectText,
        parentId,
        textareaRef: collectAreaRef,
        onTextChange: setCollectText,
        onPickParent: (next) => {
          setParentTouched(true)
          setParentId(next)
        },
        onAdd: addTerms,
        onUnstage: (id) => store.unstage(cwd, id),
        onClearPending: () => store.clearPending(cwd),
        onClose: () => setCollectOpen(false),
      })
    : null

  const main = noteFocus
    ? h('div', { className: 'dt-main dt-main-focus', 'data-dsh-terms-focus-layout': 'true' }, detail)
    : h('div', { className: 'dt-main' }, graphCanvas, resizer, aside, popover)

  return h(
    'div',
    { className: 'dt-shell', 'data-dsh-terms-panel': 'true', 'data-mode': mode, ref: panelRef, onKeyDown: handlePanelKeyDown },
    h('style', null, DESIGN_CSS),
    h(OverviewBar, {
      t,
      doc,
      asideOpen,
      noteFocus,
      onReload: () => store.load(cwd, true),
      onToggleAside: () => setAsideOpen((v) => !v),
      onOpenCollect: () => openCollectFor(),
    }),
    noticeUntilFocus(notices, noteFocus),
    main,
    h(ToastFeedback, { toast }),
  )
}

/** 专注写作时把错误/提示带到详情顶部，避免只藏在画布层。 */
function noticeUntilFocus(notices, noteFocus) {
  return noteFocus && notices ? h('div', { className: 'dt-notices is-docked' }, notices.props.children) : null
}

module.exports = { TermsPanelSafe, TermsPanel }
