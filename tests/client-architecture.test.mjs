import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const clientDir = path.join(root, 'src/client')
const toPosix = (value) => value.split(path.sep).join('/')

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.cjs') ? [full] : []
  })
}

const files = walk(clientDir).map((full) => toPosix(path.relative(clientDir, full))).sort()
const source = Object.fromEntries(files.map((id) => [id, fs.readFileSync(path.join(clientDir, id), 'utf8')]))

function dependencies(id) {
  const code = source[id].replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return Array.from(code.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g), (match) => match[1])
}

test('架构：客户端模块清单与已删除的旧单体文件', () => {
  assert.equal(files.length, 48)
  assert.equal(fs.existsSync(path.join(clientDir, 'store.cjs')), false)
  assert.equal(fs.existsSync(path.join(clientDir, 'api.cjs')), false)
  for (const id of [
    'domain/terms.cjs', 'domain/tree.cjs', 'domain/status.cjs', 'domain/notes.cjs', 'domain/collection.cjs',
    'data/httpTransport.cjs', 'data/termsRepository.cjs',
    'state/workspaceReducer.cjs', 'state/store.cjs', 'state/lifecycle.cjs', 'runtime/terms.cjs',
    'components/TermGraph.cjs', 'components/CollectSection.cjs', 'components/TermDetailSection.cjs', 'components/ToastFeedback.cjs',
    'components/OverviewBar.cjs', 'components/TermIndex.cjs', 'components/CollectPopover.cjs', 'components/Icon.cjs',
    'design.cjs', 'host/index.cjs', 'host/workspaceBridge.cjs', 'host/selectionBridge.cjs', 'host/extensionBridge.cjs',
    'perf/estimate.cjs', 'perf/metrics.cjs',
  ]) {
    assert.ok(files.includes(id), `缺少模块 ${id}`)
  }
  assert.ok(files.includes('components/TermsPanel.cjs'))
})

test('架构：所有相对 require 都指向存在的文件，依赖图无环', () => {
  const graph = new Map()
  for (const id of files) {
    const deps = dependencies(id)
      .filter((spec) => spec.startsWith('.'))
      .map((spec) => {
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(id), spec.endsWith('.cjs') ? spec : spec + '.cjs'))
        assert.ok(files.includes(resolved), `${id} 引用了不存在的相对模块 ${spec}`)
        return resolved
      })
    graph.set(id, deps)
  }
  const visiting = new Set()
  const visited = new Set()
  const visit = (id, trail) => {
    if (visiting.has(id)) assert.fail(`检测到依赖环：${trail.concat(id).join(' -> ')}`)
    if (visited.has(id)) return
    visiting.add(id)
    for (const dep of graph.get(id)) visit(dep, trail.concat(id))
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of files) visit(id, [])
  assert.equal(visited.size, files.length)
})

test('架构：domain 是纯规则，不依赖 React/DOM/网络/仓储/状态', () => {
  const domainFiles = files.filter((id) => id.startsWith('domain/'))
  assert.deepEqual(domainFiles, ['domain/collection.cjs', 'domain/notes.cjs', 'domain/status.cjs', 'domain/terms.cjs', 'domain/tree.cjs'])
  for (const id of domainFiles) {
    const deps = dependencies(id)
    for (const dep of deps) {
      assert.equal(dep.startsWith('./'), true, `${id} 不应依赖 domain 之外：${dep}`)
      assert.equal(dep.slice(2).includes('/'), false, `${id} 只应依赖同层的 domain 模块：${dep}`)
    }
    const code = source[id]
    for (const pattern of [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bwindow\b/, /\bdocument\b/, /\bStore\b/, /\bDate\b/, /\bMath\.random\b/, /console\./]) {
      assert.equal(pattern.test(code), false, `${id} 出现非纯规则用法 ${pattern}`)
    }
    const exports = code.match(/module\.exports\s*=\s*\{([\s\S]*?)\}/)
    assert.ok(exports, `${id} 需要显式 CommonJS 导出`)
  }
})

