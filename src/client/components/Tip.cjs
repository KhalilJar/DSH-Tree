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
