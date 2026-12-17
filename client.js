/**
 * dsh-terms Client 端 —— 自动生成产物，请勿直接修改本文件。
 * 源码在 src/client/（每个文件一个职责）；改完运行 npm run build:client 重新生成。
 * 构建脚本：tools/build-client.mjs；校验是否最新：npm run check:client。
 *
 * 三个入口：
 *   1. 右栏标签「术语树」——可视化树图：看树、设焦点、写理解、收词
 *   2. 每条 assistant 回复下方的「收词」按钮
 *   3. 输入框上方的「术语」按钮——打开右栏
 *
 * 数据真源在 Host：<工作区>/.dsh/terms/terms.json，本模块只做展示与编辑。
 */

window.__ModuleLoader__.load({
  id: 'dsh-terms',
  factory(require) {
    'use strict'
    const __react = require('react')
    const __modules = {
      "beacon.cjs": function (module, exports, require) {
'use strict'

/* ─────────── 诊断信标（排查客户端加载/渲染问题用，可随时删） ─────────── */
const BEACON = '/api/dsh-terms/beacon'
const BUILD = 'v8-notes'
if (typeof window !== 'undefined') beacon('module.load')
function beacon(label, data) {
  try {
    fetch(BEACON, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
      body: JSON.stringify({ build: BUILD, label, at: new Date().toISOString(), data: data || null }),
    }).catch(() => {})
  } catch {
    /* 信标失败不影响功能 */
  }
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('error', (event) => {
    const message = String((event && event.message) || '')
    if (message.includes('ResizeObserver loop')) return
    const error = event && event.error
    beacon('window.error', {
      message,
      source: String((event && event.filename) || ''),
      line: (event && event.lineno) || 0,
      stack: String((error && error.stack) || (error && error.message) || '').slice(0, 1500),
    })
  })
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason
      beacon('window.rejection', {
        message: String((reason && (reason.stack || reason.message)) || reason || '').slice(0, 4000),
      })
    })
  }

module.exports = { BUILD, beacon }
      },
      "components/CollectAction.cjs": function (module, exports, require) {
'use strict'

const { h, useState } = require('../runtime.cjs')
const { beacon } = require('../beacon.cjs')
const { store } = require('../runtime/terms.cjs')
const { resolveWorkspaceRoot } = require('../session.cjs')
const { barIconStyle } = require('../styles.cjs')
const { NS, TAB_ID } = require('../constants.cjs')
const { Tip } = require('./Tip.cjs')

function CollectAction(props) {
  const { messageId, sessionId, scope } = props
  const t = scope.locale.bind(NS)
  const [hover, setHover] = useState(false)
  const iconStyle = {
    color: hover ? 'var(--dsw-alias-label-secondary, currentColor)' : 'var(--dsw-alias-label-tertiary, currentColor)',
    background: hover ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.16))' : 'transparent',
  }
  const onClick = (event) => {
    beacon('collect.click')
    const cwd = resolveWorkspaceRoot(scope, sessionId)
    // 操作栏所在的 [data-turn-tail] 节点就是这条最终回复的正文容器（宿主 TurnTailNodeView 把 tail 和 assistant-actions 渲染在同一个 div 里）。
    const button = event && event.currentTarget
    let container = null
    try {
      container = button && typeof button.closest === 'function' ? button.closest('[data-turn-tail]') : null
    } catch {
      container = null
    }
    const turn = container ? String(container.getAttribute('data-turn-tail') || '') : ''
    beacon('collect.cwd', { cwd: cwd || null, sessionId: String(sessionId || ''), turn, hasContainer: Boolean(container) })
    if (cwd) store.requestCollect(cwd, { sessionId, messageId, turn, container })
    try {
      scope.sidebarRight.openTab(TAB_ID)
      beacon('collect.openTab.ok')
    } catch (error) {
      beacon('collect.openTab.error', {
        message: String((error && (error.stack || error.message)) || error).slice(0, 2000),
      })
    }
  }
  return h(
    Tip,
    { label: t('action.title') },
    h(
      'button',
      {
        type: 'button',
        'aria-label': t('action.title'),
        style: Object.assign({}, barIconStyle, iconStyle),
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        onClick,
      },
      '✎',
    ),
  )
}

module.exports = { CollectAction }
      },
      "components/CollectSection.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')
const { parseTerms } = require('../domain/terms.cjs')
const { s } = require('../styles.cjs')
const { ParentPicker } = require('./ParentPicker.cjs')

/**
 * 收词卡片（纯展示 + 表单回调，WS1）：待收词框里的划词暂存、手动输入、挂点选择与添加动作。
 * 不读 store、不发请求；父节点默认策略、提交与结果反馈都由容器负责。
 */
function CollectSection(props) {
  const {
    t,
    doc,
    open,
    text,
    parentId,
    textareaRef,
    onTextChange,
    onPickParent,
    onAdd,
    onUnstage,
    onOpen,
    onClose,
  } = props
  if (!open) {
    return h(
      'button',
      {
        type: 'button',
        style: Object.assign({}, s.button, { alignSelf: 'flex-start' }),
        'aria-label': t('collect.expand'),
        'aria-expanded': false,
        onClick: onOpen,
      },
      t('collect.open') + (doc.staged.length > 0 ? ` · ${doc.staged.length}` : ''),
    )
  }
  const cannotAdd = doc.busy || parentId === null || (parseTerms(text).length === 0 && doc.staged.length === 0)
  return h(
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
        onChange: onPickParent,
        t,
      }),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
          'aria-label': t('collect.title') + ' · ' + t('card.collapse'),
          'aria-expanded': true,
          onClick: onClose,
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
                  onClick: () => onUnstage(item.id),
                },
                '×',
              ),
            ),
          ),
        )
      : null,
    h('textarea', {
      ref: textareaRef,
      style: Object.assign({}, s.textarea, { minHeight: '64px', maxHeight: '220px', overflowY: 'auto' }),
      value: text,
      placeholder: t('collect.placeholder'),
      onChange: (event) => onTextChange(event.target.value),
      onKeyDown: (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          event.preventDefault()
          onAdd()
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
          disabled: cannotAdd,
          onClick: onAdd,
        },
        doc.busy ? t('collect.adding') : t('collect.add'),
      ),
      h('span', { style: s.muted }, 'Ctrl/⌘ + Enter'),
    ),
  )
}

module.exports = { CollectSection }
      },
      "components/DockButton.cjs": function (module, exports, require) {
'use strict'

const { h, useState } = require('../runtime.cjs')
const { beacon } = require('../beacon.cjs')
const { barIconStyle } = require('../styles.cjs')
const { NS, TAB_ID } = require('../constants.cjs')
const { Tip } = require('./Tip.cjs')

/* ─────────── 输入框上方的入口按钮 ─────────── */

function DockButton(props) {
  const { sessionId, scope } = props
  const t = scope.locale.bind(NS)
  const [hover, setHover] = useState(false)
  const iconStyle = {
    color: hover ? 'var(--dsw-alias-label-secondary, currentColor)' : 'var(--dsw-alias-label-tertiary, currentColor)',
    background: hover ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.16))' : 'transparent',
  }
  return h(
    Tip,
    { label: t('dock.title') },
    h(
      'button',
      {
        type: 'button',
        'aria-label': t('dock.title'),
        style: Object.assign({}, barIconStyle, iconStyle),
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        onClick: () => {
          beacon('dock.click')
          try {
            scope.sidebarRight.openTab(TAB_ID)
          } catch (error) {
            beacon('dock.openTab.error', {
              message: String((error && (error.stack || error.message)) || error).slice(0, 2000),
            })
          }
        },
      },
      '🌿',
    ),
  )
}

module.exports = { DockButton }
      },
      "components/PanelBoundary.cjs": function (module, exports, require) {
'use strict'

const { React, h } = require('../runtime.cjs')
const { beacon } = require('../beacon.cjs')
const { color } = require('../styles.cjs')

/* ─────────── 右侧面板的错误边界 ─────────── */

class PanelBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error) {
    beacon('panel.error', { message: String((error && (error.stack || error.message)) || error).slice(0, 4000) })
  }
  render() {
    if (this.state.error) {
      return h(
        'div',
        { style: { padding: '12px', fontSize: '12px', lineHeight: 1.5, color: color.danger, whiteSpace: 'pre-wrap' } },
        '术语树面板出错：\n' + String((this.state.error && (this.state.error.stack || this.state.error.message)) || this.state.error),
      )
    }
    return this.props.children
  }
}

