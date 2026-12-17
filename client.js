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
const BUILD = 'v9-atelier'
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
const host = require('../host/index.cjs')
const { barIconStyle } = require('../styles.cjs')
const { NS, TAB_ID } = require('../constants.cjs')
const { Tip } = require('./Tip.cjs')

/* 宿主取不到回复锚点时给用户的可见说明；文案暂放此处，后续可收编进 locale 词典。 */
const NO_ANCHOR_NOTICE = {
  zh: '当前宿主版本不支持从这条回复自动带出来源。你仍可在右侧术语树里手动输入术语，之前暂存的词不会丢失。',
  en: 'This host version cannot attach the reply as a source automatically. You can still type terms in the term tree; staged words are kept.',
}

function errorBrief(error) {
  return String((error && (error.stack || error.message)) || error).slice(0, 2000)
}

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
    const resolved = host.workspace.resolveRoot(scope, sessionId)
    const cwd = resolved.ok ? resolved.root : null
    // 回复正文容器与轮次标记的私有协议只由 host.selection 解释；这里只消费语义结果。
    const button = event && event.currentTarget
    const anchor = host.selection.readReplyAnchor(button)
    beacon('collect.cwd', {
      cwd: cwd || null,
      sessionId: String(sessionId || ''),
      turn: anchor.turn,
      hasContainer: Boolean(anchor.container),
      workspaceReason: resolved.ok ? '' : resolved.reason,
      anchorReason: anchor.reason,
    })
    if (cwd) {
      if (anchor.container) {
        store.requestCollect(cwd, { sessionId, messageId, turn: anchor.turn, container: anchor.container })
      } else {
        // 降级：自动取来源不可用。清掉旧 pending（保留已暂存词）避免把新选区冒记到上一条回复，并给出可见说明。
        store.requestCollect(cwd, null)
        const title = String(t('action.title') || '')
        const english = title.length > 0 && /^[\x00-\x7F]*$/.test(title)
        store.notify(cwd, english ? NO_ANCHOR_NOTICE.en : NO_ANCHOR_NOTICE.zh)
        beacon('collect.degraded', { reason: anchor.reason || 'missing-anchor', stage: 'request' })
      }
    } else {
      beacon('collect.degraded', { reason: resolved.reason || 'no-workspace', stage: 'request' })
    }
    try {
      host.sidebar
        .openTab(scope, TAB_ID)
        .then((result) => {
          if (result.ok) beacon('collect.openTab.ok')
          else beacon('collect.openTab.error', { message: result.message || '', reason: result.reason || '' })
        })
        .catch((error) => beacon('collect.openTab.error', { message: errorBrief(error) }))
    } catch (error) {
      beacon('collect.openTab.error', { message: errorBrief(error) })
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
      "components/CollectPopover.cjs": function (module, exports, require) {
'use strict'

const { h, useEffect, useRef } = require('../runtime.cjs')
const { parseTerms } = require('../domain/terms.cjs')
const { Icon } = require('./Icon.cjs')
const { ParentPicker } = require('./ParentPicker.cjs')

/**
 * 按需收词浮层：画布上不再常驻表单。顶部/索引的 ＋、空树引导、节点悬停 ＋、待收词事件都可打开它。
 * 显式「添加」提交成功后由容器关闭；草稿文本与待收词暂存保留在 store，取消不会丢失。
 */
function CollectPopover(props) {
  const { t, doc, open, text, parentId, textareaRef, onTextChange, onPickParent, onAdd, onUnstage, onClearPending, onClose } = props
  const panelRef = useRef(null)
  useEffect(() => {
    if (!open || !panelRef.current) return
    const panel = panelRef.current
    if (typeof panel.focus === 'function') {
      try { panel.focus({ preventScroll: true }) } catch { /* jsdom / older engines */ }
    }
  }, [open])
  if (!open) return null
  const staged = Array.isArray(doc && doc.staged) ? doc.staged : []
  const pending = doc && doc.pending
  const manual = parseTerms(text || '')
  const cannotAdd = !!(doc && doc.busy) || parentId === null || (manual.length === 0 && staged.length === 0)
  return h(
    'div',
    {
      className: 'dt-pop-layer', 'data-dsh-terms-collect-overlay': 'true',
      onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
    },
    h(
      'section',
      {
        ref: panelRef, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'aria-label': t('collect.title'),
        className: 'dt-pop', 'data-dsh-terms-collect-popover': 'true', style: { outline: 'none' },
        onKeyDown: (event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } },
      },
      h(
        'div',
        { className: 'dt-pop-head' },
        h('span', { className: 'dt-pop-icon' }, h(Icon, { name: 'sparkle', size: 16 })),
        h('div', { className: 'dt-pop-titles' }, h('div', { className: 'dt-pop-title' }, t('collect.title')), h('div', { className: 'dt-pop-sub' }, t('collect.subtitle'))),
        h('button', { type: 'button', className: 'dt-iconbtn is-sm dt-pop-close', 'aria-label': t('collect.close'), onClick: onClose }, h(Icon, { name: 'x', size: 14 })),
      ),
      pending
        ? h(
            'div',
            { className: 'dt-pop-pending', 'data-dsh-terms-pending': 'true' },
            h(Icon, { name: 'info', size: 14 }),
            h('div', { className: 'dt-pop-pending-text' }, h('b', null, t('collect.fromMessage')), t('collect.pendingSub')),
            h('button', { type: 'button', className: 'dt-pop-inline-btn', onClick: onClearPending }, t('collect.clearPending')),
          )
        : null,
      staged.length > 0
        ? h(
            'div',
            { className: 'dt-staged', 'data-dsh-terms-staged': 'true' },
            h('span', { className: 'dt-staged-label' }, t('collect.stagedLabel')),
            staged.map((item) =>
              h('span', { key: item.id || item.term, className: 'dt-chip', 'data-staged-term': item.id || item.term, title: item.term }, h('span', null, item.term), h('button', { type: 'button', onClick: () => onUnstage(item.id || item.term), 'aria-label': `${t('collect.unstage')} ${item.term}` }, h(Icon, { name: 'x', size: 10, strokeWidth: 2 }))),
            ),
          )
        : null,
      h(
        'div',
        { className: 'dt-pop-field' },
        h('label', { className: 'dt-pop-label', htmlFor: 'dsh-terms-parent-anchor' }, h(Icon, { name: 'tree', size: 12, strokeWidth: 1.8 }), t('collect.parent'), h('small', null, t('collect.parentHint'))),
        h('div', { id: 'dsh-terms-parent-anchor' }, h(ParentPicker, { terms: doc.terms || [], value: parentId, onChange: onPickParent, t })),
      ),
      parentId === null
        ? h('div', { className: 'dt-pop-note is-warn', role: 'note' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, t('collect.pickParent')))
        : null,
      h(
        'div',
        { className: 'dt-pop-field' },
        h('label', { className: 'dt-pop-label', htmlFor: 'dsh-terms-collect-input' }, h(Icon, { name: 'note', size: 12, strokeWidth: 1.8 }), t('collect.newTerms')),
        h('textarea', {
          id: 'dsh-terms-collect-input', ref: textareaRef, className: 'dt-textarea dt-pop-textarea', rows: 3,
          'data-dsh-terms-collect-input': 'true', value: text, placeholder: t('collect.placeholder'),
          'aria-label': t('collect.newTermsInput'), spellCheck: false,
          onChange: (event) => onTextChange(event.target.value),
          onKeyDown: (event) => {
            if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent && event.nativeEvent.isComposing) return
            event.preventDefault()
            if (!cannotAdd) onAdd()
          },
        }),
      ),
      h(
        'div',
        { className: 'dt-pop-foot' },
        h('span', { className: 'dt-kbd' }, 'Ctrl/⌘ + Enter'),
        h('span', { className: 'dt-pop-foot-spacer' }),
        h('button', { type: 'button', className: 'dt-btn', onClick: onClose }, t('collect.cancel')),
        h('button', { type: 'button', className: 'dt-btn is-accent', 'data-dsh-terms-add-collect': 'true', disabled: cannotAdd, onClick: onAdd }, h(Icon, { name: doc && doc.busy ? 'loader' : 'plus', size: 13, strokeWidth: 2.1, className: doc && doc.busy ? 'dt-spin' : '' }), doc && doc.busy ? t('collect.adding') : t('collect.add')),
      ),
    ),
  )
}

module.exports = { CollectPopover }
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
const host = require('../host/index.cjs')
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
  const onClick = () => {
    beacon('dock.click')
    try {
      host.sidebar
        .openTab(scope, TAB_ID)
        .then((result) => {
          if (!result.ok) beacon('dock.openTab.error', { message: result.message || '', reason: result.reason || '' })
        })
        .catch((error) => {
          beacon('dock.openTab.error', { message: String((error && (error.stack || error.message)) || error).slice(0, 2000) })
        })
    } catch (error) {
      beacon('dock.openTab.error', { message: String((error && (error.stack || error.message)) || error).slice(0, 2000) })
    }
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
        onClick,
      },
      '🌿',
    ),
  )
}

module.exports = { DockButton }
      },
      "components/Icon.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')

/** 统一的 1.7px 线性图标集（16px 网格，随 currentColor）。不依赖任何图标库。 */
const PATHS = {
  tree: [['path', { d: 'M8 3.2v3.1M8 6.3 4.2 9.4M8 6.3l3.8 3.1M4.2 9.4v3.1M11.8 9.4v3.1' }], ['circle', { cx: 8, cy: 2.9, r: 1.3 }], ['circle', { cx: 4.1, cy: 13.1, r: 1.4 }], ['circle', { cx: 11.9, cy: 13.1, r: 1.4 }]],
  plus: [['path', { d: 'M8 3.4v9.2M3.4 8h9.2' }]],
  search: [['circle', { cx: 7.1, cy: 7.1, r: 4.1 }], ['path', { d: 'm10.2 10.2 2.9 2.9' }]],
  x: [['path', { d: 'm4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6' }]],
  refresh: [['path', { d: 'M13 8a5 5 0 1 1-1.4-3.5M13 2.8v2.6h-2.6' }]],
  panel: [['rect', { x: 2.3, y: 3, width: 11.4, height: 10, rx: 2 }], ['path', { d: 'M9.6 3.2v9.6' }]],
  target: [['circle', { cx: 8, cy: 8, r: 4.7 }], ['circle', { cx: 8, cy: 8, r: 1.5 }]],
  note: [['path', { d: 'M3.2 12.9V4.1c0-.6.4-1 1-1h5.6l3 3v1.4M9.6 3.4v3.1h3.1M6.2 8.4h3.3M6.2 10.7h2.2' }], ['path', { d: 'm12.1 8.3 1.5 1.5-3.9 3.9-2 .4.4-2z' }]],
  trash: [['path', { d: 'M3.3 4.7h9.4M6.2 4.7V3.4h3.6v1.3M4.6 4.8l.6 8c0 .5.4.8.9.8h3.8c.5 0 .8-.3.9-.8l.6-8M6.8 7.3v3.5M9.2 7.3v3.5' }]],
  check: [['path', { d: 'm3.5 8.4 3 3 6-6.6' }]],
  alert: [['circle', { cx: 8, cy: 8, r: 5.6 }], ['path', { d: 'M8 5v3.4M8 10.9v.15' }]],
  info: [['circle', { cx: 8, cy: 8, r: 5.6 }], ['path', { d: 'M8 7.3v3.6M8 5v.15' }]],
  arrowUpRight: [['path', { d: 'M4.5 11.5 11.3 4.7M6.2 4.5h5.2v5.2' }]],
  chevronDown: [['path', { d: 'm4 6 4 4 4-4' }]],
  chevronLeft: [['path', { d: 'M9.8 3.6 5.4 8l4.4 4.4' }]],
  chevronRight: [['path', { d: 'M6.2 3.6 10.6 8l-4.4 4.4' }]],
  expand: [['path', { d: 'M9.6 2.9h3.5v3.5M6.4 13.1H2.9V9.6M12.9 3.1 9 7M3.1 12.9 7 9' }]],
  shrink: [['path', { d: 'M13 6.4H9.6V3M3 9.6h3.4V13M9.8 6.2l3.2-3.2M6.2 9.8 3 13' }]],
  sparkle: [['path', { d: 'M8 2.6 9.3 6.3 13 7.6 9.3 9 8 12.6 6.7 9 3 7.6l3.7-1.3zM12.6 11.1l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z' }]],
  help: [['circle', { cx: 8, cy: 8, r: 5.6 }], ['path', { d: 'M6.2 6.3a1.8 1.8 0 1 1 2.6 1.7c-.5.2-.8.6-.8 1.1v.4M8 11.5v.1' }]],
  folder: [['path', { d: 'M2.4 4.3c0-.5.4-.9.9-.9h3l1.3 1.4h4.6c.5 0 .9.4.9.9v6c0 .5-.4.9-.9.9H3.3c-.5 0-.9-.4-.9-.9z' }]],
  dot: [['circle', { cx: 8, cy: 8, r: 2.3, fill: 'currentColor', stroke: 'none' }]],
  loader: [['path', { d: 'M13 8a5 5 0 1 1-1.4-3.5', opacity: '.9' }]],
}

function Icon(props) {
  const name = props && props.name
  const size = (props && props.size) || 16
  const strokeWidth = (props && props.strokeWidth) || 1.7
  const shapes = PATHS[name] || PATHS.dot
  return h(
    'svg',
    {
      width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
      strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
      className: props && props.className,
      style: props && props.style,
    },
    shapes.map((shape, index) => h(shape[0], Object.assign({ key: `${name}-${index}` }, shape[1]))),
  )
}

