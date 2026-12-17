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
