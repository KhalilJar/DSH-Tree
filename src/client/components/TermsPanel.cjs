'use strict'

const { h, useState, useEffect, useRef } = require('../runtime.cjs')
const { NS } = require('../constants.cjs')
const { BUILD, beacon } = require('../beacon.cjs')
const { store } = require('../runtime/terms.cjs')
const { color, TOAST_CSS, s } = require('../styles.cjs')
const { fmt, nowIso } = require('../utils.cjs')
const { removeTerm } = require('../domain/tree.cjs')
const { pendingSelectionText } = require('../selection.cjs')
const {
  useWorkspaceRoot,
  useTermsDoc,
  useSessionsById,
  sessionLabel,
  jumpToSession,
} = require('../session.cjs')
const { TermGraph } = require('./TermGraph.cjs')
const { PanelBoundary } = require('./PanelBoundary.cjs')
const { CollectSection } = require('./CollectSection.cjs')
const { TermDetailSection } = require('./TermDetailSection.cjs')
const { ToastFeedback } = require('./ToastFeedback.cjs')

/* ─────────── 右侧「术语树」面板 · 容器（WS1） ───────────
 * 只负责：订阅 store / 会话、维护纯界面草稿状态、调用 store 编排、发 toast 与 beacon。
 * 树图画布、收词表单、节点详情/笔记编辑器、提示条各自是独立展示组件，不直接访问 store 或网络。
 */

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
  const [toast, setToast] = useState(null)
  const noteForRef = useRef(null)
  const panelRef = useRef(null)
  const noteAreaRef = useRef(null)
  const collectAreaRef = useRef(null)
  const toastTimer = useRef(null)
  const prevPendingRef = useRef(null)
  const prevSelectedRef = useRef(null)

  useEffect(() => {
    beacon('panel.mount', { cwd: cwd || null, terms: doc ? doc.terms.length : -1 })
  }, [])

  useEffect(() => {
    if (cwd) store.load(cwd)
  }, [cwd])

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    },
    [],
  )

  /** 醒目的保存提示：固定在面板可视区顶部居中，停留后再淡出；保存理解的提示停留 4.5 秒，避免一眼错过。 */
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

  // 新点了某条回复的「收词」时自动展开一次收词卡片；树还空着时也展开。其余时候尊重用户自己的收起/展开选择。
  useEffect(() => {
    if (!doc) return
    const hasPending = Boolean(doc.pending)
    if (hasPending && prevPendingRef.current !== true) setCollectOpen(true)
    prevPendingRef.current = hasPending
  }, [doc && doc.pending])

  useEffect(() => {
    if (doc && doc.terms.length === 0) setCollectOpen(true)
  }, [doc && doc.terms.length === 0])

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

  // 待收词状态下：在那条回复正文里拖选文字，停下来约 0.55 秒后只「暂存」进待收词框，不落盘、不自动挂节点；
  // 挂到哪个节点由用户在下拉框里选好后再点「添加」。每次选区变化都重置计时器，触发时重新核对当前选区。
  useEffect(() => {
    const pending = doc && doc.pending
    if (!pending || !pending.container || typeof document === 'undefined') return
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

  // 「我的理解」随内容自动长高（150–460px，可再手动往下拖）；专注写时改由 flex 撑满整个面板。
  useEffect(() => {
    const el = noteAreaRef.current
    if (!el) return
    if (noteFocus) {
      el.style.height = ''
      return
    }
    el.style.height = 'auto'
    const next = Math.min(460, Math.max(150, el.scrollHeight + 2))
    el.style.height = next + 'px'
  }, [noteDraft, noteFocus, detailOpen, selected && selected.id])

  // 收词输入框也随内容自动长高（64–220px）。
  useEffect(() => {
    const el = collectAreaRef.current
    if (!el) return
    el.style.height = 'auto'
    const next = Math.min(220, Math.max(64, el.scrollHeight + 2))
    el.style.height = next + 'px'
  }, [collectText, collectOpen, noteFocus])

  if (!cwd) {
    return h('div', { style: s.panel }, h('div', { style: s.error }, t('error.noWorkspace')))
  }
  if (!doc) return h('div', { style: s.panel })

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
    }
  }

  /**
   * 保存我的理解（显式保存，Master 决定 A：本轮不自动保存）。
   * mode='save'：普通保存；若术语还是「草稿」且这次写了非空内容，保存成功后自动转为「学习中」。
   * mode='known'：保存的同时把状态标记为「已掌握」。
   */
  const persistNote = async (mode) => {
    if (!selected) return
    if (doc.busy) return
    const value = noteDraft
    const markKnown = mode === 'known'
    const result = await store.saveNote(cwd, selected.id, value, { mode: markKnown ? 'known' : 'save', t })
    if (result.ok) {
      beacon('note.saved', { chars: value.length, mode: markKnown ? 'known' : 'save', status: result.status })
      if (markKnown) showToast(t('toast.knownSaved'), 4500)
      else if (result.promoted) showToast(t('toast.noteSavedLearning'), 4500)
      else showToast(t('toast.noteSaved'), 4500)
    }
  }

  const setStatus = async (status) => {
    if (!selected) return
    const result = await store.setStatus(cwd, selected.id, status, t)
    if (result.ok) showToast(fmt(t('toast.statusSaved'), { status: t(`status.${status}`) }))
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
  const jumpSource = (source) => {
    const sid = source && source.sessionId ? String(source.sessionId) : ''
    if (!sid) {
      showToast(t('toast.noSession'))
      return
    }
    const result = jumpToSession(scope, sid)
    beacon('source.jump', { sessionId: sid, ok: result.ok, error: result.error || '' })
    if (result.ok) showToast(fmt(t('toast.jumped'), { title: sessionLabel(sessionsById, sid) }))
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

  return h(
    'div',
    { style: s.panel, 'data-dsh-terms-panel': 'true', ref: panelRef, onKeyDown: handlePanelKeyDown },
    h('style', null, TOAST_CSS),
    h(
      'div',
      { style: s.header },
      h('h3', { style: s.title }, t('tab.title') + ' · ' + BUILD),
      h('span', { style: Object.assign({}, s.muted, { marginLeft: 'auto' }) }, fmt(t('tree.count'), { n: doc.terms.length })),
      h(
        'button',
        {
          type: 'button',
          style: s.iconButton,
          disabled: doc.loading || doc.busy,
          onClick: () => store.load(cwd, true),
        },
        doc.loading ? '…' : t('tree.reload'),
      ),
    ),
    h(
      'div',
      { style: s.row },
      focusTerm
        ? h(
            'span',
            { style: Object.assign({}, s.muted, { wordBreak: 'break-word' }) },
            `${t('focus.label')}: `,
            h('b', { style: { color: color.text } }, focusTerm.term),
            h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, s.iconButton, { marginLeft: '6px' }),
                onClick: () => store.setFocus(cwd, null),
              },
              t('focus.clear'),
            ),
          )
        : h('span', { style: s.muted }, t('focus.none')),
    ),
    doc.error ? h('div', { style: s.error }, doc.error) : null,
    doc.notice ? h('div', { style: s.notice }, doc.notice) : null,
    !noteFocus && doc.pending
      ? h(
          'div',
          { style: s.banner },
          h('div', null, t('collect.fromMessage')),
          h(
            'div',
            { style: s.row },
            h('button', { type: 'button', style: s.iconButton, onClick: () => store.clearPending(cwd) }, t('collect.clearPending')),
          ),
        )
      : null,
    noteFocus
      ? null
      : h(TermGraph, {
          doc,
          t,
          onSelect: (id) => store.select(cwd, id),
          onToggleFocus: (id) => store.setFocus(cwd, doc.focusId === id ? null : id),
        }),
    noteFocus
      ? null
      : h(CollectSection, {
          t,
          doc,
          open: collectOpen,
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
          onOpen: () => setCollectOpen(true),
          onClose: () => setCollectOpen(false),
        }),
    h(TermDetailSection, {
      t,
      doc,
      selected,
      detailOpen,
      noteFocus,
      noteDraft,
      sessionsById,
      noteAreaRef,
      onNoteChange: setNoteDraft,
      onToggleNoteFocus: (next) => setNoteFocus(next),
      onSaveNote: persistNote,
      onSetStatus: setStatus,
      onToggleFocus: () => store.setFocus(cwd, doc.focusId === selected.id ? null : selected.id),
      onJumpSource: jumpSource,
      onStartAddChild: () => {
        setCollectOpen(true)
        setParentTouched(true)
        setParentId(selected.id)
        store.notify(cwd, '')
      },
      onDelete: deleteSelected,
      onCollapse: () => {
        setDetailOpen(false)
        setNoteFocus(false)
      },
      onExpand: () => setDetailOpen(true),
    }),
    h(ToastFeedback, { toast }),
  )
}

module.exports = { TermsPanelSafe, TermsPanel }
