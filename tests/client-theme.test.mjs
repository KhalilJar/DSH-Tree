// 主题语义变量守卫：只允许引用在已安装的 DSH 宿主里真实定义过的 alias。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const clientDir = path.join(root, 'src', 'client')
const styles = fs.readFileSync(path.join(clientDir, 'styles.cjs'), 'utf8')
const sources = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (entry.name.endsWith('.cjs')) sources.push({ name: path.relative(clientDir, full), text: fs.readFileSync(full, 'utf8') })
  }
}
walk(clientDir)

const VERIFIED_HOST_ALIASES = new Set([
  'bg-layer-2', 'bg-layer-3', 'border-l2', 'border-l3', 'button-elevated-fill', 'interactive-bg-hover',
  'label-on-color', 'label-primary', 'label-secondary', 'label-tertiary', 'settings-card-fill',
  'state-business-primary', 'state-error-primary', 'state-success-primary', 'state-warn-primary',
  'tooltip-bg', 'tooltip-label',
])
const BANNED = ['text-primary', 'text-secondary', 'bg-secondary', 'tooltip-label-fake', 'brand', 'danger']

test('样式只引用宿主真实存在的语义 alias（白名单守卫）', () => {
  for (const { name, text } of sources) {
    for (const match of text.matchAll(/--dsw-alias-([a-z0-9-]+)/g)) {
      assert.ok(VERIFIED_HOST_ALIASES.has(match[1]), `${name} 引用了未核实的 alias: ${match[0]}`)
    }
  }
})

test('旧的假 token 不再出现在客户端源码', () => {
  for (const { name, text } of sources) {
    for (const bad of BANNED) {
      assert.ok(!text.includes(`--dsw-alias-${bad}`), `${name} 仍在用不存在的 --dsw-alias-${bad}`)
    }
  }
})

test('基础文字/边框/表面走 label、border、settings-card 语义变量', () => {
  assert.match(styles, /text:\s*'var\(--dsw-alias-label-primary/)
  assert.match(styles, /muted:\s*'var\(--dsw-alias-label-secondary/)
  assert.match(styles, /border:\s*'var\(--dsw-alias-border-l2/)
  assert.match(styles, /surface:\s*'var\(--dsw-alias-settings-card-fill/)
})

test('状态色走宿主 warn/business/success 语义变量且不再写死十六进制', () => {
  const block = styles.slice(styles.indexOf('const STATUS_COLOR'), styles.indexOf('function statusColor'))
  assert.match(block, /draft:[\s\S]*?--dsw-alias-state-warn-primary/)
  assert.match(block, /learning:[\s\S]*?--dsw-alias-state-business-primary/)
  assert.match(block, /known:[\s\S]*?--dsw-alias-state-success-primary/)
  assert.ok(!/#[0-9a-fA-F]{3,8}/.test(block), 'STATUS_COLOR 不应该再包含硬编码色值')
  assert.ok(!/rgba?\(/.test(block), 'STATUS_COLOR 不应该再包含硬编码 rgba')
})
