'use strict'

const { h, useEffect, useRef } = require('../runtime.cjs')
const { parseTerms } = require('../domain/terms.cjs')
const { Icon } = require('./Icon.cjs')
const { ParentPicker } = require('./ParentPicker.cjs')

/**
 * 按需收词浮层：画布上不再常驻表单。顶部/索引的 ＋、空树引导、节点悬停 ＋、待收词事件都可打开它。
 * 显式「添加」提交成功后由容器关闭；草稿文本与待收词暂存保留在 store，取消不会丢失。
 */
function CollectPopover(props) {
  const { t, doc, open, text, parentId, textareaRef, onTextChange, onPickParent, onAdd, onUnstage, onClearPending, onClose } = props
  const panelRef = useRef(null)
  useEffect(() => {
    if (!open || !panelRef.current) return
    const panel = panelRef.current
    if (typeof panel.focus === 'function') {
      try { panel.focus({ preventScroll: true }) } catch { /* jsdom / older engines */ }
    }
  }, [open])
  if (!open) return null
  const staged = Array.isArray(doc && doc.staged) ? doc.staged : []
  const pending = doc && doc.pending
  const manual = parseTerms(text || '')
  const cannotAdd = !!(doc && doc.busy) || parentId === null || (manual.length === 0 && staged.length === 0)
  return h(
    'div',
    {
      className: 'dt-pop-layer', 'data-dsh-terms-collect-overlay': 'true',
      onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
    },
    h(
      'section',
      {
        ref: panelRef, tabIndex: -1, role: 'dialog', 'aria-modal': 'true', 'aria-label': t('collect.title'),
        className: 'dt-pop', 'data-dsh-terms-collect-popover': 'true', style: { outline: 'none' },
        onKeyDown: (event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } },
      },
      h(
        'div',
        { className: 'dt-pop-head' },
        h('span', { className: 'dt-pop-icon' }, h(Icon, { name: 'sparkle', size: 16 })),
        h('div', { className: 'dt-pop-titles' }, h('div', { className: 'dt-pop-title' }, t('collect.title')), h('div', { className: 'dt-pop-sub' }, t('collect.subtitle'))),
        h('button', { type: 'button', className: 'dt-iconbtn is-sm dt-pop-close', 'aria-label': t('collect.close'), onClick: onClose }, h(Icon, { name: 'x', size: 14 })),
      ),
      pending
        ? h(
            'div',
            { className: 'dt-pop-pending', 'data-dsh-terms-pending': 'true' },
            h(Icon, { name: 'info', size: 14 }),
            h('div', { className: 'dt-pop-pending-text' }, h('b', null, t('collect.fromMessage')), t('collect.pendingSub')),
            h('button', { type: 'button', className: 'dt-pop-inline-btn', onClick: onClearPending }, t('collect.clearPending')),
          )
        : null,
      staged.length > 0
        ? h(
            'div',
            { className: 'dt-staged', 'data-dsh-terms-staged': 'true' },
            h('span', { className: 'dt-staged-label' }, t('collect.stagedLabel')),
            staged.map((item) =>
              h('span', { key: item.id || item.term, className: 'dt-chip', 'data-staged-term': item.id || item.term, title: item.term }, h('span', null, item.term), h('button', { type: 'button', onClick: () => onUnstage(item.id || item.term), 'aria-label': `${t('collect.unstage')} ${item.term}` }, h(Icon, { name: 'x', size: 10, strokeWidth: 2 }))),
            ),
          )
        : null,
      h(
        'div',
        { className: 'dt-pop-field' },
        h('label', { className: 'dt-pop-label', htmlFor: 'dsh-terms-parent-anchor' }, h(Icon, { name: 'tree', size: 12, strokeWidth: 1.8 }), t('collect.parent'), h('small', null, t('collect.parentHint'))),
        h('div', { id: 'dsh-terms-parent-anchor' }, h(ParentPicker, { terms: doc.terms || [], value: parentId, onChange: onPickParent, t })),
      ),
      parentId === null
        ? h('div', { className: 'dt-pop-note is-warn', role: 'note' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, t('collect.pickParent')))
        : null,
      h(
        'div',
        { className: 'dt-pop-field' },
        h('label', { className: 'dt-pop-label', htmlFor: 'dsh-terms-collect-input' }, h(Icon, { name: 'note', size: 12, strokeWidth: 1.8 }), t('collect.newTerms')),
        h('textarea', {
          id: 'dsh-terms-collect-input', ref: textareaRef, className: 'dt-textarea dt-pop-textarea', rows: 3,
          'data-dsh-terms-collect-input': 'true', value: text, placeholder: t('collect.placeholder'),
          'aria-label': t('collect.newTermsInput'), spellCheck: false,
          onChange: (event) => onTextChange(event.target.value),
          onKeyDown: (event) => {
            if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent && event.nativeEvent.isComposing) return
            event.preventDefault()
            if (!cannotAdd) onAdd()
          },
        }),
      ),
      h(
        'div',
        { className: 'dt-pop-foot' },
        h('span', { className: 'dt-kbd' }, 'Ctrl/⌘ + Enter'),
        h('span', { className: 'dt-pop-foot-spacer' }),
        h('button', { type: 'button', className: 'dt-btn', onClick: onClose }, t('collect.cancel')),
        h('button', { type: 'button', className: 'dt-btn is-accent', 'data-dsh-terms-add-collect': 'true', disabled: cannotAdd, onClick: onAdd }, h(Icon, { name: doc && doc.busy ? 'loader' : 'plus', size: 13, strokeWidth: 2.1, className: doc && doc.busy ? 'dt-spin' : '' }), doc && doc.busy ? t('collect.adding') : t('collect.add')),
      ),
    ),
  )
}

module.exports = { CollectPopover }