module.exports = { PanelBoundary }
      },
      "components/ParentPicker.cjs": function (module, exports, require) {
'use strict'

const { h, useState, useEffect, useMemo, useRef } = require('../runtime.cjs')
const { s, color } = require('../styles.cjs')
const { pathOf } = require('../domain/tree.cjs')

/**
 * 层级式「挂到」选择器：弹出层底色/文字随宿主主题，按父子关系缩进成树，带子节点的行可以折叠/展开。
 * 收起的是「显示层级」，不会改变术语树的真实父子关系。
 */
function ParentPicker(props) {
  const { terms, value, onChange, t } = props
  const [open, setOpen] = useState(false)
  const [hoverId, setHoverId] = useState(null)
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const onDown = (event) => {
      const el = wrapRef.current
      if (el && event.target && el.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('touchstart', onDown, true)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('touchstart', onDown, true)
    }
  }, [open])

  const rows = useMemo(() => {
    const byId = new Map(terms.map((term) => [term.id, term]))
    const children = new Map()
    const roots = []
    for (const term of terms) {
      const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : null
      if (pid === null) roots.push(term)
      else {
        if (!children.has(pid)) children.set(pid, [])
        children.get(pid).push(term)
      }
    }
    const order = (a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.term || '').localeCompare(String(b.term || ''))
    roots.sort(order)
    for (const list of children.values()) list.sort(order)
    const out = []
    const seen = new Set()
    // 被折叠父节点盖住的整棵子树：不能出现在列表里，也不能被后面的兜底逻辑当成孤儿重新挂到根级。
    const hidden = new Set()
    const hideSubtree = (term) => {
      if (hidden.has(term.id)) return
      hidden.add(term.id)
      for (const kid of children.get(term.id) || []) hideSubtree(kid)
    }
    const walk = (term, depth) => {
      if (seen.has(term.id)) return
      seen.add(term.id)
      const kids = (children.get(term.id) || []).filter((kid) => !seen.has(kid.id))
      out.push({ id: term.id, term: term.term, depth, hasChildren: kids.length > 0 })
      if (collapsedIds.has(term.id)) {
        for (const kid of kids) hideSubtree(kid)
      } else {
        for (const kid of kids) walk(kid, depth + 1)
      }
    }
    for (const root of roots) walk(root, 0)
    // 数据里有环、孤儿时兜底为顶层，避免任何术语被漏掉
    for (const term of terms) {
      if (!seen.has(term.id) && !hidden.has(term.id)) walk(term, 0)
    }
    return out
  }, [terms, collapsedIds])

  const selectedTerm = value !== null && value !== '' ? terms.find((term) => term.id === value) : null
  const empty = value === null || (value !== '' && !selectedTerm)
  const label = empty
    ? t('collect.parentPlaceholder')
    : value === ''
      ? t('collect.root')
      : pathOf(terms, value).join(' › ') || selectedTerm.term

  const toggle = (id, event) => {
    if (event) {
      event.preventDefault()
      event.stopPropagation()
    }
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return h(
    'span',
    { ref: wrapRef, style: s.pickerWrap, 'data-dsh-terms-picker': 'true' },
    h(
      'button',
      {
        type: 'button',
        style: Object.assign({}, s.pickerTrigger, empty ? s.pickerTriggerEmpty : {}),
        'aria-haspopup': 'listbox',
        'aria-expanded': open,
        'aria-label': t('picker.listLabel'),
        'data-dsh-terms-picker-trigger': 'true',
        onClick: () => setOpen((v) => !v),
      },
      h('span', { style: s.pickerText }, label),
      h('span', { style: { fontSize: '10px', opacity: 0.75, flex: '0 0 auto' } }, open ? '▴' : '▾'),
    ),
    open
      ? h(
          'div',
          {
            role: 'listbox',
            'aria-label': t('picker.listLabel'),
            style: s.pickerPopup,
            'data-dsh-terms-picker-popup': 'true',
          },
          h(
            'div',
            {
              role: 'option',
              'aria-selected': value === '',
              'data-picker-option': 'root',
              style: Object.assign({}, s.pickerOption, {
                borderBottom: `1px solid ${color.border}`,
                borderRadius: '4px',
                marginBottom: '3px',
                background: value === '' ? color.accentSoft : hoverId === '__root__' ? color.hover : 'transparent',
              }),
              onMouseEnter: () => setHoverId('__root__'),
              onMouseLeave: () => setHoverId(null),
              onClick: () => {
                onChange('')
                setOpen(false)
              },
            },
            h('span', { style: s.pickerCaretLeaf }),
            h('span', { style: Object.assign({}, s.pickerTermText, { fontWeight: 600 }) }, '🌳 ' + t('collect.root')),
            value === '' ? h('span', { style: s.pickerCheck }, '✓') : null,
          ),
          rows.map((row) => {
            const active = value === row.id
            const isCollapsed = collapsedIds.has(row.id)
            return h(
              'div',
              {
                key: row.id,
                role: 'option',
                'aria-selected': active,
                'data-picker-option': row.id,
                'data-depth': row.depth,
                title: pathOf(terms, row.id).join(' › '),
                style: Object.assign({}, s.pickerOption, {
                  paddingLeft: 6 + row.depth * 16 + 'px',
                  background: active ? color.accentSoft : hoverId === row.id ? color.hover : 'transparent',
                }),
                onMouseEnter: () => setHoverId(row.id),
                onMouseLeave: () => setHoverId(null),
                onClick: () => {
                  onChange(row.id)
                  setOpen(false)
                },
              },
              row.hasChildren
                ? h(
                    'span',
                    {
                      'aria-hidden': 'true',
                      'data-picker-toggle': row.id,
                      title: t(isCollapsed ? 'picker.expand' : 'picker.collapse'),
                      style: s.pickerCaret,
                      onClick: (event) => toggle(row.id, event),
                    },
                    isCollapsed ? '▸' : '▾',
                  )
                : h('span', { style: s.pickerCaretLeaf }),
              h('span', { style: s.pickerTermText }, row.term),
              active ? h('span', { style: s.pickerCheck }, '✓') : null,
            )
          }),
        )
      : null,
  )
}

module.exports = { ParentPicker }
      },
      "components/SelectionCollect.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')
const { beacon } = require('../beacon.cjs')
const { store } = require('../runtime/terms.cjs')
const { resolveWorkspaceRoot } = require('../session.cjs')
const { pendingSelectionText } = require('../selection.cjs')
const { NS, TAB_ID } = require('../constants.cjs')

/* ─────────── 选中文字后漂浮操作条里的「收进术语树」 ─────────── */

function SelectionCollect(props) {
  const { sessionId, readText, clearSelection, dismiss, scope } = props
  const t = scope.locale.bind(NS)
  const onClick = () => {
    const text = readText ? readText() : ''
    const cleaned = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200)
    // 归属校验必须在 clearSelection() 之前做：它一调用，window.getSelection() 就变空了。
    // 只有当前选区确实落在「点了 ✎ 的那条回复」正文容器里，才把来源记到那个 messageId / turn 头上；
    // 否则（在别的回复里划的、或宿主已收起选区）只记「本会话 + 原文」，消息 ID 留空。
    const liveSelection = typeof window !== 'undefined' ? window.getSelection() : null
    const cwd = resolveWorkspaceRoot(scope, sessionId)
    const doc = cwd ? store.get(cwd) : null
    const pending = doc && doc.pending ? doc.pending : null
    let verified = false
    if (cwd && pending && pendingSelectionText(pending, liveSelection) === cleaned) verified = true
    if (clearSelection) clearSelection()
    if (dismiss) dismiss()
    if (!cleaned || !cwd) return
    const source = verified
      ? { sessionId: pending.sessionId || sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: cleaned }
      : { sessionId: String(sessionId || ''), messageId: '', turn: '', quote: cleaned }
    const result = store.stage(cwd, cleaned, source, t)
    beacon('selection.click', { chars: cleaned.length, verified, result })
    if (result === 'ok' || result === 'staged') {
      try {
        scope.sidebarRight.openTab(TAB_ID)
      } catch {
        /* 侧栏打不开时暂存仍在，用户可手动点「术语」打开 */
      }
    }
  }
  return h(
    'button',
    {
      type: 'button',
      style: {
        appearance: 'none',
        border: 'none',
        background: 'transparent',
        color: 'inherit',
        borderRadius: '6px',
        padding: '2px 8px',
        fontSize: '12px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
      },
      onClick,
    },
    `🌿 ${t('selection.collect')}`,
  )
}

module.exports = { SelectionCollect }
      },
      "components/TermDetailSection.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')
const { color, statusColor, s } = require('../styles.cjs')
const { pathOf } = require('../domain/tree.cjs')
const { sessionLabel } = require('../session.cjs')

/**
 * 节点详情与「我的理解」编辑区（纯展示 + 表单回调，WS1）。
 * 显式保存：点「保存」/「保存并标记已掌握」或容器快捷键；本组件不自动提交、不读 store、不发请求、不弹提示。
 */
function TermDetailSection(props) {
  const {
    t,
    doc,
    selected,
    detailOpen,
    noteFocus,
    noteDraft,
    sessionsById,
    noteAreaRef,
    onNoteChange,
    onToggleNoteFocus,
    onSaveNote,
    onSetStatus,
    onToggleFocus,
    onJumpSource,
    onStartAddChild,
    onDelete,
    onCollapse,
    onExpand,
  } = props

  if (!selected) {
    return h('div', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t('node.noSelection'))
  }

  if (!detailOpen) {
    return h(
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
          onClick: onExpand,
        },
        t('card.expand') + ' ▸',
      ),
    )
  }

  const sourceList = Array.isArray(selected.sources) ? selected.sources.filter((src) => src && typeof src === 'object') : []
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

  return h(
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
        {
          style: Object.assign({}, s.muted, {
            flex: '1 1 60px',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }),
        },
        pathOf(doc.terms, selected.id).join(' › '),
      ),
      h(
        'button',
        {
          type: 'button',
          style: s.iconButton,
          'aria-label': t('note.title') + ' · ' + t('card.collapse'),
          'aria-expanded': true,
          onClick: onCollapse,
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
              selected.status === status ? { borderColor: statusColor(status), color: color.text, fontWeight: 600 } : {},
            ),
            disabled: doc.busy,
            onClick: () => onSetStatus(status),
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
          onClick: onToggleFocus,
        },
        doc.focusId === selected.id ? '◉ ' + t('focus.label') : '◎ ' + t('focus.set'),
      ),
    ),
    sourceList.length > 0
      ? h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              borderLeft: `2px solid ${color.border}`,
              paddingLeft: '8px',
            },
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
                      onClick: () => onJumpSource({ sessionId: group.id }),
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
            { type: 'button', style: s.iconButton, 'aria-expanded': true, onClick: () => onToggleNoteFocus(false) },
            t('note.focusOff'),
          )
        : h(
            'button',
            { type: 'button', style: s.iconButton, 'aria-expanded': false, onClick: () => onToggleNoteFocus(true) },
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
      onChange: (event) => onNoteChange(event.target.value),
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
          onClick: () => onSaveNote('save'),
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
          onClick: () => onSaveNote('known'),
        },
        selected.status === 'known' ? t('note.knownDone') : t('note.known'),
      ),
      h('button', { type: 'button', style: s.iconButton, onClick: onStartAddChild }, t('node.addChild')),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, { marginLeft: 'auto', color: color.danger }),
          disabled: doc.busy,
          onClick: onDelete,
        },
        t('node.delete'),
      ),
    ),
    h('div', { style: Object.assign({}, s.muted, { fontSize: '11px', lineHeight: 1.4 }) }, t('note.shortcutHint')),
  )
}

