#!/usr/bin/env node
/**
 * WS3 渲染隔离度量（真实 React 18 + jsdom；不安装依赖、不访问网络）。
 *
 * 使用已存在的 react / react-dom / jsdom（默认找仓库 _diag/harness/node_modules 与
 * ~/.dsh/profiles/node_modules；可用 WS3_NODE_MODULES 指定）。测量对象是当前工作区的
 * 真实 TermGraph 组件，数据是确定性合成树。渲染次数来自 TermGraph 自带的
 * window.__DSH_TERMS_RENDER_LOG__ 探针 + React.Profiler；jsdom 不等于真实浏览器
 * 布局/绘制/帧率，耗时只作量级参考。
 *
 * 用法：node tools/bench-render-ws3.mjs                 Markdown
 *       node tools/bench-render-ws3.mjs --json        JSON
 *       node tools/bench-render-ws3.mjs --sizes=100,500
 */
import path from 'node:path'
import os from 'node:os'
import process from 'node:process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const CWD = 'D:/synthetic/ws3-render'
const SEED = 1600000000
const DEFAULT_SIZES = [100, 500, 1000]
const STAMP = '2026-12-17T00:00:00.000Z'

function dependencyDirs() {
  const dirs = []
  if (process.env.WS3_NODE_MODULES) dirs.push(...process.env.WS3_NODE_MODULES.split(path.delimiter).filter(Boolean))
  dirs.push(
    path.join(ROOT, '_diag', 'harness', 'node_modules'),
    path.join(os.homedir(), '.dsh', 'profiles', 'node_modules'),
    path.join(ROOT, 'node_modules'),
  )
  return dirs
}

function findDependencyHome() {
  for (const dir of dependencyDirs()) {
    const probe = createRequire(path.join(dir, '__ws3_probe__.cjs'))
    try {
      const reactPkg = probe('react/package.json')
      probe.resolve('react-dom/client')
      probe.resolve('jsdom')
      return { dir, versions: { react: reactPkg.version } }
    } catch (error) {
      // 尝试下一个已有依赖目录；不安装任何包。
    }
  }
  return null
}

function parseSizes(argv) {
  const arg = argv.find((item) => item.startsWith('--sizes='))
  if (!arg) return DEFAULT_SIZES
  const sizes = arg.slice('--sizes='.length).split(',').map((item) => Number(item.trim())).filter((item) => Number.isInteger(item) && item > 0)
  return sizes.length ? sizes : DEFAULT_SIZES
}

function invariant(condition, message) {
  if (!condition) throw new Error(`render bench invariant failed: ${message}`)
}

