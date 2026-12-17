'use strict'

/* ─────────── 布局：纵向树（根在上，向下生长） ─────────── */

const CARD_W = 164
const CARD_H = 54
const GAP_X = 16
const GAP_Y = 30
const PAD = 18
const ROOT_ID = '__root__'

function buildLayout(terms) {
  const byId = new Map(terms.map((term) => [term.id, term]))
  const children = new Map()
  for (const term of terms) {
    const pid = term.parentId && byId.has(term.parentId) ? term.parentId : ROOT_ID
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid).push(term)
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        String(a.term || '').localeCompare(String(b.term || '')),
    )
  }
  const rootTerms = children.get(ROOT_ID) || []
  if (rootTerms.length === 0) return { nodes: [], edges: [], width: 0, height: 0, rootCount: 0 }

  const nodes = []
  const nodeMap = new Map()
  const visited = new Set()
  let cursorX = 0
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
      const node = {
        id: term.id,
        virtual: false,
        term,
        depth: 1,
        x: cursorX,
        y: PAD + CARD_H + GAP_Y,
        childIds: [],
      }
      cursorX += CARD_W + GAP_X
      nodeMap.set(term.id, node)
      nodes.push(node)
      if (!nodeMap.get(ROOT_ID).childIds.includes(term.id)) nodeMap.get(ROOT_ID).childIds.push(term.id)
    }
  }

  const edges = []
  for (const node of nodes) {
    for (const childId of node.childIds) {
      const child = nodeMap.get(childId)
      if (child) edges.push({ from: node, to: child, key: `${node.id}->${childId}` })
    }
  }
  // 兜底节点：从虚拟根直接连一条
  for (const node of nodes) {
    if (!node.virtual && node.depth === 1 && !edges.some((edge) => edge.to.id === node.id) && node.id !== ROOT_ID) {
      const rootNode = nodeMap.get(ROOT_ID)
      if (rootNode && !rootNode.childIds.includes(node.id)) {
        rootNode.childIds.push(node.id)
        edges.push({ from: rootNode, to: node, key: `${rootNode.id}->${node.id}` })
      }
    }
  }

  const width = Math.max(CARD_W + 2 * PAD, cursorX - GAP_X + 2 * PAD)
  const height = PAD * 2 + (maxDepth + 1) * CARD_H + maxDepth * GAP_Y
  return { nodes, edges, width, height, rootCount: rootTerms.length }
}

function edgePath(from, to) {
  const x1 = from.x + CARD_W / 2
  const y1 = from.y + CARD_H
  const x2 = to.x + CARD_W / 2
  const y2 = to.y
  const mid = Math.max(16, (y2 - y1) / 2)
  return `M ${x1} ${y1} C ${x1} ${y1 + mid}, ${x2} ${y2 - mid}, ${x2} ${y2}`
}

module.exports = { CARD_W, CARD_H, GAP_X, GAP_Y, PAD, ROOT_ID, buildLayout, edgePath }
