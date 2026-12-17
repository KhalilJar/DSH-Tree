'use strict'

const { h, useState, useEffect, useMemo, useRef } = require('../runtime.cjs')
const { s, color } = require('../styles.cjs')
const { pathOf } = require('../domain/tree.cjs')

/**
 * 层级式「挂到」选择器：弹出层底色/文字随宿主主题，按父子关系缩进成树，带子节点的行可以折叠/展开。
 * 收起的是「显示层级」，不会改变术语树的真实父子关系。
 */
function ParentPicker(props) {
  const { terms, value, onChange, t } = props
  const [open, setOpen] = useState(false)
  const [hoverId, setHoverId] = useState(null)
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const wrapRef = useRef(null)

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
    const order = (a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
      String(a.term || '').localeCompare(String(b.term || ''))
    roots.sort(order)
    for (const list of children.values()) list.sort(order)
    const out = []
    const seen = new Set()
    // 被折叠父节点盖住的整棵子树：不能出现在列表里，也不能被后面的兜底逻辑当成孤儿重新挂到根级。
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
      if (collapsedIds.has(term.id)) {
        for (const kid of kids) hideSubtree(kid)
      } else {
        for (const kid of kids) walk(kid, depth + 1)
      }
    }
    for (const root of roots) walk(root, 0)
    // 数据里有环、孤儿时兜底为顶层，避免任何术语被漏掉
    for (const term of terms) {
      if (!seen.has(term.id) && !hidden.has(term.id)) walk(term, 0)
    }
    return out
  }, [terms, collapsedIds])

  const selectedTerm = value !== null && value !== '' ? terms.find((term) => term.id === value) : null
  const empty = value === null || (value !== '' && !selectedTerm)
  const label = empty
    ? t('collect.parentPlaceholder')
    : value === ''
      ? t('collect.root')
      : pathOf(terms, value).join(' › ') || selectedTerm.term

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

  return h(
    'span',
    { ref: wrapRef, style: s.pickerWrap, 'data-dsh-terms-picker': 'true' },
    h(
      'button',
      {
        type: 'button',
        style: Object.assign({}, s.pickerTrigger, empty ? s.pickerTriggerEmpty : {}),
        'aria-haspopup': 'listbox',
        'aria-expanded': open,
        'aria-label': t('picker.listLabel'),
        'data-dsh-terms-picker-trigger': 'true',
        onClick: () => setOpen((v) => !v),
      },
      h('span', { style: s.pickerText }, label),
      h('span', { style: { fontSize: '10px', opacity: 0.75, flex: '0 0 auto' } }, open ? '▴' : '▾'),
    ),
    open
      ? h(
          'div',
          {
            role: 'listbox',
            'aria-label': t('picker.listLabel'),
            style: s.pickerPopup,
            'data-dsh-terms-picker-popup': 'true',
          },
          h(
            'div',
            {
              role: 'option',
              'aria-selected': value === '',
              'data-picker-option': 'root',
              style: Object.assign({}, s.pickerOption, {
                borderBottom: `1px solid ${color.border}`,
                borderRadius: '4px',
                marginBottom: '3px',
                background: value === '' ? color.accentSoft : hoverId === '__root__' ? color.hover : 'transparent',
              }),
              onMouseEnter: () => setHoverId('__root__'),
              onMouseLeave: () => setHoverId(null),
              onClick: () => {
                onChange('')
                setOpen(false)
              },
            },
            h('span', { style: s.pickerCaretLeaf }),
            h('span', { style: Object.assign({}, s.pickerTermText, { fontWeight: 600 }) }, '🌳 ' + t('collect.root')),
            value === '' ? h('span', { style: s.pickerCheck }, '✓') : null,
          ),
          rows.map((row) => {
            const active = value === row.id
            const isCollapsed = collapsedIds.has(row.id)
            return h(
              'div',
              {
                key: row.id,
                role: 'option',
                'aria-selected': active,
                'data-picker-option': row.id,
                'data-depth': row.depth,
                title: pathOf(terms, row.id).join(' › '),
                style: Object.assign({}, s.pickerOption, {
                  paddingLeft: 6 + row.depth * 16 + 'px',
                  background: active ? color.accentSoft : hoverId === row.id ? color.hover : 'transparent',
                }),
                onMouseEnter: () => setHoverId(row.id),
                onMouseLeave: () => setHoverId(null),
                onClick: () => {
                  onChange(row.id)
                  setOpen(false)
                },
              },
              row.hasChildren
                ? h(
                    'span',
                    {
                      'aria-hidden': 'true',
                      'data-picker-toggle': row.id,
                      title: t(isCollapsed ? 'picker.expand' : 'picker.collapse'),
                      style: s.pickerCaret,
                      onClick: (event) => toggle(row.id, event),
                    },
                    isCollapsed ? '▸' : '▾',
                  )
                : h('span', { style: s.pickerCaretLeaf }),
              h('span', { style: s.pickerTermText }, row.term),
              active ? h('span', { style: s.pickerCheck }, '✓') : null,
            )
          }),
        )
      : null,
  )
}

module.exports = { ParentPicker }
