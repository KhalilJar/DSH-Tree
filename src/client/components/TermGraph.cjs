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
