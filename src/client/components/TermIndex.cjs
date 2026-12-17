'use strict'

const { h, useMemo, useState } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')

/**
 * 右栏上舱：紧凑索引。搜索（术语/别名）、状态胶囊筛选、双列小卡。
 * 索引是画布的辅助入口，不是新的数据真源；点击卡片只改变选中态。
 */
function TermIndex(props) {
  const { t, terms, selectedId, onSelect, onCollect } = props
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const sorted = useMemo(() => {
    const list = Array.isArray(terms) ? terms : []
    const byId = new Map(list.map((term) => [term.id, term]))
    const children = new Map()
    const roots = []
    const order = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || ''))
    for (const term of list) {
      const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : null
      if (pid === null) roots.push(term)
      else {
        if (!children.has(pid)) children.set(pid, [])
        children.get(pid).push(term)
      }
    }
    roots.sort(order)
    for (const group of children.values()) group.sort(order)
    const rows = []
    const seen = new Set()
    const walk = (term, depth) => {
      if (seen.has(term.id)) return
      seen.add(term.id)
      const kids = (children.get(term.id) || []).filter((kid) => !seen.has(kid.id))
      rows.push({ term, depth, childCount: kids.length, hasNote: !!(term.note && String(term.note).trim()) })
      for (const kid of kids) walk(kid, depth + 1)
    }
    for (const root of roots) walk(root, 0)
    for (const term of list) if (!seen.has(term.id)) rows.push({ term, depth: 0, childCount: 0, hasNote: !!(term.note && String(term.note).trim()) })
    return rows
  }, [terms])
  const counts = useMemo(() => {
    const out = { all: sorted.length, draft: 0, learning: 0, known: 0 }
    for (const row of sorted) if (out[row.term.status] !== undefined) out[row.term.status] += 1
    return out
  }, [sorted])
  const needle = query.trim().toLowerCase()
  const visible = sorted.filter((row) => {
    if (filter !== 'all' && row.term.status !== filter) return false
    if (!needle) return true
    const term = row.term
    return String(term.term || '').toLowerCase().includes(needle) || (Array.isArray(term.aliases) && term.aliases.some((alias) => String(alias || '').toLowerCase().includes(needle)))
  })
  const filters = ['all', 'draft', 'learning', 'known']
  return h(
    'section',
    { className: 'dt-index', 'data-dsh-terms-index': 'true', 'aria-label': t('index.title') },
    h(
      'div',
      { className: 'dt-index-head' },
      h('h3', { className: 'dt-index-title' }, t('index.title')),
      h('span', { className: 'dt-index-count' }, `${counts.all}`),
      h('span', { style: { flex: '1 1 auto' } }),
      h('button', { type: 'button', className: 'dt-iconbtn is-sm is-active', 'data-dsh-terms-index-collect': 'true', onClick: onCollect, 'aria-label': t('collect.title') }, h(Icon, { name: 'plus', size: 14, strokeWidth: 2 })),
    ),
    h(
      'div',
      { className: 'dt-search' },
      h('span', { className: 'dt-search-icon', 'aria-hidden': 'true' }, h(Icon, { name: 'search', size: 13 })),
      h('input', {
        type: 'search', className: 'dt-search-input', value: query, 'data-dsh-terms-search': 'true',
        placeholder: t('index.search'), 'aria-label': t('index.search'), spellCheck: false,
        onChange: (event) => setQuery(event.target.value),
        onKeyDown: (event) => { if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery('') } },
      }),
      query ? h('button', { type: 'button', className: 'dt-search-clear', onClick: () => setQuery(''), 'aria-label': t('index.clearSearch') }, h(Icon, { name: 'x', size: 11, strokeWidth: 2 })) : null,
    ),
    h(
      'div',
      { className: 'dt-filters', role: 'group', 'aria-label': t('index.filterAria') },
      filters.map((key) =>
        h(
          'button',
          { key, type: 'button', className: 'dt-filter', 'aria-pressed': filter === key ? 'true' : 'false', 'data-index-filter': key, onClick: () => setFilter(key) },
          key === 'all' ? null : h('span', { className: 'dt-dot', 'data-status': key, style: { width: '6px', height: '6px', boxShadow: 'none' }, 'aria-hidden': 'true' }),
          key === 'all' ? t('index.all') : t(`status.${key}`),
          h('b', null, String(counts[key])),
        ),
      ),
    ),
    h(
      'div',
      { className: 'dt-index-list', 'data-dsh-terms-index-list': 'true' },
      visible.length === 0
        ? h('div', { className: 'dt-index-empty' }, sorted.length === 0 ? t('index.empty') : t('index.noMatch'))
        : visible.map(({ term, childCount, hasNote }) =>
            h(
              'button',
              {
                key: term.id, type: 'button', className: 'dt-card', 'data-term-card': term.id,
                'aria-pressed': selectedId === term.id ? 'true' : 'false',
                onClick: () => onSelect(term.id),
              },
              h(
                'span',
                { className: 'dt-card-row' },
                h('span', { className: 'dt-dot', 'data-status': term.status, style: { width: '6px', height: '6px', boxShadow: 'none' }, 'aria-hidden': 'true' }),
                h('span', { className: 'dt-card-title' }, term.term),
              ),
              h(
                'span',
                { className: 'dt-card-meta' },
                h('span', null, t(`status.${term.status}`)),
                childCount > 0 ? h('span', null, `· ${t('index.children', { n: childCount })}`) : null,
                hasNote ? h('b', { className: 'dt-card-note', 'aria-label': t('node.hasNote') }, h(Icon, { name: 'note', size: 10, strokeWidth: 1.8 })) : null,
              ),
            ),
          ),
    ),
  )
}

module.exports = { TermIndex }