module.exports = { Icon }
      },
      "components/OverviewBar.cjs": function (module, exports, require) {
'use strict'

const { h, useMemo } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')
const { Tip } = require('./Tip.cjs')

/** 顶部总览条：品牌、三态计数、细长总掌握度进度；背景模糊但保持高信息密度。 */
function OverviewBar(props) {
  const { t, doc, asideOpen, onReload, onToggleAside, onOpenCollect } = props
  const stats = useMemo(() => {
    const counts = { total: 0, draft: 0, learning: 0, known: 0 }
    for (const term of (doc && doc.terms) || []) {
      counts.total += 1
      if (term.status === 'known' || term.status === 'learning' || term.status === 'draft') counts[term.status] += 1
    }
    const pct = counts.total === 0 ? 0 : Math.round((counts.known / counts.total) * 100)
    return Object.assign(counts, { pct })
  }, [doc && doc.terms])
  const loading = !!(doc && doc.loading)
  const statuses = ['draft', 'learning', 'known']
  return h(
    'header',
    { className: 'dt-top', 'data-dsh-terms-top': 'true' },
    h(
      'div',
      { className: 'dt-brand' },
      h('span', { className: 'dt-brand-mark' }, h(Icon, { name: 'tree', size: 17, strokeWidth: 1.8 })),
      h('span', { className: 'dt-brand-text' }, h('span', { className: 'dt-brand-title' }, t('tab.title')), h('span', { className: 'dt-brand-sub' }, t('top.subtitle'))),
    ),
    h('div', { className: 'dt-top-spacer' }),
    h(
      'div',
      { className: 'dt-stats', role: 'group', 'aria-label': t('stats.aria') },
      statuses.map((status) =>
        h(
          'span',
          { key: status, className: 'dt-stat', 'data-stat': status },
          h('span', { className: 'dt-dot', 'data-status': status, 'aria-hidden': 'true' }),
          h('b', null, String(stats[status])),
          h('span', { className: 'dt-stat-label' }, t(`status.${status}`)),
        ),
      ),
    ),
    h(
      'div',
      { className: 'dt-mastery', role: 'group', 'aria-label': `${t('stats.mastery')} ${stats.pct}%` },
      h('span', { className: 'dt-mastery-label' }, t('stats.mastery')),
      h('span', { className: 'dt-mastery-track', 'aria-hidden': 'true' }, h('span', { className: 'dt-mastery-fill', style: { width: `${stats.pct}%` } })),
      h('span', { className: 'dt-mastery-pct' }, `${stats.pct}%`),
    ),
    h(
      'div',
      { className: 'dt-top-actions' },
      h(Tip, { label: t('collect.title'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: 'dt-btn is-accent is-sm', 'data-dsh-terms-open-collect': 'true', onClick: onOpenCollect, 'aria-label': t('collect.title') }, h(Icon, { name: 'plus', size: 13, strokeWidth: 2.1 }), h('span', null, t('action.label')))),
      h(Tip, { label: t('top.toggleAside'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: `dt-iconbtn${asideOpen ? ' is-active' : ''}`, 'aria-pressed': asideOpen ? 'true' : 'false', 'data-dsh-terms-toggle-aside': 'true', onClick: onToggleAside, 'aria-label': t('top.toggleAside') }, h(Icon, { name: 'panel', size: 16 }))),
      h(Tip, { label: t('tree.reload'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn', 'data-dsh-terms-reload': 'true', onClick: onReload, disabled: loading, 'aria-label': t('tree.reload') }, h(Icon, { name: 'refresh', size: 15, className: loading ? 'dt-spin' : '' }))),
    ),
  )
}

module.exports = { OverviewBar }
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
const { pathOf } = require('../domain/tree.cjs')
const { Icon } = require('./Icon.cjs')

/**
 * 层级式「挂到」选择器：主题自适应浮层，按父子关系缩进成树，可折叠/展开子树。
 * 收起只影响显示层级，不改真实父子关系；键盘 ↑↓/Home/End 移动，Enter/Space 选择，Esc 关闭。
 */
function ParentPicker(props) {
  const { terms, value, onChange, t } = props
  const [open, setOpen] = useState(false)
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const popupRef = useRef(null)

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
    const order = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || ''))
    roots.sort(order)
    for (const list of children.values()) list.sort(order)
    const out = []
    const seen = new Set()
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
      if (collapsedIds.has(term.id)) for (const kid of kids) hideSubtree(kid)
      else for (const kid of kids) walk(kid, depth + 1)
    }
    for (const root of roots) walk(root, 0)
    for (const term of terms) if (!seen.has(term.id) && !hidden.has(term.id)) walk(term, 0)
    return out
  }, [terms, collapsedIds])

  const selectedTerm = value !== null && value !== '' ? terms.find((term) => term.id === value) : null
  const empty = value === null || (value !== '' && !selectedTerm)
  const label = empty ? t('collect.parentPlaceholder') : value === '' ? t('collect.root') : pathOf(terms, value).join(' › ') || selectedTerm.term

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
  const closeAndFocus = () => {
    setOpen(false)
    const trigger = triggerRef.current
    if (trigger && typeof trigger.focus === 'function') trigger.focus()
  }
  const pick = (next) => {
    onChange(next)
    setOpen(false)
  }
  const optionKeyDown = (event, select, isRoot) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ']
    if (keys.includes(event.key)) {
      if (event.key === 'Enter' || event.key === ' ') {
        if (!isRoot) return
        event.preventDefault()
        pick('')
        return
      }
      event.preventDefault()
      const popup = popupRef.current
      const options = popup ? Array.from(popup.querySelectorAll('[data-picker-option]')) : []
      const index = options.indexOf(event.currentTarget)
      if (index < 0) return
      let next = index
      if (event.key === 'ArrowDown') next = Math.min(options.length - 1, index + 1)
      if (event.key === 'ArrowUp') next = Math.max(0, index - 1)
      if (event.key === 'Home') next = 0
      if (event.key === 'End') next = options.length - 1
      if (options[next] && typeof options[next].focus === 'function') options[next].focus()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeAndFocus()
      return
    }
    if (event.key === 'Tab') setOpen(false)
    void select
  }

  return h(
    'div',
    { ref: wrapRef, className: 'dt-picker', 'data-dsh-terms-picker': 'true' },
    h(
      'button',
      {
        ref: triggerRef, type: 'button', className: 'dt-picker-trigger', 'aria-haspopup': 'listbox', 'aria-expanded': open ? 'true' : 'false',
        'aria-label': t('picker.listLabel'), 'data-dsh-terms-picker-trigger': 'true',
        onClick: () => setOpen((v) => !v),
        onKeyDown: (event) => {
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true) }
          else if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false) }
        },
      },
      h('span', { className: `dt-picker-value${empty ? ' is-placeholder' : ''}` }, label),
      h(Icon, { name: 'chevronDown', size: 13, className: 'dt-picker-chev' }),
    ),
    open
      ? h(
          'div',
          { ref: popupRef, role: 'listbox', 'aria-label': t('picker.listLabel'), className: 'dt-picker-popup', 'data-dsh-terms-picker-popup': 'true' },
          h(
            'div',
            {
              role: 'option', tabIndex: 0, 'aria-selected': value === '' ? 'true' : 'false', 'data-picker-option': 'root', className: 'dt-picker-opt',
              onClick: () => pick(''), onKeyDown: (event) => optionKeyDown(event, t('collect.root'), true),
            },
            h('span', { className: 'dt-picker-caret is-leaf', 'aria-hidden': 'true' }),
            h('span', { className: 'dt-picker-opt-text', style: { fontWeight: 620, display: 'inline-flex', alignItems: 'center', gap: '6px' } }, h(Icon, { name: 'tree', size: 13, strokeWidth: 1.8 }), t('collect.root')),
            value === '' ? h(Icon, { name: 'check', size: 13, className: 'dt-picker-check' }) : null,
          ),
          rows.map((row) => {
            const active = value === row.id
            const isCollapsed = collapsedIds.has(row.id)
            return h(
              'div',
              {
                key: row.id, role: 'option', tabIndex: 0, 'aria-selected': active ? 'true' : 'false', 'data-picker-option': row.id, 'data-depth': row.depth,
                title: pathOf(terms, row.id).join(' › '), className: 'dt-picker-opt', style: { paddingLeft: `${8 + row.depth * 16}px` },
                onClick: () => pick(row.id), onKeyDown: (event) => optionKeyDown(event, row.term, false),
              },
              row.hasChildren
                ? h(
                    'span',
                    {
                      'aria-hidden': 'true', 'data-picker-toggle': row.id, title: t(isCollapsed ? 'picker.expand' : 'picker.collapse'),
                      className: 'dt-picker-caret', onClick: (event) => toggle(row.id, event),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); toggle(row.id, event) }
                      },
                    },
                    h(Icon, { name: isCollapsed ? 'chevronRight' : 'chevronDown', size: 11, strokeWidth: 1.9 }),
                  )
                : h('span', { className: 'dt-picker-caret is-leaf', 'aria-hidden': 'true' }),
              h('span', { className: 'dt-picker-opt-text' }, row.term),
              active ? h(Icon, { name: 'check', size: 13, className: 'dt-picker-check' }) : null,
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
const host = require('../host/index.cjs')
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
    // 否则（在别的回复里划的、宿主已收起选区、或容器缺失）只记「本会话 + 原文」，消息 ID 留空。
    const liveSelection = host.selection.readLiveSelection()
    const resolved = host.workspace.resolveRoot(scope, sessionId)
    const cwd = resolved.ok ? resolved.root : null
    const doc = cwd ? store.get(cwd) : null
    const pending = doc && doc.pending ? doc.pending : null
    let verified = false
    if (cwd && pending && host.selection.pendingSelectionText(pending, liveSelection) === cleaned) verified = true
    if (clearSelection) clearSelection()
    if (dismiss) dismiss()
    if (!cleaned || !cwd) {
      if (cleaned && !resolved.ok) beacon('selection.degraded', { reason: resolved.reason || 'no-workspace' })
      return
    }
    const source = verified
      ? { sessionId: pending.sessionId || sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: cleaned }
      : { sessionId: String(sessionId || ''), messageId: '', turn: '', quote: cleaned }
    const result = store.stage(cwd, cleaned, source, t)
    beacon('selection.click', { chars: cleaned.length, verified, result })
    if (result === 'ok' || result === 'staged') {
      try {
        host.sidebar
          .openTab(scope, TAB_ID)
          .then((opened) => {
            if (!opened.ok) beacon('selection.openTab.error', { message: opened.message || '', reason: opened.reason || '' })
          })
          .catch((error) => beacon('selection.openTab.error', { message: String((error && error.message) || error).slice(0, 2000) }))
      } catch (error) {
        // 侧栏桥异常时暂存仍在，用户可手动点「术语」打开。
        beacon('selection.openTab.error', { message: String((error && error.message) || error).slice(0, 2000) })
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

const { h, useMemo } = require('../runtime.cjs')
const { pathOf } = require('../domain/tree.cjs')
const { sessionLabel } = require('../session.cjs')
const { Icon } = require('./Icon.cjs')
const { Tip } = require('./Tip.cjs')

const STATUSES = ['draft', 'learning', 'known']

/**
 * 右栏下舱 / 专注模式：术语详情、显式保存的「我的理解」、三态分段、来源回溯与删除。
 * 所有写操作都回调容器；这里只渲染与分组，不直接触达 store / 网络。
 */
function TermDetailSection(props) {
  const {
    t, doc, selected, detailOpen, noteFocus, noteDraft, sessionsById, noteAreaRef,
    onNoteChange, onToggleNoteFocus, onSaveNote, onSetStatus, onToggleFocus, onJumpSource, onStartAddChild, onDelete, onCollapse, onExpand,
  } = props
  const selectedId = selected ? selected.id : null
  const sourcesKey = selected && Array.isArray(selected.sources) ? JSON.stringify(selected.sources) : ''
  const groups = useMemo(() => {
    const sources = selected && Array.isArray(selected.sources) ? selected.sources : []
    const map = new Map()
    for (const source of sources) {
      const sid = source && source.sessionId ? String(source.sessionId) : ''
      const key = sid || '__unknown__'
      if (!map.has(key)) map.set(key, { key, sid, quotes: [] })
      const group = map.get(key)
      const quote = source && source.quote ? String(source.quote) : ''
      if (quote && !group.quotes.includes(quote) && group.quotes.length < 4) group.quotes.push(quote)
    }
    return Array.from(map.values()).map((group) => Object.assign({}, group, { label: group.sid ? sessionLabel(sessionsById, group.sid) : t('node.sourceUnknown') }))
    // sourcesKey 捕捉 sources 内容变化；sessionsById / t 变化时重算标题。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcesKey, sessionsById, t])

  if (!selected) {
    return h(
      'section',
      { className: 'dt-detail-empty', 'data-dsh-terms-detail': 'empty' },
      h('span', { className: 'dt-detail-empty-art' }, h(Icon, { name: 'note', size: 18, strokeWidth: 1.5 })),
      h('span', null, t('node.noSelection')),
    )
  }

  const status = STATUSES.includes(selected.status) ? selected.status : 'draft'
  const focusId = doc.focusId || null
  const focused = focusId === selected.id
  const dirty = String(noteDraft == null ? '' : noteDraft) !== String(selected.note == null ? '' : selected.note)
  const busy = !!(doc && doc.busy)
  const path = pathOf(doc.terms || [], selected.id)
  const breadcrumb = path.length > 1 ? path.slice(0, -1).join(' › ') : t('detail.rootCrumb')

  if (!detailOpen) {
    return h(
      'section',
      { className: 'dt-detail', 'data-dsh-terms-detail': 'collapsed' },
      h(
        'div',
        { className: 'dt-detail-collapsed' },
        h('span', { className: 'dt-dot', 'data-status': status, 'aria-hidden': 'true' }),
        h('span', { className: 'dt-detail-collapsed-title' }, selected.term),
        h('span', { style: { fontSize: '10.5px', color: 'var(--dt-ink3)', whiteSpace: 'nowrap' } }, t(`status.${status}`)),
        h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-detail-expand': 'true', 'aria-label': t('card.expand'), onClick: onExpand }, h(Icon, { name: 'chevronLeft', size: 14 })),
      ),
    )
  }

  const saveDisabled = busy
  return h(
    'section',
    { className: `dt-detail${noteFocus ? ' is-focus' : ''}`, 'data-dsh-terms-detail': 'true', 'data-dsh-terms-focus-mode': noteFocus ? 'true' : 'false', 'aria-label': selected.term },
    noteFocus
      ? h('div', { className: 'dt-focus-banner' }, h(Icon, { name: 'note', size: 13, style: { color: 'var(--dt-accent)' } }), h('span', null, t('note.focusBanner')), h('span', { style: { flex: '1 1 auto' } }), h('button', { type: 'button', className: 'dt-btn is-sm is-ghost', onClick: onToggleNoteFocus }, h(Icon, { name: 'shrink', size: 12 }), t('note.focusExit')))
      : null,
    h(
      'div',
      { className: 'dt-detail-scroll', 'data-dsh-terms-detail-scroll': 'true' },
      h(
        'div',
        { className: 'dt-detail-head' },
        h(
          'div',
          { className: 'dt-detail-heading' },
          h('div', { className: 'dt-detail-title-row' }, h('span', { className: 'dt-dot', 'data-status': status, style: { width: '8px', height: '8px', boxShadow: 'none' }, 'aria-hidden': 'true' }), h('span', { className: 'dt-detail-title', 'data-dsh-terms-detail-title': 'true' }, selected.term)),
          h('span', { className: 'dt-breadcrumb', 'data-dsh-terms-breadcrumb': 'true' }, breadcrumb),
        ),
        h(
          'div',
          { className: 'dt-detail-actions' },
          h(Tip, { label: t(focused ? 'focus.clear' : 'focus.set') }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-focus-toggle': 'true', 'aria-pressed': focused ? 'true' : 'false', 'aria-label': t(focused ? 'focus.clear' : 'focus.set'), onClick: () => onToggleFocus(selected.id) }, h(Icon, { name: 'target', size: 15 }))),
          h(Tip, { label: t(noteFocus ? 'note.focusOff' : 'note.focusOn') }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-note-focus': 'true', 'aria-pressed': noteFocus ? 'true' : 'false', 'aria-expanded': noteFocus ? 'true' : 'false', 'aria-label': t(noteFocus ? 'note.focusOff' : 'note.focusOn'), onClick: onToggleNoteFocus }, h(Icon, { name: noteFocus ? 'shrink' : 'expand', size: 14 }))),
          h(Tip, { label: t('card.collapse'), align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-detail-collapse': 'true', 'aria-label': t('card.collapse'), onClick: onCollapse }, h(Icon, { name: 'chevronRight', size: 15 }))),
        ),
      ),
      h(
        'div',
        { className: 'dt-statusbar' },
        h(
          'div',
          { className: 'dt-segment', role: 'group', 'aria-label': t('detail.statusAria') },
          STATUSES.map((key) =>
            h(
              'button',
              { key, type: 'button', className: 'dt-seg', 'data-status': key, 'data-dsh-terms-status': key, 'aria-pressed': status === key ? 'true' : 'false', disabled: busy, onClick: () => { if (status !== key) onSetStatus(key) } },
              h('span', { className: 'dt-seg-dot', 'aria-hidden': 'true' }),
              t(`status.${key}`),
            ),
          ),
        ),
        h(Tip, { label: t(focused ? 'focus.clear' : 'focus.set') }, h('button', { type: 'button', className: 'dt-focusbtn', 'aria-pressed': focused ? 'true' : 'false', 'data-dsh-terms-focus-pill': 'true', onClick: () => onToggleFocus(selected.id) }, h(Icon, { name: 'target', size: 12 }), focused ? t('focus.label') : t('focus.set'))),
      ),
      groups.length > 0
        ? h(
            'div',
            { className: 'dt-sources', 'data-dsh-terms-sources': 'true' },
            h('div', { className: 'dt-sources-head' }, h(Icon, { name: 'arrowUpRight', size: 11 }), t('node.sourceSessions')),
            groups.map((group) =>
              h(
                'div',
                { key: group.key, className: 'dt-source-group', 'data-source-group': group.sid || 'unknown' },
                h(
                  'div',
                  { className: 'dt-source-top' },
                  group.sid
                    ? h('button', { type: 'button', className: 'dt-source-pill', 'data-source-session': group.sid, 'aria-label': `${t('node.jumpTitle')} ${group.label}`, onClick: () => onJumpSource(group.sid) }, h(Icon, { name: 'arrowUpRight', size: 11 }), h('span', null, group.label))
                    : h('span', { className: 'dt-source-pill is-static' }, h(Icon, { name: 'arrowUpRight', size: 11 }), h('span', null, group.label)),
                ),
                group.quotes.map((quote, index) => h('div', { key: `${group.key}-q-${index}`, className: 'dt-source-quote', 'data-source-quote': 'true' }, h('b', null, t('node.sourceQuote')), quote)),
              ),
            ),
          )
        : null,
      h(
        'div',
        { className: 'dt-note-block' },
        h(
          'div',
          { className: 'dt-note-head' },
          h('label', { className: 'dt-note-label', htmlFor: 'dsh-terms-note-input' }, h(Icon, { name: 'note', size: 12, strokeWidth: 1.8 }), t('note.title')),
          h('span', { className: 'dt-note-spacer' }),
          dirty ? h('span', { className: 'dt-note-flag', 'data-dsh-terms-dirty': 'true' }, t('note.unsaved')) : null,
        ),
        h('textarea', {
          id: 'dsh-terms-note-input', ref: noteAreaRef, className: 'dt-textarea dt-note-input', 'data-dsh-terms-note': 'true',
          value: noteDraft == null ? '' : noteDraft, placeholder: t('note.placeholder'), spellCheck: false,
          'aria-label': `${t('note.title')} · ${selected.term}`, 'aria-describedby': 'dsh-terms-note-hint',
          onChange: (event) => onNoteChange(event.target.value),
        }),
      ),
      h(
        'div',
        { className: 'dt-detail-footer' },
        h(
          'div',
          { className: 'dt-detail-buttons' },
          h('button', { type: 'button', className: 'dt-btn is-accent is-primary-save', 'data-dsh-terms-save': 'true', disabled: saveDisabled, title: t('note.saveTip'), onClick: () => onSaveNote() }, h(Icon, { name: busy ? 'loader' : 'check', size: 13, strokeWidth: 2, className: busy ? 'dt-spin' : '' }), busy ? t('note.saving') : t('note.save')),
          h('button', { type: 'button', className: 'dt-btn is-soft', 'data-dsh-terms-known': 'true', disabled: saveDisabled, title: t('note.knownTip'), onClick: () => onSaveNote('known') }, h(Icon, { name: 'check', size: 13, strokeWidth: 2 }), status === 'known' ? t('note.knownDone') : t('note.known')),
          h(Tip, { label: t('node.addChild'), place: 'top' }, h('button', { type: 'button', className: 'dt-btn is-ghost is-sm', 'data-dsh-terms-add-child': 'true', disabled: busy, onClick: onStartAddChild }, h(Icon, { name: 'plus', size: 12, strokeWidth: 2 }), t('node.addChild'))),
          h('span', { style: { flex: '1 1 auto' } }),
          h(Tip, { label: t('node.delete'), align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn is-sm is-danger', 'data-dsh-terms-delete': 'true', 'aria-label': t('node.delete'), disabled: busy, onClick: onDelete }, h(Icon, { name: 'trash', size: 15 }))),
        ),
        h('div', { className: 'dt-shortcut-hint', id: 'dsh-terms-note-hint' }, t('note.shortcutHint')),
      ),
    ),
  )
}

module.exports = { TermDetailSection }
      },
      "components/TermGraph.cjs": function (module, exports, require) {
'use strict'

const { h, memo, useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } = require('../runtime.cjs')
const { CARD_W, CARD_H, ROOT_ID, buildLayout, edgePath, fitLabel } = require('../layout.cjs')
const { chainOf } = require('../domain/tree.cjs')
const { Icon } = require('./Icon.cjs')
const { Tip } = require('./Tip.cjs')

const STATUS_FILL = { draft: 'var(--dt-amber)', learning: 'var(--dt-accent)', known: 'var(--dt-green)' }
const TRACK_X = 16
const TRACK_W = CARD_W - 32

function trace(kind) {
  if (typeof window !== 'undefined' && Array.isArray(window.__DSH_TERMS_RENDER_LOG__)) window.__DSH_TERMS_RENDER_LOG__.push(kind)
}

/** 2px 子树三态分段掌握条：草稿 / 学习中 / 已掌握按比例排布。 */
function ProgressBar(props) {
  const { progress } = props
  if (!progress || !progress.total) return null
  const parts = [
    { key: 'known', count: progress.known, fill: STATUS_FILL.known },
    { key: 'learning', count: progress.learning, fill: STATUS_FILL.learning },
    { key: 'draft', count: progress.draft, fill: STATUS_FILL.draft },
  ].filter((part) => part.count > 0)
  const usable = TRACK_W - Math.max(0, parts.length - 1) * 2
  let x = TRACK_X
  const rects = parts.map((part, index) => {
    const width = Math.max(2, (usable * part.count) / progress.total)
    const rect = h('rect', { key: part.key, x, y: 43, width: Math.round(width * 100) / 100, height: 3, rx: 1.5, fill: part.fill })
    x += width + 2
    void index
    return rect
  })
  return h('g', { 'data-node-progress': `${progress.draft}/${progress.learning}/${progress.known}` }, h('rect', { x: TRACK_X, y: 43, width: TRACK_W, height: 3, rx: 1.5, fill: 'color-mix(in srgb, var(--dt-ink3) 17%, transparent)' }), rects)
}

/**
 * 单个节点卡（纯展示 + React.memo）。缩放/平移只改外层 SVG 尺寸，不让卡片重渲染；
 * 选中/焦点/链路变化只影响 props 改变的那些卡片。
 */
const GraphNode = memo(function GraphNode(props) {
  const { node, t, selected, focused, onChain, onSelect, onToggleFocus, onQuickAdd } = props
  trace(`node:${node.id}`)
  const virtual = node.virtual
  const term = node.term || {}
  const status = term.status === 'learning' || term.status === 'known' ? term.status : 'draft'
  const statusLabel = t(`status.${status}`)
  const statusColor = STATUS_FILL[status]
  const rawTitle = virtual ? t('graph.root') : String(term.term || '')
  const titleMax = CARD_W - 32 - (focused && !virtual ? 44 : 0)
  const title = fitLabel(rawTitle, titleMax, 13)
  const childCount = node.childIds ? node.childIds.length : 0
  const hasNote = !!(term.note && String(term.note).trim())
  const metaLeft = virtual
    ? t('graph.rootMeta', { n: node.progress ? node.progress.total : 0 })
    : [childCount > 0 ? t('node.children', { n: childCount }) : '', hasNote ? t('node.hasNote') : ''].filter(Boolean).join(' · ')
  const fill = virtual
    ? 'color-mix(in srgb, var(--dt-accent) 12%, var(--dt-elevated))'
    : selected
      ? 'color-mix(in srgb, var(--dt-accent) 10%, var(--dt-elevated))'
      : onChain
        ? 'color-mix(in srgb, var(--dt-accent) 6%, var(--dt-elevated))'
        : 'color-mix(in srgb, var(--dt-elevated) 64%, var(--dt-surface))'
  const stroke = virtual
    ? 'color-mix(in srgb, var(--dt-accent) 46%, var(--dt-line))'
    : selected
      ? 'color-mix(in srgb, var(--dt-accent) 78%, var(--dt-line))'
      : onChain || focused
        ? 'color-mix(in srgb, var(--dt-accent) 40%, var(--dt-line))'
        : `color-mix(in srgb, ${statusColor} 30%, var(--dt-line))`
  const activate = () => onSelect(virtual ? null : node.id)
  const aria = `${rawTitle}${virtual ? '' : `，${statusLabel}`}${childCount ? `，${t('node.children', { n: childCount })}` : ''}${focused ? `，${t('focus.label')}` : ''}`
  return h(
    'g',
    {
      className: 'dt-node', transform: `translate(${node.x} ${node.y})`, 'data-term-node': node.id,
      role: 'button', tabIndex: 0, 'aria-label': aria, 'aria-pressed': !virtual && selected ? 'true' : 'false',
      onClick: (event) => { event.stopPropagation(); activate() },
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); activate() }
        if (event.key === 'f' || event.key === 'F') { event.preventDefault(); event.stopPropagation(); onToggleFocus(node.id) }
      },
    },
    selected ? h('rect', { x: -4, y: -4, width: CARD_W + 8, height: CARD_H + 8, rx: 18, fill: 'none', stroke: 'color-mix(in srgb, var(--dt-accent) 26%, transparent)', strokeWidth: 5 }) : null,
    virtual
      ? h('rect', { x: 0, y: 0, width: CARD_W, height: CARD_H, rx: 15, fill, stroke, strokeWidth: 1.25, strokeDasharray: '5 4' })
      : h('rect', { x: 0, y: 0, width: CARD_W, height: CARD_H, rx: 14, fill, stroke, strokeWidth: selected ? 1.6 : 1.1 }),
    focused ? h('rect', { x: 3, y: 3, width: CARD_W - 6, height: CARD_H - 6, rx: 11.5, fill: 'none', stroke: 'color-mix(in srgb, var(--dt-accent) 34%, transparent)', strokeWidth: 1 }) : null,
    h('circle', { cx: 20, cy: 23, r: virtual ? 4.2 : 3.8, fill: virtual ? 'var(--dt-accent)' : statusColor, stroke: 'none' }),
    virtual ? h('circle', { cx: 20, cy: 23, r: 7, fill: 'none', stroke: 'color-mix(in srgb, var(--dt-accent) 30%, transparent)', strokeWidth: 1, strokeDasharray: '2 2' }) : null,
    h('text', { x: 32, y: 27, fontSize: 13, fontWeight: 660, fill: 'var(--dt-ink)', letterSpacing: '.01em' }, title),
    focused
      ? h(
          'g',
          null,
          h('rect', { x: CARD_W - 50, y: 12, width: 38, height: 17, rx: 8.5, fill: 'color-mix(in srgb, var(--dt-accent) 17%, transparent)', stroke: 'color-mix(in srgb, var(--dt-accent) 36%, transparent)', strokeWidth: 1 }),
          h('text', { x: CARD_W - 31, y: 24, fontSize: 9, fontWeight: 650, fill: 'var(--dt-accent)', textAnchor: 'middle', letterSpacing: '.04em' }, t('graph.focusBadge')),
        )
      : null,
    h(ProgressBar, { progress: node.progress }),
    metaLeft ? h('text', { x: 16, y: 66, fontSize: 10.2, fontWeight: 480, fill: 'var(--dt-ink3)' }, fitLabel(metaLeft, focused && !virtual ? 100 : 116, 10.2)) : null,
    virtual
      ? null
      : h('text', { x: CARD_W - 16, y: 66, fontSize: 10.2, fontWeight: 620, fill: statusColor, textAnchor: 'end' }, statusLabel),
    onQuickAdd
      ? h(
          'g',
          {
            className: 'dt-node-add', 'data-node-quick-add': node.id, role: 'button', 'aria-label': `${t('collect.title')} · ${rawTitle}`,
            transform: `translate(${CARD_W - 1} ${CARD_H / 2})`,
            onPointerDown: (event) => event.stopPropagation(),
            onClick: (event) => { event.stopPropagation(); onQuickAdd(node.id) },
          },
          h('circle', { cx: 0, cy: 0, r: 10.5, fill: 'var(--dt-accent)', stroke: 'var(--dt-canvas-ring, var(--dt-base))', strokeWidth: 2 }),
          h('path', { d: 'M -3.6 0 H 3.6 M 0 -3.6 V 3.6', stroke: 'var(--dt-oncolor)', strokeWidth: 1.6, strokeLinecap: 'round', fill: 'none' }),
        )
      : null,
  )
})

/** 场景层（React.memo）：仅布局 / 选中 / 焦点 / 文案变化才重算边和卡片。 */
const GraphScene = memo(function GraphScene(props) {
  const { layout, t, selectedId, focusId, activeChain, onSelect, onToggleFocus, onQuickAdd } = props
  trace('scene')
  return h(
    'svg',
    {
      className: 'dt-graph-svg', width: Math.round(layout.width), height: Math.round(layout.height), viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: 'group', 'aria-label': t('graph.label'), style: { display: 'block', userSelect: 'none' }, 'data-dsh-terms-graph': 'true',
    },
    h(
      'g',
      { fill: 'none', strokeLinecap: 'round' },
      layout.edges.map((edge) => {
        const active = activeChain.has(edge.from.id) && activeChain.has(edge.to.id)
        const childStatus = edge.to.term && edge.to.term.status
        const base = STATUS_FILL[childStatus] || 'var(--dt-ink3)'
        return h('path', {
          key: edge.key, d: edgePath(edge.from, edge.to), 'data-edge': edge.key,
          stroke: active ? 'color-mix(in srgb, var(--dt-accent) 82%, var(--dt-elevated))' : `color-mix(in srgb, ${base} 36%, var(--dt-line2))`,
          strokeWidth: active ? 2.1 : 1.45, opacity: active ? 1 : 0.8, 'data-active-edge': active ? 'true' : 'false',
        })
      }),
    ),
    layout.nodes.map((node) => {
      const virtual = node.virtual
      const selected = !virtual && node.id === selectedId
      const focused = !virtual && node.id === focusId
      return h(GraphNode, {
        key: node.id, node, t, selected, focused, onChain: activeChain.has(node.id),
        onSelect, onToggleFocus, onQuickAdd,
      })
    }),
  )
})

/**
 * 画布外壳：负责视口手势（滚轮上下 / Shift+滚轮左右 / Ctrl+滚轮锚点缩放 / 左键拖动 / 双击空白复位）。
 * 自身缩放重渲染不会把脏更新传播进场景与卡片；删除全部 ±/⤢ 按钮，仅保留角落状态胶囊（比例 + 适应 + 手势帮助）。
 */
function TermGraph(props) {
  const { doc, t, onSelect, onToggleFocus, onQuickAdd } = props
  const layout = useMemo(() => buildLayout(doc.terms || []), [doc.terms])
  const [zoom, setZoom] = useState(1)
  const [, setDragging] = useState(false)
  const scrollerRef = useRef(null)
  const dragRef = useRef(null)
  const zoomRef = useRef(1)
  const anchorRef = useRef(null)
  zoomRef.current = zoom

  const chain = useMemo(() => {
    const start = doc.selectedId || doc.focusId
    const out = start ? chainOf(doc.terms || [], start) : new Set()
    if (start) out.add(ROOT_ID)
    return out
  }, [doc.terms, doc.selectedId, doc.focusId])

  const fit = useCallback(() => {
    const el = scrollerRef.current
    if (!el || !layout.nodes.length) return
    anchorRef.current = null
    const usable = Math.max(160, (el.clientWidth || 640) - 28)
    const next = Math.min(1.08, Math.max(0.42, usable / layout.width))
    zoomRef.current = next
    setZoom(Number(next.toFixed(2)))
  }, [layout.width, layout.nodes.length])

  useEffect(() => { fit() }, [fit])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || typeof el.addEventListener !== 'function') return
    const onWheel = (event) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        const rect = el.getBoundingClientRect()
        const px = event.clientX - rect.left
        const py = event.clientY - rect.top
        const current = zoomRef.current
        anchorRef.current = { px, py, wx: (el.scrollLeft + px) / current, wy: (el.scrollTop + py) / current }
        const raw = event.deltaY !== 0 ? event.deltaY : event.deltaX
        const factor = raw < 0 ? 1.12 : 1 / 1.12
        const next = Math.min(2.6, Math.max(0.35, current * factor))
        zoomRef.current = next
        setZoom(Number(next.toFixed(3)))
        return
      }
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(1, el.clientHeight) : 1
      const dx = (event.deltaX || 0) * unit
      const dy = (event.deltaY || 0) * unit
      if (event.shiftKey) el.scrollLeft += dy !== 0 ? dy : dx
      else if (Math.abs(dx) > Math.abs(dy)) el.scrollLeft += dx
      else el.scrollTop += dy
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  useLayoutEffect(() => {
    const el = scrollerRef.current
    const anchor = anchorRef.current
    if (!el || !anchor) return
    el.scrollLeft = anchor.wx * zoom - anchor.px
    el.scrollTop = anchor.wy * zoom - anchor.py
  }, [zoom])

  const endDrag = useCallback(() => {
    dragRef.current = null
    setDragging(false)
  }, [])
  const onPointerDown = useCallback((event) => {
    if (event.button !== 0 || !event.currentTarget) return
    dragRef.current = {
      x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop,
      moved: false, id: event.pointerId, el: event.currentTarget,
    }
  }, [])
  const onPointerMove = useCallback((event) => {
    const drag = dragRef.current
    if (!drag) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true
      setDragging(true)
      try { if (drag.el.setPointerCapture && drag.id !== undefined) drag.el.setPointerCapture(drag.id) } catch { /* 可选指针捕获 */ }
    }
    if (drag.moved) {
      drag.el.scrollLeft = drag.left - dx
      drag.el.scrollTop = drag.top - dy
    }
  }, [])
  const consumeDrag = useCallback(() => {
    const drag = dragRef.current
    const moved = !!(drag && drag.moved)
    if (drag) dragRef.current = null
    setDragging(false)
    return moved
  }, [])
  const handleClick = useCallback((event) => {
    const moved = consumeDrag()
    if (moved) return
    if (event.target && event.target.closest && event.target.closest('[data-term-node]')) return
    onSelect(null)
  }, [consumeDrag, onSelect])
  const handleDoubleClick = useCallback((event) => {
    if (event.target && event.target.closest && event.target.closest('[data-term-node]')) return
    fit()
  }, [fit])

  const focusTerm = doc.focusId ? (doc.terms || []).find((term) => term.id === doc.focusId) : null
  const focusPath = useMemo(() => {
    if (!focusTerm) return ''
    const byId = new Map((doc.terms || []).map((term) => [term.id, term]))
    const names = []
    const seen = new Set()
    let current = focusTerm
    while (current && !seen.has(current.id)) {
      seen.add(current.id)
      names.unshift(current.term)
      current = current.parentId ? byId.get(current.parentId) : null
    }
    return names.join(' › ')
  }, [focusTerm, doc.terms])

  const scrollerProps = {
    ref: scrollerRef, className: 'dt-graph', style: { cursor: dragRef.current && dragRef.current.moved ? 'grabbing' : undefined },
    onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onPointerLeave: (event) => { if (dragRef.current) endDrag(event) },
    onClick: handleClick, onDoubleClick: handleDoubleClick, 'data-dsh-terms-scroller': 'true',
  }

  if (!layout.nodes.length) {
    return h(
      'div',
      { className: 'dt-graph-shell', 'data-dsh-terms-empty': 'true' },
      h(
        'div',
        { className: 'dt-empty' },
        h('div', { className: 'dt-empty-art' }, h(Icon, { name: 'tree', size: 38, strokeWidth: 1.4 })),
        h('div', { className: 'dt-empty-title' }, t('graph.empty.title')),
        h('div', { className: 'dt-empty-hint' }, t('graph.empty.hint')),
        h('button', { type: 'button', className: 'dt-btn is-accent', 'data-dsh-terms-empty-cta': 'true', onClick: (event) => { event.stopPropagation(); if (onQuickAdd) onQuickAdd(ROOT_ID) } }, h(Icon, { name: 'plus', size: 14, strokeWidth: 2 }), t('graph.empty.cta')),
      ),
    )
  }

  return h(
    'div',
    { className: 'dt-graph-shell' },
    h('div', Object.assign({}, scrollerProps, { 'data-zoom': String(zoom) }), h(GraphScene, { layout, t, selectedId: doc.selectedId, focusId: doc.focusId, activeChain: chain, onSelect, onToggleFocus, onQuickAdd })),
    focusTerm
      ? h('div', { className: 'dt-float-tag', 'data-dsh-terms-float-focus': 'true' }, h(Icon, { name: 'target', size: 12, strokeWidth: 1.8, style: { color: 'var(--dt-accent)', flex: '0 0 auto' } }), h('span', null, t('focus.label')), h('b', null, focusPath || focusTerm.term))
      : null,
    h(
      'div',
      { className: 'dt-zoom', 'data-dsh-terms-zoom': 'true', role: 'group', 'aria-label': t('graph.zoomIn') },
      h('span', { className: 'dt-zoom-pct', 'data-zoom-pct': 'true', 'aria-live': 'polite' }, `${Math.round(zoom * 100)}%`),
      h('button', { type: 'button', className: 'dt-zoom-btn', 'data-dsh-terms-fit': 'true', onClick: (event) => { event.stopPropagation(); fit() } }, t('graph.fit')),
      h(Tip, { label: t('graph.hint'), align: 'end' }, h('button', { type: 'button', className: 'dt-zoom-btn', 'aria-label': t('graph.helpAria'), onClick: (event) => event.stopPropagation() }, h(Icon, { name: 'help', size: 13 }))),
    ),
  )
}

module.exports = { TermGraph }
      },
      "components/TermIndex.cjs": function (module, exports, require) {
'use strict'

const { h, useMemo, useState } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')

/**
 * 右栏上舱：紧凑索引。搜索（术语/别名）、状态胶囊筛选、双列小卡。
 * 索引是画布的辅助入口，不是新的数据真源；点击卡片只改变选中态。
 */
function TermIndex(props) {
  const { t, terms, selectedId, onSelect, onCollect } = props
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const sorted = useMemo(() => {
    const list = Array.isArray(terms) ? terms : []
    const byId = new Map(list.map((term) => [term.id, term]))
    const children = new Map()
    const roots = []
    const order = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || ''))
    for (const term of list) {
      const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : null
      if (pid === null) roots.push(term)
      else {
        if (!children.has(pid)) children.set(pid, [])
        children.get(pid).push(term)
      }
    }
    roots.sort(order)
    for (const group of children.values()) group.sort(order)
    const rows = []
    const seen = new Set()
    const walk = (term, depth) => {
      if (seen.has(term.id)) return
      seen.add(term.id)
      const kids = (children.get(term.id) || []).filter((kid) => !seen.has(kid.id))
      rows.push({ term, depth, childCount: kids.length, hasNote: !!(term.note && String(term.note).trim()) })
      for (const kid of kids) walk(kid, depth + 1)
    }
    for (const root of roots) walk(root, 0)
    for (const term of list) if (!seen.has(term.id)) rows.push({ term, depth: 0, childCount: 0, hasNote: !!(term.note && String(term.note).trim()) })
    return rows
  }, [terms])
  const counts = useMemo(() => {
    const out = { all: sorted.length, draft: 0, learning: 0, known: 0 }
    for (const row of sorted) if (out[row.term.status] !== undefined) out[row.term.status] += 1
    return out
  }, [sorted])
  const needle = query.trim().toLowerCase()
  const visible = sorted.filter((row) => {
    if (filter !== 'all' && row.term.status !== filter) return false
    if (!needle) return true
    const term = row.term
    return String(term.term || '').toLowerCase().includes(needle) || (Array.isArray(term.aliases) && term.aliases.some((alias) => String(alias || '').toLowerCase().includes(needle)))
  })
  const filters = ['all', 'draft', 'learning', 'known']
  return h(
    'section',
    { className: 'dt-index', 'data-dsh-terms-index': 'true', 'aria-label': t('index.title') },
    h(
      'div',
      { className: 'dt-index-head' },
      h('h3', { className: 'dt-index-title' }, t('index.title')),
      h('span', { className: 'dt-index-count' }, `${counts.all}`),
      h('span', { style: { flex: '1 1 auto' } }),
      h('button', { type: 'button', className: 'dt-iconbtn is-sm is-active', 'data-dsh-terms-index-collect': 'true', onClick: onCollect, 'aria-label': t('collect.title') }, h(Icon, { name: 'plus', size: 14, strokeWidth: 2 })),
    ),
    h(
      'div',
      { className: 'dt-search' },
      h('span', { className: 'dt-search-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'search', size: 13 })),
      h('input', {
        type: 'search', className: 'dt-search-input', value: query, 'data-dsh-terms-search': 'true',
        placeholder: t('index.search'), 'aria-label': t('index.search'), spellCheck: false,
        onChange: (event) => setQuery(event.target.value),
        onKeyDown: (event) => { if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery('') } },
      }),
      query ? h('button', { type: 'button', className: 'dt-search-clear', onClick: () => setQuery(''), 'aria-label': t('index.clearSearch') }, h(Icon, { name: 'x', size: 11, strokeWidth: 2 })) : null,
    ),
    h(
      'div',
      { className: 'dt-filters', role: 'group', 'aria-label': t('index.filterAria') },
      filters.map((key) =>
        h(
          'button',
          { key, type: 'button', className: 'dt-filter', 'aria-pressed': filter === key ? 'true' : 'false', 'data-index-filter': key, onClick: () => setFilter(key) },
          key === 'all' ? null : h('span', { className: 'dt-dot', 'data-status': key, style: { width: '6px', height: '6px', boxShadow: 'none' }, 'aria-hidden': 'true' }),
          key === 'all' ? t('index.all') : t(`status.${key}`),
          h('b', null, String(counts[key])),
        ),
      ),
    ),
    h(
      'div',
      { className: 'dt-index-list', 'data-dsh-terms-index-list': 'true' },
      visible.length === 0
        ? h('div', { className: 'dt-index-empty' }, sorted.length === 0 ? t('index.empty') : t('index.noMatch'))
        : visible.map(({ term, childCount, hasNote }) =>
            h(
              'button',
              {
                key: term.id, type: 'button', className: 'dt-card', 'data-term-card': term.id,
                'aria-pressed': selectedId === term.id ? 'true' : 'false',
                onClick: () => onSelect(term.id),
              },
              h(
                'span',
                { className: 'dt-card-row' },
                h('span', { className: 'dt-dot', 'data-status': term.status, style: { width: '6px', height: '6px', boxShadow: 'none' }, 'aria-hidden': 'true' }),
                h('span', { className: 'dt-card-title' }, term.term),
              ),
              h(
                'span',
                { className: 'dt-card-meta' },
                h('span', null, t(`status.${term.status}`)),
                childCount > 0 ? h('span', null, `· ${t('index.children', { n: childCount })}`) : null,
                hasNote ? h('b', { className: 'dt-card-note', 'aria-label': t('node.hasNote') }, h(Icon, { name: 'note', size: 10, strokeWidth: 1.8 })) : null,
              ),
            ),
          ),
    ),
  )
}

module.exports = { TermIndex }
      },
      "components/TermsPanel.cjs": function (module, exports, require) {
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
      },
      "components/Tip.cjs": function (module, exports, require) {
'use strict'

const { h, useState } = require('../runtime.cjs')

/**
 * 自绘 tooltip（role=tooltip，hover/focus 显示，Esc 关闭）。
 * 通过 design.cjs 的 .dt-tip 统一成宿主深色气泡，替代浏览器原生 title 白框与自造带框按钮。
 */
function Tip(props) {
  const [open, setOpen] = useState(false)
  const place = props.place === 'bottom' ? ' is-below' : ''
  const align = props.align === 'end' ? ' is-end' : ''
  return h(
    'span',
    {
      style: { position: 'relative', display: 'inline-flex', alignItems: 'center' },
      onMouseEnter: () => setOpen(true),
      onMouseLeave: () => setOpen(false),
      onFocus: () => setOpen(true),
      onBlur: () => setOpen(false),
      onKeyDown: (event) => {
        if (event.key === 'Escape') setOpen(false)
      },
    },
    props.children,
    open && props.label
      ? h('span', { role: 'tooltip', className: `dt-tip${place}${align}` }, props.label)
      : null,
  )
}

module.exports = { Tip }
      },
      "components/ToastFeedback.cjs": function (module, exports, require) {
'use strict'

const { h } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')

/** 纯展示：面板顶部居中的保存/操作提示。停留时长、淡出计时与位置由容器负责。 */
function ToastFeedback(props) {
  const toast = props && props.toast
  if (!toast) return null
  const style = {
    left: toast.rect ? `${toast.rect.left + toast.rect.width / 2}px` : '50%',
    top: toast.rect ? `${toast.rect.top + 12}px` : '16px',
    maxWidth: toast.rect ? `${Math.max(180, toast.rect.width - 24)}px` : 'calc(100vw - 32px)',
    transform: toast.leaving ? 'translate(-50%, -8px) scale(.97)' : 'translate(-50%, 0) scale(1)',
  }
  const error = toast.kind === 'error'
  return h(
    'div',
    {
      role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id,
      className: `dt-toast${error ? ' is-error' : ''}${toast.leaving ? ' is-leaving' : ''}`,
      style,
    },
    h('span', { className: 'dt-toast-icon', 'aria-hidden': 'true' }, h(Icon, { name: error ? 'alert' : 'check', size: 12, strokeWidth: 2 })),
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
      "design.cjs": function (module, exports, require) {
'use strict'

/**
 * WS4「画布优先的现代工作台」视觉系统。
 * 只消费宿主真实主题 alias（测试会静态守卫），状态色克制使用：6px 点 / 柔胶囊 / 2px 分段条。
 * 所有类名以 dt- 开头，限定在 data-dsh-terms-panel 内，不污染宿主其它界面。
 */
const DESIGN_CSS = `
.dt-shell,.dt-shell *,.dt-shell *::before,.dt-shell *::after{box-sizing:border-box}
.dt-shell{
  --dt-ink:var(--dsw-alias-label-primary,#e8eaed);
  --dt-ink2:var(--dsw-alias-label-secondary,#a9b0bd);
  --dt-ink3:var(--dsw-alias-label-tertiary,#7d8595);
  --dt-line:var(--dsw-alias-border-l2,rgba(127,127,127,.24));
  --dt-line2:var(--dsw-alias-border-l3,rgba(127,127,127,.4));
  --dt-base:var(--dsw-alias-bg-layer-2,#151922);
  --dt-surface:var(--dsw-alias-settings-card-fill,#1b202b);
  --dt-elevated:var(--dsw-alias-button-elevated-fill,#242a36);
  --dt-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));
  --dt-accent:var(--dsw-alias-state-business-primary,#5b9cff);
  --dt-amber:var(--dsw-alias-state-warn-primary,#e0a43c);
  --dt-green:var(--dsw-alias-state-success-primary,#34b88a);
  --dt-danger:var(--dsw-alias-state-error-primary,#e46a6a);
  --dt-oncolor:var(--dsw-alias-label-on-color,#ffffff);
  --dt-tip-bg:var(--dsw-alias-tooltip-bg,#12151b);
  --dt-tip-ink:var(--dsw-alias-tooltip-label,#e8eaed);
  --dt-ease:cubic-bezier(.22,.8,.28,1);
  position:relative;display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;min-width:0;overflow:hidden;isolation:isolate;container-type:inline-size;
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;font-size:13px;line-height:1.5;color:var(--dt-ink);text-align:left;
  background:radial-gradient(900px 420px at 12% -12%,color-mix(in srgb,var(--dt-accent) 11%,transparent),transparent 70%),radial-gradient(700px 360px at 100% 108%,color-mix(in srgb,var(--dt-green) 7%,transparent),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--dt-base) 88%,var(--dt-elevated) 12%),var(--dt-base));
}
.dt-shell button,.dt-shell input,.dt-shell textarea,.dt-shell select{font:inherit;color:inherit}
.dt-shell button{cursor:pointer}
.dt-shell button:disabled{cursor:not-allowed;opacity:.5}
.dt-shell :focus-visible{outline:2px solid color-mix(in srgb,var(--dt-accent) 72%,transparent);outline-offset:2px}
.dt-shell ::selection{background:color-mix(in srgb,var(--dt-accent) 32%,transparent)}

/* 顶部总览条 */
.dt-top{flex:0 0 auto;display:flex;align-items:center;gap:10px;min-height:48px;padding:7px 12px 7px 14px;border-bottom:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 72%,transparent);backdrop-filter:blur(16px) saturate(1.25);z-index:20;position:relative}
.dt-brand{display:flex;align-items:center;gap:9px;min-width:0;flex:0 0 auto}
.dt-brand-mark{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;color:var(--dt-accent);background:linear-gradient(145deg,color-mix(in srgb,var(--dt-accent) 20%,var(--dt-elevated)),color-mix(in srgb,var(--dt-elevated) 82%,transparent));border:1px solid color-mix(in srgb,var(--dt-accent) 26%,var(--dt-line));box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.dt-brand-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.dt-brand-title{font-size:14px;font-weight:680;letter-spacing:.02em;white-space:nowrap}
.dt-brand-sub{font-size:10px;color:var(--dt-ink3);letter-spacing:.06em;white-space:nowrap;margin-top:2px}
.dt-top-spacer{flex:1 1 auto;min-width:2px}
.dt-stats{display:flex;align-items:center;gap:10px;flex:0 1 auto;min-width:0}
.dt-stat{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--dt-ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
.dt-stat b{font-weight:650;color:var(--dt-ink)}
.dt-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--dt-amber);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-amber) 13%,transparent)}
.dt-dot[data-status="learning"]{background:var(--dt-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent)}
.dt-dot[data-status="known"]{background:var(--dt-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-green) 13%,transparent)}
.dt-mastery{display:flex;align-items:center;gap:7px;flex:0 0 auto;padding-left:10px;border-left:1px solid var(--dt-line);height:24px}
.dt-mastery-label{font-size:10.5px;color:var(--dt-ink3);white-space:nowrap}
.dt-mastery-track{width:64px;height:4px;border-radius:99px;background:color-mix(in srgb,var(--dt-ink3) 18%,transparent);overflow:hidden;display:flex}
.dt-mastery-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--dt-green) 72%,transparent),var(--dt-green));transition:width .35s var(--dt-ease)}
.dt-mastery-pct{font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;color:var(--dt-ink2);min-width:30px;text-align:right}
.dt-top-actions{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.dt-top-divider{width:1px;height:18px;background:var(--dt-line);margin:0 3px}
.dt-iconbtn{width:28px;height:28px;flex:0 0 auto;display:inline-grid;place-items:center;padding:0;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dt-ink2);transition:background .16s var(--dt-ease),color .16s var(--dt-ease),border-color .16s var(--dt-ease),transform .16s var(--dt-ease)}
.dt-iconbtn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-iconbtn:active{transform:scale(.94)}
.dt-iconbtn[aria-pressed="true"],.dt-iconbtn.is-active{background:color-mix(in srgb,var(--dt-accent) 13%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 26%,transparent);color:var(--dt-accent)}
.dt-iconbtn.is-danger:hover{background:color-mix(in srgb,var(--dt-danger) 12%,transparent);color:var(--dt-danger);border-color:color-mix(in srgb,var(--dt-danger) 24%,transparent)}
.dt-iconbtn.is-sm{width:24px;height:24px;border-radius:7px}
.dt-spin{animation:dtSpin 1s linear infinite}
@keyframes dtSpin{to{transform:rotate(360deg)}}
.dt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:31px;padding:0 13px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dt-ink2);font-size:12px!important;font-weight:560!important;letter-spacing:.02em;white-space:nowrap;transition:background .16s var(--dt-ease),border-color .16s var(--dt-ease),color .16s var(--dt-ease),box-shadow .16s var(--dt-ease),transform .16s var(--dt-ease)}
.dt-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-btn:active{transform:translateY(1px)}
.dt-btn.is-ghost{border-color:var(--dt-line);background:color-mix(in srgb,var(--dt-surface) 55%,transparent)}
.dt-btn.is-ghost:hover{border-color:var(--dt-line2);background:var(--dt-elevated)}
.dt-btn.is-accent{color:var(--dt-ink);border-color:color-mix(in srgb,var(--dt-accent) 42%,var(--dt-line));background:linear-gradient(180deg,color-mix(in srgb,var(--dt-accent) 24%,var(--dt-elevated)),color-mix(in srgb,var(--dt-accent) 13%,var(--dt-elevated)));box-shadow:0 4px 14px -6px color-mix(in srgb,var(--dt-accent) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.10)}
.dt-btn.is-accent:hover{border-color:color-mix(in srgb,var(--dt-accent) 62%,var(--dt-line));background:linear-gradient(180deg,color-mix(in srgb,var(--dt-accent) 32%,var(--dt-elevated)),color-mix(in srgb,var(--dt-accent) 19%,var(--dt-elevated)))}
.dt-btn.is-soft{border-color:color-mix(in srgb,var(--dt-green) 32%,var(--dt-line));color:var(--dt-ink);background:color-mix(in srgb,var(--dt-green) 10%,transparent)}
.dt-btn.is-soft:hover{background:color-mix(in srgb,var(--dt-green) 17%,transparent);border-color:color-mix(in srgb,var(--dt-green) 48%,var(--dt-line))}
.dt-btn.is-danger{color:var(--dt-danger);border-color:color-mix(in srgb,var(--dt-danger) 30%,transparent);background:color-mix(in srgb,var(--dt-danger) 8%,transparent)}
.dt-btn.is-sm{height:27px;padding:0 10px;font-size:11.5px!important;border-radius:8px}
.dt-kbd{display:inline-flex;align-items:center;gap:3px;font-size:10px;color:var(--dt-ink3);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0}

/* 主区与侧栏 */
.dt-main{flex:1 1 auto;min-height:0;min-width:0;display:flex;position:relative;overflow:hidden}
.dt-canvas{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-resizer{flex:0 0 5px;width:5px;cursor:col-resize;position:relative;z-index:18;touch-action:none;background:transparent}
.dt-resizer::after{content:"";position:absolute;top:10px;bottom:10px;left:2px;width:1px;border-radius:1px;background:var(--dt-line);transition:background .16s,box-shadow .16s}
.dt-resizer:hover::after,.dt-resizer.is-dragging::after{background:var(--dt-accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dt-accent) 30%,transparent)}
.dt-side{display:flex;flex-direction:column;min-height:0;min-width:0;flex:0 0 auto;overflow:hidden;background:color-mix(in srgb,var(--dt-surface) 74%,var(--dt-base));backdrop-filter:blur(18px) saturate(1.18);border-left:1px solid var(--dt-line);z-index:16;animation:dtAsideIn .24s var(--dt-ease)}
@keyframes dtAsideIn{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}
.dt-shell[data-mode="narrow"] .dt-side{position:absolute;top:10px;right:10px;bottom:10px;z-index:40;width:min(356px,calc(100% - 20px))!important;border:1px solid var(--dt-line2);border-radius:16px;overflow:hidden;animation:dtDrawerIn .24s var(--dt-ease);background:color-mix(in srgb,var(--dt-surface) 90%,var(--dt-base));box-shadow:-18px 24px 54px -12px rgba(0,0,0,.55),0 5px 18px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.05)}
@keyframes dtDrawerIn{from{opacity:0;transform:translateX(18px) scale(.985)}to{opacity:1;transform:none}}
.dt-side-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 32%,transparent) transparent}
.dt-side-scroll::-webkit-scrollbar{width:8px}
.dt-side-scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:8px;border:2px solid transparent;background-clip:padding-box}

/* 画布 */
.dt-graph-shell{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-graph{position:relative;flex:1 1 auto;min-width:0;min-height:0;overflow:auto;cursor:grab;touch-action:none;overscroll-behavior:contain;user-select:none;-webkit-user-select:none;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 30%,transparent) transparent;background-image:radial-gradient(circle at 1px 1px,color-mix(in srgb,var(--dt-ink3) 24%,transparent) 1px,transparent 1.25px);background-size:22px 22px;background-position:2px 2px}
.dt-graph.is-dragging{cursor:grabbing}
.dt-graph::-webkit-scrollbar{width:9px;height:9px}
.dt-graph::-webkit-scrollbar-corner{background:transparent}
.dt-graph::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 28%,transparent);border-radius:9px;border:2px solid transparent;background-clip:padding-box}
.dt-graph::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--dt-ink3) 46%,transparent);background-clip:padding-box}
.dt-graph-svg{display:block;overflow:visible}
.dt-graph-svg text{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;pointer-events:none}
.dt-node{cursor:pointer}
.dt-node .dt-node-add{opacity:0;transition:opacity .15s var(--dt-ease);pointer-events:none}
.dt-node:hover .dt-node-add,.dt-node:focus-visible .dt-node-add{opacity:1;pointer-events:auto}
.dt-node-add:hover circle{fill:var(--dt-accent)!important}
.dt-zoom{position:absolute;right:14px;bottom:14px;z-index:9;display:flex;align-items:center;gap:1px;padding:3px;border-radius:999px;background:color-mix(in srgb,var(--dt-elevated) 78%,transparent);backdrop-filter:blur(14px) saturate(1.2);border:1px solid var(--dt-line);box-shadow:0 8px 24px -8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.05)}
.dt-zoom-pct{padding:0 8px 0 10px;font-size:11px;font-weight:620;color:var(--dt-ink2);font-variant-numeric:tabular-nums;min-width:42px;text-align:center;letter-spacing:.02em}
.dt-zoom-btn{height:24px;min-width:24px;padding:0 8px;border:0;border-radius:999px;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:560;display:inline-flex;align-items:center;justify-content:center;gap:4px;transition:background .15s,color .15s}
.dt-zoom-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-float-tag{position:absolute;left:14px;top:12px;z-index:8;display:inline-flex;align-items:center;gap:6px;max-width:calc(100% - 140px);padding:4px 10px 4px 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 24%,var(--dt-line));background:color-mix(in srgb,var(--dt-elevated) 72%,transparent);backdrop-filter:blur(12px);font-size:11px;color:var(--dt-ink2);box-shadow:0 4px 14px -8px rgba(0,0,0,.4)}
.dt-float-tag b{color:var(--dt-ink);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px}
.dt-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:28px;text-align:center;animation:dtRise .32s var(--dt-ease)}
.dt-empty-art{width:92px;height:92px;border-radius:28px;display:grid;place-items:center;color:var(--dt-accent);background:radial-gradient(circle at 30% 25%,color-mix(in srgb,var(--dt-accent) 24%,transparent),transparent 64%),linear-gradient(160deg,color-mix(in srgb,var(--dt-surface) 90%,var(--dt-elevated)),var(--dt-base));border:1px solid color-mix(in srgb,var(--dt-accent) 24%,var(--dt-line));box-shadow:0 24px 50px -24px color-mix(in srgb,var(--dt-accent) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.07);margin-bottom:4px}
.dt-empty-title{font-size:16px;font-weight:660;letter-spacing:.01em}
.dt-empty-hint{font-size:12px;color:var(--dt-ink2);max-width:300px;line-height:1.75;margin:0 0 4px}
@keyframes dtRise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}

/* 右栏：索引 */
.dt-index{display:flex;flex-direction:column;flex:0 0 auto;border-bottom:1px solid var(--dt-line);min-height:0;position:relative}
.dt-index-head{display:flex;align-items:center;gap:7px;padding:11px 12px 7px 14px}
.dt-index-title{font-size:11px;font-weight:670;letter-spacing:.085em;color:var(--dt-ink3);text-transform:uppercase;margin:0}
.dt-index-count{font-size:10.5px;color:var(--dt-ink3);font-variant-numeric:tabular-nums;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--dt-ink3) 11%,transparent)}
.dt-search{position:relative;padding:0 12px 8px 14px}
.dt-search-icon{position:absolute;left:23px;top:9px;color:var(--dt-ink3);pointer-events:none}
.dt-search-input{width:100%;height:32px;padding:0 28px 0 31px;border-radius:9px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 55%,transparent);color:var(--dt-ink);font-size:12px!important;outline:none;transition:border-color .16s,box-shadow .16s,background .16s}
.dt-search-input::placeholder{color:var(--dt-ink3)}
.dt-search-input:focus{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent);background:color-mix(in srgb,var(--dt-base) 82%,transparent);outline:none}
.dt-search-clear{position:absolute;right:17px;top:6px;width:20px;height:20px;border:0;background:transparent;color:var(--dt-ink3);display:grid;place-items:center;border-radius:6px;padding:0}
.dt-search-clear:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-filters{display:flex;gap:5px;flex-wrap:wrap;padding:0 12px 9px 14px}
.dt-filter{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:540;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}
.dt-filter:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-filter[aria-pressed="true"]{background:color-mix(in srgb,var(--dt-accent) 12%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 26%,transparent);color:var(--dt-ink)}
.dt-filter b{font-weight:650;color:var(--dt-ink2);font-variant-numeric:tabular-nums;font-size:10.5px}
.dt-index-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:2px 12px 12px;overflow-y:auto;max-height:204px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 28%,transparent) transparent;align-content:start}
.dt-index-list::-webkit-scrollbar{width:7px}
.dt-index-list::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:7px}
.dt-index-empty{padding:14px 8px 16px;text-align:center;color:var(--dt-ink3);font-size:11.5px;grid-column:1/-1;line-height:1.7}
.dt-card{display:flex;flex-direction:column;gap:3px;min-width:0;text-align:left;padding:7px 9px 8px;border-radius:10px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 38%,transparent);color:var(--dt-ink);transition:border-color .15s var(--dt-ease),background .15s var(--dt-ease),transform .15s var(--dt-ease),box-shadow .15s var(--dt-ease)}
.dt-card:hover{border-color:var(--dt-line2);background:var(--dt-elevated);transform:translateY(-1px)}
.dt-card[aria-pressed="true"]{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 11%,var(--dt-elevated));box-shadow:0 6px 18px -10px color-mix(in srgb,var(--dt-accent) 58%,transparent)}
.dt-card-row{display:flex;align-items:center;gap:6px;min-width:0}
.dt-card-title{font-size:12px;font-weight:610;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0;letter-spacing:.005em}
.dt-card-meta{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--dt-ink3);white-space:nowrap;overflow:hidden;line-height:1.3}
.dt-card-meta b{font-weight:650;color:var(--dt-ink2);margin-left:auto}
.dt-card-note{color:var(--dt-ink3);display:inline-flex;align-items:center;gap:2px}

/* 右栏：详情 */
.dt-detail{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;overflow:hidden;animation:dtFade .2s var(--dt-ease)}
@keyframes dtFade{from{opacity:0}to{opacity:1}}
.dt-detail-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 24px;text-align:center;color:var(--dt-ink3);font-size:12px;line-height:1.7;flex:1 1 auto;min-height:120px}
.dt-detail-empty-art{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;color:var(--dt-ink3);background:color-mix(in srgb,var(--dt-ink3) 10%,transparent);border:1px solid var(--dt-line);margin-bottom:2px}
.dt-detail-collapsed{display:flex;align-items:center;gap:8px;padding:10px 12px 10px 14px;border-bottom:1px solid var(--dt-line);flex:0 0 auto;min-width:0}
.dt-detail-collapsed-title{font-size:12.5px;font-weight:620;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}
.dt-detail-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 14px 14px;display:flex;flex-direction:column;gap:11px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 28%,transparent) transparent}
.dt-detail-scroll::-webkit-scrollbar{width:7px}
.dt-detail-scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:7px}
.dt-detail-head{display:flex;align-items:flex-start;gap:8px;min-width:0}
.dt-detail-heading{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
.dt-detail-title-row{display:flex;align-items:center;gap:7px;min-width:0}
.dt-detail-title{font-size:15px;font-weight:680;letter-spacing:.01em;line-height:1.3;overflow-wrap:anywhere;color:var(--dt-ink);min-width:0}
.dt-detail-actions{display:flex;align-items:center;gap:1px;flex:0 0 auto;margin:-2px -3px 0 0}
.dt-breadcrumb{font-size:10.5px;color:var(--dt-ink3);line-height:1.45;overflow-wrap:anywhere;padding-left:14px;position:relative}
.dt-breadcrumb::before{content:"";position:absolute;left:1px;top:5px;width:7px;height:7px;border-left:1px solid var(--dt-line2);border-bottom:1px solid var(--dt-line2);border-bottom-left-radius:3px;opacity:.75}
.dt-statusbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dt-segment{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--dt-base) 62%,transparent);border:1px solid var(--dt-line)}
.dt-seg{height:25px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dt-ink2);font-size:11.5px!important;font-weight:560;display:inline-flex;align-items:center;gap:5px;transition:background .16s var(--dt-ease),color .16s var(--dt-ease),border-color .16s var(--dt-ease),box-shadow .16s var(--dt-ease)}
.dt-seg:hover{color:var(--dt-ink);background:var(--dt-hover)}
.dt-seg[aria-pressed="true"]{color:var(--dt-ink);background:color-mix(in srgb,var(--dt-amber) 13%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-amber) 36%,var(--dt-line));box-shadow:0 2px 8px -4px rgba(0,0,0,.35)}
.dt-seg[aria-pressed="true"][data-status="learning"]{background:color-mix(in srgb,var(--dt-accent) 15%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-accent) 38%,var(--dt-line))}
.dt-seg[aria-pressed="true"][data-status="known"]{background:color-mix(in srgb,var(--dt-green) 14%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-green) 38%,var(--dt-line))}
.dt-seg-dot{width:5px;height:5px;border-radius:50%;background:var(--dt-amber)}
.dt-seg[data-status="learning"] .dt-seg-dot{background:var(--dt-accent)}
.dt-seg[data-status="known"] .dt-seg-dot{background:var(--dt-green)}
.dt-focusbtn{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 9px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--dt-ink3);font-size:11px!important;font-weight:550;white-space:nowrap;transition:background .15s,color .15s,border-color .15s}
.dt-focusbtn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-focusbtn[aria-pressed="true"]{color:var(--dt-accent);background:color-mix(in srgb,var(--dt-accent) 11%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 24%,transparent)}
.dt-sources{display:flex;flex-direction:column;gap:7px}
.dt-sources-head{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:620;letter-spacing:.07em;color:var(--dt-ink3);text-transform:uppercase}
.dt-source-group{display:flex;flex-direction:column;gap:5px;padding:8px 9px 8px 10px;border-radius:10px;background:color-mix(in srgb,var(--dt-base) 40%,transparent);border:1px solid var(--dt-line);border-left:2px solid color-mix(in srgb,var(--dt-accent) 56%,transparent)}
.dt-source-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.dt-source-pill{display:inline-flex;align-items:center;gap:5px;max-width:100%;height:23px;padding:0 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 22%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 9%,transparent);color:var(--dt-ink);font-size:10.5px!important;font-weight:560;white-space:nowrap;overflow:hidden}
.dt-source-pill span{overflow:hidden;text-overflow:ellipsis;max-width:170px}
.dt-source-pill.is-static{cursor:default;opacity:.86}
.dt-source-pill:hover{border-color:color-mix(in srgb,var(--dt-accent) 46%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 14%,transparent)}
.dt-source-quote{font-size:11.5px;color:var(--dt-ink2);line-height:1.65;overflow-wrap:anywhere;white-space:pre-wrap}
.dt-source-quote b{font-weight:600;color:var(--dt-ink3);font-size:10.5px;margin-right:4px}
.dt-note-block{display:flex;flex-direction:column;gap:5px;min-height:0;flex:1 1 auto}
.dt-note-head{display:flex;align-items:center;gap:6px;min-width:0}
.dt-note-label{font-size:11px;font-weight:650;letter-spacing:.06em;color:var(--dt-ink2);display:inline-flex;align-items:center;gap:5px}
.dt-note-label svg{color:var(--dt-ink3)}
.dt-note-spacer{flex:1 1 auto}
.dt-note-flag{font-size:10.5px;color:var(--dt-amber);display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.dt-note-flag::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dt-amber)}
.dt-textarea{display:block;width:100%;resize:vertical;border-radius:12px;border:1px solid var(--dt-line);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-base) 72%,var(--dt-surface)),color-mix(in srgb,var(--dt-base) 82%,transparent));color:var(--dt-ink);font-size:13px!important;line-height:1.78!important;padding:11px 12px;letter-spacing:.012em;outline:none;transition:border-color .18s var(--dt-ease),box-shadow .18s var(--dt-ease),background .18s var(--dt-ease);box-shadow:inset 0 1px 2px rgba(0,0,0,.12);scrollbar-width:thin}
.dt-textarea::placeholder{color:var(--dt-ink3);opacity:.86}
.dt-textarea:hover{border-color:var(--dt-line2)}
.dt-textarea:focus{border-color:color-mix(in srgb,var(--dt-accent) 55%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent),inset 0 1px 2px rgba(0,0,0,.08);background:color-mix(in srgb,var(--dt-base) 86%,var(--dt-surface))}
.dt-note-input{min-height:158px;max-height:420px;overflow-y:auto}
.dt-detail.is-focus{flex:1 1 auto;height:100%;background:radial-gradient(800px 360px at 16% -10%,color-mix(in srgb,var(--dt-accent) 9%,transparent),transparent 70%);animation:dtFade .2s var(--dt-ease)}
.dt-detail.is-focus .dt-detail-scroll{padding:20px clamp(16px,5vw,40px) 22px;gap:13px;max-width:980px;width:100%;align-self:center}
.dt-detail.is-focus .dt-detail-title{font-size:19px}
.dt-detail.is-focus .dt-textarea.dt-note-input{min-height:240px;flex:1 1 auto;font-size:14px!important;line-height:1.9!important;padding:15px 16px;resize:none}
.dt-focus-banner{display:flex;align-items:center;gap:8px;padding:7px 14px;border-bottom:1px solid var(--dt-line);font-size:11px;color:var(--dt-ink2);background:color-mix(in srgb,var(--dt-accent) 6%,transparent);flex:0 0 auto}
.dt-focus-banner b{color:var(--dt-ink);font-weight:620}
.dt-detail-footer{display:flex;flex-direction:column;gap:6px;margin-top:1px}
.dt-detail-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dt-detail-buttons .dt-btn.is-primary-save{min-width:68px}
.dt-shortcut-hint{font-size:10px;color:var(--dt-ink3);line-height:1.5;letter-spacing:.01em}
.dt-dirty-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--dt-amber);margin-right:5px;vertical-align:1px}

/* 收词浮层 */
.dt-pop-layer{position:absolute;inset:0;z-index:50;display:flex;align-items:flex-start;justify-content:center;padding:54px 12px 16px;background:radial-gradient(ellipse at 50% 20%,rgba(0,0,0,.14),rgba(0,0,0,.34));backdrop-filter:blur(3px);animation:dtFade .15s ease-out;overflow-y:auto}
.dt-pop{width:min(430px,100%);display:flex;flex-direction:column;gap:10px;padding:14px 15px 13px;border-radius:16px;border:1px solid var(--dt-line2);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-elevated) 62%,var(--dt-surface)),color-mix(in srgb,var(--dt-surface) 92%,var(--dt-base)));box-shadow:0 28px 70px -16px rgba(0,0,0,.62),0 8px 22px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.07);animation:dtPopIn .2s var(--dt-ease);position:relative}
@keyframes dtPopIn{from{opacity:0;transform:translateY(-8px) scale(.975)}to{opacity:1;transform:none}}
.dt-pop-head{display:flex;align-items:flex-start;gap:9px}
.dt-pop-icon{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;color:var(--dt-accent);background:color-mix(in srgb,var(--dt-accent) 13%,transparent);border:1px solid color-mix(in srgb,var(--dt-accent) 24%,transparent);flex:0 0 auto}
.dt-pop-titles{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.dt-pop-title{font-size:14px;font-weight:670;letter-spacing:.01em;line-height:1.35}
.dt-pop-sub{font-size:11px;color:var(--dt-ink3);line-height:1.5}
.dt-pop-close{flex:0 0 auto;margin:-2px -3px 0 0}
.dt-pop-pending{display:flex;align-items:flex-start;gap:7px;padding:8px 9px;border-radius:10px;background:color-mix(in srgb,var(--dt-accent) 9%,transparent);border:1px solid color-mix(in srgb,var(--dt-accent) 22%,var(--dt-line));font-size:11.5px;color:var(--dt-ink2);line-height:1.55}
.dt-pop-pending svg{flex:0 0 auto;color:var(--dt-accent);margin-top:1px}
.dt-pop-pending-text{flex:1 1 auto;min-width:0}
.dt-pop-pending-text b{display:block;color:var(--dt-ink);font-weight:600;font-size:11.5px}
.dt-pop-inline-btn{border:0;background:transparent;color:var(--dt-ink2);font-size:10.5px!important;padding:4px 5px;border-radius:6px;white-space:nowrap;text-decoration:underline;text-decoration-color:var(--dt-line2);text-underline-offset:3px}
.dt-pop-inline-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-staged{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dt-staged-label{font-size:10.5px;color:var(--dt-ink3);white-space:nowrap}
.dt-chip{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 4px 0 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-green) 28%,var(--dt-line));background:color-mix(in srgb,var(--dt-green) 10%,transparent);color:var(--dt-ink);font-size:11.5px;font-weight:560;max-width:100%}
.dt-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px}
.dt-chip button{width:18px;height:18px;border:0;padding:0;border-radius:50%;background:transparent;color:var(--dt-ink3);display:grid;place-items:center}
.dt-chip button:hover{background:color-mix(in srgb,var(--dt-ink3) 18%,transparent);color:var(--dt-ink)}
.dt-pop-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.dt-pop-label{font-size:11px;font-weight:600;color:var(--dt-ink2);letter-spacing:.03em;display:flex;align-items:center;gap:5px}
.dt-pop-label small{font-weight:400;color:var(--dt-ink3);letter-spacing:0}
.dt-pop-textarea{min-height:92px;max-height:210px;resize:vertical;line-height:1.68!important;font-size:12.5px!important;border-radius:11px}
.dt-pop-note{font-size:10.5px;color:var(--dt-ink3);line-height:1.5;display:flex;align-items:flex-start;gap:5px}
.dt-pop-note.is-warn{color:var(--dt-amber)}
.dt-pop-foot{display:flex;align-items:center;gap:7px;padding-top:2px}
.dt-pop-foot-spacer{flex:1 1 auto}
.dt-pop-foot .dt-kbd{padding-right:3px}
.dt-pop-enter{animation:dtRise .2s var(--dt-ease)}

/* 挂到：层级选择器 */
.dt-picker{position:relative;min-width:0}
.dt-picker-trigger{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 9px 0 10px;border-radius:9px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 55%,transparent);color:var(--dt-ink);font-size:12px!important;text-align:left;transition:border-color .15s,background .15s,box-shadow .15s}
.dt-picker-trigger:hover{border-color:var(--dt-line2);background:color-mix(in srgb,var(--dt-base) 72%,transparent)}
.dt-picker-trigger[aria-expanded="true"]{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 12%,transparent)}
.dt-picker-value{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:540}
.dt-picker-value.is-placeholder{color:var(--dt-ink3);font-weight:450}
.dt-picker-chev{flex:0 0 auto;color:var(--dt-ink3);transition:transform .16s var(--dt-ease)}
.dt-picker-trigger[aria-expanded="true"] .dt-picker-chev{transform:rotate(180deg)}
.dt-picker-popup{position:absolute;z-index:70;top:calc(100% + 5px);left:0;right:0;max-height:260px;overflow-y:auto;padding:5px;border-radius:12px;border:1px solid var(--dt-line2);background:var(--dt-elevated);box-shadow:0 24px 54px -14px rgba(0,0,0,.62),0 6px 16px rgba(0,0,0,.25),inset 0 1px 0 rgba(255,255,255,.06);scrollbar-width:thin}
.dt-picker-opt{display:flex;align-items:center;gap:6px;min-height:30px;padding:4px 8px 4px 6px;border-radius:8px;font-size:12px;color:var(--dt-ink);cursor:pointer;white-space:nowrap;outline:none}
.dt-picker-opt:hover,.dt-picker-opt.is-hover,.dt-picker-opt:focus-visible{background:color-mix(in srgb,var(--dt-accent) 12%,transparent);outline:none}
.dt-picker-opt[aria-selected="true"]{color:var(--dt-ink);font-weight:600;background:color-mix(in srgb,var(--dt-accent) 9%,transparent)}
.dt-picker-caret{width:18px;height:22px;flex:0 0 auto;display:inline-grid;place-items:center;border-radius:5px;color:var(--dt-ink3);border:0;background:transparent;padding:0;font-size:10px}
.dt-picker-caret:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-picker-caret.is-leaf{visibility:hidden;pointer-events:none}
.dt-picker-opt-text{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.dt-picker-check{flex:0 0 auto;color:var(--dt-accent)}

/* 单行折叠条（索引折叠 / 窄屏底部） */
.dt-foldbar{display:flex;align-items:center;gap:6px;flex:0 0 auto;padding:7px 12px 7px 14px;border-bottom:1px solid var(--dt-line);font-size:11px;color:var(--dt-ink3)}
.dt-foldbar-btn{margin-left:auto;display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:540;height:24px;padding:0 7px;border-radius:7px}
.dt-foldbar-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}

/* 诊断错误 / 通知 */
.dt-error{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dt-danger) 34%,var(--dt-line));background:color-mix(in srgb,var(--dt-danger) 10%,transparent);color:var(--dt-ink);font-size:12px;line-height:1.6}
.dt-error svg{flex:0 0 auto;margin-top:2px;color:var(--dt-danger)}
.dt-error span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dt-banner{box-shadow:0 4px 14px -8px rgba(0,0,0,.45)}

/* 自绘气泡 */
.dt-tip{position:absolute;bottom:calc(100% + 7px);left:50%;transform:translateX(-50%);background:var(--dt-tip-bg);color:var(--dt-tip-ink);border:1px solid var(--dt-line);border-radius:8px;padding:4px 8px;font-size:11.5px;font-weight:500;line-height:1.5;white-space:nowrap;pointer-events:none;z-index:90;box-shadow:0 8px 22px -8px rgba(0,0,0,.5);animation:dtTipIn .13s var(--dt-ease);letter-spacing:.01em}
.dt-tip.is-below{bottom:auto;top:calc(100% + 7px)}
.dt-tip.is-end{left:auto;right:0;transform:none}
@keyframes dtTipIn{from{opacity:0;transform:translateX(-50%) translateY(3px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}

/* 收词 / 术语入口按钮：与聊天操作栏的图标按钮同一视觉语言 */
.dt-action{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:24px;height:24px;padding:0 5px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,currentColor);font-size:11px!important;font-weight:500;line-height:1;letter-spacing:.01em;transition:background .15s var(--dt-ease),color .15s var(--dt-ease);cursor:pointer;vertical-align:middle}
.dt-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,currentColor)}
.dt-dock{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,currentColor);font-size:12px!important;font-weight:500;line-height:1;transition:background .15s var(--dt-ease),color .15s var(--dt-ease);cursor:pointer}
.dt-dock:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,currentColor)}
.dt-toast{position:fixed;z-index:9999;pointer-events:none;display:inline-flex;align-items:center;gap:8px;padding:9px 15px 9px 11px;border-radius:12px;font-family:ui-sans-serif,system-ui,"Segoe UI","Microsoft YaHei UI",sans-serif;font-size:12.5px;font-weight:600;line-height:1.4;letter-spacing:.01em;color:var(--dt-oncolor);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-green) 92%,white 8%),var(--dt-green));border:1px solid color-mix(in srgb,var(--dt-oncolor) 24%,transparent);box-shadow:0 14px 36px -8px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.2);transition:opacity .28s ease,transform .28s ease;animation:dshTermsToastIn .22s var(--dt-ease) both}
.dt-toast.is-error{background:linear-gradient(180deg,color-mix(in srgb,var(--dt-danger) 92%,white 8%),var(--dt-danger))}
.dt-toast.is-leaving{opacity:0;transform:translate(-50%,-8px) scale(.97);animation:none}
.dt-toast-icon{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:50%;background:color-mix(in srgb,var(--dt-oncolor) 22%,transparent);flex:0 0 auto}

/* 响应式：更窄时收敛顶部统计 */
@container (max-width:560px){.dt-brand-sub{display:none}.dt-mastery-label{display:none}.dt-mastery-track{width:44px}.dt-stats{gap:8px}.dt-top{gap:8px;padding-left:11px;padding-right:9px}}
@container (max-width:450px){.dt-stat-label{display:none}.dt-mastery{padding-left:7px}.dt-top-divider{display:none}}
@media (prefers-reduced-motion:reduce){.dt-shell *,.dt-shell *::before,.dt-shell *::after{animation-duration:.001ms!important;transition-duration:.001ms!important}}

/* ── 工作台胶水（WS4）：画布舞台、浮层通知、专注写作铺满 ── */
/* v9 工作台：左列改为「上方术语索引 + 下方无限画布」纵向排布，右侧详情仍是独立可收纳栏。 */
.dt-canvas{flex-direction:column}
.dt-canvas>.dt-index{width:100%;max-width:none;flex:0 0 auto}
.dt-canvas>.dt-stage{min-height:180px}
.dt-stage{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-stage>.dt-graph-shell{flex:1 1 auto;min-width:0;min-height:0}
.dt-main-focus{width:100%;flex:1 1 auto;min-height:0;display:flex;overflow:hidden}
.dt-notices{position:absolute;top:10px;left:12px;right:12px;z-index:15;display:flex;flex-direction:column;gap:6px;pointer-events:none;align-items:center}
.dt-notices>*{pointer-events:auto;width:100%;max-width:620px}
.dt-notices.is-docked{position:relative;top:auto;left:auto;right:auto;flex:0 0 auto;padding:8px 14px 0;z-index:auto}
.dt-notice{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dt-accent) 30%,var(--dt-line));background:color-mix(in srgb,var(--dt-surface) 92%,transparent);backdrop-filter:blur(12px);color:var(--dt-ink);font-size:12px;line-height:1.6;box-shadow:0 10px 26px -14px rgba(0,0,0,.55)}
.dt-notice svg{flex:0 0 auto;margin-top:2px;color:var(--dt-accent)}
.dt-notice span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dt-notices .dt-error{background:color-mix(in srgb,var(--dt-danger) 14%,var(--dt-surface));backdrop-filter:blur(12px);box-shadow:0 10px 26px -14px rgba(0,0,0,.55)}
.dt-note-input{min-height:190px;max-height:none!important;overflow-y:auto;transition:border-color .16s var(--dt-ease),box-shadow .16s var(--dt-ease),background .16s var(--dt-ease)}
.dt-detail.is-focus .dt-note-block{display:flex;flex-direction:column;flex:1 1 auto;min-height:240px}
.dt-detail.is-focus .dt-textarea.dt-note-input{max-height:none!important;height:auto!important;flex:1 1 auto;min-height:240px;overflow-y:auto;background:color-mix(in srgb,var(--dt-surface) 82%,var(--dt-base));box-shadow:inset 0 1px 0 rgba(255,255,255,.03),0 16px 42px -30px rgba(0,0,0,.7)}
.dt-side-scroll>.dt-detail{flex:1 1 auto}
/* 右栏实际宽度常在 420–760：顶部先收起副标题/掌握率文字，再隐藏进度条，最后只留三态数字；始终给「收词」和两个图标按钮留出位置。 */
@container (max-width:760px){.dt-brand-sub{display:none}.dt-mastery-label{display:none}.dt-mastery-track{width:44px}}
@container (max-width:660px){.dt-mastery{display:none}.dt-stats{gap:8px}.dt-top{gap:8px;padding-left:11px;padding-right:9px}}
@container (max-width:470px){.dt-stat-label{display:none}}
@container (max-width:400px){.dt-brand-text{display:none}}
`

module.exports = { DESIGN_CSS }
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
      "host/capabilities.cjs": function (module, exports, require) {
'use strict'

/** 宿主能力探测聚合：只读、安全、可序列化，供入口诊断与降级提示使用。 */
const workspaceBridge = require('./workspaceBridge.cjs')
const sessionBridge = require('./sessionBridge.cjs')
const selectionBridge = require('./selectionBridge.cjs')
const sidebarBridge = require('./sidebarBridge.cjs')
const extensionBridge = require('./extensionBridge.cjs')

const EXTENSION_KEYS = {
  localeRegister: 'extensions.locale.register',
  sidebarRightTabsRegister: 'extensions.sidebarRightTabs.register',
  slotsInject: 'extensions.slots.inject',
  slotsRegister: 'extensions.slots.register',
  effect: 'extensions.effect',
}

function safeCall(run, fallback) {
  try {
    return run()
  } catch {
    return fallback
  }
}

function probeAll(ctx, env) {
  const result = {}
  result['workspace.root'] = safeCall(
    () => workspaceBridge.probe(ctx),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: workspaceBridge.CAPABILITY },
  )
  const session = safeCall(() => sessionBridge.probe(ctx), null)
  result['session.title'] = session && session.title
    ? session.title
    : { available: false, state: 'missing', reason: 'threw', detail: '', capability: sessionBridge.TITLE }
  result['session.jump'] = session && session.jump
    ? session.jump
    : { available: false, state: 'missing', reason: 'threw', detail: '', capability: sessionBridge.JUMP }
  result['sidebar.openTab'] = safeCall(
    () => sidebarBridge.probe(ctx),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: sidebarBridge.CAPABILITY },
  )
  result['selection.dom'] = safeCall(
    () => selectionBridge.probe(env),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: selectionBridge.CAPABILITY },
  )
  const extensions = safeCall(() => extensionBridge.probe(ctx), {})
  for (const key of Object.keys(EXTENSION_KEYS)) {
    const capability = EXTENSION_KEYS[key]
    result[capability] = extensions && extensions[key]
      ? extensions[key]
      : { available: false, state: 'missing', reason: 'threw', detail: '', capability }
  }
  return result
}

function diagnose(ctx, env) {
  const capabilities = probeAll(ctx, env)
  const unavailable = []
  for (const name of Object.keys(capabilities)) {
    const item = capabilities[name] || {}
    if (!item.available) unavailable.push({ capability: item.capability || name, reason: item.reason || 'unavailable' })
  }
  return { ok: unavailable.length === 0, capabilities, unavailable }
}

module.exports = { probeAll, diagnose }
      },
      "host/extensionBridge.cjs": function (module, exports, require) {
'use strict'

/** 扩展点注册桥：安全探测宿主上下文、逐项隔离注册并统一释放；不承载具体扩展业务。 */
const { errorText, safeGet, probeResult, missing } = require('./probe.cjs')

function ensure(target, method, label) {
  if (target === null || target === undefined) throw missing(label + '.' + method)
  const got = safeGet(target, method)
  if (!got.ok || typeof got.value !== 'function') throw missing(label + '.' + method)
  return true
}

function probeMethod(ctx, path, capability) {
  if (path.length === 0) return probeResult(false, 'invalid-path', '', { capability })
  let cursor = ctx
  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index]
    if (cursor === null || cursor === undefined) return probeResult(false, 'missing-service', path.join('.'), { capability })
    const got = safeGet(cursor, key)
    if (!got.ok) return probeResult(false, 'threw', errorText(got.error), { capability })
    cursor = got.value
  }
  if (cursor === null || cursor === undefined) return probeResult(false, 'missing-service', path.join('.'), { capability })
  const leaf = safeGet(cursor, path[path.length - 1])
  if (!leaf.ok) return probeResult(false, 'threw', errorText(leaf.error), { capability })
  if (typeof leaf.value !== 'function') return probeResult(false, 'missing-method', path.join('.'), { capability })
  return probeResult(true, '', '', { capability })
}

function probe(ctx) {
  return {
    localeRegister: probeMethod(ctx, ['locale', 'register'], 'extensions.locale.register'),
    sidebarRightTabsRegister: probeMethod(ctx, ['sidebarRightTabs', 'register'], 'extensions.sidebarRightTabs.register'),
    slotsInject: probeMethod(ctx, ['slots', 'inject'], 'extensions.slots.inject'),
    slotsRegister: probeMethod(ctx, ['slots', 'register'], 'extensions.slots.register'),
    effect: probeMethod(ctx, ['effect'], 'extensions.effect'),
  }
}

function createRegistry() {
  const disposers = []
  const outcomes = []
  let disposed = false

  function add(disposer) {
    if (typeof disposer !== 'function') return
    if (disposed) {
      try {
        disposer()
      } catch {
        /* 已释放后到达的异步 disposer 立即执行，失败忽略 */
      }
      return
    }
    disposers.push(disposer)
  }

  function run(name, invoke) {
    if (disposed) {
      const entry = { name, ok: false, pending: false, reason: 'disposed', message: 'registry disposed', disposer: false }
      outcomes.push(entry)
      return entry
    }
    let value
    try {
      value = invoke()
    } catch (error) {
      const unavailable = Boolean(error && error.code === 'HOST_CAPABILITY_MISSING')
      const message = errorText(error).slice(0, 2000)
      const entry = { name, ok: false, pending: false, reason: unavailable ? 'unavailable' : 'threw', message, disposer: false }
      outcomes.push(entry)
      return entry
    }
    const then = safeGet(value, 'then')
    if (then.ok && typeof then.value === 'function') {
      const entry = { name, ok: true, pending: true, reason: '', message: '', disposer: false }
      outcomes.push(entry)
      entry.completion = Promise.resolve(value).then(
        (resolved) => {
          const disposer = typeof resolved === 'function' ? resolved : null
          add(disposer)
          entry.pending = false
          entry.disposer = Boolean(disposer)
          return { ok: true, pending: false }
        },
        (error) => {
          const message = errorText(error).slice(0, 2000)
          entry.ok = false
          entry.pending = false
          entry.reason = 'rejected'
          entry.message = message
          return { ok: false, pending: false, reason: 'rejected', message }
        },
      )
      return entry
    }
    const disposer = typeof value === 'function' ? value : null
    add(disposer)
    const entry = { name, ok: true, pending: false, reason: '', message: '', disposer: Boolean(disposer) }
    outcomes.push(entry)
    return entry
  }

  function dispose() {
    if (disposed) return { ok: true, alreadyDisposed: true, errors: [] }
    disposed = true
    const errors = []
    for (const disposer of disposers.splice(0).reverse()) {
      try {
        disposer()
      } catch (error) {
        errors.push({ message: errorText(error).slice(0, 2000) })
      }
    }
    return { ok: errors.length === 0, alreadyDisposed: false, errors }
  }

  function results() {
    return outcomes.map((entry) => Object.assign({}, entry))
  }

  return {
    run,
    dispose,
    results,
    get disposed() {
      return disposed
    },
  }
}

module.exports = { ensure, missing, probe, createRegistry }
      },
      "host/index.cjs": function (module, exports, require) {
'use strict'

/** 宿主适配层统一出口：业务/展示只通过这里的语义接口接触宿主。 */
module.exports = {
  helpers: require('./probe.cjs'),
  workspace: require('./workspaceBridge.cjs'),
  session: require('./sessionBridge.cjs'),
  selection: require('./selectionBridge.cjs'),
  sidebar: require('./sidebarBridge.cjs'),
  extensions: require('./extensionBridge.cjs'),
  capabilities: require('./capabilities.cjs'),
}
      },
      "host/probe.cjs": function (module, exports, require) {
'use strict'

/** 宿主桥共用的小工具：只做异常收敛、探测与结构化结果，不含业务规则。 */

function errorText(error) {
  if (error && typeof error === 'object' && 'message' in error) {
    try {
      return String(error.message)
    } catch {
      /* 连 message 的读取都异常时退回整体字符串化 */
    }
  }
  try {
    return String(error)
  } catch {
    return 'unknown error'
  }
}

/** 安全读属性：getter 抛错不向外冒。 */
function safeGet(target, key) {
  if (target === null || target === undefined) return { ok: true, value: undefined }
  try {
    return { ok: true, value: target[key] }
  } catch (error) {
    return { ok: false, error }
  }
}

function isThenable(value) {
  if (!value || (typeof value !== 'object' && typeof value !== 'function')) return false
  const then = safeGet(value, 'then')
  return then.ok && typeof then.value === 'function'
}

function probeResult(available, reason, detail, extra) {
  const ok = Boolean(available)
  return Object.assign(
    {
      available: ok,
      state: ok ? 'available' : 'missing',
      reason: ok ? '' : String(reason || 'unavailable'),
      detail: String(detail || ''),
    },
    extra && typeof extra === 'object' ? extra : {},
  )
}

function failure(reason, error, extra) {
  return Object.assign(
    {
      ok: false,
      reason: String(reason || 'failed'),
      message: error === undefined ? '' : errorText(error),
    },
    extra && typeof extra === 'object' ? extra : {},
  )
}

function missing(label) {
  let error
  try {
    error = new Error('missing host capability: ' + String(label || 'unknown'))
    error.code = 'HOST_CAPABILITY_MISSING'
  } catch {
    error = { code: 'HOST_CAPABILITY_MISSING', message: 'missing host capability' }
  }
  return error
}

function settleSync(run) {
  try {
    return { ok: true, value: run() }
  } catch (error) {
    return { ok: false, reason: 'threw', error }
  }
}

/** 同步结果转为 Promise，拒绝也收敛为结构化失败；返回的 Promise 永不 reject。 */
function settle(run) {
  let value
  try {
    value = run()
  } catch (error) {
    return Promise.resolve({ ok: false, reason: 'threw', error })
  }
  if (!isThenable(value)) return Promise.resolve({ ok: true, value })
  return Promise.resolve(value).then(
    (resolved) => ({ ok: true, value: resolved }),
    (error) => ({ ok: false, reason: 'rejected', error }),
  )
}

module.exports = {
  errorText,
  safeGet,
  isThenable,
  probeResult,
  failure,
  missing,
  settleSync,
  settle,
}
      },
      "host/selectionBridge.cjs": function (module, exports, require) {
'use strict'

/**
 * 选区/回复归属桥：宿主私有 DOM 标记只在这里出现，组件只拿语义化结果。
 * 所有读取都容忍缺失与异常，校验失败只返回 null/false，不打断渲染。
 */
const { safeGet, probeResult } = require('./probe.cjs')

const CAPABILITY = 'selection.dom'
const TURN_SELECTOR = '[data-turn-tail]'
const TURN_ATTR = 'data-turn-tail'
const SOURCE_SELECTOR = '[data-text-interaction-source]'
const EXCLUDE_SELECTOR = '[data-dsh-terms-panel], [data-text-interaction-exclude], button, input, textarea, [contenteditable="true"]'

/** 从助手回复操作栏按钮找到所在轮次尾节点；容器缺失或标记畸形都明确返回未命中。 */
function readReplyAnchor(target) {
  if (!target || (typeof target !== 'object' && typeof target !== 'function')) {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'invalid-target' }
  }
  const closest = safeGet(target, 'closest')
  if (!closest.ok || typeof closest.value !== 'function') {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'invalid-target' }
  }
  let container = null
  try {
    container = closest.value.call(target, TURN_SELECTOR)
  } catch {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'threw' }
  }
  if (!container || (typeof container !== 'object' && typeof container !== 'function')) {
    return { container: null, turn: '', ok: false, hasTurn: false, reason: 'missing-anchor' }
  }
  let turn = ''
  try {
    const getAttribute = safeGet(container, 'getAttribute')
    if (getAttribute.ok && typeof getAttribute.value === 'function') {
      const raw = getAttribute.value.call(container, TURN_ATTR)
      turn = raw === null || raw === undefined ? '' : String(raw)
    }
  } catch {
    turn = ''
  }
  return { container, turn, ok: true, hasTurn: turn !== '', reason: turn !== '' ? 'ok' : 'missing-turn' }
}