module.exports = { TermDetailSection }
      },
      "components/TermGraph.cjs": function (module, exports, require) {
'use strict'

const { h, useState, useEffect, useMemo, useRef, useCallback } = require('../runtime.cjs')
const { fmt, truncate } = require('../utils.cjs')
const { chainOf } = require('../domain/tree.cjs')
const { color, STATUS_COLOR, statusColor, s } = require('../styles.cjs')
const { buildLayout, edgePath, CARD_W, CARD_H } = require('../layout.cjs')

/* ─────────── 树图组件 ─────────── */

function TermGraph(props) {
  // WS1：纯展示组件。选中 / 切换焦点只通过回调交给容器，不直接访问 store 或网络。
  const { doc, t, onSelect, onToggleFocus } = props
  const layout = useMemo(() => buildLayout(doc.terms), [doc.terms])
  const [zoom, setZoom] = useState(1)
  const scrollerRef = useRef(null)
  const dragRef = useRef(null)

  const chain = useMemo(
    () => (doc.focusId ? chainOf(doc.terms, doc.focusId) : new Set()),
    [doc.terms, doc.focusId],
  )

  const fit = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    zoomAnchorRef.current = null
    const usable = Math.max(120, el.clientWidth - 12)
    const next = Math.min(1.15, Math.max(0.5, usable / layout.width))
    setZoom(Number(next.toFixed(2)))
  }, [layout.width])

  useEffect(() => {
    fit()
  }, [fit])

  const onPointerDown = (event) => {
    const el = scrollerRef.current
    if (!el || event.button !== 0) return
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
      moved: false,
    }
  }
  const onPointerMove = (event) => {
    const el = scrollerRef.current
    const drag = dragRef.current
    if (!el || !drag) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    el.scrollLeft = drag.left - dx
    el.scrollTop = drag.top - dy
  }
  const endDrag = () => {
    /* 拖动状态留给随后的 click 判定；pointerdown 会重新覆盖。 */
  }
  const consumeDrag = () => {
    const moved = Boolean(dragRef.current && dragRef.current.moved)
    dragRef.current = null
    return moved
  }

  // 滚轮：默认上下滑动；Shift+滚轮左右滑动；Ctrl+滚轮以光标为中心缩放（只缩树图，不缩整个页面）。
  // React 的 onWheel 在应用根节点是 passive 委托，preventDefault 不生效，宿主仍会滚动/缩放；
  // 所以用 wheelRef 保存最新处理函数，在 effect 里对真实滚动容器原生 addEventListener('wheel', …, { passive: false })。
  const zoomAnchorRef = useRef(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const wheelRef = useRef(null)
  wheelRef.current = (event) => {
    const el = scrollerRef.current
    if (!el) return
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight || 800 : 1
    const dx = event.deltaX * unit
    const dy = event.deltaY * unit
    if (event.ctrlKey) {
      event.preventDefault()
      if (!dy) return
      const current = zoomRef.current
      const rect = el.getBoundingClientRect()
      const px = event.clientX - rect.left
      const py = event.clientY - rect.top
      zoomAnchorRef.current = {
        px,
        py,
        wx: (el.scrollLeft + px) / current,
        wy: (el.scrollTop + py) / current,
      }
      const factor = dy < 0 ? 1.12 : 1 / 1.12
      setZoom((value) => Math.min(2.4, Math.max(0.35, Number((value * factor).toFixed(3)))))
      return
    }
    if (event.shiftKey) {
      const delta = dy !== 0 ? dy : dx
      if (!delta) return
      event.preventDefault()
      el.scrollLeft += delta
      return
    }
    if (!dx && !dy) return
    event.preventDefault()
    if (dy) el.scrollTop += dy
    if (dx) el.scrollLeft += dx
  }

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return undefined
    const listener = (event) => {
      if (wheelRef.current) wheelRef.current(event)
    }
    el.addEventListener('wheel', listener, { passive: false })
    return () => el.removeEventListener('wheel', listener)
  }, [layout.nodes.length])

  // 缩放后把光标下的点钉回原处。
  useEffect(() => {
    const el = scrollerRef.current
    const anchor = zoomAnchorRef.current
    if (!el || !anchor) return
    el.scrollLeft = anchor.wx * zoom - anchor.px
    el.scrollTop = anchor.wy * zoom - anchor.py
  }, [zoom])

  if (layout.nodes.length === 0) {
    return h(
      'div',
      {
        style: {
          border: `1px dashed ${color.border}`,
          borderRadius: '10px',
          padding: '22px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px',
          textAlign: 'center',
          flex: '0 0 auto',
          background: color.surface,
        },
      },
      h('div', { style: { fontSize: '22px', lineHeight: 1 } }, '🌱'),
      h('div', { style: { fontWeight: 600 } }, t('graph.empty.title')),
      h('div', { style: s.muted }, t('graph.empty.hint')),
    )
  }

  const statusLabel = (status) => t(`status.${status}`)

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: '6px', minHeight: 0, flex: '1 1 auto' } },
    h(
      'div',
      { style: s.row },
      h('span', { style: s.muted }, t('graph.hint')),
      h('span', { style: Object.assign({}, s.muted, { marginLeft: 'auto' }) }, `${Math.round(zoom * 100)}%`),
    ),
    h(
      'div',
      {
        ref: scrollerRef,
        style: s.graphWrap,
        onPointerDown,
        onPointerMove,
        onPointerUp: endDrag,
        onPointerLeave: endDrag,
        onDoubleClick: (event) => {
          const target = event.target
          if (target && typeof target.closest === 'function' && target.closest('[data-term-node]')) return
          event.stopPropagation()
          fit()
        },
        onClick: () => {
          const moved = consumeDrag()
          if (!moved && doc.selectedId && onSelect) onSelect(null)
        },
      },
      h(
        'svg',
        {
          width: Math.round(layout.width * zoom),
          height: Math.round(layout.height * zoom),
          viewBox: `0 0 ${layout.width} ${layout.height}`,
          style: { display: 'block', userSelect: 'none' },
          onClick: (event) => event.stopPropagation(),
        },
        h(
          'defs',
          null,
          h(
            'filter',
            { id: 'dsh-terms-glow', x: '-30%', y: '-40%', width: '160%', height: '180%' },
            h('feGaussianBlur', { stdDeviation: '2.6', result: 'blur' }),
            h('feMerge', null, h('feMergeNode', { in: 'blur' }), h('feMergeNode', { in: 'SourceGraphic' })),
          ),
        ),
        layout.edges.map((edge) => {
          const onChain = chain.has(edge.to.id) && chain.has(edge.from.id)
          const base = edge.to.virtual
            ? color.borderStrong
            : (STATUS_COLOR[edge.to.term && edge.to.term.status] || STATUS_COLOR.draft).edge
          return h('path', {
            key: edge.key,
            d: edgePath(edge.from, edge.to),
            fill: 'none',
            stroke: onChain ? color.accent : base,
            strokeWidth: onChain ? 2.2 : 1.6,
            strokeLinecap: 'round',
            opacity: onChain ? 0.95 : 0.78,
          })
        }),
        layout.nodes.map((node) => {
          const isRoot = node.virtual
          const term = node.term
          const status = term ? term.status : null
          const tint = isRoot ? color.accent : statusColor(status)
          const selected = !isRoot && doc.selectedId === node.id
          const focused = !isRoot && doc.focusId === node.id
          const childCount = node.childIds.length
          const meta = isRoot
            ? fmt(t('graph.rootMeta'), { n: layout.rootCount })
            : `${statusLabel(status)} · ${fmt(t('node.children'), { n: childCount })}${term.note ? ' · ' + t('node.hasNote') : ''}`
          return h(
            'g',
            {
              key: node.id,
              'data-term-node': '1',
              transform: `translate(${node.x}, ${node.y})`,
              style: { cursor: 'pointer' },
              onClick: (event) => {
                event.stopPropagation()
                const moved = consumeDrag()
                if (moved) return
                if (isRoot) {
                  if (onSelect) onSelect(null)
                } else if (onSelect) {
                  onSelect(node.id)
                }
              },
              onDoubleClick: (event) => {
                event.stopPropagation()
                if (!isRoot && onToggleFocus) onToggleFocus(node.id)
              },
            },
            focused
              ? h('rect', {
                  x: -3,
                  y: -3,
                  width: CARD_W + 6,
                  height: CARD_H + 6,
                  rx: 13,
                  fill: 'none',
                  stroke: color.accent,
                  strokeWidth: 1.2,
                  opacity: 0.8,
                  filter: 'url(#dsh-terms-glow)',
                })
              : null,
            h('rect', {
              x: 0,
              y: 0,
              width: CARD_W,
              height: CARD_H,
              rx: 10,
              fill: isRoot ? color.accentSoft : color.hover,
              stroke: isRoot ? color.accent : tint,
              strokeWidth: selected || focused ? 1.8 : 1.3,
              strokeDasharray: isRoot ? '4 3' : undefined,
            }),
            isRoot
              ? h(
                  'text',
                  { x: 14, y: 22, fill: color.text, fontSize: 12.5, fontWeight: 700 },
                  `🌳 ${t('graph.root')}`,
                )
              : h('circle', { cx: 15, cy: 18, r: 4, fill: tint }),
            isRoot
              ? h('text', { x: 14, y: 40, fill: color.muted, fontSize: 10.5 }, meta)
              : h(
                  'text',
                  { x: 25, y: 22, fill: color.text, fontSize: 12.5, fontWeight: selected || focused ? 650 : 550 },
                  truncate(term.term, CARD_W),
                ),
            isRoot
              ? null
              : h('text', { x: 14, y: 40, fill: color.muted, fontSize: 10.2 }, meta),
          )
        }),
      ),
    ),
    h(
      'div',
      { style: s.legend },
      h('span', { style: s.muted }, t('graph.legend')),
      ['draft', 'learning', 'known'].map((status) =>
        h(
          'span',
          { key: status, style: s.legendItem },
          h('span', {
            style: {
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: statusColor(status),
              display: 'inline-block',
            },
          }),
          t(`status.${status}`),
        ),
      ),
      ),
    )
  }

module.exports = { TermGraph }
      },
      "components/TermsPanel.cjs": function (module, exports, require) {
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
      },
      "components/Tip.cjs": function (module, exports, require) {
'use strict'

const { h, useState } = require('../runtime.cjs')

/** 自绘 tooltip：和界面其它悬浮提示一个样式，替代浏览器原生 title 白框。 */
function Tip(props) {
  const [open, setOpen] = useState(false)
  return h(
    'span',
    {
      style: { position: 'relative', display: 'inline-flex' },
      onMouseEnter: () => setOpen(true),
      onMouseLeave: () => setOpen(false),
      onFocus: () => setOpen(true),
      onBlur: () => setOpen(false),
      onKeyDown: (event) => {
        if (event.key === 'Escape') setOpen(false)
      },
    },
    props.children,
    open
      ? h(
          'span',
          {
            role: 'tooltip',
            style: {
              position: 'absolute',
              bottom: '100%',
              left: '50%',
              transform: 'translate(-50%, -6px)',
              background: 'var(--dsw-alias-tooltip-bg, #1c2026)',
              color: 'var(--dsw-alias-tooltip-label, #e8eaed)',
              borderRadius: 'var(--dsw-radius-sm, 8px)',
              padding: '3px 7px',
              fontSize: '13px',
              lineHeight: '20px',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              zIndex: 30,
            },
          },
          props.label,
        )
      : null,
  )
}

module.exports = { Tip }
      },
      "components/ToastFeedback.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')

