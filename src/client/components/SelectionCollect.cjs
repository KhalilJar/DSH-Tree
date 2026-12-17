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