async function run() {
  const found = findDependencyHome()
  if (!found) {
    throw new Error('未找到可用的 react / react-dom / jsdom；请设置 WS3_NODE_MODULES 指向已有 node_modules（本脚本不会安装依赖）')
  }
  const oldNodePath = process.env.NODE_PATH || ''
  process.env.NODE_PATH = oldNodePath ? `${found.dir}${path.delimiter}${oldNodePath}` : found.dir
  const Module = createRequire(import.meta.url)('node:module')
  Module._initPaths()
  const nodeRequire = createRequire(import.meta.url)
  const React = nodeRequire('react')
  const ReactDOMClient = nodeRequire('react-dom/client')
  const { JSDOM } = nodeRequire('jsdom')
  const reactVersion = nodeRequire('react/package.json').version
  const reactDomVersion = nodeRequire('react-dom/package.json').version
  const jsdomVersion = nodeRequire('jsdom/package.json').version
  const act = React.act || nodeRequire('react-dom/test-utils').act

  const dom = new JSDOM('<!doctype html><html><body><div id="ws3-root"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/ws3-render' })
  const win = dom.window
  const globalKeys = [
    'window', 'document', 'navigator', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'Event',
    'MouseEvent', 'WheelEvent', 'KeyboardEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ]
  const savedGlobals = new Map()
  globalKeys.forEach((key) => {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    const value = key === 'window' ? win : key === 'document' ? win.document : key === 'navigator' ? win.navigator : win[key]
    if (value !== undefined) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  win.__DSH_TERMS_RENDER_LOG__ = []

  const { TermGraph } = nodeRequire(path.join(ROOT, 'src', 'client', 'components', 'TermGraph.cjs'))
  const { createSyntheticDoc } = nodeRequire(path.join(ROOT, 'src', 'client', 'perf', 'estimate.cjs'))
  const { round, durationStats } = nodeRequire(path.join(ROOT, 'src', 'client', 'perf', 'metrics.cjs'))

  function takeLog() {
    const log = Array.from(win.__DSH_TERMS_RENDER_LOG__ || [])
    win.__DSH_TERMS_RENDER_LOG__.length = 0
    const nodes = log.filter((entry) => typeof entry === 'string' && entry.startsWith('node:'))
    return {
      total: log.length,
      scenes: log.filter((entry) => entry === 'scene').length,
      nodes: nodes.length,
      nodeIds: nodes.map((entry) => entry.slice(5)),
    }
  }

  async function measureSize(size) {
    const docBase = createSyntheticDoc({ count: size, seed: SEED, noteChars: 160, rev: 41 })
    const terms = docBase.terms
    const totalNodeWrappers = size + 1 // 真实术语 + 1 个虚拟根
    const container = win.document.createElement('div')
    container.setAttribute('data-ws3-mount', String(size))
    win.document.body.appendChild(container)

    let profileSink = null
    const onRender = (id, phase, actualDuration, baseDuration) => {
      if (profileSink) profileSink.push({ phase, actualDuration, baseDuration })
    }
    const t = (key) => String(key)
    const calls = { select: [], focus: [], quickAdd: [] }
    const onSelect = (id) => { calls.select.push(id) }
    const onToggleFocus = (id) => { calls.focus.push(id) }
    const onQuickAdd = (id) => { calls.quickAdd.push(id) }
    const graph = (doc) => React.createElement(
      React.Profiler,
      { id: 'ws3-graph', onRender },
      React.createElement(TermGraph, { doc, t, onSelect, onToggleFocus, onQuickAdd }),
    )

    const root = ReactDOMClient.createRoot(container)
    const phases = {}
    async function mount(doc) {
      profileSink = []
      const before = performance.now()
      await act(async () => { root.render(graph(doc)) })
      const wallMs = performance.now() - before
      const profiles = profileSink || []
      profileSink = null
      return { profiles, wallMs }
    }
    async function rerender(label, doc, fn) {
      takeLog()
      profileSink = []
      const before = performance.now()
      await act(async () => {
        if (fn) await fn()
        else root.render(graph(doc))
      })
      const wallMs = performance.now() - before
      const profiles = profileSink || []
      profileSink = null
      const log = takeLog()
      let profileMs = null
      if (profiles.length) {
        const durations = profiles.map((item) => item.actualDuration)
        profileMs = durations.reduce((sum, value) => sum + value, 0)
      }
      return { log, commits: profiles.length, profileMs, wallMs, profilerPhases: profiles.map((item) => item.phase) }
    }

    // 1. 初始挂载
    const mounted = await mount({ terms, selectedId: null, focusId: null })
    const initialLog = takeLog()
    invariant(initialLog.scenes === 1, `mount renders scene once (got ${initialLog.scenes})`)
    invariant(initialLog.nodes === totalNodeWrappers, `mount renders every node wrapper (${initialLog.nodes} vs ${totalNodeWrappers})`)
    phases.mount = {
      scenes: initialLog.scenes, nodes: initialLog.nodes, nodeWrappers: totalNodeWrappers,
      commits: mounted.profiles.length,
      actualDurationMs: round(mounted.profiles.reduce((sum, item) => sum + item.actualDuration, 0), 3),
      wallMs: round(mounted.wallMs, 3),
    }
    const scroller = container.querySelector('[data-dsh-terms-scroller]')
    invariant(scroller, 'scroller must be mounted')
    const zoomBefore = scroller.getAttribute('data-zoom')

    // 2. 无关父级重渲染：新 doc 对象，但 terms 引用及选择/焦点不变 → memo 应整层跳过
    phases.parentRerender = await rerender('parentRerender', { terms, selectedId: null, focusId: null })

    // 3. Ctrl+滚轮缩放 10 次（外层 zoom state 更新；场景/节点不应重渲染）
    takeLog()
    profileSink = []
    const zoomStates = []
    const zoomProfiles = []
    for (let i = 0; i < 10; i += 1) {
      const deltaY = i % 2 === 0 ? -100 : 100
      const event = new win.WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: 120, clientY: 80, bubbles: true, cancelable: true })
      profileSink = []
      await act(async () => { scroller.dispatchEvent(event) })
      zoomProfiles.push(...(profileSink || []))
      zoomStates.push(scroller.getAttribute('data-zoom'))
    }
    profileSink = null
    const zoomLog = takeLog()
    const zoomChanges = zoomStates.filter((value, index) => index === 0 ? value !== zoomBefore : value !== zoomStates[index - 1]).length
    invariant(zoomChanges === 10, `each ctrl+wheel event should update outer data-zoom (changes=${zoomChanges})`)
    phases.zoomWheel10 = {
      log: zoomLog, actionCount: 10, zoomBefore, zoomStates,
      commits: zoomProfiles.length,
      actualDurationsMs: zoomProfiles.map((item) => item.actualDuration),
    }
    // 收尾：滚回初始方向后点 fit，验证按钮路径同样只更新外层
    await act(async () => { scroller.dispatchEvent(new win.WheelEvent('wheel', { deltaY: -100, ctrlKey: true, clientX: 120, clientY: 80, bubbles: true, cancelable: true })) })
    const fitLog = await rerender('fit', null, () => {
      const fitButton = container.querySelector('[data-dsh-terms-fit]')
      invariant(fitButton, 'fit button should exist')
      fitButton.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    invariant(fitLog.log.total === 0, 'fit click must not rerender scene/nodes')
    phases.fitClick = fitLog

    // 4. 左键拖动平移：pointerdown → pointermove（越过阈值触发外层 dragging state）→ pointerup
    const panStartLeft = scroller.scrollLeft
    const panStartTop = scroller.scrollTop
    takeLog()
    profileSink = []
    await act(async () => {
      scroller.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 120, clientY: 120 }))
    })
    await act(async () => {
      scroller.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 92 }))
    })
    const panDuring = { left: scroller.scrollLeft, top: scroller.scrollTop, cursor: scroller.style.cursor }
    await act(async () => {
      scroller.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 92 }))
    })
    const panProfiles = profileSink || []
    profileSink = null
    const panLog = takeLog()
    invariant(panDuring.left !== panStartLeft || panDuring.top !== panStartTop, 'pointer drag should scroll the scroller')
    phases.panDrag = {
      log: panLog, commits: panProfiles.length,
      actualDurationsMs: panProfiles.map((item) => item.actualDuration),
      scrollBefore: { left: panStartLeft, top: panStartTop }, scrollDuring: panDuring,
      cursorDuring: panDuring.cursor || '',
    }

    // 5. 选中一个叶子节点（外部 store 改 selectedId → 新 doc，terms 引用不变）
    const leaf = terms[terms.length - 1]
    const selectStart = performance.now()
    takeLog()
    profileSink = []
    await act(async () => { root.render(graph({ terms, selectedId: leaf.id, focusId: null })) })
    const selectWall = performance.now() - selectStart
    const selectProfiles = profileSink || []
    profileSink = null
    const selectLog = takeLog()
    invariant(selectLog.scenes === 1, 'selection change should rerender scene wrapper once')
    invariant(selectLog.nodes > 0 && selectLog.nodes < totalNodeWrappers, 'selection should rerender only affected node wrappers')
    phases.selectLeaf = {
      label: leaf.term, log: selectLog, commits: selectProfiles.length,
      actualDurationMs: round(selectProfiles.reduce((sum, item) => sum + item.actualDuration, 0), 3),
      wallMs: round(selectWall, 3),
    }

    // 6. 取消选择（恢复空 activeChain）
    takeLog()
    profileSink = []
    await act(async () => { root.render(graph({ terms, selectedId: null, focusId: null })) })
    const deselectProfiles = profileSink || []
    profileSink = null
    const deselectLog = takeLog()
    invariant(deselectLog.scenes === 1 && deselectLog.nodes === selectLog.nodes, 'deselect should rerender same affected count')
    phases.deselect = {
      log: deselectLog, commits: deselectProfiles.length,
      actualDurationMs: round(deselectProfiles.reduce((sum, item) => sum + item.actualDuration, 0), 3),
    }

    // 7. 设置分类焦点（focusId 改变 → chain 重算，仅相关路径/焦点节点重渲染）
    const focusTerm = terms[Math.floor(terms.length * 0.3)]
    takeLog()
    profileSink = []
    await act(async () => { root.render(graph({ terms, selectedId: null, focusId: focusTerm.id })) })
    const focusProfiles = profileSink || []
    profileSink = null
    const focusLog = takeLog()
    invariant(focusLog.scenes === 1 && focusLog.nodes > 0 && focusLog.nodes < totalNodeWrappers, 'focus change should rerender scene and affected nodes only')
    phases.focusLeaf = {
      label: focusTerm.term, log: focusLog, commits: focusProfiles.length,
      actualDurationMs: round(focusProfiles.reduce((sum, item) => sum + item.actualDuration, 0), 3),
    }

    // 8. 清除焦点
    takeLog()
    profileSink = []
    await act(async () => { root.render(graph({ terms, selectedId: null, focusId: null })) })
    const clearFocusProfiles = profileSink || []
    profileSink = null
    phases.clearFocus = { log: takeLog(), commits: clearFocusProfiles.length }

    // 9. 合法数据更新：terms 换新引用（保存响应更新一个节点）→ layout 重算，全部节点新对象
    const editedTerms = terms.map((term) => term.id === leaf.id ? Object.assign({}, term, { note: `${term.note}；保存更新`, updatedAt: STAMP }) : term)
    takeLog()
    profileSink = []
    const treeStart = performance.now()
    await act(async () => { root.render(graph({ terms: editedTerms, selectedId: null, focusId: null })) })
    const treeWall = performance.now() - treeStart
    const treeProfiles = profileSink || []
    profileSink = null
    const treeLog = takeLog()
    phases.treeUpdate = {
      log: treeLog, commits: treeProfiles.length,
      actualDurationMs: round(treeProfiles.reduce((sum, item) => sum + item.actualDuration, 0), 3),
      wallMs: round(treeWall, 3),
    }

    await act(async () => { root.unmount() })
    container.remove()
    invariant(calls.select.length === 0 && calls.focus.length === 0 && calls.quickAdd.length === 0, 'measurement rerenders should not invoke callbacks')

    const zoomDur = durationStats(phases.zoomWheel10.actualDurationsMs)
    const zoomMedian = zoomDur ? round(zoomDur.medianMs, 3) : null
    return {
      N: size,
      totalNodeWrappers,
      mount: phases.mount,
      parentRerender: {
        scenes: phases.parentRerender.log.scenes, nodes: phases.parentRerender.log.nodes,
        commits: phases.parentRerender.commits, actualDurationMs: round(phases.parentRerender.profileMs || 0, 3),
      },
      zoomWheel10: {
        actionCount: 10, zoomBefore, zoomStates, zoomChanges,
        sceneRenders: phases.zoomWheel10.log.scenes, nodeRenders: phases.zoomWheel10.log.nodes,
        outerCommitsObserved: phases.zoomWheel10.commits,
        profilerMedianMs: zoomMedian,
      },
      fitClick: { scenes: phases.fitClick.log.scenes, nodes: phases.fitClick.log.nodes, commits: phases.fitClick.commits },
      panDrag: {
        sceneRenders: phases.panDrag.log.scenes, nodeRenders: phases.panDrag.log.nodes,
        outerCommitsObserved: phases.panDrag.commits, scrollDuring: phases.panDrag.scrollDuring,
      },
      selectLeaf: {
        term: phases.selectLeaf.label, scenes: phases.selectLeaf.log.scenes, nodes: phases.selectLeaf.log.nodes,
        nodeIds: phases.selectLeaf.log.nodeIds, commits: phases.selectLeaf.commits,
        actualDurationMs: phases.selectLeaf.actualDurationMs, wallMs: phases.selectLeaf.wallMs,
      },
      deselect: {
        scenes: phases.deselect.log.scenes, nodes: phases.deselect.log.nodes,
        commits: phases.deselect.commits, actualDurationMs: phases.deselect.actualDurationMs,
      },
      focusLeaf: {
        term: phases.focusLeaf.label, scenes: phases.focusLeaf.log.scenes, nodes: phases.focusLeaf.log.nodes,
        nodeIds: phases.focusLeaf.log.nodeIds, commits: phases.focusLeaf.commits,
        actualDurationMs: phases.focusLeaf.actualDurationMs,
      },
      clearFocus: { scenes: phases.clearFocus.log.scenes, nodes: phases.clearFocus.log.nodes, commits: phases.clearFocus.commits },
      treeUpdate: {
        scenes: phases.treeUpdate.log.scenes, nodes: phases.treeUpdate.log.nodes,
        commits: phases.treeUpdate.commits, actualDurationMs: phases.treeUpdate.actualDurationMs, wallMs: phases.treeUpdate.wallMs,
      },
    }
  }

  const args = process.argv.slice(2)
  const jsonOnly = args.includes('--json')
  const sizes = parseSizes(args)
  const rows = []
  for (const size of sizes) rows.push(await measureSize(size))

  // 清理全局，避免影响同进程后续使用（独立 CLI 通常无影响）。
  try { await act(async () => {}) } catch (ignored) { /* noop */ }
  globalKeys.forEach((key) => {
    const descriptor = savedGlobals.get(key)
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else { try { delete globalThis[key] } catch (ignored) { /* noop */ } }
  })
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
  dom.window.close()

  const result = {
    meta: {
      measurementKind: 'Real React render counts in jsdom (synthetic DOM/tree; NOT real browser layout/paint/fps, NOT real device)',
      generatedAt: new Date().toISOString(),
      node: process.version, platform: process.platform, arch: process.arch,
      cpu: (os.cpus()[0] && os.cpus()[0].model) || 'unknown',
      react: reactVersion, reactDom: reactDomVersion, jsdom: jsdomVersion,
      dependenciesFrom: found.dir,
      component: 'src/client/components/TermGraph.cjs (current working tree)',
      seed: SEED, sizes,
      instrument: 'window.__DSH_TERMS_RENDER_LOG__ (scene/node:<id>) + React.Profiler actualDuration',
    },
    rows,
  }
  if (jsonOnly) process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  else process.stdout.write(renderMarkdown(result) + '\n')
}

