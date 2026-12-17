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
