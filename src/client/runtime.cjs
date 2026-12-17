'use strict'

/**
 * React 运行时适配层：整个 Client 只通过这里拿 React / hooks / h。
 * 浏览器里由 DSH 的模块加载器提供 `react`；单测/构建时由 tools/build-client.mjs 解析这个外部依赖。
 */
const React = require('react')
const { useState, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, useCallback, memo } = React
const h = React.createElement

module.exports = { React, h, useState, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, useCallback, memo }
