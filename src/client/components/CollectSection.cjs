'use strict'

const { h } = require('../runtime.cjs')
const { parseTerms } = require('../domain/terms.cjs')
const { s } = require('../styles.cjs')
const { ParentPicker } = require('./ParentPicker.cjs')

/**
 * 收词卡片（纯展示 + 表单回调，WS1）：待收词框里的划词暂存、手动输入、挂点选择与添加动作。
 * 不读 store、不发请求；父节点默认策略、提交与结果反馈都由容器负责。
 */
function CollectSection(props) {
  const {
    t,
    doc,
    open,
    text,
    parentId,
    textareaRef,
    onTextChange,
    onPickParent,
    onAdd,
    onUnstage,
    onOpen,
    onClose,
  } = props
  if (!open) {
    return h(
      'button',
      {
        type: 'button',
        style: Object.assign({}, s.button, { alignSelf: 'flex-start' }),
        'aria-label': t('collect.expand'),
        'aria-expanded': false,
        onClick: onOpen,
      },
      t('collect.open') + (doc.staged.length > 0 ? ` · ${doc.staged.length}` : ''),
    )
  }
  const cannotAdd = doc.busy || parentId === null || (parseTerms(text).length === 0 && doc.staged.length === 0)
  return h(
    'div',
    { style: s.card },
    h(
      'div',
      { style: s.row },
      h('span', { style: { fontWeight: 600 } }, t('collect.title')),
      h('span', { style: s.muted }, t('collect.parent')),
      h(ParentPicker, {
        terms: doc.terms,
        value: parentId,
        onChange: onPickParent,
        t,
      }),
      h(
        'button',
        {
          type: 'button',
          style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
          'aria-label': t('collect.title') + ' · ' + t('card.collapse'),
          'aria-expanded': true,
          onClick: onClose,
        },
        t('card.collapse') + ' ▾',
      ),
    ),
    doc.pending ? h('div', { style: s.muted }, t('collect.stagedHint')) : null,
    doc.staged.length > 0
      ? h(
          'div',
          { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
          doc.staged.map((item) =>
            h(
              'span',
              {
                key: item.id,
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '2px 4px 2px 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  lineHeight: 1.6,
                  background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14))',
                  color: 'var(--dsw-alias-label-primary, inherit)',
                },
              },
              h('span', null, item.term),
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': t('collect.unstage'),
                  style: {
                    appearance: 'none',
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: '0 4px',
                    fontSize: '13px',
                    lineHeight: 1,
                    opacity: 0.7,
                    fontFamily: 'inherit',
                  },
                  onClick: () => onUnstage(item.id),
                },
                '×',
              ),
            ),
          ),
        )
      : null,
    h('textarea', {
      ref: textareaRef,
      style: Object.assign({}, s.textarea, { minHeight: '64px', maxHeight: '220px', overflowY: 'auto' }),
      value: text,
      placeholder: t('collect.placeholder'),
      onChange: (event) => onTextChange(event.target.value),
      onKeyDown: (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          event.preventDefault()
          onAdd()
        }
      },
    }),
    h(
      'div',
      { style: s.row },
      h(
        'button',
        {
          type: 'button',
          style: s.primary,
          disabled: cannotAdd,
          onClick: onAdd,
        },
        doc.busy ? t('collect.adding') : t('collect.add'),
      ),
      h('span', { style: s.muted }, 'Ctrl/⌘ + Enter'),
    ),
  )
}

module.exports = { CollectSection }
