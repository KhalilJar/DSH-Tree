'use strict'

/**
 * 浏览器端术语 Store 单例（WS1）。
 * 只有这里把默认仓储绑定到全局 fetch；测试或其他宿主应直接使用 state/store.cjs 的 createTermsStore(deps)。
 */

const { createTermsStore } = require('../state/store.cjs')

const store = createTermsStore()

module.exports = { store }