test('架构：data 只管传输与协议翻译；只有 httpTransport 直接调用业务 fetch', () => {
  assert.deepEqual(dependencies('data/httpTransport.cjs'), ['../constants.cjs'])
  assert.deepEqual(dependencies('data/termsRepository.cjs'), ['./httpTransport.cjs'])
  assert.match(source['data/httpTransport.cjs'], /fetch\(/)
  assert.equal(/\bfetch\s*\(/.test(source['data/termsRepository.cjs']), false)
  for (const id of files) {
    if (id === 'data/httpTransport.cjs') continue
    const usesFetch = /\bfetch\s*\(/.test(source[id])
    if (id === 'beacon.cjs') {
      assert.equal(usesFetch, true, 'beacon 是独立的诊断上报通道')
    } else {
      assert.equal(usesFetch, false, `${id} 不应绕过 httpTransport 直接 fetch`)
    }
  }
  for (const id of ['beacon.cjs', 'utils.cjs', 'constants.cjs']) {
    const deps = dependencies(id)
    assert.deepEqual(deps.filter((dep) => dep.startsWith('.')), [], `${id} 不应依赖其他客户端模块`)
  }
})

test('架构：state 不碰 UI 与网络传输；store 只通过 repository/domain 编排', () => {
  const storeDeps = dependencies('state/store.cjs')
  for (const dep of storeDeps) {
    assert.equal(dep.startsWith('../components/') || dep.startsWith('../runtime') || dep === 'react' || dep === '../beacon.cjs' || dep === '../session.cjs', false, `store 不应依赖 ${dep}`)
  }
  assert.equal(storeDeps.includes('../data/termsRepository.cjs'), true)
  assert.equal(storeDeps.includes('../data/httpTransport.cjs'), false)
  assert.deepEqual(dependencies('state/workspaceReducer.cjs'), ['../domain/terms.cjs'])
  assert.deepEqual(dependencies('runtime/terms.cjs'), ['../state/store.cjs'])
  for (const id of ['state/store.cjs', 'state/workspaceReducer.cjs', 'runtime/terms.cjs']) {
    const code = source[id]
    for (const pattern of [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bwindow\b/, /\bdocument\b/, /\brequire\(['"]react['"]\)/]) {
      assert.equal(pattern.test(code), false, `${id} 不应出现 ${pattern}`)
    }
  }
  // reducer 不读时钟、不生成随机数、不格式化文案；时间/id/译文由 store 注入。
  assert.equal(/\bDate\b|\bMath\.random\b|console\./.test(source['state/workspaceReducer.cjs']), false)
})

test('架构：组件只通过 runtime 拿 React；展示组件不直接触达 store、仓储或网络', () => {
  assert.deepEqual(dependencies('runtime.cjs'), ['react'])
  const presentational = [
    'components/TermGraph.cjs', 'components/CollectSection.cjs', 'components/TermDetailSection.cjs',
    'components/ToastFeedback.cjs', 'components/ParentPicker.cjs', 'components/Tip.cjs', 'components/PanelBoundary.cjs',
    'components/OverviewBar.cjs', 'components/TermIndex.cjs', 'components/CollectPopover.cjs', 'components/Icon.cjs',
  ]
  for (const id of presentational) {
    const deps = dependencies(id)
    assert.equal(deps.includes('../runtime.cjs'), true, `${id} 应通过 runtime.cjs 获取 h/React`)
    assert.equal(deps.includes('react'), false, `${id} 不应直接 require react`)
    for (const banned of ['../runtime/terms.cjs', '../state/store.cjs', '../data/termsRepository.cjs', '../data/httpTransport.cjs', '../store.cjs', '../api.cjs']) {
      assert.equal(deps.includes(banned), false, `${id} 不应依赖 ${banned}`)
    }
    assert.equal(/\bfetch\s*\(/.test(source[id]), false, `${id} 不应直接 fetch`)
  }
  // 只有入口组件和容器允许拿 store；它们从 runtime/terms 取单例。
  const storeAware = files.filter((id) => dependencies(id).includes('../runtime/terms.cjs') || dependencies(id).includes('./runtime/terms.cjs'))
  assert.deepEqual(storeAware, ['components/CollectAction.cjs', 'components/SelectionCollect.cjs', 'components/TermsPanel.cjs', 'session.cjs'])
  // TermsPanel 是容器：只调用 store/domain/session/selection 暴露的意图方法，不直接写文件、不拼 HTTP。
  const panel = source['components/TermsPanel.cjs']
  for (const intent of ['store.addCollected', 'store.saveNote', 'store.setStatus', 'store.stage', 'store.unstage', 'store.commit']) {
    assert.equal(panel.includes(intent), true, `TermsPanel 应通过 ${intent} 完成操作`)
  }
  for (const pattern of [/\bfetch\s*\(/, /\.writeFile\s*\(/, /localStorage/, /sessionStorage/]) {
    assert.equal(pattern.test(panel), false, `TermsPanel 不应出现 ${pattern}`)
  }
})

test('架构：入口只做注册接线；每个文件保持可维护体量', () => {
  const entryDeps = dependencies('index.cjs')
  for (const dep of entryDeps) {
    if (!dep.startsWith('.')) continue
    assert.equal(/^\.\/(state|data|domain)\//.test(dep), false, `index 入口不应直接依赖 ${dep}`)
  }
  assert.equal(entryDeps.some((dep) => dep.includes('../runtime/terms')), false)
  const allowedEntry = new Set(['./runtime.cjs', './beacon.cjs', './constants.cjs', './locales/zh.cjs', './locales/en.cjs', './components/TermsPanel.cjs', './components/CollectAction.cjs', './components/DockButton.cjs', './components/SelectionCollect.cjs', './host/index.cjs'])
  assert.deepEqual(entryDeps.filter((dep) => dep.startsWith('.')).sort(), Array.from(allowedEntry).sort())
  assert.ok(source['index.cjs'].includes("inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs']"))
  assert.ok(source['index.cjs'].includes('ctx.sidebarRightTabs.register('))
  assert.ok(source['index.cjs'].includes("ctx.slots.inject('sidebar.right.pane.tab'"))

  const counts = Object.fromEntries(files.map((id) => [id, source[id].split(/\r?\n/).length]))
  const largest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  assert.equal(largest[0], 'components/TermsPanel.cjs')
  for (const [id, count] of Object.entries(counts)) {
    const limit = id === 'components/TermsPanel.cjs' ? 520 : 420
    assert.ok(count <= limit, `${id} 已有 ${count} 行，超过单文件建议上限 ${limit}，应继续拆分`)
  }
  // TermsPanel 只保留工作台容器编排（~509 行，含布局与无障碍属性）；纯展示区块、宿主桥、性能估算均已独立成模块。
  assert.ok(counts['components/TermsPanel.cjs'] <= 520, 'TermsPanel 容器应保持有界，新的 UI 区块继续放展示组件')
  for (const id of ['components/OverviewBar.cjs', 'components/TermIndex.cjs', 'components/CollectPopover.cjs', 'components/TermDetailSection.cjs', 'components/TermGraph.cjs']) {
    assert.ok(counts[id] <= 420, `${id} 展示组件不应过度膨胀`)
  }
})
