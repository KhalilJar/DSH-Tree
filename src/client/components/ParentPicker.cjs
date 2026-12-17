'use strict'

const { h, useState, useEffect, useMemo, useRef } = require('../runtime.cjs')
const { pathOf } = require('../domain/tree.cjs')
const { Icon } = require('./Icon.cjs')

/**
 * 层级式「挂到」选择器：主题自适应浮层，按父子关系缩进成树，可折叠/展开子树。
 * 收起只影响显示层级，不改真实父子关系；键盘 ↑↓/Home/End 移动，Enter/Space 选择，Esc 关闭。
 */
function ParentPicker(props) {
  const { terms, value, onChange, t } = props
  const [open, setOpen] = useState(false)
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const popupRef = useRef(null)

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const onDown = (event) => {
      const el = wrapRef.current
      if (el && event.target && el.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('touchstart', onDown, true)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('touchstart', onDown, true)
    }
  }, [open])

  const rows = useMemo(() => {
    const byId = new Map(terms.map((term) => [term.id, term]))
    const children = new Map()
    const roots = []
    for (const term of terms) {
      const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : null
      if (pid === null) roots.push(term)
      else {
        if (!children.has(pid)) children.set(pid, [])
        children.get(pid).push(term)
      }
    }
    const order = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || ''))
    roots.sort(order)
    for (const list of children.values()) list.sort(order)
    const out = []
    const seen = new Set()
    const hidden = new Set()
    const hideSubtree = (term) => {
      if (hidden.has(term.id)) return
      hidden.add(term.id)
      for (const kid of children.get(term.id) || []) hideSubtree(kid)
    }
    const walk = (term, depth) => {
      if (seen.has(term.id)) return
      seen.add(term.id)
      const kids = (children.get(term.id) || []).filter((kid) => !seen.has(kid.id))
      out.push({ id: term.id, term: term.term, depth, hasChildren: kids.length > 0 })
      if (collapsedIds.has(term.id)) for (const kid of kids) hideSubtree(kid)
      else for (const kid of kids) walk(kid, depth + 1)
    }
    for (const root of roots) walk(root, 0)
    for (const term of terms) if (!seen.has(term.id) && !hidden.has(term.id)) walk(term, 0)
    return out
  }, [terms, collapsedIds])

  const selectedTerm = value !== null && value !== '' ? terms.find((term) => term.id === value) : null
  const empty = value === null || (value !== '' && !selectedTerm)
  const label = empty ? t('collect.parentPlaceholder') : value === '' ? t('collect.root') : pathOf(terms, value).join(' › ') || selectedTerm.term

  const toggle = (id, event) => {
    if (event) {
      event.preventDefault()
      event.stopPropagation()
    }
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const closeAndFocus = () => {
    setOpen(false)
    const trigger = triggerRef.current
    if (trigger && typeof trigger.focus === 'function') trigger.focus()
  }
  const pick = (next) => {
    onChange(next)
    setOpen(false)
  }
  const optionKeyDown = (event, select, isRoot) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ']
    if (keys.includes(event.key)) {
      if (event.key === 'Enter' || event.key === ' ') {
        if (!isRoot) return
        event.preventDefault()
        pick('')
        return
      }
      event.preventDefault()
      const popup = popupRef.current
      const options = popup ? Array.from(popup.querySelectorAll('[data-picker-option]')) : []
      const index = options.indexOf(event.currentTarget)
      if (index < 0) return
      let next = index
      if (event.key === 'ArrowDown') next = Math.min(options.length - 1, index + 1)
      if (event.key === 'ArrowUp') next = Math.max(0, index - 1)
      if (event.key === 'Home') next = 0
      if (event.key === 'End') next = options.length - 1
      if (options[next] && typeof options[next].focus === 'function') options[next].focus()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeAndFocus()
      return
    }
    if (event.key === 'Tab') setOpen(false)
    void select
  }

  return h(
    'div',
    { ref: wrapRef, className: 'dt-picker', 'data-dsh-terms-picker': 'true' },
    h(
      'button',
      {
        ref: triggerRef, type: 'button', className: 'dt-picker-trigger', 'aria-haspopup': 'listbox', 'aria-expanded': open ? 'true' : 'false',
        'aria-label': t('picker.listLabel'), 'data-dsh-terms-picker-trigger': 'true',
        onClick: () => setOpen((v) => !v),
        onKeyDown: (event) => {
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true) }
          else if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false) }
        },
      },
      h('span', { className: `dt-picker-value${empty ? ' is-placeholder' : ''}` }, label),
      h(Icon, { name: 'chevronDown', size: 13, className: 'dt-picker-chev' }),
    ),
    open
      ? h(
          'div',
          { ref: popupRef, role: 'listbox', 'aria-label': t('picker.listLabel'), className: 'dt-picker-popup', 'data-dsh-terms-picker-popup': 'true' },
          h(
            'div',
            {
              role: 'option', tabIndex: 0, 'aria-selected': value === '' ? 'true' : 'false', 'data-picker-option': 'root', className: 'dt-picker-opt',
              onClick: () => pick(''), onKeyDown: (event) => optionKeyDown(event, t('collect.root'), true),
            },
            h('span', { className: 'dt-picker-caret is-leaf', 'aria-hidden': 'true' }),
            h('span', { className: 'dt-picker-opt-text', style: { fontWeight: 620, display: 'inline-flex', alignItems: 'center', gap: '6px' } }, h(Icon, { name: 'tree', size: 13, strokeWidth: 1.8 }), t('collect.root')),
            value === '' ? h(Icon, { name: 'check', size: 13, className: 'dt-picker-check' }) : null,
          ),
          rows.map((row) => {
            const active = value === row.id
            const isCollapsed = collapsedIds.has(row.id)
            return h(
              'div',
              {
                key: row.id, role: 'option', tabIndex: 0, 'aria-selected': active ? 'true' : 'false', 'data-picker-option': row.id, 'data-depth': row.depth,
                title: pathOf(terms, row.id).join(' › '), className: 'dt-picker-opt', style: { paddingLeft: `${8 + row.depth * 16}px` },
                onClick: () => pick(row.id), onKeyDown: (event) => optionKeyDown(event, row.term, false),
              },
              row.hasChildren
                ? h(
                    'span',
                    {
                      'aria-hidden': 'true', 'data-picker-toggle': row.id, title: t(isCollapsed ? 'picker.expand' : 'picker.collapse'),
                      className: 'dt-picker-caret', onClick: (event) => toggle(row.id, event),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); toggle(row.id, event) }
                      },
                    },
                    h(Icon, { name: isCollapsed ? 'chevronRight' : 'chevronDown', size: 11, strokeWidth: 1.9 }),
                  )
                : h('span', { className: 'dt-picker-caret is-leaf', 'aria-hidden': 'true' }),
              h('span', { className: 'dt-picker-opt-text' }, row.term),
              active ? h(Icon, { name: 'check', size: 13, className: 'dt-picker-check' }) : null,
            )
          }),
        )
      : null,
  )
}

module.exports = { ParentPicker }