/** 找到选区端点所属的 data-text-interaction-source 聊天正文容器。 */
function sourceContainerOf(node) {
  try {
    if (!node || (typeof node !== 'object' && typeof node !== 'function')) return null
    const element = node.nodeType === 1 ? node : safeGet(node, 'parentElement').value
    if (!element) return null
    const closest = safeGet(element, 'closest')
    if (!closest.ok || typeof closest.value !== 'function') return null
    return closest.value.call(element, SOURCE_SELECTOR) || null
  } catch {
    return null
  }
}

/**
 * 校验当前选区是否完全落在「点了 ✎ 的那条回复」的正文容器里。
 * 通过时返回归一化文本；否则 null（绝不把别的回复或面板里的选区算到这条消息头上）。
 */
function pendingSelectionText(pending, selection) {
  try {
    if (!pending || !pending.container || !pending.container.isConnected) return null
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null
    const getRangeAt = safeGet(selection, 'getRangeAt')
    if (!getRangeAt.ok || typeof getRangeAt.value !== 'function') return null
    const range = getRangeAt.value.call(selection, 0)
    if (!range) return null
    const container = pending.container
    const contains = (node) => typeof container.contains === 'function' && container.contains(node)
    if (!contains(range.startContainer) || !contains(range.endContainer)) return null
    const startSource = sourceContainerOf(range.startContainer)
    const endSource = sourceContainerOf(range.endContainer)
    if (!startSource || startSource !== endSource || !container.contains(startSource)) return null
    const exclude = safeGet(startSource, 'closest')
    if (!exclude.ok || typeof exclude.value !== 'function' || exclude.value.call(startSource, EXCLUDE_SELECTOR)) return null
    const text = String(selection.toString() || '').replace(/\s+/g, ' ').trim()
    return text || null
  } catch {
    return null
  }
}

