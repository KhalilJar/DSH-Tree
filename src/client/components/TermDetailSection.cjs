'use strict'

const { h, useMemo } = require('../runtime.cjs')
const { pathOf } = require('../domain/tree.cjs')
const { sessionLabel } = require('../session.cjs')
const { Icon } = require('./Icon.cjs')
const { Tip } = require('./Tip.cjs')

const STATUSES = ['draft', 'learning', 'known']

/**
 * 右栏下舱 / 专注模式：术语详情、显式保存的「我的理解」、三态分段、来源回溯与删除。
 * 所有写操作都回调容器；这里只渲染与分组，不直接触达 store / 网络。
 */
function TermDetailSection(props) {
  const {
    t, doc, selected, detailOpen, noteFocus, noteDraft, sessionsById, noteAreaRef,
    onNoteChange, onToggleNoteFocus, onSaveNote, onSetStatus, onToggleFocus, onJumpSource, onStartAddChild, onDelete, onCollapse, onExpand,
  } = props
  const selectedId = selected ? selected.id : null
  const sourcesKey = selected && Array.isArray(selected.sources) ? JSON.stringify(selected.sources) : ''
  const groups = useMemo(() => {
    const sources = selected && Array.isArray(selected.sources) ? selected.sources : []
    const map = new Map()
    for (const source of sources) {
      const sid = source && source.sessionId ? String(source.sessionId) : ''
      const key = sid || '__unknown__'
      if (!map.has(key)) map.set(key, { key, sid, quotes: [] })
      const group = map.get(key)
      const quote = source && source.quote ? String(source.quote) : ''
      if (quote && !group.quotes.includes(quote) && group.quotes.length < 4) group.quotes.push(quote)
    }
    return Array.from(map.values()).map((group) => Object.assign({}, group, { label: group.sid ? sessionLabel(sessionsById, group.sid) : t('node.sourceUnknown') }))
    // sourcesKey 捕捉 sources 内容变化；sessionsById / t 变化时重算标题。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcesKey, sessionsById, t])

  if (!selected) {
    return h(
      'section',
      { className: 'dt-detail-empty', 'data-dsh-terms-detail': 'empty' },
      h('span', { className: 'dt-detail-empty-art' }, h(Icon, { name: 'note', size: 18, strokeWidth: 1.5 })),
      h('span', null, t('node.noSelection')),
    )
  }

  const status = STATUSES.includes(selected.status) ? selected.status : 'draft'
  const focusId = doc.focusId || null
  const focused = focusId === selected.id
  const dirty = String(noteDraft == null ? '' : noteDraft) !== String(selected.note == null ? '' : selected.note)
  const busy = !!(doc && doc.busy)
  const path = pathOf(doc.terms || [], selected.id)
  const breadcrumb = path.length > 1 ? path.slice(0, -1).join(' › ') : t('detail.rootCrumb')

  if (!detailOpen) {
    return h(
      'section',
      { className: 'dt-detail', 'data-dsh-terms-detail': 'collapsed' },
      h(
        'div',
        { className: 'dt-detail-collapsed' },
        h('span', { className: 'dt-dot', 'data-status': status, 'aria-hidden': 'true' }),
        h('span', { className: 'dt-detail-collapsed-title' }, selected.term),
        h('span', { style: { fontSize: '10.5px', color: 'var(--dt-ink3)', whiteSpace: 'nowrap' } }, t(`status.${status}`)),
        h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-detail-expand': 'true', 'aria-label': t('card.expand'), onClick: onExpand }, h(Icon, { name: 'chevronLeft', size: 14 })),
      ),
    )
  }

  const saveDisabled = busy
  return h(
    'section',
    { className: `dt-detail${noteFocus ? ' is-focus' : ''}`, 'data-dsh-terms-detail': 'true', 'data-dsh-terms-focus-mode': noteFocus ? 'true' : 'false', 'aria-label': selected.term },
    noteFocus
      ? h('div', { className: 'dt-focus-banner' }, h(Icon, { name: 'note', size: 13, style: { color: 'var(--dt-accent)' } }), h('span', null, t('note.focusBanner')), h('span', { style: { flex: '1 1 auto' } }), h('button', { type: 'button', className: 'dt-btn is-sm is-ghost', onClick: onToggleNoteFocus }, h(Icon, { name: 'shrink', size: 12 }), t('note.focusExit')))
      : null,
    h(
      'div',
      { className: 'dt-detail-scroll', 'data-dsh-terms-detail-scroll': 'true' },
      h(
        'div',
        { className: 'dt-detail-head' },
        h(
          'div',
          { className: 'dt-detail-heading' },
          h('div', { className: 'dt-detail-title-row' }, h('span', { className: 'dt-dot', 'data-status': status, style: { width: '8px', height: '8px', boxShadow: 'none' }, 'aria-hidden': 'true' }), h('span', { className: 'dt-detail-title', 'data-dsh-terms-detail-title': 'true' }, selected.term)),
          h('span', { className: 'dt-breadcrumb', 'data-dsh-terms-breadcrumb': 'true' }, breadcrumb),
        ),
        h(
          'div',
          { className: 'dt-detail-actions' },
          h(Tip, { label: t(focused ? 'focus.clear' : 'focus.set') }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-focus-toggle': 'true', 'aria-pressed': focused ? 'true' : 'false', 'aria-label': t(focused ? 'focus.clear' : 'focus.set'), onClick: () => onToggleFocus(selected.id) }, h(Icon, { name: 'target', size: 15 }))),
          h(Tip, { label: t(noteFocus ? 'note.focusOff' : 'note.focusOn') }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-note-focus': 'true', 'aria-pressed': noteFocus ? 'true' : 'false', 'aria-expanded': noteFocus ? 'true' : 'false', 'aria-label': t(noteFocus ? 'note.focusOff' : 'note.focusOn'), onClick: onToggleNoteFocus }, h(Icon, { name: noteFocus ? 'shrink' : 'expand', size: 14 }))),
          h(Tip, { label: t('card.collapse'), align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn is-sm', 'data-dsh-terms-detail-collapse': 'true', 'aria-label': t('card.collapse'), onClick: onCollapse }, h(Icon, { name: 'chevronRight', size: 15 }))),
        ),
      ),
      h(
        'div',
        { className: 'dt-statusbar' },
        h(
          'div',
          { className: 'dt-segment', role: 'group', 'aria-label': t('detail.statusAria') },
          STATUSES.map((key) =>
            h(
              'button',
              { key, type: 'button', className: 'dt-seg', 'data-status': key, 'data-dsh-terms-status': key, 'aria-pressed': status === key ? 'true' : 'false', disabled: busy, onClick: () => { if (status !== key) onSetStatus(key) } },
              h('span', { className: 'dt-seg-dot', 'aria-hidden': 'true' }),
              t(`status.${key}`),
            ),
          ),
        ),
        h(Tip, { label: t(focused ? 'focus.clear' : 'focus.set') }, h('button', { type: 'button', className: 'dt-focusbtn', 'aria-pressed': focused ? 'true' : 'false', 'data-dsh-terms-focus-pill': 'true', onClick: () => onToggleFocus(selected.id) }, h(Icon, { name: 'target', size: 12 }), focused ? t('focus.label') : t('focus.set'))),
      ),
      groups.length > 0
        ? h(
            'div',
            { className: 'dt-sources', 'data-dsh-terms-sources': 'true' },
            h('div', { className: 'dt-sources-head' }, h(Icon, { name: 'arrowUpRight', size: 11 }), t('node.sourceSessions')),
            groups.map((group) =>
              h(
                'div',
                { key: group.key, className: 'dt-source-group', 'data-source-group': group.sid || 'unknown' },
                h(
                  'div',
                  { className: 'dt-source-top' },
                  group.sid
                    ? h('button', { type: 'button', className: 'dt-source-pill', 'data-source-session': group.sid, 'aria-label': `${t('node.jumpTitle')} ${group.label}`, onClick: () => onJumpSource(group.sid) }, h(Icon, { name: 'arrowUpRight', size: 11 }), h('span', null, group.label))
                    : h('span', { className: 'dt-source-pill is-static' }, h(Icon, { name: 'arrowUpRight', size: 11 }), h('span', null, group.label)),
                ),
                group.quotes.map((quote, index) => h('div', { key: `${group.key}-q-${index}`, className: 'dt-source-quote', 'data-source-quote': 'true' }, h('b', null, t('node.sourceQuote')), quote)),
              ),
            ),
          )
        : null,
      h(
        'div',
        { className: 'dt-note-block' },
        h(
          'div',
          { className: 'dt-note-head' },
          h('label', { className: 'dt-note-label', htmlFor: 'dsh-terms-note-input' }, h(Icon, { name: 'note', size: 12, strokeWidth: 1.8 }), t('note.title')),
          h('span', { className: 'dt-note-spacer' }),
          dirty ? h('span', { className: 'dt-note-flag', 'data-dsh-terms-dirty': 'true' }, t('note.unsaved')) : null,
        ),
        h('textarea', {
          id: 'dsh-terms-note-input', ref: noteAreaRef, className: 'dt-textarea dt-note-input', 'data-dsh-terms-note': 'true',
          value: noteDraft == null ? '' : noteDraft, placeholder: t('note.placeholder'), spellCheck: false,
          'aria-label': `${t('note.title')} · ${selected.term}`, 'aria-describedby': 'dsh-terms-note-hint',
          onChange: (event) => onNoteChange(event.target.value),
        }),
      ),
      h(
        'div',
        { className: 'dt-detail-footer' },
        h(
          'div',
          { className: 'dt-detail-buttons' },
          h('button', { type: 'button', className: 'dt-btn is-accent is-primary-save', 'data-dsh-terms-save': 'true', disabled: saveDisabled, title: t('note.saveTip'), onClick: () => onSaveNote() }, h(Icon, { name: busy ? 'loader' : 'check', size: 13, strokeWidth: 2, className: busy ? 'dt-spin' : '' }), busy ? t('note.saving') : t('note.save')),
          h('button', { type: 'button', className: 'dt-btn is-soft', 'data-dsh-terms-known': 'true', disabled: saveDisabled, title: t('note.knownTip'), onClick: () => onSaveNote('known') }, h(Icon, { name: 'check', size: 13, strokeWidth: 2 }), status === 'known' ? t('note.knownDone') : t('note.known')),
          h(Tip, { label: t('node.addChild'), place: 'top' }, h('button', { type: 'button', className: 'dt-btn is-ghost is-sm', 'data-dsh-terms-add-child': 'true', disabled: busy, onClick: onStartAddChild }, h(Icon, { name: 'plus', size: 12, strokeWidth: 2 }), t('node.addChild'))),
          h('span', { style: { flex: '1 1 auto' } }),
          h(Tip, { label: t('node.delete'), align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn is-sm is-danger', 'data-dsh-terms-delete': 'true', 'aria-label': t('node.delete'), disabled: busy, onClick: onDelete }, h(Icon, { name: 'trash', size: 15 }))),
        ),
        h('div', { className: 'dt-shortcut-hint', id: 'dsh-terms-note-hint' }, t('note.shortcutHint')),
      ),
    ),
  )
}

module.exports = { TermDetailSection }