/** 纯展示：面板顶部居中的绿色保存/操作提示。停留时长、淡出计时由容器负责。 */
function ToastFeedback(props) {
  const toast = props && props.toast
  if (!toast) return null
  const style = {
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
    background: 'var(--dsw-alias-state-success-primary, #17a26b)',
    border: '1px solid color-mix(in srgb, var(--dsw-alias-label-on-color, #ffffff) 24%, transparent)',
    boxShadow: '0 10px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(0,0,0,0.25)',
    color: 'var(--dsw-alias-label-on-color, #ffffff)',
    fontSize: '13px',
    fontWeight: 600,
    lineHeight: 1.4,
    letterSpacing: '0.01em',
    opacity: toast.leaving ? 0 : 1,
    transform: toast.leaving ? 'translate(-50%, -8px) scale(0.98)' : 'translate(-50%, 0) scale(1)',
    transition: 'opacity 260ms ease, transform 260ms ease',
    animation: toast.leaving ? 'none' : 'dshTermsToastIn 200ms ease-out',
  }
  return h(
    'div',
    { role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id, style },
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
          background: 'color-mix(in srgb, var(--dsw-alias-label-on-color, #ffffff) 24%, transparent)',
          fontSize: '12px',
          lineHeight: 1,
          flex: '0 0 auto',
        },
      },
      '✓',
    ),
    h('span', { style: { minWidth: 0 } }, toast.text),
  )
}

module.exports = { ToastFeedback }
      },
      "constants.cjs": function (module, exports, require) {
'use strict'

/** 跨模块共享的稳定标识。 */
const NS = 'dsh-terms'
const TAB_ID = 'dsh-terms'
const API_TREE = '/api/dsh-terms/tree'

module.exports = { NS, TAB_ID, API_TREE }
      },
      "data/httpTransport.cjs": function (module, exports, require) {
'use strict'

/**
 * HTTP 传输层（WS1）：整个客户端唯一直接调用 fetch 的模块。
 * 职责只有「发请求 + 读 JSON」；不解释业务错误，不读写 store，不依赖 React。
 */

const { API_TREE } = require('../constants.cjs')

/**
 * @param {{baseUrl?: string, fetchImpl?: typeof fetch}} [options]
 */
function createHttpTransport(options) {
  const opts = options || {}
  const baseUrl = opts.baseUrl || API_TREE
  const doFetch = opts.fetchImpl || ((url, init) => fetch(url, init))

  async function readJson(response) {
    let json = null
    try {
      json = await response.json()
    } catch (ignored) {
      json = null
    }
    return { status: response.status, ok: Boolean(response.ok), json }
  }

  return {
    async getTree(cwd, signal) {
      const init = { method: 'GET', headers: { 'x-dsh-terms': '1' } }
      if (signal) init.signal = signal
      const response = await doFetch(`${baseUrl}?cwd=${encodeURIComponent(cwd)}`, init)
      return readJson(response)
    },

    async postTree(payload, signal) {
      const init = {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
        body: JSON.stringify(payload),
      }
      if (signal) init.signal = signal
      const response = await doFetch(baseUrl, init)
      return readJson(response)
    },
  }
}

module.exports = { createHttpTransport }
      },
      "data/termsRepository.cjs": function (module, exports, require) {
'use strict'

/**
 * 术语仓储（WS1）：把 HTTP 响应翻译为稳定的领域结果，不抛业务异常、不污染界面状态。
 *
 * load(cwd) -> { ok:true, file, doc } | { ok:false, kind, code, message }
 * save(draft) -> { ok:true, file, doc }
 *              | { ok:false, kind:'conflict', code:'TERMS_CONFLICT', message, doc? }
 *              | { ok:false, kind:'http'|'network'|'protocol', code, message }
 *
 * kind 是给状态机/调用方的分类；code 保留 Host 的稳定错误码；message 只用于展示或测试断言。
 */

const { createHttpTransport } = require('./httpTransport.cjs')

function errorText(error) {
  if (!error) return 'unknown error'
  if (typeof error === 'string') return error
  if (typeof error.message === 'string' && error.message) return error.message
  return String(error)
}

function isDoc(value) {
  return Boolean(value && typeof value === 'object' && Array.isArray(value.terms))
}

function wireDoc(doc) {
  return {
    version: doc.version == null ? 1 : doc.version,
    rev: typeof doc.rev === 'number' ? doc.rev : Number(doc.rev) || 0,
    updatedAt: doc.updatedAt == null ? null : doc.updatedAt,
    terms: doc.terms.slice(),
  }
}

function interpret(response, mode) {
  const json = response && response.json
  const okStatus = Boolean(response && response.ok)
  if (okStatus && json && json.ok !== false && isDoc(json.doc)) {
    return { ok: true, file: typeof json.file === 'string' ? json.file : '', doc: wireDoc(json.doc) }
  }
  const info = json && json.error && typeof json.error === 'object' ? json.error : {}
  const code = typeof info.code === 'string' && info.code ? info.code : 'TERMS_HTTP'
  const status = response && response.status ? response.status : 0
  const message = errorText(info.message || `HTTP ${status}`)
  if (mode === 'save' && (code === 'TERMS_CONFLICT' || status === 409)) {
    return {
      ok: false,
      kind: 'conflict',
      code: 'TERMS_CONFLICT',
      message,
      ...(isDoc(json && json.doc) ? { doc: wireDoc(json.doc) } : {}),
    }
  }
  if (okStatus && !(json && isDoc(json.doc))) {
    return { ok: false, kind: 'protocol', code: 'TERMS_PROTOCOL', message: 'invalid terms response' }
  }
  return { ok: false, kind: 'http', code, message }
}

function createTermsRepository(options) {
  const opts = options || {}
  const transport = opts.transport || createHttpTransport()
  return {
    async load(cwd, signal) {
      try {
        const response = await transport.getTree(cwd, signal)
        return interpret(response, 'load')
      } catch (error) {
        return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: errorText(error) }
      }
    },

    async save(draft, signal) {
      try {
        const response = await transport.postTree(draft, signal)
        return interpret(response, 'save')
      } catch (error) {
        return { ok: false, kind: 'network', code: 'TERMS_NETWORK', message: errorText(error) }
      }
    },
  }
}