function defaultEnv() {
  const env = {}
  if (typeof document !== 'undefined') env.document = document
  if (typeof window !== 'undefined') env.window = window
  return env
}

/** 读取宿主实时选区；无 DOM 环境或宿主异常时返回 null。 */
function readLiveSelection(env) {
  try {
    const source = env && typeof env === 'object' ? env : defaultEnv()
    const win = source.window
    if (!win) return null
    const getSelection = safeGet(win, 'getSelection')
    if (!getSelection.ok || typeof getSelection.value !== 'function') return null
    return getSelection.value.call(win) || null
  } catch {
    return null
  }
}

/** 探测 DOM 环境（只读）：不要求消息标记此刻已存在，只作为诊断参考。 */
function probe(env) {
  const source = env && typeof env === 'object' ? env : defaultEnv()
  const doc = safeGet(source, 'document').value || null
  const win = safeGet(source, 'window').value || null
  const available = Boolean(doc)
  const extra = { capability: CAPABILITY, dom: available, liveSelection: false, markers: null }
  try {
    const getSelection = safeGet(win, 'getSelection')
    extra.liveSelection = Boolean(getSelection.ok && typeof getSelection.value === 'function')
  } catch {
    extra.liveSelection = false
  }
  try {
    if (doc && typeof doc.querySelectorAll === 'function') {
      extra.markers = {
        turnTail: doc.querySelectorAll(TURN_SELECTOR).length,
        source: doc.querySelectorAll(SOURCE_SELECTOR).length,
      }
    }
  } catch {
    extra.markers = null
  }
  return probeResult(available, available ? '' : 'missing-document', '', extra)
}

