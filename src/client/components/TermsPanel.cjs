'use strict'

const { h, useState, useEffect, useRef } = require('../runtime.cjs')
const { NS } = require('../constants.cjs')
const { BUILD, beacon } = require('../beacon.cjs')
const { store } = require('../store.cjs')
const { color, statusColor, TOAST_CSS, s } = require('../styles.cjs')
const { fmt, parseTerms, nowIso, pathOf } = require('../utils.cjs')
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
const { ParentPicker } = require('./ParentPicker.cjs')

/* ─────────── 右侧「术语树」面板 ─────────── */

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

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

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
        const result = store.stage(cwd, latest, { sessionId: pending.sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: latest }, t)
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
    const manual = parseTerms(collectText)
    if (manual.length === 0 && doc.staged.length === 0) return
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
   * 保存我的理解。
   * mode='save'：普通保存；若术语还是「草稿」且这次写了非空内容，保存成功后自动转为「学习中」。
   * mode='known'：保存的同时把状态标记为「已掌握」。
   */
  const persistNote = async (mode) => {
    if (!selected) return
    if (doc.busy) return
    const value = noteDraft
    const targetId = selected.id
    const markKnown = mode === 'known'
    let promoted = false
    let savedStatus = ''
    const ok = await store.commit(
      cwd,
      (draft) => {
        const hit = draft.find((term) => term.id === targetId)
        if (!hit) return draft
        hit.note = value
        hit.updatedAt = nowIso()
        if (markKnown) {
          hit.status = 'known'
        } else if (hit.status === 'draft' && value.trim() !== '') {
          hit.status = 'learning'
          promoted = true
        }
        savedStatus = hit.status
        return draft
      },
      t,
    )
    if (ok) {
      beacon('note.saved', { chars: value.length, mode: markKnown ? 'known' : 'save', status: savedStatus })
      if (markKnown) showToast(t('toast.knownSaved'), 4500)
      else if (promoted) showToast(t('toast.noteSavedLearning'), 4500)
      else showToast(t('toast.noteSaved'), 4500)
    }
  }

  const setStatus = async (status) => {
    if (!selected) return
    const ok = await store.commit(
      cwd,
      (draft) => {
        const hit = draft.find((term) => term.id === selected.id)
        if (hit) {
          hit.status = status
          hit.updatedAt = nowIso()
        }
        return draft
      },
      t,
    )
    if (ok) showToast(fmt(t('toast.statusSaved'), { status: t(`status.${status}`) }))
  }

  const deleteSelected = async () => {
    if (!selected) return
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(t('node.deleteConfirm'))) return
    const targetId = selected.id
    const fallbackParent = selected.parentId || null
    await store.commit(
      cwd,
      (draft) => {
        for (const term of draft) {
          if (term.parentId === targetId) term.parentId = fallbackParent
        }
        return draft.filter((term) => term.id !== targetId)
      },
      t,
    )
    if (doc.focusId === targetId) store.setFocus(cwd, null)
    if (doc.selectedId === targetId) store.select(cwd, null)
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
    if (result.ok) {
      showToast(fmt(t('toast.jumped'), { title: sessionLabel(sessionsById, sid) }))
    } else {
      showToast(fmt(t('toast.jumpFailed'), { detail: result.error || '' }))
    }
  }

  /** 面板内快捷键：Ctrl/⌘+S 保存；Ctrl/⌘+Alt+S 保存并标记已掌握。焦点在「我的理解」里时直接生效，不必去点按钮。 */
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

  const sourceList = selected && Array.isArray(selected.sources) ? selected.sources.filter((src) => src && typeof src === 'object') : []
  const sourceGroups = []
  const quotes = []
  for (const src of sourceList) {
    const sid = typeof src.sessionId === 'string' ? src.sessionId : ''
    if (sid && !sourceGroups.some((group) => group.id === sid)) {
      sourceGroups.push({ id: sid, label: sessionLabel(sessionsById, sid) })
    }
    const text = typeof src.quote === 'string' ? src.quote.trim() : ''
    if (text && quotes.indexOf(text) === -1) quotes.push(text)
  }
  if (quotes.length > 4) quotes.length = 4

  const toastStyle = toast
    ? {
        position: 'fixed',
        zIndex: 9999,
        pointerEvents: 'none',
        left: toast.rect ? `${toast.rect.left + toast.rect.width / 2}px` : '50%',
        top: toast.rect ? `${toast.rect.top + 12}px` : '16px',
        maxWidth: toast.rect ? `${Math.max(180, toast.rect.width - 24)}px` : 'calc(100vw - 32px)',
        boxSizing: 'border-box',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        padding: '9px 16px 9px 12px',
        borderRadius: '10px',
        background: 'linear-gradient(180deg, #17a26b, #0e7c52)',
        border: '1px solid rgba(255,255,255,0.22)',
        boxShadow: '0 10px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(0,0,0,0.25)',
        color: '#ffffff',
        fontSize: '13px',
        fontWeight: 600,
        lineHeight: 1.4,
        letterSpacing: '0.01em',
        opacity: toast.leaving ? 0 : 1,
        transform: toast.leaving ? 'translate(-50%, -8px) scale(0.98)' : 'translate(-50%, 0) scale(1)',
        transition: 'opacity 260ms ease, transform 260ms ease',
        animation: toast.leaving ? 'none' : 'dshTermsToastIn 200ms ease-out',
      }
    : null

  return h(
    'div',
    { style: s.panel, 'data-dsh-terms-panel': 'true', ref: panelRef, onKeyDown: handlePanelKeyDown },
    h('style', null, TOAST_CSS),
    h(
      'div',
      { style: s.header },
      h('h3', { style: s.title }, t('tab.title') + ' · ' + BUILD),
      h(
        'span',
        { style: Object.assign({}, s.muted, { marginLeft: 'auto' }) },
        fmt(t('tree.count'), { n: doc.terms.length }),
      ),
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
            h(
              'button',
              { type: 'button', style: s.iconButton, onClick: () => store.clearPending(cwd) },
              t('collect.clearPending'),
            ),
          ),
        )
      : null,
    noteFocus ? null : h(TermGraph, { doc, cwd, t }),
    noteFocus
      ? null
      : collectOpen
      ? h(
          'div',
          { style: s.card },
          h(
            'div',
            { style: s.row },
            h('span', { style: { fontWeight: 600 } }, t('collect.title')),
            h('span', { style: s.muted }, t('collect.parent')),
            h(ParentPicker, {
              terms: doc.terms,
              value: parentId,
              onChange: (next) => {
                setParentTouched(true)
                setParentId(next)
              },
              t,
            }),
            h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
                'aria-label': t('collect.title') + ' · ' + t('card.collapse'),
                'aria-expanded': true,
                onClick: () => setCollectOpen(false),
              },
              t('card.collapse') + ' ▾',
            ),
          ),
          doc.pending ? h('div', { style: s.muted }, t('collect.stagedHint')) : null,
          doc.staged.length > 0
            ? h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
                doc.staged.map((item) =>
                  h(
                    'span',
                    {
                      key: item.id,
                      style: {
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        padding: '2px 4px 2px 10px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        lineHeight: 1.6,
                        background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14))',
                        color: 'var(--dsw-alias-label-primary, inherit)',
                      },
                    },
                    h('span', null, item.term),
                    h(
                      'button',
                      {
                        type: 'button',
                        'aria-label': t('collect.unstage'),
                        style: {
                          appearance: 'none',
                          border: 'none',
                          background: 'transparent',
                          color: 'inherit',
                          cursor: 'pointer',
                          padding: '0 4px',
                          fontSize: '13px',
                          lineHeight: 1,
                          opacity: 0.7,
                          fontFamily: 'inherit',
                        },
                        onClick: () => store.unstage(cwd, item.id),
                      },
                      '×',
                    ),
                  ),
                ),
              )
            : null,
          h('textarea', {
            ref: collectAreaRef,
            style: Object.assign({}, s.textarea, { minHeight: '64px', maxHeight: '220px', overflowY: 'auto' }),
            value: collectText,
            placeholder: t('collect.placeholder'),
            onChange: (event) => setCollectText(event.target.value),
            onKeyDown: (event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                addTerms()
              }
            },
          }),
          h(
            'div',
            { style: s.row },
            h(
              'button',
              {
                type: 'button',
                style: s.primary,
                disabled: doc.busy || parentId === null || (parseTerms(collectText).length === 0 && doc.staged.length === 0),
                onClick: addTerms,
              },
              doc.busy ? t('collect.adding') : t('collect.add'),
            ),
            h('span', { style: s.muted }, 'Ctrl/⌘ + Enter'),
          ),
        )
      : h(
          'button',
          {
            type: 'button',
            style: Object.assign({}, s.button, { alignSelf: 'flex-start' }),
            'aria-label': t('collect.expand'),
            'aria-expanded': false,
            onClick: () => setCollectOpen(true),
          },
          t('collect.open') + (doc.staged.length > 0 ? ` · ${doc.staged.length}` : ''),
        ),
    selected && detailOpen
      ? h(
          'div',
          {
            style: noteFocus
              ? Object.assign({}, s.card, { flex: '1 1 auto', minHeight: 0, overflowY: 'auto' })
              : s.card,
            'data-dsh-terms-detail': 'true',
          },
          h(
            'div',
            { style: s.row },
            h('span', { style: { fontWeight: 600, fontSize: '13px', wordBreak: 'break-word' } }, selected.term),
            h(
              'span',
              { style: Object.assign({}, s.muted, { flex: '1 1 60px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }) },
              pathOf(doc.terms, selected.id).join(' › '),
            ),
            h(
              'button',
              {
                type: 'button',
                style: s.iconButton,
                'aria-label': t('note.title') + ' · ' + t('card.collapse'),
                'aria-expanded': true,
                onClick: () => {
                  setDetailOpen(false)
                  setNoteFocus(false)
                },
              },
              t('card.collapse') + ' ▾',
            ),
          ),
          h(
            'div',
            { style: s.row },
            ['draft', 'learning', 'known'].map((status) =>
              h(
                'button',
                {
                  key: status,
                  type: 'button',
                  style: Object.assign(
                    {},
                    s.iconButton,
                    selected.status === status
                      ? { borderColor: statusColor(status), color: color.text, fontWeight: 600 }
                      : {},
                  ),
                  disabled: doc.busy,
                  onClick: () => setStatus(status),
                },
                t(`status.${status}`),
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, s.iconButton, {
                  marginLeft: 'auto',
                  borderColor: doc.focusId === selected.id ? color.accent : color.border,
                  color: doc.focusId === selected.id ? color.accent : color.muted,
                }),
                onClick: () => store.setFocus(cwd, doc.focusId === selected.id ? null : selected.id),
              },
              doc.focusId === selected.id ? '◉ ' + t('focus.label') : '◎ ' + t('focus.set'),
            ),
          ),
          sourceList.length > 0
            ? h(
                'div',
                {
                  style: { display: 'flex', flexDirection: 'column', gap: '5px', borderLeft: `2px solid ${color.border}`, paddingLeft: '8px' },
                  'data-dsh-terms-sources': 'true',
                },
                h(
                  'div',
                  { style: Object.assign({}, s.row, { gap: '5px' }) },
                  h('span', { style: s.muted }, t('node.sourceSessions') + '：'),
                  sourceGroups.length > 0
                    ? sourceGroups.map((group) =>
                        h(
                          'button',
                          {
                            key: group.id,
                            type: 'button',
                            style: s.sourceChip,
                            title: t('node.jumpTitle') + '\n' + group.id,
                            'data-source-session': group.id,
                            onClick: () => jumpSource({ sessionId: group.id }),
                          },
                          h('span', { 'aria-hidden': 'true' }, '↗'),
                          h(
                            'span',
                            { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '220px' } },
                            group.label,
                          ),
                        ),
                      )
                    : h('span', { style: s.muted }, t('node.sourceUnknown')),
                ),
                quotes.map((quote, index) =>
                  h(
                    'div',
                    {
                      key: 'quote-' + index,
                      style: {
                        color: color.muted,
                        fontSize: '11.5px',
                        lineHeight: 1.5,
                        maxHeight: '54px',
                        overflow: 'auto',
                        whiteSpace: 'pre-wrap',
                      },
                    },
                    `${t('node.sourceQuote')}：${quote}`,
                  ),
                ),
              )
            : null,
          h(
            'div',
            { style: Object.assign({}, s.row, { justifyContent: 'space-between' }) },
            h('span', { style: Object.assign({}, s.muted) }, t('note.title') + (noteFocus ? ' · ' + selected.term : '')),
            noteFocus
              ? h(
                  'button',
                  { type: 'button', style: s.iconButton, 'aria-expanded': true, onClick: () => setNoteFocus(false) },
                  t('note.focusOff'),
                )
              : h(
                  'button',
                  { type: 'button', style: s.iconButton, 'aria-expanded': false, onClick: () => setNoteFocus(true) },
                  t('note.focusOn'),
                ),
          ),
          h('textarea', {
            ref: noteAreaRef,
            'aria-label': t('note.title') + ' · ' + selected.term,
            style: noteFocus
              ? Object.assign({}, s.textarea, {
                  flex: '1 1 auto',
                  minHeight: '120px',
                  height: 'auto',
                  maxHeight: 'none',
                  resize: 'none',
                  overflowY: 'auto',
                })
              : Object.assign({}, s.textarea, { minHeight: '150px', resize: 'vertical', overflowY: 'auto' }),
            value: noteDraft,
            placeholder: t('note.placeholder'),
            onChange: (event) => setNoteDraft(event.target.value),
          }),
          h(
            'div',
            { style: s.row },
            h(
              'button',
              {
                type: 'button',
                style: s.primary,
                disabled: doc.busy,
                title: t('note.saveTip'),
                onClick: () => persistNote('save'),
              },
              doc.busy ? t('note.saving') : t('note.save'),
            ),
            h(
              'button',
              {
                type: 'button',
                style: s.noteKnown,
                disabled: doc.busy,
                title: t('note.knownTip'),
                'data-dsh-terms-known': 'true',
                onClick: () => persistNote('known'),
              },
              selected.status === 'known' ? t('note.knownDone') : t('note.known'),
            ),
            h(
              'button',
              {
                type: 'button',
                style: s.iconButton,
                onClick: () => {
                  setCollectOpen(true)
                  setParentTouched(true)
                  setParentId(selected.id)
                  store.notify(cwd, '')
                },
              },
              t('node.addChild'),
            ),
            h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, s.iconButton, { marginLeft: 'auto', color: color.danger }),
                disabled: doc.busy,
                onClick: deleteSelected,
              },
              t('node.delete'),
            ),
          ),
          h(
            'div',
            { style: Object.assign({}, s.muted, { fontSize: '11px', lineHeight: 1.4 }) },
            t('note.shortcutHint'),
          ),
        )
      : selected
      ? h(
          'div',
          {
            style: Object.assign({}, s.card, { flexDirection: 'row', alignItems: 'center', gap: '8px', padding: '7px 9px' }),
            'data-dsh-terms-detail': 'collapsed',
          },
          h('span', {
            style: { width: '8px', height: '8px', borderRadius: '50%', background: statusColor(selected.status), flex: '0 0 auto' },
          }),
          h(
            'span',
            { style: { fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } },
            selected.term,
          ),
          h('span', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t(`status.${selected.status}`)),
          h(
            'button',
            {
              type: 'button',
              style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
              'aria-label': t('note.title') + ' · ' + t('card.expand'),
              'aria-expanded': false,
              onClick: () => setDetailOpen(true),
            },
            t('card.expand') + ' ▸',
          ),
        )
      : h('div', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t('node.noSelection')),
    toast
      ? h(
          'div',
          { role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id, style: toastStyle },
          h(
            'span',
            {
              'aria-hidden': 'true',
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.24)',
                fontSize: '12px',
                lineHeight: 1,
                flex: '0 0 auto',
              },
            },
            '✓',
          ),
          h('span', { style: { minWidth: 0 } }, toast.text),
        )
      : null,
  )
}

module.exports = { TermsPanelSafe, TermsPanel }
