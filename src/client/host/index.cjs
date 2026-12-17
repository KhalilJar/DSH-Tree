'use strict'

/** 宿主适配层统一出口：业务/展示只通过这里的语义接口接触宿主。 */
module.exports = {
  helpers: require('./probe.cjs'),
  workspace: require('./workspaceBridge.cjs'),
  session: require('./sessionBridge.cjs'),
  selection: require('./selectionBridge.cjs'),
  sidebar: require('./sidebarBridge.cjs'),
  extensions: require('./extensionBridge.cjs'),
  capabilities: require('./capabilities.cjs'),
}