module.exports = {
  CAPABILITY,
  TURN_SELECTOR,
  TURN_ATTR,
  SOURCE_SELECTOR,
  EXCLUDE_SELECTOR,
  readReplyAnchor,
  sourceContainerOf,
  pendingSelectionText,
  readLiveSelection,
  probe,
}
      },
      "host/sessionBridge.cjs": function (module, exports, require) {
'use strict'

/** 会话桥：会话标题格式化与 uiWorkspace.openSession 跳转（含异步拒绝收敛）。 */
const { errorText, safeGet, isThenable, probeResult, failure, settleSync } = require('./probe.cjs')
const workspaceBridge = require('./workspaceBridge.cjs')

const TITLE = 'session.title'
const JUMP = 'session.jump'

function readTitle(row) {
  try {
    if (!row || typeof row !== 'object') return ''
    const displayTitle = safeGet(row, 'displayTitle')
    const title = safeGet(row, 'title')
    const candidate = displayTitle.ok ? displayTitle.value : undefined
    const fallback = title.ok ? title.value : undefined
    const raw = candidate || fallback
    return typeof raw === 'string' ? raw.trim() : ''
  } catch {
    return ''
  }
}

function byIdFrom(state) {
  try {
    if (!state || typeof state !== 'object') return null
    const byId = safeGet(state, 'byId')
    return byId.ok && byId.value && typeof byId.value === 'object' ? byId.value : null
  } catch {
    return null
  }
}

/** 浅格式化：优先显示标题，无标题时截短会话 ID；不承担业务状态。 */
function labelFrom(sessionsById, id) {
  const sid = String(id === null || id === undefined ? '' : id)
  if (!sid) return ''
  let row = null
  try {
    if (sessionsById && typeof sessionsById === 'object') {
      const got = safeGet(sessionsById, sid)
      row = got.ok ? got.value : null
    }
  } catch {
    row = null
  }
  const title = readTitle(row)
  if (title) return title
  return sid.length > 16 ? sid.slice(0, 15) + '…' : sid
}

function probeTitle(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return probeResult(false, 'missing-scope', '', { capability: TITLE })
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return probeResult(false, 'threw', errorText(get.error), { capability: TITLE })
  if (typeof get.value !== 'function') return probeResult(false, 'missing-get', '', { capability: TITLE })
  const service = settleSync(() => get.value.call(scope, 'sessions'))
  const store = service.ok ? workspaceBridge.pickStore(service.value) : null
  const available = Boolean(store)
  return probeResult(available, available ? '' : 'unavailable', '', { capability: TITLE })
}

function locateUiWorkspace(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return { available: false, reason: 'missing-scope', message: '' }
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return { available: false, reason: 'threw', message: errorText(get.error) }
  if (typeof get.value !== 'function') return { available: false, reason: 'missing-get', message: '' }
  const got = settleSync(() => get.value.call(scope, 'uiWorkspace'))
  if (!got.ok) return { available: false, reason: 'threw', message: errorText(got.error) }
  const ui = got.value
  if (!ui) return { available: false, reason: 'unavailable', message: '' }
  const open = safeGet(ui, 'openSession')
  if (!open.ok) return { available: false, reason: 'threw', message: errorText(open.error) }
  if (typeof open.value !== 'function') return { available: false, reason: 'missing-method', message: '' }
  return { available: true, service: ui, openSession: open.value }
}

function probeJump(scope) {
  const located = locateUiWorkspace(scope)
  return probeResult(located.available, located.reason, located.message, { capability: JUMP })
}

function probe(scope) {
  const title = probeTitle(scope)
  const jump = probeJump(scope)
  const available = title.available || jump.available
  return {
    capability: 'session',
    available,
    state: available ? 'available' : 'missing',
    reason: available ? '' : 'unavailable',
    detail: '',
    title,
    jump,
  }
}

function jump(scope, sessionId) {
  const id = String(sessionId === null || sessionId === undefined ? '' : sessionId)
  if (!id) return { ok: false, reason: 'no-session', error: 'NO_SESSION', message: 'NO_SESSION' }
  const located = locateUiWorkspace(scope)
  if (!located.available) {
    // 缺服务保持旧 facade 文案；读取/getter 抛错时保留真实错误文本。
    const detail = located.reason === 'threw' && located.message ? located.message : 'uiWorkspace unavailable'
    return failure(located.reason, detail, { error: detail })
  }
  const result = settleSync(() => located.openSession.call(located.service, id))
  if (!result.ok) {
    const message = errorText(result.error)
    return { ok: false, reason: 'threw', error: message, message }
  }
  const value = result.value
  // 异步结果：同步先返回 ok，同时给出永不 reject 的 completion 供调用方/测试等待。
  if (isThenable(value)) {
    const completion = Promise.resolve(value).then(
      () => ({ ok: true, pending: false, async: true }),
      (error) => {
        const message = errorText(error)
        return { ok: false, pending: false, async: true, reason: 'rejected', error: message, message }
      },
    )
    return { ok: true, pending: true, async: true, completion }
  }
  return { ok: true }
}

module.exports = {
  TITLE,
  JUMP,
  readTitle,
  byIdFrom,
  labelFrom,
  sessionLabel: labelFrom,
  probeTitle,
  probeJump,
  probe,
  jump,
}
      },
      "host/sidebarBridge.cjs": function (module, exports, require) {
'use strict'

/** 右栏桥：集中宿主私有 sidebarRight.openTab 调用并统一降级为结构化结果。 */
const { errorText, safeGet, probeResult, failure, settle } = require('./probe.cjs')

const CAPABILITY = 'sidebar.openTab'

function locate(scope) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return { available: false, reason: 'missing-scope', message: '' }
  }
  const service = safeGet(scope, 'sidebarRight')
  if (!service.ok) return { available: false, reason: 'threw', message: errorText(service.error) }
  if (!service.value || typeof service.value !== 'object' && typeof service.value !== 'function') {
    return { available: false, reason: 'missing-service', message: '' }
  }
  const open = safeGet(service.value, 'openTab')
  if (!open.ok) return { available: false, reason: 'threw', message: errorText(open.error) }
  if (typeof open.value !== 'function') return { available: false, reason: 'missing-method', message: '' }
  return { available: true, service: service.value, openTab: open.value }
}