module.exports = { createTermsRepository, errorText }
      },
      "domain/collection.cjs": function (module, exports, require) {
'use strict'

/**
 * 收词领域规则 · 纯函数（WS1）
 * - 划词只暂存，不落盘、不自动挂节点；
 * - 统一收词时把「待收词框里的 staged」与「手动输入框的 manual」一起挂到明确父节点；
 * - 同名术语不重复创建，只合并来源；同一条来源按 sessionId + messageId + quote 去重，仅保留最后 20 条；
 * - 未知 messageId（空串）不写入已有术语的来源，避免冒领；手动来源 quote 为空。
 */

const {
  MAX_TERM_LENGTH,
  parseTerms,
  normalizeTermText,
  termKey,
  createSource,
  createTerm,
} = require('./terms.cjs')

const MAX_SOURCES_PER_TERM = 20

/**
 * 把一个选中文本放入待收词框（纯规则）。
 * @param {{terms: any[], staged: any[]}} state 当前已落盘术语与本地暂存
 * @param {string} text 划词文本
 * @param {object} source 真实来源 {sessionId,messageId,turn,quote}
 * @param {{id: string, normalize?: typeof normalizeTermText}} options id 为本次新暂存项准备的唯一 id
 * @returns {{result:'ok'|'exists'|'staged'|'invalid', staged:any[], existingId?:string, existingTerm?:string}}
 */
function stageTerm(state, text, source, options) {
  const current = state && typeof state === 'object' ? state : {}
  const terms = Array.isArray(current.terms) ? current.terms : []
  const staged = Array.isArray(current.staged) ? current.staged : []
  const cleaned = normalizeTermText(text, MAX_TERM_LENGTH)
  if (!cleaned) return { result: 'invalid', staged }
  const key = termKey(cleaned)
  const existing = terms.find((term) => termKey(term.term) === key)
  if (existing) return { result: 'exists', staged, existingId: existing.id, existingTerm: existing.term }
  if (staged.some((item) => termKey(item.term) === key)) return { result: 'staged', staged }
  const src = createSource(source)
  src.quote = cleaned
  const item = { id: options && options.id, term: cleaned, source: src }
  return { result: 'ok', staged: staged.concat([item]) }
}

function isDuplicateSource(sources, incoming) {
  return sources.some(
    (old) =>
      old.messageId === incoming.messageId &&
      String(old.quote || '') === String(incoming.quote || '') &&
      String(old.sessionId || '') === String(incoming.sessionId || ''),
  )
}

function cloneTermForDraft(term) {
  return Object.assign({}, term, {
    sources: Array.isArray(term.sources) ? term.sources.slice() : [],
  })
}

/**
 * 规划统一收词后的新术语树（不修改入参）。
 * @param {object} input
 * @param {any[]} input.terms 当前真源术语
 * @param {any[]} input.staged 待收词框
 * @param {string} input.manualText 手动输入文本
 * @param {object|null} input.pending 当前待收词来源上下文 {sessionId,messageId,turn}
 * @param {string|null|''|undefined} input.parentId '' / null / undefined 表示根级
 * @param {string} input.stamp ISO 时间
 * @param {() => string} input.nextId 为手动新词生成 id 的函数
 * @returns {{nextTerms:any[], newIds:string[], createdCount:number, incomingCount:number}}
 */
function planCollection(input) {
  const data = input || {}
  const staged = Array.isArray(data.staged) ? data.staged.slice() : []
  const pending = data.pending || null
  const manual = parseTerms(data.manualText).map((text) => ({
    id: data.nextId(),
    term: text,
    source: pending
      ? {
          sessionId: pending.sessionId || '',
          messageId: pending.messageId || '',
          turn: pending.turn || '',
          quote: '',
        }
      : null,
  }))
  const incoming = staged.concat(manual)
  const draft = (Array.isArray(data.terms) ? data.terms : []).map(cloneTermForDraft)
  const parentId = data.parentId === '' || data.parentId === null || data.parentId === undefined ? null : data.parentId
  const stamp = data.stamp
  const newIds = []
  let createdCount = 0
  for (const item of incoming) {
    const key = termKey(item.term)
    const hit = draft.find((term) => termKey(term.term) === key)
    if (hit) {
      const src = item.source ? createSource(item.source) : null
      if (src && src.messageId) {
        if (!isDuplicateSource(hit.sources, src)) {
          hit.sources = hit.sources.concat([src]).slice(-MAX_SOURCES_PER_TERM)
          hit.updatedAt = stamp
        }
      } else if (!Array.isArray(hit.sources) || hit.sources.length === 0) {
        hit.sources = []
      }
      newIds.push(hit.id)
      continue
    }
    const created = createTerm({
      id: item.id,
      term: item.term,
      aliases: [],
      parentId,
      note: '',
      status: 'draft',
      sources: item.source ? [item.source] : [],
      createdAt: stamp,
      updatedAt: stamp,
    })
    draft.push(created)
    newIds.push(created.id)
    createdCount += 1
  }
  return { nextTerms: draft, newIds, createdCount, incomingCount: incoming.length }
}

module.exports = { MAX_SOURCES_PER_TERM, stageTerm, planCollection }
      },
      "domain/notes.cjs": function (module, exports, require) {
'use strict'

/** 笔记与掌握状态写操作 · 纯函数：接收旧术语数组，返回新数组与结果，不触网、不读时间。 */

const { nextStatusAfterNote, nextStatusAfterStatusChange } = require('./status.cjs')

/**
 * 规划一次显式保存。
 * mode='save'：保存笔记；草稿且写了非空内容 -> 学习中。
 * mode='known'：保存笔记并标记已掌握。
 * 返回 { terms, found, savedStatus, promoted }；promoted 仅表示本次由草稿自动转为学习中。
 */
function applyNoteSave(terms, id, value, options) {
  const opts = options || {}
  const mode = opts.mode === 'known' ? 'known' : 'save'
  const note = typeof value === 'string' ? value : String(value == null ? '' : value)
  let found = false
  let promoted = false
  let savedStatus = ''
  const next = (Array.isArray(terms) ? terms : []).map((term) => {
    if (term.id !== id) return term
    found = true
    const before = term.status === 'draft' || term.status === 'learning' || term.status === 'known' ? term.status : 'draft'
    const status = nextStatusAfterNote(before, note, mode)
    if (status === 'learning' && before === 'draft') promoted = true
    savedStatus = status
    return Object.assign({}, term, { note, status, updatedAt: opts.stamp || term.updatedAt })
  })
  return { terms: next, found, savedStatus, promoted }
}

/** 规划一次显式的三态切换；非法状态直接拒绝（terms 原样返回，found=false）。 */
function applyStatusChange(terms, id, status, stamp) {
  const accepted = nextStatusAfterStatusChange(status)
  if (!accepted) return { terms: Array.isArray(terms) ? terms.slice() : [], found: false, status: null }
  let found = false
  const next = (Array.isArray(terms) ? terms : []).map((term) => {
    if (term.id !== id) return term
    found = true
    return Object.assign({}, term, { status: accepted, updatedAt: stamp || term.updatedAt })
  })
  return { terms: next, found, status: found ? accepted : null }
}

module.exports = { applyNoteSave, applyStatusChange }
      },
      "domain/status.cjs": function (module, exports, require) {
'use strict'

/**
 * 掌握状态机 · 纯规则（WS1）
 *
 * 掌握状态只有三种，和「保存中 / 失败 / 冲突」这类过程状态分开：
 *   draft（草稿）── 保存了非空笔记（普通保存）──► learning（学习中）
 *   draft / learning ── 保存并标记已掌握 ──► known（已掌握）
 *   learning（非空或继续编辑）/ known 普通保存后保持原掌握状态
 * 用户随时可以显式切换三种状态（包括退回草稿），这是现有合法行为，不擅自收紧。
 */

const MASTERY_STATUSES = Object.freeze(['draft', 'learning', 'known'])

function isMasteryStatus(value) {
  return value === 'draft' || value === 'learning' || value === 'known'
}

/**
 * 保存笔记后的掌握状态。
 * @param {string} current 当前掌握状态
 * @param {string} note 笔记正文（判断是否非空）
 * @param {'save'|'known'} mode 普通保存，或保存并标记已掌握
 */
function nextStatusAfterNote(current, note, mode) {
  if (mode === 'known') return 'known'
  if (current === 'draft' && String(note == null ? '' : note).trim() !== '') return 'learning'
  return isMasteryStatus(current) ? current : 'draft'
}

function nextStatusAfterStatusChange(next) {
  return isMasteryStatus(next) ? next : null
}

module.exports = { MASTERY_STATUSES, isMasteryStatus, nextStatusAfterNote, nextStatusAfterStatusChange }
      },
      "domain/terms.cjs": function (module, exports, require) {
'use strict'

/**
 * 术语领域模型 · 纯规则（WS1）
 *
 * 不依赖 React、DOM、fetch、store 或文案；只接收普通值并返回新值。
 * 术语的最终合法性仍以 Host normalizeDoc 为准，这里负责客户端输入归一化与草稿对象构造。
 */

const MAX_TERM_LENGTH = 200
const MAX_MANUAL_TERMS = 50

/** 手动收词/划词共用的分隔规则：换行、中英文逗号、顿号、分号；最多 50 个。 */
function parseTerms(text) {
  return String(text || '')
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .slice(0, MAX_MANUAL_TERMS)
}

/** 划词暂存的文本归一化：折叠空白、去首尾、最长 200 字符。空文本返回 ''。 */
function normalizeTermText(text, maxLength = MAX_TERM_LENGTH) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

/** 同名判定键：现有协议用大小写不敏感的全名相等，不做模糊匹配或别名推断。 */
function termKey(term) {
  return String(term == null ? '' : term).toLowerCase()
}

/** 来源对象归一化：字段缺失时一律用空串，未知 messageId 绝不冒填。 */
function createSource(input) {
  const src = input && typeof input === 'object' ? input : {}
  return {
    sessionId: typeof src.sessionId === 'string' ? src.sessionId : '',
    messageId: typeof src.messageId === 'string' ? src.messageId : '',
    turn: typeof src.turn === 'string' ? src.turn : '',
    quote: typeof src.quote === 'string' ? src.quote : '',
  }
}

/** 新建术语的标准形状（与 terms.json v1 字段一致）。id / stamp 由调用方注入。 */
function createTerm(input) {
  const data = input || {}
  return {
    id: data.id,
    term: data.term,
    aliases: Array.isArray(data.aliases) ? data.aliases.slice() : [],
    parentId: data.parentId == null || data.parentId === '' ? null : data.parentId,
    note: typeof data.note === 'string' ? data.note : '',
    status: data.status || 'draft',
    sources: Array.isArray(data.sources) ? data.sources.map((source) => createSource(source)) : [],
    createdAt: data.createdAt || data.stamp,
    updatedAt: data.updatedAt || data.stamp,
  }
}

module.exports = {
  MAX_TERM_LENGTH,
  MAX_MANUAL_TERMS,
  parseTerms,
  normalizeTermText,
  termKey,
  createSource,
  createTerm,
}
      },
      "domain/tree.cjs": function (module, exports, require) {
'use strict'

/** 树关系领域规则 · 纯函数：只读普通术语数组，返回新数组/新集合，不改入参、不碰界面。 */

function indexById(terms) {
  return new Map((Array.isArray(terms) ? terms : []).map((term) => [term.id, term]))
}

/** 从节点沿 parentId 上溯到根，返回「根 › … › 当前」的术语名数组。 */
function pathOf(terms, id) {
  const byId = indexById(terms)
  const names = []
  let cursor = id
  let guard = 0
  while (cursor && guard < 200) {
    const term = byId.get(cursor)
    if (!term) break
    names.unshift(term.term)
    cursor = term.parentId
    guard += 1
  }
  return names
}

/** 当前节点及其所有祖先的 id 集合（用于高亮焦点链）。 */
function chainOf(terms, id) {
  const byId = indexById(terms)
  const ids = new Set()
  let cursor = id
  let guard = 0
  while (cursor && guard < 500) {
    ids.add(cursor)
    const term = byId.get(cursor)
    cursor = term ? term.parentId : null
    guard += 1
  }
  return ids
}

/** 直接子节点（保持输入顺序）。 */
function childrenOf(terms, parentId) {
  return (Array.isArray(terms) ? terms : []).filter((term) => term.parentId === parentId)
}

/**
 * 删除一个节点：直接子概念改挂到被删节点的父节点；被删节点原本在根级时，子概念随之成为根级。
 * 不改其它节点的其它字段，不修改入参数组与对象。
 */
function removeTerm(terms, id) {
  const source = Array.isArray(terms) ? terms : []
  const target = source.find((term) => term.id === id) || null
  if (!target) return { terms: source.slice(), removed: null }
  const fallbackParent = target.parentId == null || target.parentId === '' ? null : target.parentId
  const next = []
  for (const term of source) {
    if (term.id === id) continue
    next.push(term.parentId === id ? Object.assign({}, term, { parentId: fallbackParent }) : term)
  }
  return { terms: next, removed: target }
}

module.exports = { indexById, pathOf, chainOf, childrenOf, removeTerm }
      },
      "index.cjs": function (module, exports, require) {
'use strict'

const { h } = require('./runtime.cjs')
const { beacon } = require('./beacon.cjs')
const { NS, TAB_ID } = require('./constants.cjs')
const ZH = require('./locales/zh.cjs')
const EN = require('./locales/en.cjs')
const { TermsPanelSafe } = require('./components/TermsPanel.cjs')
const { CollectAction } = require('./components/CollectAction.cjs')
const { DockButton } = require('./components/DockButton.cjs')
const { SelectionCollect } = require('./components/SelectionCollect.cjs')

/* ─────────── 装配 ─────────── */

module.exports = {
  inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
  apply(ctx) {
    beacon('apply.start')
    const disposers = []
    const keep = (disposer) => {
      if (typeof disposer === 'function') disposers.push(disposer)
    }

    const localeDisposer = ctx.locale.register(NS, { zh: ZH, en: EN })
    keep(localeDisposer)

    keep(
      ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_ID,
        priority: 'extension',
        title: () => ctx.locale.bind(NS)('tab.title'),
        guide: [
          {
            id: 'dsh-terms.open',
            order: 30,
            title: () => ctx.locale.bind(NS)('tab.title'),
            description: () => ctx.locale.bind(NS)('guide.desc'),
          },
        ],
      }),
    )

    keep(
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          TermsPanelSafe,
        ),
      ),
    )

    keep(
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          { name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS },
          () => h('span', null, ctx.locale.bind(NS)('tab.title')),
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.chat.assistant-actions', () =>
        ctx.slots.register(
          {
            name: 'conversation.chat.assistant-actions',
            id: 'dsh-terms/collect',
            order: 80,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          CollectAction,
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.composer.dock', () =>
        ctx.slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'dsh-terms/dock',
            order: 60,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          DockButton,
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.chat.selection-actions', () =>
        ctx.slots.register(
          {
            name: 'conversation.chat.selection-actions',
            id: 'dsh-terms/collect-selection',
            order: 40,
            label: () => ctx.locale.bind(NS)('selection.collect'),
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          SelectionCollect,
        ),
      ),
    )

    ctx.effect(() => () => {
      for (const disposer of disposers.reverse()) {
        try {
          disposer()
        } catch {
          /* 卸载时忽略单个失败 */
        }
      }
      disposers.length = 0
    })

    beacon('apply.ok')
  },
}
      },
      "layout.cjs": function (module, exports, require) {
'use strict'

/* ─────────── 布局：纵向树（根在上，向下生长） ─────────── */

const CARD_W = 164
const CARD_H = 54
const GAP_X = 16
const GAP_Y = 30
const PAD = 18
const ROOT_ID = '__root__'

function buildLayout(terms) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const children = new Map()
  for (const term of terms) {
    const pid = term.parentId && byId.has(term.parentId) ? term.parentId : ROOT_ID
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid).push(term)
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        String(a.term || '').localeCompare(String(b.term || '')),
    )
  }
  const rootTerms = children.get(ROOT_ID) || []
  if (rootTerms.length === 0) return { nodes: [], edges: [], width: 0, height: 0, rootCount: 0 }

  const nodes = []
  const nodeMap = new Map()
  const visited = new Set()
  let cursorX = 0
  let maxDepth = 0

  const layoutNode = (id, depth) => {
    if (depth > maxDepth) maxDepth = depth
    const kids = (id === ROOT_ID ? rootTerms : children.get(id) || []).filter((kid) => !visited.has(kid.id))
    const node = {
      id,
      virtual: id === ROOT_ID,
      term: id === ROOT_ID ? null : byId.get(id),
      depth,
      x: 0,
      y: PAD + depth * (CARD_H + GAP_Y),
      childIds: [],
    }
    nodeMap.set(id, node)
    const childNodes = kids.map((kid) => {
      visited.add(kid.id)
      return layoutNode(kid.id, depth + 1)
    })
    node.childIds = childNodes.map((child) => child.id)
    if (childNodes.length === 0) {
      node.x = cursorX
      cursorX += CARD_W + GAP_X
    } else {
      node.x = (childNodes[0].x + childNodes[childNodes.length - 1].x) / 2
    }
    nodes.push(node)
    return node
  }

  layoutNode(ROOT_ID, 0)
  // 数据里有环/孤儿时，兜底单独挂到根下，避免隐藏
  for (const term of terms) {
    if (!visited.has(term.id)) {
      visited.add(term.id)
      const node = {
        id: term.id,
        virtual: false,
        term,
        depth: 1,
        x: cursorX,
        y: PAD + CARD_H + GAP_Y,
        childIds: [],
      }
      cursorX += CARD_W + GAP_X
      nodeMap.set(term.id, node)
      nodes.push(node)
      if (!nodeMap.get(ROOT_ID).childIds.includes(term.id)) nodeMap.get(ROOT_ID).childIds.push(term.id)
    }
  }

  const edges = []
  for (const node of nodes) {
    for (const childId of node.childIds) {
      const child = nodeMap.get(childId)
      if (child) edges.push({ from: node, to: child, key: `${node.id}->${childId}` })
    }
  }
  // 兜底节点：从虚拟根直接连一条
  for (const node of nodes) {
    if (!node.virtual && node.depth === 1 && !edges.some((edge) => edge.to.id === node.id) && node.id !== ROOT_ID) {
      const rootNode = nodeMap.get(ROOT_ID)
      if (rootNode && !rootNode.childIds.includes(node.id)) {
        rootNode.childIds.push(node.id)
        edges.push({ from: rootNode, to: node, key: `${rootNode.id}->${node.id}` })
      }
    }
  }

  const width = Math.max(CARD_W + 2 * PAD, cursorX - GAP_X + 2 * PAD)
  const height = PAD * 2 + (maxDepth + 1) * CARD_H + maxDepth * GAP_Y
  return { nodes, edges, width, height, rootCount: rootTerms.length }
}