function renderMarkdown(result) {
  const { meta } = result
  const lines = []
  lines.push('# WS3 渲染隔离实测（真实 React + jsdom 合成 DOM/合成术语树）')
  lines.push('')
  lines.push('> **测量性质（必读）**：在 Node 内用已有 React/ReactDOM 与 jsdom 挂载真实 `TermGraph`，数据为确定性合成术语树。渲染次数来自组件自带的 `window.__DSH_TERMS_RENDER_LOG__` 探针（`scene` / `node:<id>`）与 `React.Profiler`。**jsdom 不是真实浏览器**：没有真实布局/SVG 绘制/合成器/帧率，耗时仅作量级参考。')
  lines.push('')
  lines.push(`- 生成时间（UTC）：${meta.generatedAt}`)
  lines.push(`- 环境：Node ${meta.node} · ${meta.platform}/${meta.arch} · ${meta.cpu}`)
  lines.push(`- 依赖（已存在，未安装）：React ${meta.react} · ReactDOM ${meta.reactDom} · jsdom ${meta.jsdom} · 来自 \`${meta.dependenciesFrom}\``)
  lines.push(`- 被测组件：\`${meta.component}\`；合成参数 seed=${meta.seed}，每词约 160 字合成笔记，三态混合，≤3 根 + 4 叉树。`)
  lines.push('- 术语节点包装数 = 真实术语 N + 1 个虚拟根；实际渲染次数以探针记录为准。')
  lines.push('')
  lines.push('## 1. 各交互路径的场景 / 节点组件重渲染次数')
  lines.push('')
  const rows = []
  for (const r of result.rows) {
    const wrappers = r.totalNodeWrappers
    rows.push([
      r.N, '初始挂载', r.mount.scenes, `${r.mount.nodes} / ${wrappers}`, '—',
    ])
    rows.push([
      r.N, '父级重渲染（新 doc、同 terms/选择/焦点）', r.parentRerender.scenes, `${r.parentRerender.nodes} / ${wrappers}`, `${r.parentRerender.commits} 次外层 commit`,
    ])
    rows.push([
      r.N, 'Ctrl+滚轮缩放 ×10', r.zoomWheel10.sceneRenders, `${r.zoomWheel10.nodeRenders} / ${wrappers}`,
      `data-zoom 10/10 次变化；观察到 ${r.zoomWheel10.outerCommitsObserved} 次 commit`,
    ])
    rows.push([
      r.N, '点击 fit 按钮', r.fitClick.scenes, `${r.fitClick.nodes} / ${wrappers}`, `${r.fitClick.commits} 次外层 commit`,
    ])
    rows.push([
      r.N, '左键拖动平移', r.panDrag.sceneRenders, `${r.panDrag.nodeRenders} / ${wrappers}`,
      `scroll ${Math.round(r.panDrag.scrollDuring.left)},${Math.round(r.panDrag.scrollDuring.top)}；${r.panDrag.outerCommitsObserved} 次外层 commit`,
    ])
    rows.push([
      r.N, '选中叶子节点', r.selectLeaf.scenes, `${r.selectLeaf.nodes} / ${wrappers}`, `terms 引用不变、selectedId 变化`,
    ])
    rows.push([
      r.N, '取消选择', r.deselect.scenes, `${r.deselect.nodes} / ${wrappers}`, 'activeChain 清空',
    ])
    rows.push([
      r.N, '设置焦点', r.focusLeaf.scenes, `${r.focusLeaf.nodes} / ${wrappers}`, 'focusId 变化、terms 引用不变',
    ])
    rows.push([
      r.N, '清除焦点', r.clearFocus.scenes, `${r.clearFocus.nodes} / ${wrappers}`, '—',
    ])
    rows.push([
      r.N, '保存响应更新 1 个节点（terms 新引用）', r.treeUpdate.scenes, `${r.treeUpdate.nodes} / ${wrappers}`, '合法数据变化，layout 重算',
    ])
  }
  lines.push('| N | 交互 | GraphScene 渲染次数 | GraphNode 渲染次数 / 节点总数（含虚拟根） | 说明 |')
  lines.push('| --- | --- | --- | --- | --- |')
  rows.forEach((row) => lines.push(`| ${row.join(' | ')} |`))
  lines.push('')
  const first = result.rows[0]
  const last = result.rows[result.rows.length - 1]
  lines.push('关键读数：')
  lines.push(`- **隔离路径**：缩放 10 次与拖动平移在 N=${first.N}/${last.N} 时 ` +
    `GraphScene 渲染 ${first.zoomWheel10.sceneRenders + first.panDrag.sceneRenders}/${last.zoomWheel10.sceneRenders + last.panDrag.sceneRenders} 次，` +
    `GraphNode 渲染 ${first.zoomWheel10.nodeRenders + first.panDrag.nodeRenders}/${last.zoomWheel10.nodeRenders + last.panDrag.nodeRenders} 次；外层 zoom/滚动确实变化（data-zoom 每次变化、scroll 值变化）。`)
  lines.push(`- **无关父级重渲染**：terms 引用不变时，N=${first.N}/${last.N} 的 GraphScene 与 GraphNode 重渲染均为 ${first.parentRerender.scenes}/${first.parentRerender.nodes} 与 ${last.parentRerender.scenes}/${last.parentRerender.nodes}。`)
  lines.push(`- **选择/焦点变化**：N=${last.N} 时只重渲染 ${last.selectLeaf.nodes} / ${last.focusLeaf.nodes} 个节点包装（含虚拟根），而非 ${last.totalNodeWrappers} 个；GraphScene 渲染 1 次。`)
  lines.push(`- **保存后树数据变化**：terms 变为新数组时 N=${last.N} 仍重渲染全部 ${last.treeUpdate.nodes} / ${last.totalNodeWrappers} 个节点包装（layout 节点对象全部换新）；这是真实数据更新路径，未做结构共享。`)
  lines.push('')
  lines.push('## 2. React.Profiler `actualDuration` 观测（ms；开发版 React + jsdom，仅量级参考）')
  lines.push('')
  lines.push('| N | 初始挂载 actualDuration | 缩放 10 次中每次 commit 中位数 | 父级重渲染 | 选中叶子 | 设置焦点 | 树数据更新 |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- |')
  result.rows.forEach((r) => {
    lines.push(`| ${r.N} | ${r.mount.actualDurationMs} | ${r.zoomWheel10.profilerMedianMs == null ? '—' : r.zoomWheel10.profilerMedianMs} | ${r.parentRerender.actualDurationMs} | ${r.selectLeaf.actualDurationMs} | ${r.focusLeaf.actualDurationMs} | ${r.treeUpdate.actualDurationMs} |`)
  })
  lines.push('')
  lines.push('说明：`actualDuration` 是 React Profiler 报告的本次提交子树耗时，包含 jsdom 下 DOM 属性写入与开发版开销；未测浏览器 layout/paint、SVG 栅格化或输入到下一帧的延迟，不能当作真机帧耗。')
  lines.push('')
  lines.push('## 结论与限制')
  lines.push('')
  lines.push('- 在当前重写后的 `TermGraph` 中，外层 `zoom`/`dragging` state 与滚动更新经过 `memo(GraphScene)`/`memo(GraphNode)` 与稳定 props 隔离：实测缩放/拖动/无关父级重渲染均未触发场景或节点重渲染。')
  lines.push('- 选择/焦点变化只触及 `activeChain`/selected/focused 状态变化的少量节点；但 terms 引用变化（保存响应/加载/冲突刷新）会让 layout 重建并使全部 GraphNode 包装重渲染，仍有优化空间（本轮不改组件）。')
  lines.push('- 未验证真实浏览器（DSH Web GUI/Electron 等）中的 SVG 绘制、布局、滚动合成与手动交互延迟；未验证大规模 N 在真实 DOM 中的内存/GC 与输入响应。')
  lines.push('- React、ReactDOM、jsdom 来自工作区已有依赖目录，仅用于本次观测；未安装任何依赖。探针 `window.__DSH_TERMS_RENDER_LOG__` 是当前组件自带的调试钩子，未改组件代码。')
  return lines.join('\n')
}

run().catch((error) => {
  process.stderr.write(`${error && error.stack ? error.stack : error}\n`)
  process.exitCode = 1
})
