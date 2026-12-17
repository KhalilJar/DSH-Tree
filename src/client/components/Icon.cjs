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