function probe(scope) {
  const located = locate(scope)
  return probeResult(located.available, located.reason, located.message, { capability: CAPABILITY })
}

/** 永不 reject：同步抛错、异步拒绝、缺方法都返回 {ok:false, reason, message}。 */
function openTab(scope, tabId) {
  const id = typeof tabId === 'string' ? tabId : ''
  if (!id) return Promise.resolve(failure('invalid-tab', 'tabId is required', { capability: CAPABILITY, tabId: id }))
  const located = locate(scope)
  if (!located.available) {
    return Promise.resolve(failure(located.reason, located.message || 'sidebarRight.openTab unavailable', { capability: CAPABILITY, tabId: id }))
  }
  return settle(() => located.openTab.call(located.service, id)).then((outcome) => {
    if (outcome.ok) return { ok: true, capability: CAPABILITY, tabId: id }
    return failure(outcome.reason, outcome.error, { capability: CAPABILITY, tabId: id })
  })
}

module.exports = { CAPABILITY, locate, probe, openTab }
      },
      "host/workspaceBridge.cjs": function (module, exports, require) {
'use strict'

/**
 * 工作区根解析桥：只封装宿主 workspaces/sessions store 的读取协议。
 * 优先 workspaces.list 按 sessionIds 命中的 path/cwd；否则回退 sessions.byId[sessionId].cwd。
 */
const { errorText, safeGet, probeResult, failure, settleSync } = require('./probe.cjs')

const CAPABILITY = 'workspace.root'
const EMPTY_SNAPSHOT = Object.freeze({ items: [], byId: Object.freeze({}) })

function isStore(candidate) {
  if (!candidate || typeof candidate !== 'object') return false
  const getSnapshot = safeGet(candidate, 'getSnapshot')
  const subscribe = safeGet(candidate, 'subscribe')
  return Boolean(getSnapshot.ok && typeof getSnapshot.value === 'function' && subscribe.ok && typeof subscribe.value === 'function')
}

/** 兼容宿主 store 的不同包装：本身是 store，或 { list: store }。 */
function pickStore(candidate) {
  if (isStore(candidate)) return candidate
  const list = safeGet(candidate, 'list')
  if (list.ok && isStore(list.value)) return list.value
  return null
}

function getService(scope, name) {
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) return null
  const get = safeGet(scope, 'get')
  if (!get.ok || typeof get.value !== 'function') return null
  const result = settleSync(() => get.value.call(scope, name))
  return result.ok ? result.value : null
}

