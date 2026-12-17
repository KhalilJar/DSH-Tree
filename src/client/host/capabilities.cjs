'use strict'

/** 宿主能力探测聚合：只读、安全、可序列化，供入口诊断与降级提示使用。 */
const workspaceBridge = require('./workspaceBridge.cjs')
const sessionBridge = require('./sessionBridge.cjs')
const selectionBridge = require('./selectionBridge.cjs')
const sidebarBridge = require('./sidebarBridge.cjs')
const extensionBridge = require('./extensionBridge.cjs')

const EXTENSION_KEYS = {
  localeRegister: 'extensions.locale.register',
  sidebarRightTabsRegister: 'extensions.sidebarRightTabs.register',
  slotsInject: 'extensions.slots.inject',
  slotsRegister: 'extensions.slots.register',
  effect: 'extensions.effect',
}

function safeCall(run, fallback) {
  try {
    return run()
  } catch {
    return fallback
  }
}

function probeAll(ctx, env) {
  const result = {}
  result['workspace.root'] = safeCall(
    () => workspaceBridge.probe(ctx),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: workspaceBridge.CAPABILITY },
  )
  const session = safeCall(() => sessionBridge.probe(ctx), null)
  result['session.title'] = session && session.title
    ? session.title
    : { available: false, state: 'missing', reason: 'threw', detail: '', capability: sessionBridge.TITLE }
  result['session.jump'] = session && session.jump
    ? session.jump
    : { available: false, state: 'missing', reason: 'threw', detail: '', capability: sessionBridge.JUMP }
  result['sidebar.openTab'] = safeCall(
    () => sidebarBridge.probe(ctx),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: sidebarBridge.CAPABILITY },
  )
  result['selection.dom'] = safeCall(
    () => selectionBridge.probe(env),
    { available: false, state: 'missing', reason: 'threw', detail: '', capability: selectionBridge.CAPABILITY },
  )
  const extensions = safeCall(() => extensionBridge.probe(ctx), {})
  for (const key of Object.keys(EXTENSION_KEYS)) {
    const capability = EXTENSION_KEYS[key]
    result[capability] = extensions && extensions[key]
      ? extensions[key]
      : { available: false, state: 'missing', reason: 'threw', detail: '', capability }
  }
  return result
}

function diagnose(ctx, env) {
  const capabilities = probeAll(ctx, env)
  const unavailable = []
  for (const name of Object.keys(capabilities)) {
    const item = capabilities[name] || {}
    if (!item.available) unavailable.push({ capability: item.capability || name, reason: item.reason || 'unavailable' })
  }
  return { ok: unavailable.length === 0, capabilities, unavailable }
}

module.exports = { probeAll, diagnose }
