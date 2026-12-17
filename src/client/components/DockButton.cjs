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
