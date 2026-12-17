'use strict'

const { h } = require('./runtime.cjs')
const { beacon } = require('./beacon.cjs')
const host = require('./host/index.cjs')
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
    const registry = host.extensions.createRegistry()

    /** 记录单个扩展点结果；失败只记诊断，不向宿主抛出，也不影响其他扩展点。 */
    const record = (name, invoke) => {
      const outcome = registry.run(name, invoke)
      const report = (item) => {
        if (item && !item.ok) {
          beacon('register.failed', {
            name,
            reason: item.reason || 'failed',
            message: String(item.message || '').slice(0, 500),
          })
        }
      }
      report(outcome)
      if (outcome && outcome.completion && typeof outcome.completion.then === 'function') {
        outcome.completion.then(report)
      }
      return outcome
    }

    record('locale.register', () => {
      host.extensions.ensure(ctx.locale, 'register', 'locale')
      return ctx.locale.register(NS, { zh: ZH, en: EN })
    })

    record('sidebarRightTabs.register', () => {
      host.extensions.ensure(ctx.sidebarRightTabs, 'register', 'sidebarRightTabs')
      return ctx.sidebarRightTabs.register({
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
      })
    })

    record('slots.inject sidebar.right.pane.tab', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('sidebar.right.pane.tab', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          TermsPanelSafe,
        )
      })
    })

    record('slots.inject sidebar.right.pane.tab.title', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('sidebar.right.pane.tab.title', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          { name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS },
          () => h('span', null, ctx.locale.bind(NS)('tab.title')),
        )
      })
    })

    record('slots.inject conversation.chat.assistant-actions', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.chat.assistant-actions', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.chat.assistant-actions',
            id: 'dsh-terms/collect',
            order: 80,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          CollectAction,
        )
      })
    })

    record('slots.inject conversation.composer.dock', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.composer.dock', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'dsh-terms/dock',
            order: 60,
            locale: NS,
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          DockButton,
        )
      })
    })

    record('slots.inject conversation.chat.selection-actions', () => {
      host.extensions.ensure(ctx.slots, 'inject', 'slots')
      return ctx.slots.inject('conversation.chat.selection-actions', () => {
        host.extensions.ensure(ctx.slots, 'register', 'slots')
        return ctx.slots.register(
          {
            name: 'conversation.chat.selection-actions',
            id: 'dsh-terms/collect-selection',
            order: 40,
            label: () => ctx.locale.bind(NS)('selection.collect'),
            inject: (sessionId) => ({ sessionId, scope: ctx }),
          },
          SelectionCollect,
        )
      })
    })

    let cleanupRegistered = false
    try {
      if (ctx && typeof ctx.effect === 'function') {
        ctx.effect(() => () => {
          registry.dispose()
        })
        cleanupRegistered = true
      }
    } catch (error) {
      beacon('register.failed', {
        name: 'ctx.effect',
        reason: 'threw',
        message: String((error && error.message) || error).slice(0, 500),
      })
    }

    try {
      const diagnosis = host.capabilities.diagnose(ctx)
      beacon('apply.capabilities', {
        ok: diagnosis.ok,
        unavailable: diagnosis.unavailable,
        registrations: registry.results().map((item) => ({
          name: item.name,
          ok: item.ok,
          reason: item.reason || '',
          pending: Boolean(item.pending),
        })),
      })
    } catch {
      /* 诊断失败不能影响已完成注册的扩展点 */
    }

    beacon('apply.ok')
    // 宿主没有 effect 注册能力时，交回释放函数，保持可清理语义。
    if (!cleanupRegistered) return () => registry.dispose()
  },
}