function edgePath(from, to) {
  const x1 = from.x + CARD_W / 2
  const y1 = from.y + CARD_H
  const x2 = to.x + CARD_W / 2
  const y2 = to.y
  const mid = Math.max(16, (y2 - y1) / 2)
  return `M ${x1} ${y1} C ${x1} ${y1 + mid}, ${x2} ${y2 - mid}, ${x2} ${y2}`
}

module.exports = { CARD_W, CARD_H, GAP_X, GAP_Y, PAD, ROOT_ID, buildLayout, edgePath }
      },
      "locales/en.cjs": function (module, exports, require) {
'use strict'

module.exports = {
  'meta.title': 'Term tree',
  'meta.description': 'Turn unfamiliar terms from replies into a knowledge tree inside each workspace: the term is the key, your own explanation is the value.',
  'tab.title': 'Terms',
  'guide.desc': 'Collect unfamiliar terms into your own knowledge tree',
  'action.label': 'Collect',
  'action.title': 'Collect the new terms in this reply into the term tree',
  'dock.label': 'Terms',
  'dock.title': 'Open the term tree',
  'tree.empty': 'No terms yet. Hit “Collect” and attach the words you did not know.',
  'tree.count': '{n} terms',
  'tree.reload': 'Reload',
  'graph.empty.title': 'This tree is still empty',
  'graph.empty.hint': 'Use “Collect” under any reply, or expand “+ Collect” to type terms manually.',
  'graph.legend': 'Status',
  'graph.root': 'All terms',
  'graph.rootMeta': '{n} starting terms',
  'node.hasNote': 'noted',
  'graph.zoomIn': 'Zoom in',
  'graph.zoomOut': 'Zoom out',
  'graph.fit': 'Fit width',
  'graph.hint': 'Wheel: up/down · Shift+wheel: left/right · Ctrl+wheel: zoom · double-click empty space to reset',
  'focus.label': 'Focus',
  'focus.none': 'No focus · pick a parent under Attach to',
  'focus.clear': 'Clear focus',
  'focus.set': 'Set focus',
  'collect.title': 'Collect',
  'collect.open': '+ Collect',
  'collect.fromMessage': 'From this reply · drag to select the terms to collect',
  'collect.clearPending': 'Ignore this message',
  'collect.placeholder': 'One term per line, or separate with commas',
  'collect.parent': 'Attach to',
  'collect.parentPlaceholder': 'Choose a parent node…',
  'collect.stagedHint': 'Drag to select text in the reply: it lands in the box below first. Pick a parent, then confirm.',
  'collect.pickParent': 'Pick a parent node first (choose Root explicitly if that is what you want).',
  'collect.unstage': 'Remove from the box',
  'collect.root': 'Root',
  'collect.add': 'Add',
  'collect.adding': 'Adding…',
  'collect.added': '{n} terms added',
  'note.title': 'My understanding',
  'node.source': 'Source quote',
  'node.sourceSessions': 'Source session',
  'node.sourceUnknown': 'not recorded',
  'node.sourceQuote': 'Source quote',
  'node.jumpTitle': 'Click to jump to the source session',
  'selection.collect': 'Collect',
  'selection.tip': 'Turn the selected text into a term and keep the quote as its source',
  'selection.added': 'Collected: {term}',
  'selection.exists': '“{term}” is already in the tree — source added',
  'note.placeholder': 'Explain it in your own words; you can refine it as you learn.',
  'note.save': 'Save',
  'note.saving': 'Saving…',
  'note.saved': 'Saved',
  'note.focusOn': '⤢ Expand editor',
  'note.focusOff': '▾ Back to tree',
  'toast.noteSaved': 'Saved · your understanding is updated',
  'toast.noteSavedLearning': 'Saved · status moved to “Learning” automatically',
  'toast.knownSaved': 'Saved · marked as “Known”',
  'toast.statusSaved': 'Saved · status set to “{status}”',
  'toast.jumped': 'Jumped to source session: {title}',
  'toast.jumpFailed': 'Jump failed: {detail}',
  'toast.noSession': 'This source has no recorded session to jump to.',
  'note.known': 'Known',
  'note.knownDone': '✓ Known',
  'note.saveTip': 'Save my understanding (Ctrl/⌘ + S)',
  'note.knownTip': 'Save and mark as “Known” (Ctrl/⌘ + Alt + S)',
  'note.shortcutHint': 'Shortcuts: Ctrl/⌘ + S save · Ctrl/⌘ + Alt + S save and mark as known',
  'picker.listLabel': 'Choose the parent node to attach to',
  'picker.collapse': 'Collapse children',
  'picker.expand': 'Expand children',
  'card.collapse': 'Collapse',
  'card.expand': 'Expand',
  'collect.expand': 'Expand collect box',
  'status.draft': 'Draft',
  'status.learning': 'Learning',
  'status.known': 'Known',
  'node.children': '{n} children',
  'node.addChild': 'New sub-concept',
  'node.delete': 'Delete',
  'node.deleteConfirm': 'Delete this term? Its sub-concepts move to the root.',
  'node.noSelection': 'Pick a node in the tree to read or improve your note.',
  'error.noWorkspace': 'Cannot locate the workspace directory of this session.',
  'error.load': 'Failed to read the term tree: {detail}',
  'error.save': 'Failed to save: {detail}',
  'error.conflict': 'The term tree changed elsewhere; refreshed to the latest version. Try again.',
}
      },
      "locales/zh.cjs": function (module, exports, require) {
'use strict'

module.exports = {
  'meta.title': '术语树',
  'meta.description': '把回复里不懂的新名词收成工作区里的知识树：术语是键，你的理解是值。',
  'tab.title': '术语树',
  'guide.desc': '把回复里的新名词收成一颗知识树',
  'action.label': '收词',
  'action.title': '把这条回复里的新名词收进术语树',
  'dock.label': '术语',
  'dock.title': '打开术语树',
  'tree.empty': '还没有术语。点上面的「收词」，把回复里不懂的词挂进来吧。',
  'tree.count': '共 {n} 个术语',
  'tree.reload': '刷新',
  'graph.empty.title': '这棵树还是空的',
  'graph.empty.hint': '在任意一条回复下面点「收词」，或展开「＋ 收词」手动输入。',
  'graph.legend': '状态',
  'graph.root': '全部术语',
  'graph.rootMeta': '{n} 个起始术语',
  'node.hasNote': '有理解',
  'graph.zoomIn': '放大',
  'graph.zoomOut': '缩小',
  'graph.fit': '适应宽度',
  'graph.hint': '滚轮上下滑动 · Shift+滚轮左右 · Ctrl+滚轮缩放 · 双击空白复位',
  'focus.label': '当前焦点',
  'focus.none': '未设焦点 · 请在「挂到」里选择父节点',
  'focus.clear': '取消焦点',
  'focus.set': '设为焦点',
  'collect.title': '收词',
  'collect.open': '＋ 收词',
  'collect.fromMessage': '来自这条回复 · 在正文里拖选要收的词',
  'collect.clearPending': '忽略这条消息',
  'collect.placeholder': '每行一个术语，或用逗号分隔',
  'collect.parent': '挂到',
  'collect.parentPlaceholder': '请选择挂到哪个节点…',
  'collect.stagedHint': '在回复正文里拖选文字：会先进入下面的待收框，再选好「挂到」哪个节点后点添加。',
  'collect.pickParent': '请先选择要挂到哪个节点下（根节点也要自己选）。',
  'collect.unstage': '移出待收框',
  'collect.root': '根节点',
  'collect.add': '添加',
  'collect.adding': '正在添加…',
  'collect.added': '已添加 {n} 个术语',
  'note.title': '我的理解',
  'node.source': '来源原文',
  'node.sourceSessions': '来源会话',
  'node.sourceUnknown': '未记录',
  'node.sourceQuote': '来源原文',
  'node.jumpTitle': '点击跳转到这条来源会话',
  'selection.collect': '收进术语树',
  'selection.tip': '把选中的文字收成一个术语，并记下来源原文',
  'selection.added': '已收录：{term}',
  'selection.exists': '「{term}」已在树里，已补一条来源',
  'note.placeholder': '用自己的话写下它是什么；可以边学边补。',
  'note.save': '保存',
  'note.saving': '保存中…',
  'note.saved': '已保存',
  'note.focusOn': '⤢ 放大写',
  'note.focusOff': '▾ 返回树图',
  'toast.noteSaved': '保存成功 · 我的理解已更新',
  'toast.noteSavedLearning': '保存成功 · 状态自动转为「学习中」',
  'toast.knownSaved': '保存成功 · 已标记为「已掌握」',
  'toast.statusSaved': '保存成功 · 状态改为「{status}」',
  'toast.jumped': '已跳转到来源会话：{title}',
  'toast.jumpFailed': '跳转失败：{detail}',
  'toast.noSession': '这条来源没有记录会话，无法跳转。',
  'note.known': '已掌握',
  'note.knownDone': '✓ 已掌握',
  'note.saveTip': '保存我的理解（Ctrl/⌘ + S）',
  'note.knownTip': '保存并标记为「已掌握」（Ctrl/⌘ + Alt + S）',
  'note.shortcutHint': '快捷键：Ctrl/⌘ + S 保存 · Ctrl/⌘ + Alt + S 保存并标记已掌握',
  'picker.listLabel': '选择要挂到的父节点',
  'picker.collapse': '折叠子节点',
  'picker.expand': '展开子节点',
  'card.collapse': '收起',
  'card.expand': '展开',
  'collect.expand': '展开收词栏',
  'status.draft': '草稿',
  'status.learning': '学习中',
  'status.known': '已掌握',
  'node.children': '{n} 个子概念',
  'node.addChild': '新建子概念',
  'node.delete': '删除',
  'node.deleteConfirm': '删除这个术语？它的子概念会上移到根节点。',
  'node.noSelection': '点树上的节点，查看并补充你的理解。',
  'error.noWorkspace': '无法定位当前会话的工作区目录。',
  'error.load': '读取术语树失败：{detail}',
  'error.save': '保存失败：{detail}',
  'error.conflict': '术语树刚在别处被修改，已刷新到最新版本，请重试。',
}
      },
      "runtime.cjs": function (module, exports, require) {
'use strict'

/**
 * React 运行时适配层：整个 Client 只通过这里拿 React / hooks / h。
 * 浏览器里由 DSH 的模块加载器提供 `react`；单测/构建时由 tools/build-client.mjs 解析这个外部依赖。
 */
const React = require('react')
const { useState, useEffect, useMemo, useRef, useSyncExternalStore, useCallback } = React
const h = React.createElement

module.exports = { React, h, useState, useEffect, useMemo, useRef, useSyncExternalStore, useCallback }
      },
      "runtime/terms.cjs": function (module, exports, require) {
'use strict'

/**
 * 浏览器端术语 Store 单例（WS1）。
 * 只有这里把默认仓储绑定到全局 fetch；测试或其他宿主应直接使用 state/store.cjs 的 createTermsStore(deps)。
 */

const { createTermsStore } = require('../state/store.cjs')

const store = createTermsStore()

module.exports = { store }
      },
      "selection.cjs": function (module, exports, require) {
'use strict'

/* ─────────── 选区来源校验 ─────────── */

/** 找到选区端点所属的、带 data-text-interaction-source 的聊天内容容器（与宿主 readTextSelection 同一判定）。 */
function sourceContainerOf(node) {
  const element = node && (node.nodeType === 1 ? node : node.parentElement)
  if (!element || typeof element.closest !== 'function') return null
  return element.closest('[data-text-interaction-source]')
}

/**
 * 校验当前选区是否完全落在「点了 ✎ 的那条回复」的正文容器里（容器 = 该回复操作栏所在的 [data-turn-tail] 节点）。
 * 只有校验通过才返回归一化后的文本；否则返回 null —— 绝不把别的回复或面板里的选区算到这条消息头上。
 */
function pendingSelectionText(pending, selection) {
  if (!pending || !pending.container || !pending.container.isConnected) return null
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null
  let range = null
  try {
    range = selection.getRangeAt(0)
  } catch {
    return null
  }
  const container = pending.container
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null
  const startSource = sourceContainerOf(range.startContainer)
  const endSource = sourceContainerOf(range.endContainer)
  if (!startSource || startSource !== endSource || !container.contains(startSource)) return null
  if (startSource.closest('[data-dsh-terms-panel], [data-text-interaction-exclude], button, input, textarea, [contenteditable="true"]')) return null
  const text = String(selection.toString() || '').replace(/\s+/g, ' ').trim()
  return text || null
}

module.exports = { sourceContainerOf, pendingSelectionText }
      },
      "session.cjs": function (module, exports, require) {
'use strict'

const { useMemo, useSyncExternalStore } = require('./runtime.cjs')
const { store } = require('./runtime/terms.cjs')
const { errText } = require('./utils.cjs')

/* 工作区 / 会话读取：解析当前会话的 cwd、会话标题，以及界面跳转。 */

function pickStore(candidate) {
  if (!candidate || typeof candidate !== 'object') return null
  if (typeof candidate.getSnapshot === 'function' && typeof candidate.subscribe === 'function') return candidate
  const inner = candidate.list
  if (inner && typeof inner.getSnapshot === 'function' && typeof inner.subscribe === 'function') return inner
  return null
}

/** 同步解析当前会话的工作区根目录（供点击回调使用；Hook 版本复用同一套回退）。 */
function resolveWorkspaceRoot(scope, sessionId) {
  try {
    const wsStore = pickStore(scope.get('workspaces'))
    if (wsStore) {
      const state = wsStore.getSnapshot()
      const items = state && Array.isArray(state.items) ? state.items : []
      const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
      const root = hit ? hit.path || hit.cwd : null
      if (typeof root === 'string' && root !== '') return root
    }
  } catch {}
  try {
    const sessStore = pickStore(scope.get('sessions'))
    if (sessStore) {
      const state = sessStore.getSnapshot()
      const session = state && state.byId ? state.byId[sessionId] : null
      if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
    }
  } catch {}
  return null
}

const EMPTY_SNAPSHOT = { items: [], byId: {} }

function useWorkspaceRoot(scope, sessionId) {
  const stores = useMemo(
    () => ({
      workspaces: (() => {
        try {
          return pickStore(scope.get('workspaces'))
        } catch {
          return null
        }
      })(),
      sessions: (() => {
        try {
          return pickStore(scope.get('sessions'))
        } catch {
          return null
        }
      })(),
    }),
    [scope],
  )
  const wsSubscribe = useMemo(
    () => (stores.workspaces ? (listener) => stores.workspaces.subscribe(listener) : () => () => {}),
    [stores],
  )
  const wsSnapshot = useMemo(
    () => (stores.workspaces ? () => stores.workspaces.getSnapshot() : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const sessSubscribe = useMemo(
    () => (stores.sessions ? (listener) => stores.sessions.subscribe(listener) : () => () => {}),
    [stores],
  )
  const sessSnapshot = useMemo(
    () => (stores.sessions ? () => stores.sessions.getSnapshot() : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const wsState = useSyncExternalStore(wsSubscribe, wsSnapshot)
  const sessState = useSyncExternalStore(sessSubscribe, sessSnapshot)
  return useMemo(() => {
    const items = Array.isArray(wsState.items) ? wsState.items : []
    const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
    const root = hit ? hit.path || hit.cwd : null
    if (typeof root === 'string' && root !== '') return root
    const session = sessState.byId ? sessState.byId[sessionId] : null
    if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
    return null
  }, [wsState, sessState, sessionId])
}

function useTermsDoc(cwd) {
  useSyncExternalStore(store.subscribe, store.getVersion)
  return cwd ? store.ensure(cwd) : null
}

/** 订阅会话目录，拿到每个会话面向用户的标题（用于展示「来源会话」）。 */
function useSessionsById(scope) {
  const sessionsStore = useMemo(() => {
    try {
      return pickStore(scope.get('sessions'))
    } catch {
      return null
    }
  }, [scope])
  const subscribe = useMemo(
    () => (sessionsStore ? (listener) => sessionsStore.subscribe(listener) : () => () => {}),
    [sessionsStore],
  )
  const getSnapshot = useMemo(
    () => (sessionsStore ? () => sessionsStore.getSnapshot() : () => EMPTY_SNAPSHOT),
    [sessionsStore],
  )
  const state = useSyncExternalStore(subscribe, getSnapshot)
  return state && state.byId ? state.byId : EMPTY_SNAPSHOT.byId
}

function sessionLabel(sessionsById, id) {
  const sid = String(id || '')
  if (!sid) return ''
  const row = sessionsById ? sessionsById[sid] : null
  const title = row ? row.displayTitle || row.title : ''
  if (typeof title === 'string' && title.trim() !== '') return title.trim()
  return sid.length > 16 ? sid.slice(0, 15) + '…' : sid
}

/**
 * 跳转到某个会话：调用界面工作区的 openSession。
 * 只依赖公开的界面服务，拿不到或跳转失败时返回错误供界面提示，不影响术语树本身。
 */
function jumpToSession(scope, sessionId) {
  const id = String(sessionId || '')
  if (!id) return { ok: false, error: 'NO_SESSION' }
  try {
    const ui = scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : null
    if (!ui || typeof ui.openSession !== 'function') return { ok: false, error: 'uiWorkspace unavailable' }
    ui.openSession(id)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errText(error) }
  }
}

module.exports = {
  pickStore,
  resolveWorkspaceRoot,
  useWorkspaceRoot,
  useTermsDoc,
  useSessionsById,
  sessionLabel,
  jumpToSession,
}
      },
      "state/store.cjs": function (module, exports, require) {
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
      },
      "state/workspaceReducer.cjs": function (module, exports, require) {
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
      },
      "styles.cjs": function (module, exports, require) {
'use strict'

/* ─────────── 外观 ─────────── */

/**
 * 只使用 DSH 宿主真实定义的主题语义变量，随宿主/明暗主题自动适配。
 * 兜底值仅在脱离宿主渲染（例如单元测试）时生效，不再指向不存在的 alias。
 */
const color = {
  text: 'var(--dsw-alias-label-primary, currentColor)',
  muted: 'var(--dsw-alias-label-secondary, currentColor)',
  subtle: 'var(--dsw-alias-label-tertiary, currentColor)',
  border: 'var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.28))',
  borderStrong: 'var(--dsw-alias-border-l3, rgba(127, 127, 127, 0.4))',
  surface: 'var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.08)))',
  elevated: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.12)))',
  accent: 'var(--dsw-alias-state-business-primary, currentColor)',
  accentSoft: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, currentColor) 12%, transparent)',
  accentBorder: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, currentColor) 48%, transparent)',
  onAccent: 'var(--dsw-alias-label-on-color, #ffffff)',
  danger: 'var(--dsw-alias-state-error-primary, currentColor)',
  success: 'var(--dsw-alias-state-success-primary, currentColor)',
  successSoft: 'color-mix(in srgb, var(--dsw-alias-state-success-primary, currentColor) 14%, transparent)',
  successBorder: 'color-mix(in srgb, var(--dsw-alias-state-success-primary, currentColor) 70%, transparent)',
  warn: 'var(--dsw-alias-state-warn-primary, currentColor)',
  warnSoft: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary, currentColor) 14%, transparent)',
  hover: 'var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.10))',
}