function selectStores(scope) {
  let workspaces = null
  let sessions = null
  try {
    workspaces = pickStore(getService(scope, 'workspaces'))
  } catch {
    workspaces = null
  }
  try {
    sessions = pickStore(getService(scope, 'sessions'))
  } catch {
    sessions = null
  }
  return { workspaces, sessions }
}

function usableRoot(value) {
  return typeof value === 'string' && value !== '' ? value : null
}

function rootFromWorkspaceState(state, sessionId) {
  try {
    if (!state || typeof state !== 'object') return null
    const items = safeGet(state, 'items')
    if (!items.ok || !Array.isArray(items.value)) return null
    // 保持旧语义：只认第一个包含该会话的工作区；它的 path/cwd 都不可用则回退 sessions。
    const hit = items.value.find((item) => {
      if (!item || typeof item !== 'object') return false
      const sessionIds = safeGet(item, 'sessionIds')
      return sessionIds.ok && Array.isArray(sessionIds.value) && sessionIds.value.includes(sessionId)
    })
    if (!hit) return null
    const path = safeGet(hit, 'path')
    const cwd = safeGet(hit, 'cwd')
    return usableRoot(path.ok ? path.value : undefined) || usableRoot(cwd.ok ? cwd.value : undefined)
  } catch {
    return null
  }
}

function rootFromSessionsState(state, sessionId) {
  try {
    if (!state || typeof state !== 'object') return null
    const byId = safeGet(state, 'byId')
    if (!byId.ok || !byId.value || typeof byId.value !== 'object') return null
    const row = safeGet(byId.value, sessionId)
    if (!row.ok || !row.value || typeof row.value !== 'object') return null
    const cwd = safeGet(row.value, 'cwd')
    return cwd.ok ? usableRoot(cwd.value) : null
  } catch {
    return null
  }
}

function rootFromStates(workspaceState, sessionsState, sessionId) {
  const fromWorkspaces = rootFromWorkspaceState(workspaceState, sessionId)
  if (fromWorkspaces) return { ok: true, root: fromWorkspaces, source: 'workspaces' }
  const fromSessions = rootFromSessionsState(sessionsState, sessionId)
  if (fromSessions) return { ok: true, root: fromSessions, source: 'sessions' }
  return { ok: false, root: null, source: null }
}

function resolveRoot(scope, sessionId) {
  const stores = selectStores(scope)
  let workspaceSnapshotError = null
  let sessionsSnapshotError = null
  let workspaceState
  let sessionsState

  if (stores.workspaces) {
    const result = settleSync(() => stores.workspaces.getSnapshot())
    if (result.ok) {
      workspaceState = result.value
      const root = rootFromWorkspaceState(workspaceState, sessionId)
      if (root) return { ok: true, root, source: 'workspaces', reason: '', message: '' }
    } else {
      workspaceSnapshotError = result.error
    }
  }
  if (stores.sessions) {
    const result = settleSync(() => stores.sessions.getSnapshot())
    if (result.ok) {
      sessionsState = result.value
      const root = rootFromSessionsState(sessionsState, sessionId)
      if (root) return { ok: true, root, source: 'sessions', reason: '', message: '' }
    } else {
      sessionsSnapshotError = result.error
    }
  }

  if (!stores.workspaces && !stores.sessions) {
    return failure('service-unavailable', 'workspaces/sessions store unavailable', { root: null, source: null })
  }
  const snapshotError = workspaceSnapshotError || sessionsSnapshotError
  if (snapshotError) {
    return failure('snapshot-threw', snapshotError, { root: null, source: null })
  }
  return failure('not-found', undefined, { root: null, source: null })
}

function probe(scope) {
  const extra = { capability: CAPABILITY }
  if (scope === null || scope === undefined || (typeof scope !== 'object' && typeof scope !== 'function')) {
    return probeResult(false, 'missing-scope', '', Object.assign(extra, { sources: [] }))
  }
  const get = safeGet(scope, 'get')
  if (!get.ok) return probeResult(false, 'threw', errorText(get.error), Object.assign(extra, { sources: [] }))
  if (typeof get.value !== 'function') return probeResult(false, 'missing-get', '', Object.assign(extra, { sources: [] }))

  const sources = []
  let getError = null
  for (const name of ['workspaces', 'sessions']) {
    const service = settleSync(() => get.value.call(scope, name))
    if (!service.ok && !getError) getError = service.error
    const store = service.ok ? pickStore(service.value) : null
    sources.push({ name, available: Boolean(store) })
  }
  const available = sources.some((source) => source.available)
  const reason = available ? '' : getError ? 'threw' : 'unavailable'
  return probeResult(available, reason, available ? '' : getError ? errorText(getError) : '', Object.assign(extra, { sources: sources.map((s) => s.name + ':' + (s.available ? 'ok' : 'missing')) }))
}

/** 包容宿主订阅失败：React 订阅回调不外抛，disposer 幂等。 */
function subscribeStore(store, listener) {
  if (!store || typeof listener !== 'function') return () => {}
  const subscribe = safeGet(store, 'subscribe')
  if (!subscribe.ok || typeof subscribe.value !== 'function') return () => {}
  const result = settleSync(() => subscribe.value.call(store, listener))
  if (!result.ok || typeof result.value !== 'function') return () => {}
  const dispose = result.value
  let released = false
  return () => {
    if (released) return
    released = true
    settleSync(() => dispose.call(store))
  }
}

function readSnapshot(store) {
  if (!store) return EMPTY_SNAPSHOT
  const getSnapshot = safeGet(store, 'getSnapshot')
  if (!getSnapshot.ok || typeof getSnapshot.value !== 'function') return EMPTY_SNAPSHOT
  const result = settleSync(() => getSnapshot.value.call(store))
  return result.ok ? result.value : EMPTY_SNAPSHOT
}

module.exports = {
  CAPABILITY,
  EMPTY_SNAPSHOT,
  getService,
  pickStore,
  selectStores,
  rootFromWorkspaceState,
  rootFromSessionsState,
  rootFromStates,
  resolveRoot,
  probe,
  subscribeStore,
  readSnapshot,
}
      },
      "index.cjs": function (module, exports, require) {
'use strict'

const { h } = require('./runtime.cjs')
const { beacon } = require('./beacon.cjs')
const host = require('./host/index.cjs')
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
    const registry = host.extensions.createRegistry()

    /** 记录单个扩展点结果；失败只记诊断，不向宿主抛出，也不影响其他扩展点。 */
    const record = (name, invoke) => {
      const outcome = registry.run(name, invoke)
      const report = (item) => {
        if (item && !item.ok) {
          beacon('register.failed', {
            name,
            reason: item.reason || 'failed',
            message: String(item.message || '').slice(0, 500),
          })
        }
      }
      report(outcome)
      if (outcome && outcome.completion && typeof outcome.completion.then === 'function') {
        outcome.completion.then(report)
      }
      return outcome
    }

    record('locale.register', () => {
      host.extensions.ensure(ctx.locale, 'register', 'locale')
      return ctx.locale.register(NS, { zh: ZH, en: EN })
    })

    record('sidebarRightTabs.register', () => {
      host.extensions.ensure(ctx.sidebarRightTabs, 'register', 'sidebarRightTabs')
      return ctx.sidebarRightTabs.register({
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
      })
    })

    record('slots.inject sidebar.right.pane.tab', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('sidebar.right.pane.tab', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          TermsPanelSafe,
        )
      })
    })

    record('slots.inject sidebar.right.pane.tab.title', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('sidebar.right.pane.tab.title', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          { name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS },
          () => h('span', null, ctx.locale.bind(NS)('tab.title')),
        )
      })
    })

    record('slots.inject conversation.chat.assistant-actions', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.chat.assistant-actions', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.chat.assistant-actions',
            id: 'dsh-terms/collect',
            order: 80,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          CollectAction,
        )
      })
    })

    record('slots.inject conversation.composer.dock', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.composer.dock', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'dsh-terms/dock',
            order: 60,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          DockButton,
        )
      })
    })

    record('slots.inject conversation.chat.selection-actions', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.chat.selection-actions', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.chat.selection-actions',
            id: 'dsh-terms/collect-selection',
            order: 40,
            label: () => ctx.locale.bind(NS)('selection.collect'),
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          SelectionCollect,
        )
      })
    })

    let cleanupRegistered = false
    try {
      if (ctx && typeof ctx.effect === 'function') {
        ctx.effect(() => () => {
          registry.dispose()
        })
        cleanupRegistered = true
      }
    } catch (error) {
      beacon('register.failed', {
        name: 'ctx.effect',
        reason: 'threw',
        message: String((error && error.message) || error).slice(0, 500),
      })
    }

    try {
      const diagnosis = host.capabilities.diagnose(ctx)
      beacon('apply.capabilities', {
        ok: diagnosis.ok,
        unavailable: diagnosis.unavailable,
        registrations: registry.results().map((item) => ({
          name: item.name,
          ok: item.ok,
          reason: item.reason || '',
          pending: Boolean(item.pending),
        })),
      })
    } catch {
      /* 诊断失败不能影响已完成注册的扩展点 */
    }

    beacon('apply.ok')
    // 宿主没有 effect 注册能力时，交回释放函数，保持可清理语义。
    if (!cleanupRegistered) return () => registry.dispose()
  },
}
      },
      "layout.cjs": function (module, exports, require) {
'use strict'

/* ─────────── 布局：纵向树（根在上，向下生长）与子树掌握度统计 ─────────── */

const CARD_W = 200
const CARD_H = 84
const GAP_X = 22
const GAP_Y = 46
const PAD = 28
const ROOT_ID = '__root__'

function buildLayout(terms) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const children = new Map()
  for (const term of terms) {
    const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : ROOT_ID
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid).push(term)
  }
  for (const list of children.values()) {
    list.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || '')))
  }
  const rootTerms = children.get(ROOT_ID) || []
  if (rootTerms.length === 0) return { nodes: [], edges: [], width: 0, height: 0, rootCount: 0 }

  const nodes = []
  const nodeMap = new Map()
  const visited = new Set()
  let cursorX = PAD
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
      const node = { id: term.id, virtual: false, term, depth: 1, x: cursorX, y: PAD + CARD_H + GAP_Y, childIds: [] }
      cursorX += CARD_W + GAP_X
      nodeMap.set(term.id, node)
      nodes.push(node)
      if (!nodeMap.get(ROOT_ID).childIds.includes(term.id)) nodeMap.get(ROOT_ID).childIds.push(term.id)
      if (maxDepth < 1) maxDepth = 1
    }
  }

  const edges = []
  for (const node of nodes) {
    for (const childId of node.childIds) {
      const child = nodeMap.get(childId)
      if (child) edges.push({ from: node, to: child, key: `${node.id}->${childId}` })
    }
  }

  // 每个节点的子树三态统计（含自身）：用于卡片上的 2px 分段掌握条。
  const memo = new Map()
  const counting = new Set()
  const tally = (id) => {
    if (memo.has(id)) return memo.get(id)
    if (counting.has(id)) return { draft: 0, learning: 0, known: 0, total: 0 }
    counting.add(id)
    const node = nodeMap.get(id)
    const out = { draft: 0, learning: 0, known: 0, total: 0 }
    if (node && !node.virtual && node.term) {
      const status = node.term.status === 'learning' || node.term.status === 'known' ? node.term.status : 'draft'
      out[status] += 1
      out.total += 1
    }
    for (const childId of (node && node.childIds) || []) {
      const sub = tally(childId)
      out.draft += sub.draft
      out.learning += sub.learning
      out.known += sub.known
      out.total += sub.total
    }
    counting.delete(id)
    memo.set(id, out)
    return out
  }
  for (const node of nodes) node.progress = Object.assign({}, tally(node.id))
  // 参与渲染的节点按 y → x 排序，保证命名的 DOM 顺序稳定且便于屏幕阅读器按层读。
  nodes.sort((a, b) => a.y - b.y || a.x - b.x)

  const width = Math.max(CARD_W + 2 * PAD, cursorX - GAP_X + 2 * PAD)
  const height = PAD * 2 + (maxDepth + 1) * CARD_H + maxDepth * GAP_Y
  return { nodes, edges, width, height, rootCount: rootTerms.length }
}

