'use strict'

const { h } = require('../runtime.cjs')
const { color, statusColor, s } = require('../styles.cjs')
const { pathOf } = require('../domain/tree.cjs')
const { sessionLabel } = require('../session.cjs')

/**
 * 节点详情与「我的理解」编辑区（纯展示 + 表单回调，WS1）。
 * 显式保存：点「保存」/「保存并标记已掌握」或容器快捷键；本组件不自动提交、不读 store、不发请求、不弹提示。
 */
function TermDetailSection(props) {
  const {
    t,
    doc,
    selected,
    detailOpen,
    noteFocus,
    noteDraft,
    sessionsById,
    noteAreaRef,
    onNoteChange,
    onToggleNoteFocus,
    onSaveNote,
    onSetStatus,
    onToggleFocus,
    onJumpSource,
    onStartAddChild,
    onDelete,
    onCollapse,
    onExpand,
  } = props

  if (!selected) {
    return h('div', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t('node.noSelection'))
  }

  if (!detailOpen) {
    return h(
      'div',
      {
        style: Object.assign({}, s.card, { flexDirection: 'row', alignItems: 'center', gap: '8px', padding: '7px 9px' }),
        'data-dsh-terms-detail': 'collapsed',
      },
      h('span', {
        style: { width: '8px', height: '8px', borderRadius: '50%', background: statusColor(selected.status), flex: '0 0 auto' },
      }),
      h(
        'span',
        { style: { fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } },
        selected.term,
      ),
      h('span', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t(`status.${selected.status}`)),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
          'aria-label': t('note.title') + ' · ' + t('card.expand'),
          'aria-expanded': false,
          onClick: onExpand,
        },
        t('card.expand') + ' ▸',
      ),
    )
  }

  const sourceList = Array.isArray(selected.sources) ? selected.sources.filter((src) => src && typeof src === 'object') : []
  const sourceGroups = []
  const quotes = []
  for (const src of sourceList) {
    const sid = typeof src.sessionId === 'string' ? src.sessionId : ''
    if (sid && !sourceGroups.some((group) => group.id === sid)) {
      sourceGroups.push({ id: sid, label: sessionLabel(sessionsById, sid) })
    }
    const text = typeof src.quote === 'string' ? src.quote.trim() : ''
    if (text && quotes.indexOf(text) === -1) quotes.push(text)
  }
  if (quotes.length > 4) quotes.length = 4

  return h(
    'div',
    {
      style: noteFocus
        ? Object.assign({}, s.card, { flex: '1 1 auto', minHeight: 0, overflowY: 'auto' })
        : s.card,
      'data-dsh-terms-detail': 'true',
    },
    h(
      'div',
      { style: s.row },
      h('span', { style: { fontWeight: 600, fontSize: '13px', wordBreak: 'break-word' } }, selected.term),
      h(
        'span',
        {
          style: Object.assign({}, s.muted, {
            flex: '1 1 60px',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }),
        },
        pathOf(doc.terms, selected.id).join(' › '),
      ),
      h(
        'button',
        {
          type: 'button',
          style: s.iconButton,
          'aria-label': t('note.title') + ' · ' + t('card.collapse'),
          'aria-expanded': true,
          onClick: onCollapse,
        },
        t('card.collapse') + ' ▾',
      ),
    ),
    h(
      'div',
      { style: s.row },
      ['draft', 'learning', 'known'].map((status) =>
        h(
          'button',
          {
            key: status,
            type: 'button',
            style: Object.assign(
              {},
              s.iconButton,
              selected.status === status ? { borderColor: statusColor(status), color: color.text, fontWeight: 600 } : {},
            ),
            disabled: doc.busy,
            onClick: () => onSetStatus(status),
          },
          t(`status.${status}`),
        ),
      ),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, {
            marginLeft: 'auto',
            borderColor: doc.focusId === selected.id ? color.accent : color.border,
            color: doc.focusId === selected.id ? color.accent : color.muted,
          }),
          onClick: onToggleFocus,
        },
        doc.focusId === selected.id ? '◉ ' + t('focus.label') : '◎ ' + t('focus.set'),
      ),
    ),
    sourceList.length > 0
      ? h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              borderLeft: `2px solid ${color.border}`,
              paddingLeft: '8px',
            },
            'data-dsh-terms-sources': 'true',
          },
          h(
            'div',
            { style: Object.assign({}, s.row, { gap: '5px' }) },
            h('span', { style: s.muted }, t('node.sourceSessions') + '：'),
            sourceGroups.length > 0
              ? sourceGroups.map((group) =>
                  h(
                    'button',
                    {
                      key: group.id,
                      type: 'button',
                      style: s.sourceChip,
                      title: t('node.jumpTitle') + '\n' + group.id,
                      'data-source-session': group.id,
                      onClick: () => onJumpSource({ sessionId: group.id }),
                    },
                    h('span', { 'aria-hidden': 'true' }, '↗'),
                    h(
                      'span',
                      { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '220px' } },
                      group.label,
                    ),
                  ),
                )
              : h('span', { style: s.muted }, t('node.sourceUnknown')),
          ),
          quotes.map((quote, index) =>
            h(
              'div',
              {
                key: 'quote-' + index,
                style: {
                  color: color.muted,
                  fontSize: '11.5px',
                  lineHeight: 1.5,
                  maxHeight: '54px',
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                },
              },
              `${t('node.sourceQuote')}：${quote}`,
            ),
          ),
        )
      : null,
    h(
      'div',
      { style: Object.assign({}, s.row, { justifyContent: 'space-between' }) },
      h('span', { style: Object.assign({}, s.muted) }, t('note.title') + (noteFocus ? ' · ' + selected.term : '')),
      noteFocus
        ? h(
            'button',
            { type: 'button', style: s.iconButton, 'aria-expanded': true, onClick: () => onToggleNoteFocus(false) },
            t('note.focusOff'),
          )
        : h(
            'button',
            { type: 'button', style: s.iconButton, 'aria-expanded': false, onClick: () => onToggleNoteFocus(true) },
            t('note.focusOn'),
          ),
    ),
    h('textarea', {
      ref: noteAreaRef,
      'aria-label': t('note.title') + ' · ' + selected.term,
      style: noteFocus
        ? Object.assign({}, s.textarea, {
            flex: '1 1 auto',
            minHeight: '120px',
            height: 'auto',
            maxHeight: 'none',
            resize: 'none',
            overflowY: 'auto',
          })
        : Object.assign({}, s.textarea, { minHeight: '150px', resize: 'vertical', overflowY: 'auto' }),
      value: noteDraft,
      placeholder: t('note.placeholder'),
      onChange: (event) => onNoteChange(event.target.value),
    }),
    h(
      'div',
      { style: s.row },
      h(
        'button',
        {
          type: 'button',
          style: s.primary,
          disabled: doc.busy,
          title: t('note.saveTip'),
          onClick: () => onSaveNote('save'),
        },
        doc.busy ? t('note.saving') : t('note.save'),
      ),
      h(
        'button',
        {
          type: 'button',
          style: s.noteKnown,
          disabled: doc.busy,
          title: t('note.knownTip'),
          'data-dsh-terms-known': 'true',
          onClick: () => onSaveNote('known'),
        },
        selected.status === 'known' ? t('note.knownDone') : t('note.known'),
      ),
      h('button', { type: 'button', style: s.iconButton, onClick: onStartAddChild }, t('node.addChild')),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, { marginLeft: 'auto', color: color.danger }),
          disabled: doc.busy,
          onClick: onDelete,
        },
        t('node.delete'),
      ),
    ),
    h('div', { style: Object.assign({}, s.muted, { fontSize: '11px', lineHeight: 1.4 }) }, t('note.shortcutHint')),
  )
}

module.exports = { TermDetailSection }