/** 三种状态色：草稿=琥珀、学习中=蓝、已掌握=绿；全部走宿主状态语义变量。 */
const STATUS_COLOR = {
  draft: {
    node: 'var(--dsw-alias-state-warn-primary, currentColor)',
    edge: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary, currentColor) 45%, transparent)',
  },
  learning: {
    node: 'var(--dsw-alias-state-business-primary, currentColor)',
    edge: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, currentColor) 48%, transparent)',
  },
  known: {
    node: 'var(--dsw-alias-state-success-primary, currentColor)',
    edge: 'color-mix(in srgb, var(--dsw-alias-state-success-primary, currentColor) 48%, transparent)',
  },
}

function statusColor(status) {
  return (STATUS_COLOR[status] || STATUS_COLOR.draft).node
}

const TOAST_CSS =
  '@keyframes dshTermsToastIn{from{opacity:0;transform:translate(-50%,-10px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}'

const s = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '10px 10px 14px',
    height: '100%',
    minHeight: 0,
    boxSizing: 'border-box',
    overflowY: 'auto',
    overflowX: 'hidden',
    position: 'relative',
    fontSize: '13px',
    lineHeight: 1.45,
    color: color.text,
  },
  scrollBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    flex: '1 1 auto',
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    paddingRight: '2px',
  },
  row: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flex: '0 0 auto' },
  title: { fontSize: '13px', fontWeight: 600, margin: 0 },
  muted: { color: color.muted, fontSize: '11.5px' },
  card: {
    border: `1px solid ${color.border}`,
    borderRadius: '8px',
    padding: '8px 9px',
    display: 'flex',
    flexDirection: 'column',
    gap: '7px',
    background: color.surface,
    flex: '0 0 auto',
  },
  button: {
    appearance: 'none',
    border: `1px solid ${color.border}`,
    background: 'transparent',
    color: 'inherit',
    borderRadius: '6px',
    padding: '3px 9px',
    fontSize: '12px',
    cursor: 'pointer',
    lineHeight: 1.5,
  },
  primary: {
    appearance: 'none',
    border: 'none',
    background: color.accent,
    color: color.onAccent,
    borderRadius: '6px',
    padding: '4px 12px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    resize: 'vertical',
    minHeight: '56px',
    border: `1px solid ${color.border}`,
    borderRadius: '6px',
    background: 'transparent',
    color: 'inherit',
    padding: '6px 8px',
    fontSize: '12.5px',
    fontFamily: 'inherit',
    lineHeight: 1.5,
  },
  select: {
    border: `1px solid ${color.border}`,
    borderRadius: '6px',
    background: 'transparent',
    color: 'inherit',
    padding: '3px 6px',
    fontSize: '12px',
    maxWidth: '100%',
  },
  pickerWrap: { position: 'relative', display: 'inline-flex', minWidth: 0, maxWidth: '100%' },
  pickerTrigger: {
    appearance: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    maxWidth: '260px',
    border: `1px solid ${color.border}`,
    borderRadius: '6px',
    background: 'transparent',
    color: 'inherit',
    padding: '3px 8px',
    fontSize: '12px',
    lineHeight: 1.5,
    cursor: 'pointer',
    fontFamily: 'inherit',
    textAlign: 'left',
  },
  pickerTriggerEmpty: { color: color.muted },
  pickerText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 },
  pickerPopup: {
    position: 'absolute',
    top: 'calc(100% + 4px)',
    left: 0,
    zIndex: 60,
    minWidth: '240px',
    maxWidth: '320px',
    maxHeight: '300px',
    overflowY: 'auto',
    overflowX: 'hidden',
    padding: '5px',
    borderRadius: '8px',
    border: `1px solid ${color.borderStrong}`,
    background: color.elevated,
    color: color.text,
    boxShadow: '0 12px 28px rgba(0,0,0,0.24), 0 2px 6px rgba(0,0,0,0.14)',
    boxSizing: 'border-box',
  },
  pickerOption: {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
    width: '100%',
    boxSizing: 'border-box',
    border: 'none',
    borderRadius: '5px',
    background: 'transparent',
    color: color.text,
    padding: '4px 6px',
    fontSize: '12.5px',
    lineHeight: 1.5,
    textAlign: 'left',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  pickerCaret: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '16px',
    height: '16px',
    flex: '0 0 auto',
    color: color.subtle,
    fontSize: '10px',
    cursor: 'pointer',
    userSelect: 'none',
  },
  pickerCaretLeaf: { display: 'inline-block', width: '16px', flex: '0 0 auto' },
  pickerTermText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: '1 1 auto' },
  pickerCheck: { flex: '0 0 auto', color: color.accent, fontWeight: 700, marginLeft: '8px' },
  sourceChip: {
    appearance: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    maxWidth: '100%',
    border: `1px solid ${color.accentBorder}`,
    borderRadius: '999px',
    background: color.accentSoft,
    color: color.text,
    padding: '1px 9px',
    fontSize: '11.5px',
    lineHeight: 1.6,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  noteKnown: {
    appearance: 'none',
    border: `1px solid ${color.successBorder}`,
    background: color.successSoft,
    color: 'inherit',
    borderRadius: '6px',
    padding: '4px 12px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    lineHeight: 1.5,
    fontFamily: 'inherit',
  },
  banner: {
    border: `1px solid ${color.accent}`,
    borderRadius: '6px',
    padding: '6px 8px',
    fontSize: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    flex: '0 0 auto',
  },
  error: { color: color.danger, fontSize: '12px' },
  notice: { color: color.muted, fontSize: '11.5px' },
  iconButton: {
    appearance: 'none',
    border: `1px solid ${color.border}`,
    background: 'transparent',
    color: color.muted,
    borderRadius: '6px',
    padding: '2px 6px',
    fontSize: '11px',
    cursor: 'pointer',
    lineHeight: 1.4,
  },
  graphWrap: {
    flex: '1 1 auto',
    minHeight: '180px',
    border: `1px solid ${color.border}`,
    borderRadius: '10px',
    overflow: 'auto',
    position: 'relative',
    background: `radial-gradient(circle at 12% 0%, ${color.accentSoft}, transparent 55%), radial-gradient(circle at 88% 100%, ${color.successSoft}, transparent 50%)`,
    cursor: 'grab',
  },
  graphToolbar: {
    position: 'absolute',
    right: '6px',
    top: '6px',
    display: 'flex',
    gap: '4px',
    zIndex: 2,
  },
  legend: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', flex: '0 0 auto' },
  legendItem: { display: 'inline-flex', gap: '4px', alignItems: 'center', color: color.muted, fontSize: '11px' },
}

