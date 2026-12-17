#!/usr/bin/env node
/**
 * dsh-terms Client 打包器（零依赖）。
 *
 * DSH 的 Web 客户端只加载插件 package.json 里 "./client" 指向的单个脚本，
 * 并且要求它调用 window.__ModuleLoader__.load({ id, factory })。因此源码按职责拆在
 * src/client/**\/*.cjs，由本脚本按 CommonJS 语义拼成根目录的 client.js。
 *
 *   node tools/build-client.mjs           生成 client.js
 *   node tools/build-client.mjs --check   只检查 client.js 是否与源码同步（不写盘）
 *
 * 约定：源码只能 require('react')(由宿主提供) 或相对路径的 .cjs 模块。
 */
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcRoot = path.join(root, 'src', 'client')
const outFile = path.join(root, 'client.js')
const ENTRY = 'index.cjs'
const EXTERNALS = new Set(['react'])
const checkOnly = process.argv.includes('--check')

function fail(message) {
  process.stderr.write(`[build-client] ${message}\n`)
  process.exit(1)
}

function listModules(dir, prefix = '') {
  const found = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) found.push(...listModules(path.join(dir, entry.name), relative))
    else if (entry.isFile() && entry.name.endsWith('.cjs')) found.push(relative)
  }
  return found
}

if (!fs.existsSync(srcRoot)) fail(`missing source directory: ${srcRoot}`)
const ids = listModules(srcRoot).sort()
const idSet = new Set(ids)
if (!idSet.has(ENTRY)) fail(`missing entry module: ${ENTRY}`)

const modules = []
const requirePattern = /\brequire\(\s*(['"])([^'"]+)\1\s*\)/g
for (const id of ids) {
  const source = fs.readFileSync(path.join(srcRoot, ...id.split('/')), 'utf8').replace(/\r\n/g, '\n').trimEnd()
  try {
    // 只做语法校验，不执行模块（不触碰 window / fetch）。
    new vm.Script(`(function (module, exports, require) {\n${source}\n})`, { filename: `src/client/${id}` })
  } catch (error) {
    fail(`syntax error in src/client/${id}: ${error && error.message ? error.message : error}`)
  }
  for (const match of source.matchAll(requirePattern)) {
    const request = match[2]
    if (EXTERNALS.has(request)) continue
    if (!request.startsWith('.')) fail(`src/client/${id}: unsupported external require(${JSON.stringify(request)})`)
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(id), request))
    if (!idSet.has(target)) fail(`src/client/${id}: cannot resolve require(${JSON.stringify(request)}) -> ${target}`)
  }
  modules.push({ id, source })
}

const banner = `/**
 * dsh-terms Client 端 —— 自动生成产物，请勿直接修改本文件。
 * 源码在 src/client/（每个文件一个职责）；改完运行 npm run build:client 重新生成。
 * 构建脚本：tools/build-client.mjs；校验是否最新：npm run check:client。
 *
 * 三个入口：
 *   1. 右栏标签「术语树」——可视化树图：看树、设焦点、写理解、收词
 *   2. 每条 assistant 回复下方的「收词」按钮
 *   3. 输入框上方的「术语」按钮——打开右栏
 *
 * 数据真源在 Host：<工作区>/.dsh/terms/terms.json，本模块只做展示与编辑。
 */

window.__ModuleLoader__.load({
  id: 'dsh-terms',
  factory(require) {
    'use strict'
    const __react = require('react')
    const __modules = {
`

const moduleBlocks = modules
  .map(
    ({ id, source }) =>
      `      ${JSON.stringify(id)}: function (module, exports, require) {\n${source}\n      },`,
  )
  .join('\n')

const runtime = `    }
    const __cache = Object.create(null)

    function __resolve(importer, request) {
      const parts = importer.split('/')
      parts.pop()
      for (const segment of request.split('/')) {
        if (segment === '' || segment === '.') continue
        if (segment === '..') parts.pop()
        else parts.push(segment)
      }
      return parts.join('/')
    }

    function __load(id) {
      const cached = __cache[id]
      if (cached) return cached.exports
      const definition = __modules[id]
      if (!definition) throw new Error('dsh-terms client: unknown module "' + id + '"')
      const module = { exports: {} }
      __cache[id] = module
      const localRequire = (request) => {
        if (request === 'react') return __react
        if (typeof request !== 'string' || request.charAt(0) !== '.') {
          throw new Error('dsh-terms client: external "' + request + '" is not provided')
        }
        return __load(__resolve(id, request))
      }
      definition(module, module.exports, localRequire)
      return module.exports
    }

    return __load('index.cjs')
  },
})
`

const generated = banner + moduleBlocks + '\n' + runtime
const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n') : ''

if (checkOnly) {
  if (current !== generated) {
    fail('client.js is out of date with src/client/**/*.cjs — run: npm run build:client')
  }
  process.stdout.write(`[build-client] OK: ${modules.length} modules, client.js is up to date\n`)
} else {
  fs.writeFileSync(outFile, generated, 'utf8')
  process.stdout.write(`[build-client] wrote client.js (${Buffer.byteLength(generated)} bytes, ${modules.length} modules)\n`)
}
