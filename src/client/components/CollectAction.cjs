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
