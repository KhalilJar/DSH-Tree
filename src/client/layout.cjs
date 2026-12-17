'use strict'

/* ─────────── 布局：纵向树（根在上，向下生长）与子树掌握度统计 ─────────── */

const CARD_W = 200
const CARD_H = 84
const GAP_X = 22
const GAP_Y = 46
const PAD = 28
const ROOT_ID = '__root__'

function buildLayout(terms) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const children = new Map()
  for (const term of terms) {
    const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : ROOT_ID
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid).push(term)
  }
  for (const list of children.values()) {
    list.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.term || '').localeCompare(String(b.term || '')))
  }
  const rootTerms = children.get(ROOT_ID) || []
  if (rootTerms.length === 0) return { nodes: [], edges: [], width: 0, height: 0, rootCount: 0 }

  const nodes = []
  const nodeMap = new Map()
  const visited = new Set()
  let cursorX = PAD
  let maxDepth = 0

  const layoutNode = (id, depth) => {
    if (depth > maxDepth) maxDepth = depth
    const kids = (id === ROOT_ID ? rootTerms : children.get(id) || []).filter((kid) => !visited.has(kid.id))
    const node = {
      id,
      virtual: id === ROOT_ID,
      term: id === ROOT_ID ? null : byId.get(id),
      depth,
      x: 0,
      y: PAD + depth * (CARD_H + GAP_Y),
      childIds: [],
    }
    nodeMap.set(id, node)
    const childNodes = kids.map((kid) => {
      visited.add(kid.id)
      return layoutNode(kid.id, depth + 1)
    })
    node.childIds = childNodes.map((child) => child.id)
    if (childNodes.length === 0) {
      node.x = cursorX
      cursorX += CARD_W + GAP_X
    } else {
      node.x = (childNodes[0].x + childNodes[childNodes.length - 1].x) / 2
    }
    nodes.push(node)
    return node
  }

  layoutNode(ROOT_ID, 0)
  // 数据里有环/孤儿时，兜底单独挂到根下，避免隐藏
  for (const term of terms) {
    if (!visited.has(term.id)) {
      visited.add(term.id)
      const node = { id: term.id, virtual: false, term, depth: 1, x: cursorX, y: PAD + CARD_H + GAP_Y, childIds: [] }
      cursorX += CARD_W + GAP_X
      nodeMap.set(term.id, node)
      nodes.push(node)
      if (!nodeMap.get(ROOT_ID).childIds.includes(term.id)) nodeMap.get(ROOT_ID).childIds.push(term.id)
      if (maxDepth < 1) maxDepth = 1
    }
  }

  const edges = []
  for (const node of nodes) {
    for (const childId of node.childIds) {
      const child = nodeMap.get(childId)
      if (child) edges.push({ from: node, to: child, key: `${node.id}->${childId}` })
    }
  }

  // 每个节点的子树三态统计（含自身）：用于卡片上的 2px 分段掌握条。
  const memo = new Map()
  const counting = new Set()
  const tally = (id) => {
    if (memo.has(id)) return memo.get(id)
    if (counting.has(id)) return { draft: 0, learning: 0, known: 0, total: 0 }
    counting.add(id)
    const node = nodeMap.get(id)
    const out = { draft: 0, learning: 0, known: 0, total: 0 }
    if (node && !node.virtual && node.term) {
      const status = node.term.status === 'learning' || node.term.status === 'known' ? node.term.status : 'draft'
      out[status] += 1
      out.total += 1
    }
    for (const childId of (node && node.childIds) || []) {
      const sub = tally(childId)
      out.draft += sub.draft
      out.learning += sub.learning
      out.known += sub.known
      out.total += sub.total
    }
    counting.delete(id)
    memo.set(id, out)
    return out
  }
  for (const node of nodes) node.progress = Object.assign({}, tally(node.id))
  // 参与渲染的节点按 y → x 排序，保证命名的 DOM 顺序稳定且便于屏幕阅读器按层读。
  nodes.sort((a, b) => a.y - b.y || a.x - b.x)

  const width = Math.max(CARD_W + 2 * PAD, cursorX - GAP_X + 2 * PAD)
  const height = PAD * 2 + (maxDepth + 1) * CARD_H + maxDepth * GAP_Y
  return { nodes, edges, width, height, rootCount: rootTerms.length }
}

function edgePath(from, to) {
  const x1 = from.x + CARD_W / 2
  const y1 = from.y + CARD_H
  const x2 = to.x + CARD_W / 2
  const y2 = to.y
  const mid = Math.max(18, (y2 - y1) / 2)
  return `M ${x1} ${y1} C ${x1} ${y1 + mid}, ${x2} ${y2 - mid}, ${x2} ${y2}`
}

/** 按视觉宽度截断文本（CJK 记 1em，拉丁/数字约 0.56em），超出追加省略号。 */
function fitLabel(value, maxWidth, fontSize) {
  const text = String(value == null ? '' : value)
  let used = 0
  let out = ''
  for (const ch of Array.from(text)) {
    const code = ch.codePointAt(0)
    const width = code > 0x2e7f ? fontSize : fontSize * 0.58
    if (used + width > maxWidth) return out + '…'
    used += width
    out += ch
  }
  return out
}

module.exports = { CARD_W, CARD_H, GAP_X, GAP_Y, PAD, ROOT_ID, buildLayout, edgePath, fitLabel }