function edgePath(from, to) {
  const x1 = from.x + CARD_W / 2
  const y1 = from.y + CARD_H
  const x2 = to.x + CARD_W / 2
  const y2 = to.y
  const mid = Math.max(18, (y2 - y1) / 2)
  return `M ${x1} ${y1} C ${x1} ${y1 + mid}, ${x2} ${y2 - mid}, ${x2} ${y2}`
}

/** 按视觉宽度截断文本（CJK 记 1em，拉丁/数字约 0.56em），超出追加省略号。 */
function fitLabel(value, maxWidth, fontSize) {
  const text = String(value == null ? '' : value)
  let used = 0
  let out = ''
  for (const ch of Array.from(text)) {
    const code = ch.codePointAt(0)
    const width = code > 0x2e7f ? fontSize : fontSize * 0.58
    if (used + width > maxWidth) return out + '…'
    used += width
    out += ch
  }
  return out
}

module.exports = { CARD_W, CARD_H, GAP_X, GAP_Y, PAD, ROOT_ID, buildLayout, edgePath, fitLabel }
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
  'graph.empty.hint': 'Click “+ Collect” above to type terms, or ✎ under any reply to collect new words from it.',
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
  'selection.exists': '“{term}” is already in the tree — located it (not added twice).',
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
  'node.deleteConfirm': 'Delete this term? Its sub-concepts move to this term’s parent.',
  'node.noSelection': 'Pick a node in the tree to read or improve your note.',
  'error.noWorkspace': 'Cannot locate the workspace directory of this session.',
  'error.load': 'Failed to read the term tree: {detail}',
  'error.save': 'Failed to save: {detail}',
  'error.conflict': 'The term tree changed elsewhere; refreshed to the latest version. Try again.',

  // ── v9 workbench (WS4) additions ──
  'top.subtitle': 'Keys are your new terms · values are your understanding',
  'stats.aria': 'Term status summary',
  'stats.mastery': 'Mastery',
  'top.toggleAside': 'Show / hide the side panel',
  'detail.asideAria': 'Term details sidebar',
  'detail.resizeAria': 'Resize the details sidebar',
  'detail.rootCrumb': 'Root',
  'detail.statusAria': 'Change term status',
  'graph.label': 'Term tree graph',
  'graph.focusBadge': 'Focus',
  'graph.empty.cta': 'Collect the first term',
  'graph.helpAria': 'Tree gestures help',
  'note.unsaved': 'Unsaved changes',
  'note.focusBanner': 'Focus writing · room for you and this note',
  'note.focusExit': 'Back to workbench',
  'index.title': 'Term index',
  'index.search': 'Search terms or notes…',
  'index.clearSearch': 'Clear search',
  'index.filterAria': 'Filter terms by status',
  'index.all': 'All',
  'index.children': '{n} children',
  'index.empty': 'No terms yet. Start from + on the canvas or Collect in the top bar.',
  'index.noMatch': 'No matching terms',
  'collect.subtitle': 'Collect unfamiliar terms into this tree',
  'collect.close': 'Close the collect box',
  'collect.pendingSub': 'From this reply · drag over its text to collect words',
  'collect.stagedLabel': 'Staged',
  'collect.newTerms': 'New terms',
  'collect.newTermsInput': 'Type new terms (one per line, or comma separated)',
  'collect.cancel': 'Cancel',
  'collect.parentHint': 'Choose the parent yourself, even the root',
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
  'graph.empty.hint': '点上方「＋ 收词」手动输入，或在任意回复下点 ✎ 把新名词收进来。',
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
  'selection.exists': '「{term}」已在树里，已帮你定位到它（没有重复添加）。',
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
  'node.deleteConfirm': '删除这个术语？它的子概念会改挂到它的父节点下。',
  'node.noSelection': '点树上的节点，查看并补充你的理解。',
  'error.noWorkspace': '无法定位当前会话的工作区目录。',
  'error.load': '读取术语树失败：{detail}',
  'error.save': '保存失败：{detail}',
  'error.conflict': '术语树刚在别处被修改，已刷新到最新版本，请重试。',

  // ── v9 工作台（WS4）新增 ──
  'top.subtitle': '键是你的新名词 · 值是你的理解',
  'stats.aria': '术语状态统计',
  'stats.mastery': '已掌握率',
  'top.toggleAside': '显示 / 收起右侧边栏',
  'detail.asideAria': '术语详情侧栏',
  'detail.resizeAria': '调整右侧边栏宽度',
  'detail.rootCrumb': '根节点',
  'detail.statusAria': '切换术语状态',
  'graph.label': '术语树关系图',
  'graph.focusBadge': '焦点',
  'graph.empty.cta': '收第一个术语',
  'graph.helpAria': '树图操作说明',
  'note.unsaved': '未保存的修改',
  'note.focusBanner': '专注写作 · 只为你和这段理解留白',
  'note.focusExit': '返回工作台',
  'index.title': '术语索引',
  'index.search': '搜索术语或理解…',
  'index.clearSearch': '清空搜索',
  'index.filterAria': '按状态筛选术语',
  'index.all': '全部',
  'index.children': '{n} 个子概念',
  'index.empty': '还没有术语，从画布上的 ＋ 或顶部「收词」开始。',
  'index.noMatch': '没有符合条件的术语',
  'collect.subtitle': '把不懂的新名词收进当前术语树',
  'collect.close': '关闭收词框',
  'collect.pendingSub': '来自这条回复 · 在正文里拖选要收的词',
  'collect.stagedLabel': '待收词',
  'collect.newTerms': '新术语',
  'collect.newTermsInput': '手动输入新术语（每行一个，或逗号分隔）',
  'collect.cancel': '取消',
  'collect.parentHint': '根节点也要自己选',
}
      },
      "perf/estimate.cjs": function (module, exports, require) {
'use strict'

/**
 * WS3 合成数据估计器（确定性，不用于生产）。
 * 只生成与 Host normalizeDoc 同形的术语树，供 Node 基准/纯布局规模估算使用；
 * 这些样本不代表任何真实用户的术语分布。所有调用方必须标注「合成数据」。
 */

const { termKey } = require('../domain/terms.cjs')

const EPOCH_MS = 1796947200000 // 2026-12-11T00:00:00.000Z
const STEMS = [
  'Promise', 'async', 'await', '闭包', '原型链', '事件循环', 'React.memo', 'useMemo',
  '索引', '事务', '回滚', '隔离级别', '锁', '滑翔机', '节拍', '布局', '缓存', '快照',
  '合并', '冲突', '序列化', '持久化', '幂等', '重试', '超时', '队列', '状态机',
  '生命周期', '渲染', '观测', '基准', '放大', '基线', '内核', '调度', '上下文',
  '切换', '恢复', '归档', '工作流', '管道', '注解', '反射', '代理', '令牌', '流控',
]
const STATUSES = ['draft', 'learning', 'known']

function seededRandom(seed) {
  let state = (Number(seed) >>> 0) || 1
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexToken(rng, length) {
  let out = ''
  while (out.length < length) out += Math.floor(rng() * 65536).toString(16).padStart(4, '0')
  return out.slice(0, length)
}

function uuidLike(rng) {
  const raw = hexToken(rng, 32)
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 32)}`
}

function isoAt(offsetMs) {
  return new Date(EPOCH_MS + offsetMs).toISOString()
}

function makeNote(rng, chars) {
  if (chars <= 0) return ''
  let out = ''
  for (let i = 0; i < chars; i += 1) {
    out += String.fromCharCode(0x4e00 + Math.floor(rng() * 0x5200))
  }
  return out
}

/**
 * 生成 count 个术语的确定性合成文档。
 * @param {object} [options]
 * @param {number} [options.count=100]
 * @param {number} [options.seed=1600000000]
 * @param {number} [options.noteChars=160] 每节点平均笔记字符数（汉字约 3 UTF-8 bytes）
 * @param {number} [options.rootCount=3] 根节点数量；其余按 4 叉广度优先挂树
 * @param {number} [options.rev=41]
 */
function createSyntheticDoc(options) {
  const opts = options || {}
  const count = Number.isInteger(opts.count) && opts.count >= 0 ? opts.count : 100
  const rng = seededRandom(opts.seed == null ? 1600000000 : opts.seed)
  const noteChars = Number.isFinite(opts.noteChars) && opts.noteChars >= 0 ? Math.floor(opts.noteChars) : 160
  const rootCount = Number.isInteger(opts.rootCount) && opts.rootCount > 0 ? opts.rootCount : 3
  const rev = Number.isInteger(opts.rev) && opts.rev >= 0 ? opts.rev : 41
  const terms = []
  for (let i = 0; i < count; i += 1) {
    const stem = STEMS[i % STEMS.length]
    const suffix = i.toString(36)
    let parentId = null
    if (i >= rootCount) parentId = terms[Math.floor((i - rootCount) / 4)].id
    const id = `t_${hexToken(rng, 10)}_${i.toString(36)}`
    const createdAt = isoAt(i * 61000)
    const noteLength = noteChars === 0 ? 0 : Math.max(4, Math.round(noteChars * (0.7 + 0.6 * rng())))
    const quote = `${stem} 的上下文摘录`
    const sessionId = uuidLike(rng)
    const messageId = uuidLike(rng)
    terms.push({
      id,
      term: `${stem}${suffix}${i >= STEMS.length ? `-${(i % 97).toString(36)}` : ''}`,
      aliases: [],
      parentId,
      note: makeNote(rng, noteLength),
      status: STATUSES[Math.floor(rng() * STATUSES.length)],
      sources: [{
        sessionId,
        messageId,
        turn: String(i % 7),
        quote,
      }],
      createdAt,
      updatedAt: createdAt,
    })
  }
  return {
    version: 1,
    rev,
    updatedAt: isoAt(Math.max(0, count - 1) * 61000),
    terms,
  }
}

/** 合成文档的规模/组成统计（字节均按 UTF-8）。 */
function describeSyntheticDoc(doc) {
  const terms = Array.isArray(doc && doc.terms) ? doc.terms : []
  let termChars = 0
  let noteChars = 0
  let noteBytes = 0
  let sourceCount = 0
  let statusCounts = { draft: 0, learning: 0, known: 0 }
  let emptyNotes = 0
  let distinctTerms = new Set()
  const parents = new Set()
  const depths = new Map()
  terms.forEach((term) => {
    termChars += String(term.term || '').length
    const note = String(term.note || '')
    noteChars += note.length
    noteBytes += Buffer.byteLength(note, 'utf8')
    if (!note) emptyNotes += 1
    sourceCount += Array.isArray(term.sources) ? term.sources.length : 0
    if (Object.prototype.hasOwnProperty.call(statusCounts, term.status)) statusCounts[term.status] += 1
    distinctTerms.add(termKey(term.term))
    parents.add(term.parentId == null ? '' : String(term.parentId))
  })
  // 树深：父节点先于子节点生成，按出现顺序递推。
  terms.forEach((term) => {
    const parentDepth = term.parentId == null ? -1 : (depths.get(term.parentId) || 0)
    depths.set(term.id, parentDepth + 1)
  })
  let maxDepth = 0
  depths.forEach((depth) => { if (depth > maxDepth) maxDepth = depth })
  const n = terms.length || 1
  return {
    termCount: terms.length,
    distinctTermCount: distinctTerms.size,
    parentRefCount: parents.size,
    maxDepth,
    avgTermChars: Math.round((termChars / n) * 10) / 10,
    avgNoteChars: Math.round((noteChars / n) * 10) / 10,
    avgNoteBytes: Math.round((noteBytes / n) * 10) / 10,
    emptyNoteCount: emptyNotes,
    sourceCount,
    statusCounts,
  }
}

module.exports = { createSyntheticDoc, describeSyntheticDoc, seededRandom, EPOCH_MS }
      },
      "perf/metrics.cjs": function (module, exports, require) {
'use strict'

/**
 * WS3 纯度量辅助（Node 基准/测试用，不参与客户端运行时）。
 * 字节一律按 UTF-8 计：请求体用紧凑 JSON，落盘用与 Host writeDoc 相同的 pretty JSON。
 */

function utf8Bytes(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return Buffer.byteLength(text == null ? '' : text, 'utf8')
}

/** 与客户端 httpTransport.postTree 一致的请求体字节数：JSON.stringify(payload)。 */
function compactJsonBytes(value) {
  return utf8Bytes(JSON.stringify(value))
}

/** 与 Host writeDoc 一致的磁盘文件字节数：JSON.stringify(doc, null, 2) + '\n'。 */
function prettyDiskBytes(doc) {
  return utf8Bytes(JSON.stringify(doc, null, 2) + '\n')
}

function safeRatio(numerator, denominator) {
  if (typeof numerator !== 'number' || !Number.isFinite(numerator)) return null
  if (typeof denominator !== 'number' || !Number.isFinite(denominator) || denominator <= 0) return null
  return numerator / denominator
}

function round(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** 对一组耗时样本取最小值/均值/中位数/p95，便于对串行 JSON 化开销做稳定量级观察。 */
function durationStats(values) {
  const list = Array.from(values).filter((value) => typeof value === 'number' && Number.isFinite(value))
  if (list.length === 0) return null
  const sorted = list.slice().sort((a, b) => a - b)
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]
  const sum = sorted.reduce((acc, value) => acc + value, 0)
  return {
    count: sorted.length,
    minMs: sorted[0],
    meanMs: sum / sorted.length,
    medianMs: pick(0.5),
    p95Ms: pick(0.95),
    maxMs: sorted[sorted.length - 1],
  }
}

module.exports = {
  utf8Bytes,
  compactJsonBytes,
  prettyDiskBytes,
  safeRatio,
  round,
  durationStats,
}
      },
      "runtime.cjs": function (module, exports, require) {
'use strict'

/**
 * React 运行时适配层：整个 Client 只通过这里拿 React / hooks / h。
 * 浏览器里由 DSH 的模块加载器提供 `react`；单测/构建时由 tools/build-client.mjs 解析这个外部依赖。
 */
const React = require('react')
const { useState, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, useCallback, memo } = React
const h = React.createElement

module.exports = { React, h, useState, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, useCallback, memo }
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

/* 选区来源兼容 facade：宿主私有 DOM 标记与校验规则集中在 host/selectionBridge.cjs。 */
const { selection } = require('./host/index.cjs')

function sourceContainerOf(node) {
  return selection.sourceContainerOf(node)
}

function pendingSelectionText(pending, liveSelection) {
  return selection.pendingSelectionText(pending, liveSelection)
}

module.exports = { sourceContainerOf, pendingSelectionText }
      },
      "session.cjs": function (module, exports, require) {
'use strict'

const { store } = require('./runtime/terms.cjs')
const host = require('./host/index.cjs')

/* 宿主能力兼容 facade：导出保持不变，具体协议集中在 host/ 适配层。 */

const { pickStore, EMPTY_SNAPSHOT } = host.workspace

/** 只有真正调用 Hook 时才加载 React；纯函数 facade 可在 Node 契约测试里直接 require。 */
function runtime() {
  return require('./runtime.cjs')
}

/** 同步解析当前会话的工作区根目录；失败返回 null，结果不抛错。 */
function resolveWorkspaceRoot(scope, sessionId) {
  const result = host.workspace.resolveRoot(scope, sessionId)
  return result.ok ? result.root : null
}

function useWorkspaceRoot(scope, sessionId) {
  const { useMemo, useSyncExternalStore } = runtime()
  const stores = useMemo(() => host.workspace.selectStores(scope), [scope])
  const wsSubscribe = useMemo(
    () => (stores.workspaces ? (listener) => host.workspace.subscribeStore(stores.workspaces, listener) : () => () => {}),
    [stores],
  )
  const wsSnapshot = useMemo(
    () => (stores.workspaces ? () => host.workspace.readSnapshot(stores.workspaces) : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const sessSubscribe = useMemo(
    () => (stores.sessions ? (listener) => host.workspace.subscribeStore(stores.sessions, listener) : () => () => {}),
    [stores],
  )
  const sessSnapshot = useMemo(
    () => (stores.sessions ? () => host.workspace.readSnapshot(stores.sessions) : () => EMPTY_SNAPSHOT),
    [stores],
  )
  const wsState = useSyncExternalStore(wsSubscribe, wsSnapshot)
  const sessState = useSyncExternalStore(sessSubscribe, sessSnapshot)
  return useMemo(() => host.workspace.rootFromStates(wsState, sessState, sessionId).root, [wsState, sessState, sessionId])
}

function useTermsDoc(cwd) {
  const { useSyncExternalStore } = runtime()
  useSyncExternalStore(store.subscribe, store.getVersion)
  return cwd ? store.ensure(cwd) : null
}

/** 订阅会话目录，拿到每个会话面向用户的标题（用于展示「来源会话」）。 */
function useSessionsById(scope) {
  const { useMemo, useSyncExternalStore } = runtime()
  const sessionsStore = useMemo(() => host.workspace.selectStores(scope).sessions, [scope])
  const subscribe = useMemo(
    () => (sessionsStore ? (listener) => host.workspace.subscribeStore(sessionsStore, listener) : () => () => {}),
    [sessionsStore],
  )
  const getSnapshot = useMemo(
    () => (sessionsStore ? () => host.workspace.readSnapshot(sessionsStore) : () => EMPTY_SNAPSHOT),
    [sessionsStore],
  )
  const state = useSyncExternalStore(subscribe, getSnapshot)
  return host.session.byIdFrom(state) || EMPTY_SNAPSHOT.byId
}

function sessionLabel(sessionsByIdOrTranslate, idOrSessionsById, maybeId) {
  // 同样容忍面板先传翻译函数；标题只依赖会话目录，与语言无关。
  if (typeof sessionsByIdOrTranslate === 'function') return host.session.labelFrom(idOrSessionsById, maybeId)
  return host.session.labelFrom(sessionsByIdOrTranslate, idOrSessionsById)
}

/**
 * 跳转到某个会话；失败返回 {ok:false,error} 供界面提示，不影响术语树。
 * 兼容旧签名 (scope, sessionId) 与新面板的 (t, scope, sessionId)：首参为翻译函数时忽略它。
 */
function jumpToSession(scopeOrTranslate, scopeOrSessionId, maybeSessionId) {
  const translatedCall = typeof scopeOrTranslate === 'function'
  const scope = translatedCall ? scopeOrSessionId : scopeOrTranslate
  const sessionId = translatedCall ? maybeSessionId : scopeOrSessionId
  return host.session.jump(scope, sessionId)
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
      "state/lifecycle.cjs": function (module, exports, require) {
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
