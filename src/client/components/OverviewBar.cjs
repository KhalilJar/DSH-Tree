'use strict'

const { h, useMemo } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')
const { Tip } = require('./Tip.cjs')

/** 顶部总览条：品牌、三态计数、细长总掌握度进度；背景模糊但保持高信息密度。 */
function OverviewBar(props) {
  const { t, doc, asideOpen, onReload, onToggleAside, onOpenCollect } = props
  const stats = useMemo(() => {
    const counts = { total: 0, draft: 0, learning: 0, known: 0 }
    for (const term of (doc && doc.terms) || []) {
      counts.total += 1
      if (term.status === 'known' || term.status === 'learning' || term.status === 'draft') counts[term.status] += 1
    }
    const pct = counts.total === 0 ? 0 : Math.round((counts.known / counts.total) * 100)
    return Object.assign(counts, { pct })
  }, [doc && doc.terms])
  const loading = !!(doc && doc.loading)
  const statuses = ['draft', 'learning', 'known']
  return h(
    'header',
    { className: 'dt-top', 'data-dsh-terms-top': 'true' },
    h(
      'div',
      { className: 'dt-brand' },
      h('span', { className: 'dt-brand-mark' }, h(Icon, { name: 'tree', size: 17, strokeWidth: 1.8 })),
      h('span', { className: 'dt-brand-text' }, h('span', { className: 'dt-brand-title' }, t('tab.title')), h('span', { className: 'dt-brand-sub' }, t('top.subtitle'))),
    ),
    h('div', { className: 'dt-top-spacer' }),
    h(
      'div',
      { className: 'dt-stats', role: 'group', 'aria-label': t('stats.aria') },
      statuses.map((status) =>
        h(
          'span',
          { key: status, className: 'dt-stat', 'data-stat': status },
          h('span', { className: 'dt-dot', 'data-status': status, 'aria-hidden': 'true' }),
          h('b', null, String(stats[status])),
          h('span', { className: 'dt-stat-label' }, t(`status.${status}`)),
        ),
      ),
    ),
    h(
      'div',
      { className: 'dt-mastery', role: 'group', 'aria-label': `${t('stats.mastery')} ${stats.pct}%` },
      h('span', { className: 'dt-mastery-label' }, t('stats.mastery')),
      h('span', { className: 'dt-mastery-track', 'aria-hidden': 'true' }, h('span', { className: 'dt-mastery-fill', style: { width: `${stats.pct}%` } })),
      h('span', { className: 'dt-mastery-pct' }, `${stats.pct}%`),
    ),
    h(
      'div',
      { className: 'dt-top-actions' },
      h(Tip, { label: t('collect.title'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: 'dt-btn is-accent is-sm', 'data-dsh-terms-open-collect': 'true', onClick: onOpenCollect, 'aria-label': t('collect.title') }, h(Icon, { name: 'plus', size: 13, strokeWidth: 2.1 }), h('span', null, t('action.label')))),
      h(Tip, { label: t('top.toggleAside'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: `dt-iconbtn${asideOpen ? ' is-active' : ''}`, 'aria-pressed': asideOpen ? 'true' : 'false', 'data-dsh-terms-toggle-aside': 'true', onClick: onToggleAside, 'aria-label': t('top.toggleAside') }, h(Icon, { name: 'panel', size: 16 }))),
      h(Tip, { label: t('tree.reload'), place: 'bottom', align: 'end' }, h('button', { type: 'button', className: 'dt-iconbtn', 'data-dsh-terms-reload': 'true', onClick: onReload, disabled: loading, 'aria-label': t('tree.reload') }, h(Icon, { name: 'refresh', size: 15, className: loading ? 'dt-spin' : '' }))),
    ),
  )
}

module.exports = { OverviewBar }
