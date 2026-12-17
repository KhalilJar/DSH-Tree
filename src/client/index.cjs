'use strict'

const { h } = require('./runtime.cjs')
const { beacon } = require('./beacon.cjs')
const { NS, TAB_ID } = require('./constants.cjs')
const ZH = require('./locales/zh.cjs')
const EN = require('./locales/en.cjs')
const { TermsPanelSafe } = require('./components/TermsPanel.cjs')
const { CollectAction } = require('./components/CollectAction.cjs')
const { DockButton } = require('./components/DockButton.cjs')
const { SelectionCollect } = require('./components/SelectionCollect.cjs')

/* ─────────── 装配 ─────────── */

module.exports = {
  inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
  apply(ctx) {
    beacon('apply.start')
    const disposers = []
    const keep = (disposer) => {
      if (typeof disposer === 'function') disposers.push(disposer)
    }

    const localeDisposer = ctx.locale.register(NS, { zh: ZH, en: EN })
    keep(localeDisposer)

    keep(
      ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_ID,
        priority: 'extension',
        title: () => ctx.locale.bind(NS)('tab.title'),
        guide: [
          {
            id: 'dsh-terms.open',
            order: 30,
            title: () => ctx.locale.bind(NS)('tab.title'),
            description: () => ctx.locale.bind(NS)('guide.desc'),
          },
        ],
      }),
    )

    keep(
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          TermsPanelSafe,
        ),
      ),
    )

    keep(
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          { name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS },
          () => h('span', null, ctx.locale.bind(NS)('tab.title')),
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.chat.assistant-actions', () =>
        ctx.slots.register(
          {
            name: 'conversation.chat.assistant-actions',
            id: 'dsh-terms/collect',
            order: 80,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          CollectAction,
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.composer.dock', () =>
        ctx.slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'dsh-terms/dock',
            order: 60,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          DockButton,
        ),
      ),
    )

    keep(
      ctx.slots.inject('conversation.chat.selection-actions', () =>
        ctx.slots.register(
          {
            name: 'conversation.chat.selection-actions',
            id: 'dsh-terms/collect-selection',
            order: 40,
            label: () => ctx.locale.bind(NS)('selection.collect'),
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          SelectionCollect,
        ),
      ),
    )

    ctx.effect(() => () => {
      for (const disposer of disposers.reverse()) {
        try {
          disposer()
        } catch {
          /* 卸载时忽略单个失败 */
        }
      }
      disposers.length = 0
    })

    beacon('apply.ok')
  },
}