/** 和 Chat 操作条一致的图标按钮样式：无边框、字色 muted、悬停才有底色。 */
const barIconStyle = {
  appearance: 'none',
  border: 'none',
  background: 'transparent',
  color: color.muted,
  borderRadius: '6px',
  padding: '2px 5px',
  fontSize: '13px',
  lineHeight: 1.5,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  fontFamily: 'inherit',
}

module.exports = { color, STATUS_COLOR, statusColor, TOAST_CSS, s, barIconStyle }
      },
      "utils.cjs": function (module, exports, require) {
'use strict'

/** 通用纯函数：文案格式化、术语解析/ID、树路径与文本截断。不依赖 React 或 DOM。 */

function fmt(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole))
}

function errText(error) {
  return String(error && error.message ? error.message : error)
}

function uid() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function parseTerms(text) {
  return String(text || '')
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '')
    .slice(0, 50)
}

function nowIso() {
  return new Date().toISOString()
}

/** 从节点沿 parentId 上溯到根，返回「根 › … › 当前」的术语名数组。 */
function pathOf(terms, id) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const names = []
  let cursor = id
  let guard = 0
  while (cursor && guard < 200) {
    const term = byId.get(cursor)
    if (!term) break
    names.unshift(term.term)
    cursor = term.parentId
    guard += 1
  }
  return names
}

/** 当前节点及其所有祖先的 id 集合（用于高亮焦点链）。 */
function chainOf(terms, id) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const ids = new Set()
  let cursor = id
  let guard = 0
  while (cursor && guard < 500) {
    ids.add(cursor)
    const term = byId.get(cursor)
    cursor = term ? term.parentId : null
    guard += 1
  }
  return ids
}

/** 树图卡片宽度有限，按显示宽度近似截断文本。 */
function truncate(label, width) {
  const text = String(label || '')
  const max = Math.max(3, Math.floor((width - 34) / 12.4))
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1))}…`
}

module.exports = { fmt, errText, uid, parseTerms, nowIso, pathOf, chainOf, truncate }
      },
    }
    const __cache = Object.create(null)

    function __resolve(importer, request) {
      const parts = importer.split('/')
      parts.pop()
      for (const segment of request.split('/')) {
        if (segment === '' || segment === '.') continue
        if (segment === '..') parts.pop()
        else parts.push(segment)
      }
      return parts.join('/')
    }

    function __load(id) {
      const cached = __cache[id]
      if (cached) return cached.exports
      const definition = __modules[id]
      if (!definition) throw new Error('dsh-terms client: unknown module "' + id + '"')
      const module = { exports: {} }
      __cache[id] = module
      const localRequire = (request) => {
        if (request === 'react') return __react
        if (typeof request !== 'string' || request.charAt(0) !== '.') {
          throw new Error('dsh-terms client: external "' + request + '" is not provided')
        }
        return __load(__resolve(id, request))
      }
      definition(module, module.exports, localRequire)
      return module.exports
    }

    return __load('index.cjs')
  },
})
