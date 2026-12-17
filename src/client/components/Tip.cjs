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
