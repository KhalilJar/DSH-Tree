/**
 * dsh-terms Client 端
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
    const React = require('react')
    const { useState, useEffect, useMemo, useRef, useSyncExternalStore, useCallback } = React
    const h = React.createElement

    const NS = 'dsh-terms'
    const TAB_ID = 'dsh-terms'
    const API_TREE = '/api/dsh-terms/tree'

    /* ─────────── 诊断信标（排查客户端加载/渲染问题用，可随时删） ─────────── */
    const BEACON = '/api/dsh-terms/beacon'
    const BUILD = 'v8-notes'
    if (typeof window !== 'undefined') beacon('module.load')
    function beacon(label, data) {
      try {
        fetch(BEACON, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-dsh-terms': '1' },
          body: JSON.stringify({ build: BUILD, label, at: new Date().toISOString(), data: data || null }),
        }).catch(() => {})
      } catch {
        /* 信标失败不影响功能 */
      }
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('error', (event) => {
        const message = String((event && event.message) || '')
        if (message.includes('ResizeObserver loop')) return
        const error = event && event.error
        beacon('window.error', {
          message,
          source: String((event && event.filename) || ''),
          line: (event && event.lineno) || 0,
          stack: String((error && error.stack) || (error && error.message) || '').slice(0, 1500),
        })
      })
      window.addEventListener('unhandledrejection', (event) => {
        const reason = event && event.reason
        beacon('window.rejection', {
          message: String((reason && (reason.stack || reason.message)) || reason || '').slice(0, 4000),
        })
      })
    }

    /* ─────────── 文案 ─────────── */

    const ZH = {
      'meta.title': '术语树',
      'meta.description': '把回复里不懂的新名词收成工作区里的知识树：术语是键，你的理解是值。',
      'tab.title': '术语树',
      'guide.desc': '把回复里的新名词收成一颗知识树',
      'action.label': '收词',
      'action.title': '把这条回复里的新名词收进术语树',
      'dock.label': '术语',
      'dock.title': '打开术语树',
      'tree.empty': '还没有术语。点上面的「收词」，把回复里不懂的词挂进来吧。',
      'tree.count': '共 {n} 个术语',
      'tree.reload': '刷新',
      'graph.empty.title': '这棵树还是空的',
      'graph.empty.hint': '在任意一条回复下面点「收词」，或展开「＋ 收词」手动输入。',
      'graph.legend': '状态',
      'graph.root': '全部术语',
      'graph.rootMeta': '{n} 个起始术语',
      'node.hasNote': '有理解',
      'graph.zoomIn': '放大',
      'graph.zoomOut': '缩小',
      'graph.fit': '适应宽度',
      'graph.hint': '滚轮上下滑动 · Shift+滚轮左右 · Ctrl+滚轮缩放 · 双击空白复位',
      'focus.label': '当前焦点',
      'focus.none': '未设焦点 · 请在「挂到」里选择父节点',
      'focus.clear': '取消焦点',
      'focus.set': '设为焦点',
      'collect.title': '收词',
      'collect.open': '＋ 收词',
      'collect.fromMessage': '来自这条回复 · 在正文里拖选要收的词',
      'collect.clearPending': '忽略这条消息',
      'collect.placeholder': '每行一个术语，或用逗号分隔',
      'collect.parent': '挂到',
      'collect.parentPlaceholder': '请选择挂到哪个节点…',
      'collect.stagedHint': '在回复正文里拖选文字：会先进入下面的待收框，再选好「挂到」哪个节点后点添加。',
      'collect.pickParent': '请先选择要挂到哪个节点下（根节点也要自己选）。',
      'collect.unstage': '移出待收框',
      'collect.root': '根节点',
      'collect.add': '添加',
      'collect.adding': '正在添加…',
      'collect.added': '已添加 {n} 个术语',
      'note.title': '我的理解',
      'node.source': '来源原文',
      'node.sourceSessions': '来源会话',
      'node.sourceUnknown': '未记录',
      'node.sourceQuote': '来源原文',
      'node.jumpTitle': '点击跳转到这条来源会话',
      'selection.collect': '收进术语树',
      'selection.tip': '把选中的文字收成一个术语，并记下来源原文',
      'selection.added': '已收录：{term}',
      'selection.exists': '「{term}」已在树里，已补一条来源',
      'note.placeholder': '用自己的话写下它是什么；可以边学边补。',
      'note.save': '保存',
      'note.saving': '保存中…',
      'note.saved': '已保存',
      'note.focusOn': '⤢ 放大写',
      'note.focusOff': '▾ 返回树图',
      'toast.noteSaved': '保存成功 · 我的理解已更新',
      'toast.noteSavedLearning': '保存成功 · 状态自动转为「学习中」',
      'toast.knownSaved': '保存成功 · 已标记为「已掌握」',
      'toast.statusSaved': '保存成功 · 状态改为「{status}」',
      'toast.jumped': '已跳转到来源会话：{title}',
      'toast.jumpFailed': '跳转失败：{detail}',
      'toast.noSession': '这条来源没有记录会话，无法跳转。',
      'note.known': '已掌握',
      'note.knownDone': '✓ 已掌握',
      'note.saveTip': '保存我的理解（Ctrl/⌘ + S）',
      'note.knownTip': '保存并标记为「已掌握」（Ctrl/⌘ + Alt + S）',
      'note.shortcutHint': '快捷键：Ctrl/⌘ + S 保存 · Ctrl/⌘ + Alt + S 保存并标记已掌握',
      'picker.listLabel': '选择要挂到的父节点',
      'picker.collapse': '折叠子节点',
      'picker.expand': '展开子节点',
      'card.collapse': '收起',
      'card.expand': '展开',
      'collect.expand': '展开收词栏',
      'status.draft': '草稿',
      'status.learning': '学习中',
      'status.known': '已掌握',
      'node.children': '{n} 个子概念',
      'node.addChild': '新建子概念',
      'node.delete': '删除',
      'node.deleteConfirm': '删除这个术语？它的子概念会上移到根节点。',
      'node.noSelection': '点树上的节点，查看并补充你的理解。',
      'error.noWorkspace': '无法定位当前会话的工作区目录。',
      'error.load': '读取术语树失败：{detail}',
      'error.save': '保存失败：{detail}',
      'error.conflict': '术语树刚在别处被修改，已刷新到最新版本，请重试。',
    }

    const EN = {
      'meta.title': 'Term tree',
      'meta.description': 'Turn unfamiliar terms from replies into a knowledge tree inside each workspace: the term is the key, your own explanation is the value.',
      'tab.title': 'Terms',
      'guide.desc': 'Collect unfamiliar terms into your own knowledge tree',
      'action.label': 'Collect',
      'action.title': 'Collect the new terms in this reply into the term tree',
      'dock.label': 'Terms',
      'dock.title': 'Open the term tree',
      'tree.empty': 'No terms yet. Hit “Collect” and attach the words you did not know.',
      'tree.count': '{n} terms',
      'tree.reload': 'Reload',
      'graph.empty.title': 'This tree is still empty',
      'graph.empty.hint': 'Use “Collect” under any reply, or expand “+ Collect” to type terms manually.',
      'graph.legend': 'Status',
      'graph.root': 'All terms',
      'graph.rootMeta': '{n} starting terms',
      'node.hasNote': 'noted',
      'graph.zoomIn': 'Zoom in',
      'graph.zoomOut': 'Zoom out',
      'graph.fit': 'Fit width',
      'graph.hint': 'Wheel: up/down · Shift+wheel: left/right · Ctrl+wheel: zoom · double-click empty space to reset',
      'focus.label': 'Focus',
      'focus.none': 'No focus · pick a parent under Attach to',
      'focus.clear': 'Clear focus',
      'focus.set': 'Set focus',
      'collect.title': 'Collect',
      'collect.open': '+ Collect',
      'collect.fromMessage': 'From this reply · drag to select the terms to collect',
      'collect.clearPending': 'Ignore this message',
      'collect.placeholder': 'One term per line, or separate with commas',
      'collect.parent': 'Attach to',
      'collect.parentPlaceholder': 'Choose a parent node…',
      'collect.stagedHint': 'Drag to select text in the reply: it lands in the box below first. Pick a parent, then confirm.',
      'collect.pickParent': 'Pick a parent node first (choose Root explicitly if that is what you want).',
      'collect.unstage': 'Remove from the box',
      'collect.root': 'Root',
      'collect.add': 'Add',
      'collect.adding': 'Adding…',
      'collect.added': '{n} terms added',
      'note.title': 'My understanding',
      'node.source': 'Source quote',
      'node.sourceSessions': 'Source session',
      'node.sourceUnknown': 'not recorded',
      'node.sourceQuote': 'Source quote',
      'node.jumpTitle': 'Click to jump to the source session',
      'selection.collect': 'Collect',
      'selection.tip': 'Turn the selected text into a term and keep the quote as its source',
      'selection.added': 'Collected: {term}',
      'selection.exists': '“{term}” is already in the tree — source added',
      'note.placeholder': 'Explain it in your own words; you can refine it as you learn.',
      'note.save': 'Save',
      'note.saving': 'Saving…',
      'note.saved': 'Saved',
      'note.focusOn': '⤢ Expand editor',
      'note.focusOff': '▾ Back to tree',
      'toast.noteSaved': 'Saved · your understanding is updated',
      'toast.noteSavedLearning': 'Saved · status moved to “Learning” automatically',
      'toast.knownSaved': 'Saved · marked as “Known”',
      'toast.statusSaved': 'Saved · status set to “{status}”',
      'toast.jumped': 'Jumped to source session: {title}',
      'toast.jumpFailed': 'Jump failed: {detail}',
      'toast.noSession': 'This source has no recorded session to jump to.',
      'note.known': 'Known',
      'note.knownDone': '✓ Known',
      'note.saveTip': 'Save my understanding (Ctrl/⌘ + S)',
      'note.knownTip': 'Save and mark as “Known” (Ctrl/⌘ + Alt + S)',
      'note.shortcutHint': 'Shortcuts: Ctrl/⌘ + S save · Ctrl/⌘ + Alt + S save and mark as known',
      'picker.listLabel': 'Choose the parent node to attach to',
      'picker.collapse': 'Collapse children',
      'picker.expand': 'Expand children',
      'card.collapse': 'Collapse',
      'card.expand': 'Expand',
      'collect.expand': 'Expand collect box',
      'status.draft': 'Draft',
      'status.learning': 'Learning',
      'status.known': 'Known',
      'node.children': '{n} children',
      'node.addChild': 'New sub-concept',
      'node.delete': 'Delete',
      'node.deleteConfirm': 'Delete this term? Its sub-concepts move to the root.',
      'node.noSelection': 'Pick a node in the tree to read or improve your note.',
      'error.noWorkspace': 'Cannot locate the workspace directory of this session.',
      'error.load': 'Failed to read the term tree: {detail}',
      'error.save': 'Failed to save: {detail}',
      'error.conflict': 'The term tree changed elsewhere; refreshed to the latest version. Try again.',
    }

    /* ─────────── 小工具 ─────────── */

    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole))
    }

    function errText(error) {
      return String(error && error.message ? error.message : error)
    }

    function uid() {
      return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
    }

    function parseTerms(text) {
      return String(text || '')
        .split(/[\n,，、;；]+/)
        .map((item) => item.trim())
        .filter((item) => item !== '')
        .slice(0, 50)
    }

    function nowIso() {
      return new Date().toISOString()
    }

    /* ─────────── 与 Host 通信 ─────────── */

    async function callApi(path, init) {
      const headers = Object.assign(
        { 'content-type': 'application/json', 'x-dsh-terms': '1' },
        init && init.headers,
      )
      const response = await fetch(API_TREE + path, Object.assign({}, init, { headers }))
      const json = await response.json().catch(() => null)
      if (!response.ok || !json || json.ok === false) {
        const info = json && json.error ? json.error : null
        const error = new Error(info && info.message ? info.message : `HTTP ${response.status}`)
        if (info && info.code) error.code = info.code
        if (json && json.doc) error.doc = json.doc
        throw error
      }
      return json
    }

    /* ─────────── 本地状态（按工作区缓存） ─────────── */

    const store = (() => {
      const docs = new Map()
      const listeners = new Set()
      let version = 0

      function bump() {
        version += 1
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch {
            /* 单个订阅者出错不影响其它人 */
          }
        }
      }

      function ensure(cwd) {
        let doc = docs.get(cwd)
        if (!doc) {
          doc = {
            cwd,
            file: '',
            rev: 0,
            terms: [],
            loaded: false,
            loading: false,
            error: '',
            notice: '',
            focusId: null,
            selectedId: null,
            pending: null,
            staged: [],
            busy: false,
            busyCount: 0,
            loadPromise: null,
            chain: Promise.resolve(),
          }
          docs.set(cwd, doc)
        }
        return doc
      }

      function applyDoc(cwd, next) {
        const doc = ensure(cwd)
        doc.rev = Number.isSafeInteger(next.rev) ? next.rev : doc.rev
        doc.terms = Array.isArray(next.terms) ? next.terms : []
        doc.loaded = true
        doc.error = ''
        if (doc.focusId !== null && !doc.terms.some((term) => term.id === doc.focusId)) doc.focusId = null
        if (doc.selectedId !== null && !doc.terms.some((term) => term.id === doc.selectedId)) doc.selectedId = null
        bump()
      }

      return {
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        getVersion() {
          return version
        },
        ensure,
        get(cwd) {
          return cwd ? ensure(cwd) : null
        },
        setFocus(cwd, id) {
          const doc = ensure(cwd)
          doc.focusId = id
          bump()
        },
        select(cwd, id) {
          const doc = ensure(cwd)
          doc.selectedId = id
          bump()
        },
        requestCollect(cwd, pending) {
          const doc = ensure(cwd)
          doc.pending = pending
          bump()
        },
        clearPending(cwd) {
          const doc = ensure(cwd)
          doc.pending = null
          doc.staged = []
          bump()
        },
        /**
         * 划词暂存：只把选中的文字放进「待收词框」，不落盘、不自动挂节点。
         * source 必须由调用方给出真实来源：{ sessionId, messageId, turn, quote }；未知的消息 ID 用空串。
         * 返回 'ok' | 'exists'（树里已有同名术语）| 'staged'（已在待收框）| 'invalid'。
         */
        stage(cwd, text, source) {
          const cleaned = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200)
          if (!cleaned) return 'invalid'
          const doc = ensure(cwd)
          const key = cleaned.toLowerCase()
          const existing = doc.terms.find((term) => String(term.term).toLowerCase() === key)
          if (existing) {
            doc.selectedId = existing.id
            doc.notice = fmt(t('selection.exists'), { term: existing.term })
            bump()
            return 'exists'
          }
          if (doc.staged.some((item) => item.term.toLowerCase() === key)) return 'staged'
          doc.staged = doc.staged.concat({
            id: uid(),
            term: cleaned,
            source: {
              sessionId: (source && source.sessionId) || '',
              messageId: (source && source.messageId) || '',
              turn: (source && source.turn) || '',
              quote: cleaned,
            },
          })
          doc.notice = ''
          bump()
          return 'ok'
        },
        unstage(cwd, id) {
          const doc = ensure(cwd)
          doc.staged = doc.staged.filter((item) => item.id !== id)
          bump()
        },
        /**
         * 统一收词入口：待收框里的词 + 手动输入框里的词，一起挂到用户明确选择的 parentId（'' = 根）下。
         * 同名术语不重复创建，只合并来源（要求 messageId 非空且完整相等才算同一条来源）。
         */
        async addCollected(cwd, parentId, manualText, t) {
          let doc = ensure(cwd)
          if (!doc.loaded) {
            const okLoad = await this.load(cwd)
            if (!okLoad) return false
          }
          doc = ensure(cwd)
          const pending = doc.pending
          const staged = doc.staged.slice()
          const manual = parseTerms(manualText).map((text) => ({
            id: uid(),
            term: text,
            source: pending
              ? { sessionId: pending.sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: '' }
              : null,
          }))
          const incoming = staged.concat(manual)
          if (incoming.length === 0) return false
          const target = parentId === '' || parentId === null || parentId === undefined ? null : parentId
          const stamp = nowIso()
          const newIds = []
          let createdCount = 0
          const ok = await this.commit(
            cwd,
            (draft) => {
              for (const item of incoming) {
                const key = String(item.term).toLowerCase()
                const hit = draft.find((term) => String(term.term).toLowerCase() === key)
                if (hit) {
                  const src = item.source
                  if (src && src.messageId) {
                    const dup = (hit.sources || []).some((old) => old.messageId === src.messageId && old.quote === src.quote && (old.sessionId || '') === (src.sessionId || ''))
                    if (!dup) {
                      hit.sources = (hit.sources || [])
                        .concat([{ sessionId: src.sessionId || '', messageId: src.messageId, turn: src.turn || '', quote: src.quote || '' }])
                        .slice(-20)
                      hit.updatedAt = stamp
                    }
                  } else if (!hit.sources || hit.sources.length === 0) {
                    hit.sources = []
                  }
                  newIds.push(hit.id)
                  continue
                }
                const created = {
                  id: item.id,
                  term: item.term,
                  aliases: [],
                  parentId: target,
                  note: '',
                  status: 'draft',
                  sources: item.source ? [Object.assign({}, item.source)] : [],
                  createdAt: stamp,
                  updatedAt: stamp,
                }
                draft.push(created)
                newIds.push(created.id)
                createdCount += 1
              }
              return draft
            },
            t,
          )
          if (!ok) return false
          this.clearPending(cwd)
          if (newIds.length > 0) {
            this.setFocus(cwd, newIds[0])
            this.select(cwd, newIds[0])
          }
          this.notify(cwd, fmt(t('collect.added'), { n: createdCount }))
          return true
        },
        notify(cwd, message) {
          const doc = ensure(cwd)
          doc.notice = message
          bump()
        },
        async load(cwd, force) {
          const doc = ensure(cwd)
          if (doc.loaded && !force) return true
          if (doc.loadPromise) return doc.loadPromise
          doc.loading = true
          doc.error = ''
          bump()
          doc.loadPromise = (async () => {
            try {
              const result = await callApi(`?cwd=${encodeURIComponent(cwd)}`, { method: 'GET' })
              doc.file = result.file || ''
              applyDoc(cwd, result.doc)
              return true
            } catch (error) {
              doc.error = errText(error)
              return false
            } finally {
              doc.loading = false
              doc.loadPromise = null
              bump()
            }
          })()
          return doc.loadPromise
        },
        /** 以「改草稿 → 带 rev 提交 → 用服务端返回覆盖」的方式写盘；同一工作区的写请求按到达顺序串行排队。 */
        commit(cwd, mutate, t) {
          const doc = ensure(cwd)
          doc.busyCount += 1
          doc.busy = true
          bump()
          const run = async () => {
            const current = ensure(cwd)
            current.error = ''
            current.notice = ''
            bump()
            try {
              const draft = current.terms.map((term) => Object.assign({}, term))
              const nextTerms = mutate(draft) || draft
              const result = await callApi('', {
                method: 'POST',
                body: JSON.stringify({
                  cwd,
                  doc: { version: 1, rev: current.rev, updatedAt: current.updatedAt || null, terms: nextTerms },
                }),
              })
              current.file = result.file || current.file
              applyDoc(cwd, result.doc)
              return true
            } catch (error) {
              if (error.code === 'TERMS_CONFLICT' && error.doc) {
                applyDoc(cwd, error.doc)
                current.notice = t ? t('error.conflict') : 'conflict'
                bump()
                return false
              }
              current.error = t ? fmt(t('error.save'), { detail: errText(error) }) : errText(error)
              bump()
              return false
            }
          }
          const result = doc.chain.then(run, run).finally(() => {
            const current = ensure(cwd)
            current.busyCount = Math.max(0, current.busyCount - 1)
            current.busy = current.busyCount > 0
            bump()
          })
          doc.chain = result.catch(() => {})
          return result
        },
      }
    })()

    /* ─────────── 选区来源校验 ─────────── */

    /** 找到选区端点所属的、带 data-text-interaction-source 的聊天内容容器（与宿主 readTextSelection 同一判定）。 */
    function sourceContainerOf(node) {
      const element = node && (node.nodeType === 1 ? node : node.parentElement)
      if (!element || typeof element.closest !== 'function') return null
      return element.closest('[data-text-interaction-source]')
    }

    /**
     * 校验当前选区是否完全落在「点了 ✎ 的那条回复」的正文容器里（容器 = 该回复操作栏所在的 [data-turn-tail] 节点）。
     * 只有校验通过才返回归一化后的文本；否则返回 null —— 绝不把别的回复或面板里的选区算到这条消息头上。
     */
    function pendingSelectionText(pending, selection) {
      if (!pending || !pending.container || !pending.container.isConnected) return null
      if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null
      let range = null
      try {
        range = selection.getRangeAt(0)
      } catch {
        return null
      }
      const container = pending.container
      if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null
      const startSource = sourceContainerOf(range.startContainer)
      const endSource = sourceContainerOf(range.endContainer)
      if (!startSource || startSource !== endSource || !container.contains(startSource)) return null
      if (startSource.closest('[data-dsh-terms-panel], [data-text-interaction-exclude], button, input, textarea, [contenteditable="true"]')) return null
      const text = String(selection.toString() || '').replace(/\s+/g, ' ').trim()
      return text || null
    }

    /* ─────────── 树结构辅助 ─────────── */

    function pathOf(terms, id) {
      const byId = new Map(terms.map((term) => [term.id, term]))
      const names = []
      let cursor = id
      let guard = 0
      while (cursor && guard < 200) {
        const term = byId.get(cursor)
        if (!term) break
        names.unshift(term.term)
        cursor = term.parentId
        guard += 1
      }
      return names
    }

    function chainOf(terms, id) {
      const byId = new Map(terms.map((term) => [term.id, term]))
      const ids = new Set()
      let cursor = id
      let guard = 0
      while (cursor && guard < 500) {
        ids.add(cursor)
        const term = byId.get(cursor)
        cursor = term ? term.parentId : null
        guard += 1
      }
      return ids
    }

    function pickStore(candidate) {
      if (!candidate || typeof candidate !== 'object') return null
      if (typeof candidate.getSnapshot === 'function' && typeof candidate.subscribe === 'function') return candidate
      const inner = candidate.list
      if (inner && typeof inner.getSnapshot === 'function' && typeof inner.subscribe === 'function') return inner
      return null
    }

    /** 同步解析当前会话的工作区根目录（供点击回调使用；Hook 版本复用同一套回退）。 */
    function resolveWorkspaceRoot(scope, sessionId) {
      try {
        const wsStore = pickStore(scope.get('workspaces'))
        if (wsStore) {
          const state = wsStore.getSnapshot()
          const items = state && Array.isArray(state.items) ? state.items : []
          const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
          const root = hit ? hit.path || hit.cwd : null
          if (typeof root === 'string' && root !== '') return root
        }
      } catch {}
      try {
        const sessStore = pickStore(scope.get('sessions'))
        if (sessStore) {
          const state = sessStore.getSnapshot()
          const session = state && state.byId ? state.byId[sessionId] : null
          if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
        }
      } catch {}
      return null
    }

    const EMPTY_SNAPSHOT = { items: [], byId: {} }

    function useWorkspaceRoot(scope, sessionId) {
      const stores = useMemo(
        () => ({
          workspaces: (() => {
            try {
              return pickStore(scope.get('workspaces'))
            } catch {
              return null
            }
          })(),
          sessions: (() => {
            try {
              return pickStore(scope.get('sessions'))
            } catch {
              return null
            }
          })(),
        }),
        [scope],
      )
      const wsSubscribe = useMemo(
        () => (stores.workspaces ? (listener) => stores.workspaces.subscribe(listener) : () => () => {}),
        [stores],
      )
      const wsSnapshot = useMemo(
        () => (stores.workspaces ? () => stores.workspaces.getSnapshot() : () => EMPTY_SNAPSHOT),
        [stores],
      )
      const sessSubscribe = useMemo(
        () => (stores.sessions ? (listener) => stores.sessions.subscribe(listener) : () => () => {}),
        [stores],
      )
      const sessSnapshot = useMemo(
        () => (stores.sessions ? () => stores.sessions.getSnapshot() : () => EMPTY_SNAPSHOT),
        [stores],
      )
      const wsState = useSyncExternalStore(wsSubscribe, wsSnapshot)
      const sessState = useSyncExternalStore(sessSubscribe, sessSnapshot)
      return useMemo(() => {
        const items = Array.isArray(wsState.items) ? wsState.items : []
        const hit = items.find((item) => Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
        const root = hit ? hit.path || hit.cwd : null
        if (typeof root === 'string' && root !== '') return root
        const session = sessState.byId ? sessState.byId[sessionId] : null
        if (session && typeof session.cwd === 'string' && session.cwd !== '') return session.cwd
        return null
      }, [wsState, sessState, sessionId])
    }

    function useTermsDoc(cwd) {
      useSyncExternalStore(store.subscribe, store.getVersion)
      return cwd ? store.ensure(cwd) : null
    }

    /** 订阅会话目录，拿到每个会话面向用户的标题（用于展示「来源会话」）。 */
    function useSessionsById(scope) {
      const sessionsStore = useMemo(() => {
        try {
          return pickStore(scope.get('sessions'))
        } catch {
          return null
        }
      }, [scope])
      const subscribe = useMemo(
        () => (sessionsStore ? (listener) => sessionsStore.subscribe(listener) : () => () => {}),
        [sessionsStore],
      )
      const getSnapshot = useMemo(
        () => (sessionsStore ? () => sessionsStore.getSnapshot() : () => EMPTY_SNAPSHOT),
        [sessionsStore],
      )
      const state = useSyncExternalStore(subscribe, getSnapshot)
      return state && state.byId ? state.byId : EMPTY_SNAPSHOT.byId
    }

    function sessionLabel(sessionsById, id) {
      const sid = String(id || '')
      if (!sid) return ''
      const row = sessionsById ? sessionsById[sid] : null
      const title = row ? row.displayTitle || row.title : ''
      if (typeof title === 'string' && title.trim() !== '') return title.trim()
      return sid.length > 16 ? sid.slice(0, 15) + '…' : sid
    }

    /**
     * 跳转到某个会话：调用界面工作区的 openSession。
     * 只依赖公开的界面服务，拿不到或跳转失败时返回错误供界面提示，不影响术语树本身。
     */
    function jumpToSession(scope, sessionId) {
      const id = String(sessionId || '')
      if (!id) return { ok: false, error: 'NO_SESSION' }
      try {
        const ui = scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : null
        if (!ui || typeof ui.openSession !== 'function') return { ok: false, error: 'uiWorkspace unavailable' }
        ui.openSession(id)
        return { ok: true }
      } catch (error) {
        return { ok: false, error: errText(error) }
      }
    }

    /* ─────────── 外观 ─────────── */

    const color = {
      text: 'var(--dsw-alias-text-primary, currentColor)',
      muted: 'var(--dsw-alias-text-secondary, #8a8f98)',
      border: 'var(--dsw-alias-border, rgba(127, 127, 127, 0.28))',
      surface: 'var(--dsw-alias-bg-secondary, rgba(127, 127, 127, 0.08))',
      accent: 'var(--dsw-alias-brand, #4f8cff)',
      danger: 'var(--dsw-alias-danger, #e5484d)',
    }

    /** 三种状态色：草稿=琥珀、学习中=蓝、已掌握=绿。 */
    const STATUS_COLOR = {
      draft: { node: '#d9a05b', edge: 'rgba(217, 160, 91, 0.42)' },
      learning: { node: '#5b9dff', edge: 'rgba(91, 157, 255, 0.46)' },
      known: { node: '#45c489', edge: 'rgba(69, 196, 137, 0.46)' },
    }

    function statusColor(status) {
      return (STATUS_COLOR[status] || STATUS_COLOR.draft).node
    }

    const TOAST_CSS =
      '@keyframes dshTermsToastIn{from{opacity:0;transform:translate(-50%,-10px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}'

    const s = {
      panel: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '10px 10px 14px',
        height: '100%',
        minHeight: 0,
        boxSizing: 'border-box',
        overflowY: 'auto',
        overflowX: 'hidden',
        position: 'relative',
        fontSize: '13px',
        lineHeight: 1.45,
        color: color.text,
      },
      scrollBody: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        paddingRight: '2px',
      },
      row: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' },
      header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flex: '0 0 auto' },
      title: { fontSize: '13px', fontWeight: 600, margin: 0 },
      muted: { color: color.muted, fontSize: '11.5px' },
      card: {
        border: `1px solid ${color.border}`,
        borderRadius: '8px',
        padding: '8px 9px',
        display: 'flex',
        flexDirection: 'column',
        gap: '7px',
        background: color.surface,
        flex: '0 0 auto',
      },
      button: {
        appearance: 'none',
        border: `1px solid ${color.border}`,
        background: 'transparent',
        color: 'inherit',
        borderRadius: '6px',
        padding: '3px 9px',
        fontSize: '12px',
        cursor: 'pointer',
        lineHeight: 1.5,
      },
      primary: {
        appearance: 'none',
        border: 'none',
        background: color.accent,
        color: '#fff',
        borderRadius: '6px',
        padding: '4px 12px',
        fontSize: '12px',
        fontWeight: 600,
        cursor: 'pointer',
      },
      textarea: {
        width: '100%',
        boxSizing: 'border-box',
        resize: 'vertical',
        minHeight: '56px',
        border: `1px solid ${color.border}`,
        borderRadius: '6px',
        background: 'transparent',
        color: 'inherit',
        padding: '6px 8px',
        fontSize: '12.5px',
        fontFamily: 'inherit',
        lineHeight: 1.5,
      },
      select: {
        border: `1px solid ${color.border}`,
        borderRadius: '6px',
        background: 'transparent',
        color: 'inherit',
        padding: '3px 6px',
        fontSize: '12px',
        maxWidth: '100%',
      },
      pickerWrap: { position: 'relative', display: 'inline-flex', minWidth: 0, maxWidth: '100%' },
      pickerTrigger: {
        appearance: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        maxWidth: '260px',
        border: `1px solid ${color.border}`,
        borderRadius: '6px',
        background: 'transparent',
        color: 'inherit',
        padding: '3px 8px',
        fontSize: '12px',
        lineHeight: 1.5,
        cursor: 'pointer',
        fontFamily: 'inherit',
        textAlign: 'left',
      },
      pickerTriggerEmpty: { color: color.muted },
      pickerText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 },
      pickerPopup: {
        position: 'absolute',
        top: 'calc(100% + 4px)',
        left: 0,
        zIndex: 60,
        minWidth: '240px',
        maxWidth: '320px',
        maxHeight: '300px',
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: '5px',
        borderRadius: '8px',
        border: '1px solid rgba(0, 0, 0, 0.12)',
        background: '#ffffff',
        color: '#111827',
        boxShadow: '0 12px 28px rgba(0,0,0,0.38), 0 2px 6px rgba(0,0,0,0.22)',
        boxSizing: 'border-box',
      },
      pickerOption: {
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        width: '100%',
        boxSizing: 'border-box',
        border: 'none',
        borderRadius: '5px',
        background: 'transparent',
        color: '#111827',
        padding: '4px 6px',
        fontSize: '12.5px',
        lineHeight: 1.5,
        textAlign: 'left',
        cursor: 'pointer',
        fontFamily: 'inherit',
      },
      pickerCaret: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '16px',
        height: '16px',
        flex: '0 0 auto',
        color: '#4b5563',
        fontSize: '10px',
        cursor: 'pointer',
        userSelect: 'none',
      },
      pickerCaretLeaf: { display: 'inline-block', width: '16px', flex: '0 0 auto' },
      pickerTermText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: '1 1 auto' },
      pickerCheck: { flex: '0 0 auto', color: '#2563eb', fontWeight: 700, marginLeft: '8px' },
      sourceChip: {
        appearance: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        maxWidth: '100%',
        border: '1px solid rgba(91, 157, 255, 0.45)',
        borderRadius: '999px',
        background: 'rgba(91, 157, 255, 0.10)',
        color: 'var(--dsw-alias-label-primary, inherit)',
        padding: '1px 9px',
        fontSize: '11.5px',
        lineHeight: 1.6,
        cursor: 'pointer',
        fontFamily: 'inherit',
      },
      noteKnown: {
        appearance: 'none',
        border: '1px solid rgba(69, 196, 137, 0.7)',
        background: 'rgba(69, 196, 137, 0.14)',
        color: 'inherit',
        borderRadius: '6px',
        padding: '4px 12px',
        fontSize: '12px',
        fontWeight: 600,
        cursor: 'pointer',
        lineHeight: 1.5,
        fontFamily: 'inherit',
      },
      banner: {
        border: `1px solid ${color.accent}`,
        borderRadius: '6px',
        padding: '6px 8px',
        fontSize: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        flex: '0 0 auto',
      },
      error: { color: color.danger, fontSize: '12px' },
      notice: { color: color.muted, fontSize: '11.5px' },
      iconButton: {
        appearance: 'none',
        border: `1px solid ${color.border}`,
        background: 'transparent',
        color: color.muted,
        borderRadius: '6px',
        padding: '2px 6px',
        fontSize: '11px',
        cursor: 'pointer',
        lineHeight: 1.4,
      },
      graphWrap: {
        flex: '1 1 auto',
        minHeight: '180px',
        border: `1px solid ${color.border}`,
        borderRadius: '10px',
        overflow: 'auto',
        position: 'relative',
        background:
          'radial-gradient(circle at 12% 0%, rgba(91,157,255,0.10), transparent 55%), radial-gradient(circle at 88% 100%, rgba(69,196,137,0.08), transparent 50%)',
        cursor: 'grab',
      },
      graphToolbar: {
        position: 'absolute',
        right: '6px',
        top: '6px',
        display: 'flex',
        gap: '4px',
        zIndex: 2,
      },
      legend: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', flex: '0 0 auto' },
      legendItem: { display: 'inline-flex', gap: '4px', alignItems: 'center', color: color.muted, fontSize: '11px' },
    }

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

    function truncate(label, width) {
      const text = String(label || '')
      const max = Math.max(3, Math.floor((width - 34) / 12.4))
      if (text.length <= max) return text
      return `${text.slice(0, Math.max(1, max - 1))}…`
    }

    /* ─────────── 树图组件 ─────────── */

    function TermGraph(props) {
      const { doc, cwd, t } = props
      const layout = useMemo(() => buildLayout(doc.terms), [doc.terms])
      const [zoom, setZoom] = useState(1)
      const scrollerRef = useRef(null)
      const dragRef = useRef(null)

      const chain = useMemo(
        () => (doc.focusId ? chainOf(doc.terms, doc.focusId) : new Set()),
        [doc.terms, doc.focusId],
      )

      const fit = useCallback(() => {
        const el = scrollerRef.current
        if (!el) return
        zoomAnchorRef.current = null
        const usable = Math.max(120, el.clientWidth - 12)
        const next = Math.min(1.15, Math.max(0.5, usable / layout.width))
        setZoom(Number(next.toFixed(2)))
      }, [layout.width])

      useEffect(() => {
        fit()
      }, [fit])

      const onPointerDown = (event) => {
        const el = scrollerRef.current
        if (!el || event.button !== 0) return
        dragRef.current = {
          x: event.clientX,
          y: event.clientY,
          left: el.scrollLeft,
          top: el.scrollTop,
          moved: false,
        }
      }
      const onPointerMove = (event) => {
        const el = scrollerRef.current
        const drag = dragRef.current
        if (!el || !drag) return
        const dx = event.clientX - drag.x
        const dy = event.clientY - drag.y
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
        el.scrollLeft = drag.left - dx
        el.scrollTop = drag.top - dy
      }
      const endDrag = () => {
        /* 拖动状态留给随后的 click 判定；pointerdown 会重新覆盖。 */
      }
      const consumeDrag = () => {
        const moved = Boolean(dragRef.current && dragRef.current.moved)
        dragRef.current = null
        return moved
      }

      // 滚轮：默认上下滑动；Shift+滚轮左右滑动；Ctrl+滚轮以光标为中心缩放（只缩树图，不缩整个页面）。
      // React 的 onWheel 在应用根节点是 passive 委托，preventDefault 不生效，宿主仍会滚动/缩放；
      // 所以用 wheelRef 保存最新处理函数，在 effect 里对真实滚动容器原生 addEventListener('wheel', …, { passive: false })。
      const zoomAnchorRef = useRef(null)
      const zoomRef = useRef(zoom)
      zoomRef.current = zoom
      const wheelRef = useRef(null)
      wheelRef.current = (event) => {
        const el = scrollerRef.current
        if (!el) return
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight || 800 : 1
        const dx = event.deltaX * unit
        const dy = event.deltaY * unit
        if (event.ctrlKey) {
          event.preventDefault()
          if (!dy) return
          const current = zoomRef.current
          const rect = el.getBoundingClientRect()
          const px = event.clientX - rect.left
          const py = event.clientY - rect.top
          zoomAnchorRef.current = {
            px,
            py,
            wx: (el.scrollLeft + px) / current,
            wy: (el.scrollTop + py) / current,
          }
          const factor = dy < 0 ? 1.12 : 1 / 1.12
          setZoom((value) => Math.min(2.4, Math.max(0.35, Number((value * factor).toFixed(3)))))
          return
        }
        if (event.shiftKey) {
          const delta = dy !== 0 ? dy : dx
          if (!delta) return
          event.preventDefault()
          el.scrollLeft += delta
          return
        }
        if (!dx && !dy) return
        event.preventDefault()
        if (dy) el.scrollTop += dy
        if (dx) el.scrollLeft += dx
      }

      useEffect(() => {
        const el = scrollerRef.current
        if (!el) return undefined
        const listener = (event) => {
          if (wheelRef.current) wheelRef.current(event)
        }
        el.addEventListener('wheel', listener, { passive: false })
        return () => el.removeEventListener('wheel', listener)
      }, [layout.nodes.length])

      // 缩放后把光标下的点钉回原处。
      useEffect(() => {
        const el = scrollerRef.current
        const anchor = zoomAnchorRef.current
        if (!el || !anchor) return
        el.scrollLeft = anchor.wx * zoom - anchor.px
        el.scrollTop = anchor.wy * zoom - anchor.py
      }, [zoom])

      if (layout.nodes.length === 0) {
        return h(
          'div',
          {
            style: {
              border: `1px dashed ${color.border}`,
              borderRadius: '10px',
              padding: '22px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '6px',
              textAlign: 'center',
              flex: '0 0 auto',
              background: color.surface,
            },
          },
          h('div', { style: { fontSize: '22px', lineHeight: 1 } }, '🌱'),
          h('div', { style: { fontWeight: 600 } }, t('graph.empty.title')),
          h('div', { style: s.muted }, t('graph.empty.hint')),
        )
      }

      const statusLabel = (status) => t(`status.${status}`)

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '6px', minHeight: 0, flex: '1 1 auto' } },
        h(
          'div',
          { style: s.row },
          h('span', { style: s.muted }, t('graph.hint')),
          h('span', { style: Object.assign({}, s.muted, { marginLeft: 'auto' }) }, `${Math.round(zoom * 100)}%`),
        ),
        h(
          'div',
          {
            ref: scrollerRef,
            style: s.graphWrap,
            onPointerDown,
            onPointerMove,
            onPointerUp: endDrag,
            onPointerLeave: endDrag,
            onDoubleClick: (event) => {
              const target = event.target
              if (target && typeof target.closest === 'function' && target.closest('[data-term-node]')) return
              event.stopPropagation()
              fit()
            },
            onClick: () => {
              const moved = consumeDrag()
              if (!moved && doc.selectedId) store.select(cwd, null)
            },
          },
          h(
            'svg',
            {
              width: Math.round(layout.width * zoom),
              height: Math.round(layout.height * zoom),
              viewBox: `0 0 ${layout.width} ${layout.height}`,
              style: { display: 'block', userSelect: 'none' },
              onClick: (event) => event.stopPropagation(),
            },
            h(
              'defs',
              null,
              h(
                'filter',
                { id: 'dsh-terms-glow', x: '-30%', y: '-40%', width: '160%', height: '180%' },
                h('feGaussianBlur', { stdDeviation: '2.6', result: 'blur' }),
                h('feMerge', null, h('feMergeNode', { in: 'blur' }), h('feMergeNode', { in: 'SourceGraphic' })),
              ),
            ),
            layout.edges.map((edge) => {
              const onChain = chain.has(edge.to.id) && chain.has(edge.from.id)
              const base = edge.to.virtual
                ? 'rgba(127,127,127,0.35)'
                : (STATUS_COLOR[edge.to.term && edge.to.term.status] || STATUS_COLOR.draft).edge
              return h('path', {
                key: edge.key,
                d: edgePath(edge.from, edge.to),
                fill: 'none',
                stroke: onChain ? color.accent : base,
                strokeWidth: onChain ? 2.2 : 1.6,
                strokeLinecap: 'round',
                opacity: onChain ? 0.95 : 0.78,
              })
            }),
            layout.nodes.map((node) => {
              const isRoot = node.virtual
              const term = node.term
              const status = term ? term.status : null
              const tint = isRoot ? color.accent : statusColor(status)
              const selected = !isRoot && doc.selectedId === node.id
              const focused = !isRoot && doc.focusId === node.id
              const childCount = node.childIds.length
              const meta = isRoot
                ? fmt(t('graph.rootMeta'), { n: layout.rootCount })
                : `${statusLabel(status)} · ${fmt(t('node.children'), { n: childCount })}${term.note ? ' · ' + t('node.hasNote') : ''}`
              return h(
                'g',
                {
                  key: node.id,
                  'data-term-node': '1',
                  transform: `translate(${node.x}, ${node.y})`,
                  style: { cursor: 'pointer' },
                  onClick: (event) => {
                    event.stopPropagation()
                    const moved = consumeDrag()
                    if (moved) return
                    if (isRoot) store.select(cwd, null)
                    else store.select(cwd, node.id)
                  },
                  onDoubleClick: (event) => {
                    event.stopPropagation()
                    if (!isRoot) store.setFocus(cwd, doc.focusId === node.id ? null : node.id)
                  },
                },
                focused
                  ? h('rect', {
                      x: -3,
                      y: -3,
                      width: CARD_W + 6,
                      height: CARD_H + 6,
                      rx: 13,
                      fill: 'none',
                      stroke: color.accent,
                      strokeWidth: 1.2,
                      opacity: 0.8,
                      filter: 'url(#dsh-terms-glow)',
                    })
                  : null,
                h('rect', {
                  x: 0,
                  y: 0,
                  width: CARD_W,
                  height: CARD_H,
                  rx: 10,
                  fill: isRoot ? 'rgba(91,157,255,0.12)' : 'rgba(127,127,127,0.09)',
                  stroke: isRoot ? 'rgba(91,157,255,0.65)' : tint,
                  strokeWidth: selected || focused ? 1.8 : 1.3,
                  strokeDasharray: isRoot ? '4 3' : undefined,
                }),
                isRoot
                  ? h(
                      'text',
                      { x: 14, y: 22, fill: color.text, fontSize: 12.5, fontWeight: 700 },
                      `🌳 ${t('graph.root')}`,
                    )
                  : h('circle', { cx: 15, cy: 18, r: 4, fill: tint }),
                isRoot
                  ? h('text', { x: 14, y: 40, fill: color.muted, fontSize: 10.5 }, meta)
                  : h(
                      'text',
                      { x: 25, y: 22, fill: color.text, fontSize: 12.5, fontWeight: selected || focused ? 650 : 550 },
                      truncate(term.term, CARD_W),
                    ),
                isRoot
                  ? null
                  : h('text', { x: 14, y: 40, fill: color.muted, fontSize: 10.2 }, meta),
              )
            }),
          ),
        ),
        h(
          'div',
          { style: s.legend },
          h('span', { style: s.muted }, t('graph.legend')),
          ['draft', 'learning', 'known'].map((status) =>
            h(
              'span',
              { key: status, style: s.legendItem },
              h('span', {
                style: {
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: statusColor(status),
                  display: 'inline-block',
                },
              }),
              t(`status.${status}`),
            ),
          ),
        ),
      )
    }

    /* ─────────── 右侧面板 ─────────── */

    class PanelBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidCatch(error) {
        beacon('panel.error', { message: String((error && (error.stack || error.message)) || error).slice(0, 4000) })
      }
      render() {
        if (this.state.error) {
          return h(
            'div',
            { style: { padding: '12px', fontSize: '12px', lineHeight: 1.5, color: '#e5484d', whiteSpace: 'pre-wrap' } },
            '术语树面板出错：\n' + String((this.state.error && (this.state.error.stack || this.state.error.message)) || this.state.error),
          )
        }
        return this.props.children
      }
    }

    /**
     * 层级式「挂到」选择器：弹出层白底黑字，按父子关系缩进成树，带子节点的行可以折叠/展开。
     * 收起的是「显示层级」，不会改变术语树的真实父子关系。
     */
    function ParentPicker(props) {
      const { terms, value, onChange, t } = props
      const [open, setOpen] = useState(false)
      const [hoverId, setHoverId] = useState(null)
      const [collapsedIds, setCollapsedIds] = useState(() => new Set())
      const wrapRef = useRef(null)

      useEffect(() => {
        if (!open || typeof document === 'undefined') return
        const onDown = (event) => {
          const el = wrapRef.current
          if (el && event.target && el.contains(event.target)) return
          setOpen(false)
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('touchstart', onDown, true)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('touchstart', onDown, true)
        }
      }, [open])

      const rows = useMemo(() => {
        const byId = new Map(terms.map((term) => [term.id, term]))
        const children = new Map()
        const roots = []
        for (const term of terms) {
          const pid = term.parentId && byId.has(term.parentId) && term.parentId !== term.id ? term.parentId : null
          if (pid === null) roots.push(term)
          else {
            if (!children.has(pid)) children.set(pid, [])
            children.get(pid).push(term)
          }
        }
        const order = (a, b) =>
          String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
          String(a.term || '').localeCompare(String(b.term || ''))
        roots.sort(order)
        for (const list of children.values()) list.sort(order)
        const out = []
        const seen = new Set()
        // 被折叠父节点盖住的整棵子树：不能出现在列表里，也不能被后面的兜底逻辑当成孤儿重新挂到根级。
        const hidden = new Set()
        const hideSubtree = (term) => {
          if (hidden.has(term.id)) return
          hidden.add(term.id)
          for (const kid of children.get(term.id) || []) hideSubtree(kid)
        }
        const walk = (term, depth) => {
          if (seen.has(term.id)) return
          seen.add(term.id)
          const kids = (children.get(term.id) || []).filter((kid) => !seen.has(kid.id))
          out.push({ id: term.id, term: term.term, depth, hasChildren: kids.length > 0 })
          if (collapsedIds.has(term.id)) {
            for (const kid of kids) hideSubtree(kid)
          } else {
            for (const kid of kids) walk(kid, depth + 1)
          }
        }
        for (const root of roots) walk(root, 0)
        // 数据里有环、孤儿时兜底为顶层，避免任何术语被漏掉
        for (const term of terms) {
          if (!seen.has(term.id) && !hidden.has(term.id)) walk(term, 0)
        }
        return out
      }, [terms, collapsedIds])

      const selectedTerm = value !== null && value !== '' ? terms.find((term) => term.id === value) : null
      const empty = value === null || (value !== '' && !selectedTerm)
      const label = empty
        ? t('collect.parentPlaceholder')
        : value === ''
          ? t('collect.root')
          : pathOf(terms, value).join(' › ') || selectedTerm.term

      const toggle = (id, event) => {
        if (event) {
          event.preventDefault()
          event.stopPropagation()
        }
        setCollapsedIds((prev) => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      return h(
        'span',
        { ref: wrapRef, style: s.pickerWrap, 'data-dsh-terms-picker': 'true' },
        h(
          'button',
          {
            type: 'button',
            style: Object.assign({}, s.pickerTrigger, empty ? s.pickerTriggerEmpty : {}),
            'aria-haspopup': 'listbox',
            'aria-expanded': open,
            'aria-label': t('picker.listLabel'),
            'data-dsh-terms-picker-trigger': 'true',
            onClick: () => setOpen((v) => !v),
          },
          h('span', { style: s.pickerText }, label),
          h('span', { style: { fontSize: '10px', opacity: 0.75, flex: '0 0 auto' } }, open ? '▴' : '▾'),
        ),
        open
          ? h(
              'div',
              {
                role: 'listbox',
                'aria-label': t('picker.listLabel'),
                style: s.pickerPopup,
                'data-dsh-terms-picker-popup': 'true',
              },
              h(
                'div',
                {
                  role: 'option',
                  'aria-selected': value === '',
                  'data-picker-option': 'root',
                  style: Object.assign({}, s.pickerOption, {
                    borderBottom: '1px solid #e5e7eb',
                    borderRadius: '4px',
                    marginBottom: '3px',
                    background: value === '' ? '#e8f0fe' : hoverId === '__root__' ? '#eef4ff' : 'transparent',
                  }),
                  onMouseEnter: () => setHoverId('__root__'),
                  onMouseLeave: () => setHoverId(null),
                  onClick: () => {
                    onChange('')
                    setOpen(false)
                  },
                },
                h('span', { style: s.pickerCaretLeaf }),
                h('span', { style: Object.assign({}, s.pickerTermText, { fontWeight: 600 }) }, '🌳 ' + t('collect.root')),
                value === '' ? h('span', { style: s.pickerCheck }, '✓') : null,
              ),
              rows.map((row) => {
                const active = value === row.id
                const isCollapsed = collapsedIds.has(row.id)
                return h(
                  'div',
                  {
                    key: row.id,
                    role: 'option',
                    'aria-selected': active,
                    'data-picker-option': row.id,
                    'data-depth': row.depth,
                    title: pathOf(terms, row.id).join(' › '),
                    style: Object.assign({}, s.pickerOption, {
                      paddingLeft: 6 + row.depth * 16 + 'px',
                      background: active ? '#e8f0fe' : hoverId === row.id ? '#eef4ff' : 'transparent',
                    }),
                    onMouseEnter: () => setHoverId(row.id),
                    onMouseLeave: () => setHoverId(null),
                    onClick: () => {
                      onChange(row.id)
                      setOpen(false)
                    },
                  },
                  row.hasChildren
                    ? h(
                        'span',
                        {
                          'aria-hidden': 'true',
                          'data-picker-toggle': row.id,
                          title: t(isCollapsed ? 'picker.expand' : 'picker.collapse'),
                          style: s.pickerCaret,
                          onClick: (event) => toggle(row.id, event),
                        },
                        isCollapsed ? '▸' : '▾',
                      )
                    : h('span', { style: s.pickerCaretLeaf }),
                  h('span', { style: s.pickerTermText }, row.term),
                  active ? h('span', { style: s.pickerCheck }, '✓') : null,
                )
              }),
            )
          : null,
      )
    }

    function TermsPanelSafe(props) {
      return h(PanelBoundary, null, h(TermsPanel, props))
    }
    function TermsPanel(props) {
      const { sessionId, scope } = props
      const t = scope.locale.bind(NS)
      const cwd = useWorkspaceRoot(scope, sessionId)
      const doc = useTermsDoc(cwd)
      const sessionsById = useSessionsById(scope)
      const [collectOpen, setCollectOpen] = useState(false)
      const [collectText, setCollectText] = useState('')
      const [parentId, setParentId] = useState(null)
      const [parentTouched, setParentTouched] = useState(false)
      const [noteDraft, setNoteDraft] = useState('')
      const [detailOpen, setDetailOpen] = useState(true)
      const [noteFocus, setNoteFocus] = useState(false)
      const [toast, setToast] = useState(null)
      const noteForRef = useRef(null)
      const panelRef = useRef(null)
      const noteAreaRef = useRef(null)
      const collectAreaRef = useRef(null)
      const toastTimer = useRef(null)
      const prevPendingRef = useRef(null)
      const prevSelectedRef = useRef(null)

      useEffect(() => {
        beacon('panel.mount', { cwd: cwd || null, terms: doc ? doc.terms.length : -1 })
      }, [])

      useEffect(() => {
        if (cwd) store.load(cwd)
      }, [cwd])

      useEffect(() => () => {
        if (toastTimer.current) clearTimeout(toastTimer.current)
      }, [])

      /** 醒目的保存提示：固定在面板可视区顶部居中，停留后再淡出；保存理解的提示停留 4.5 秒，避免一眼错过。 */
      const showToast = (text, holdMs) => {
        if (toastTimer.current) clearTimeout(toastTimer.current)
        let rect = null
        try {
          const el = panelRef.current
          const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null
          if (r && r.width > 0) rect = { left: r.left, top: r.top, width: r.width }
        } catch {}
        setToast({ id: Date.now(), text, leaving: false, rect })
        beacon('toast.show', { text: String(text).slice(0, 80) })
        toastTimer.current = setTimeout(() => {
          setToast((cur) => (cur ? Object.assign({}, cur, { leaving: true }) : cur))
          toastTimer.current = setTimeout(() => {
            setToast(null)
            toastTimer.current = null
          }, 300)
        }, typeof holdMs === 'number' ? holdMs : 2800)
      }

      const selected = doc && doc.selectedId ? doc.terms.find((term) => term.id === doc.selectedId) : null
      const focusTerm = doc && doc.focusId ? doc.terms.find((term) => term.id === doc.focusId) : null

      // 新点了某条回复的「收词」时自动展开一次收词卡片；树还空着时也展开。其余时候尊重用户自己的收起/展开选择。
      useEffect(() => {
        if (!doc) return
        const hasPending = Boolean(doc.pending)
        if (hasPending && prevPendingRef.current !== true) setCollectOpen(true)
        prevPendingRef.current = hasPending
      }, [doc && doc.pending])

      useEffect(() => {
        if (doc && doc.terms.length === 0) setCollectOpen(true)
      }, [doc && doc.terms.length === 0])

      // 选中的节点换了就展开详情卡；换成另一个节点时退出专注写；没有选中时也退出专注写。
      useEffect(() => {
        const id = selected ? selected.id : null
        if (id && prevSelectedRef.current !== id) {
          setDetailOpen(true)
          if (prevSelectedRef.current) setNoteFocus(false)
        }
        if (!id) setNoteFocus(false)
        prevSelectedRef.current = id
      }, [selected && selected.id])

      // 「挂到」默认跟随当前焦点节点：用户没手动改过下拉框时，焦点变了就跟着变。
      // 没有焦点节点时保持「未选择」，必须由用户在下拉框里明确选一个挂点（根节点也要自己选）。
      useEffect(() => {
        if (parentTouched) return
        const desired = doc && doc.focusId ? doc.focusId : null
        setParentId((current) => (current === desired ? current : desired))
      }, [doc && doc.focusId, parentTouched])

      // 待收词状态下：在那条回复正文里拖选文字，停下来约 0.55 秒后只「暂存」进待收词框，不落盘、不自动挂节点；
      // 挂到哪个节点由用户在下拉框里选好后再点「添加」。每次选区变化都重置计时器，触发时重新核对当前选区。
      useEffect(() => {
        const pending = doc && doc.pending
        if (!pending || !pending.container || typeof document === 'undefined') return
        let timer = null
        let scheduledText = ''
        const cancel = () => {
          if (timer) {
            clearTimeout(timer)
            timer = null
          }
          scheduledText = ''
        }
        const onSelectionChange = () => {
          cancel()
          const text = pendingSelectionText(pending, typeof window !== 'undefined' ? window.getSelection() : null)
          if (!text || text.length > 200) return
          scheduledText = text
          timer = setTimeout(() => {
            timer = null
            if (!pending.container || !pending.container.isConnected) return
            const latest = pendingSelectionText(pending, window.getSelection())
            if (!latest || latest !== scheduledText) return
            const result = store.stage(cwd, latest, { sessionId: pending.sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: latest })
            beacon('selection.staged', { chars: latest.length, result })
          }, 550)
        }
        document.addEventListener('selectionchange', onSelectionChange)
        return () => {
          document.removeEventListener('selectionchange', onSelectionChange)
          cancel()
        }
      }, [doc && doc.pending && doc.pending.container, doc && doc.pending && doc.pending.messageId, cwd])

      useEffect(() => {
        if (!selected) {
          noteForRef.current = null
          setNoteDraft('')
          return
        }
        if (noteForRef.current !== selected.id) {
          noteForRef.current = selected.id
          setNoteDraft(selected.note || '')
        }
      }, [selected && selected.id, selected && selected.note])

      // 「我的理解」随内容自动长高（150–460px，可再手动往下拖）；专注写时改由 flex 撑满整个面板。
      useEffect(() => {
        const el = noteAreaRef.current
        if (!el) return
        if (noteFocus) {
          el.style.height = ''
          return
        }
        el.style.height = 'auto'
        const next = Math.min(460, Math.max(150, el.scrollHeight + 2))
        el.style.height = next + 'px'
      }, [noteDraft, noteFocus, detailOpen, selected && selected.id])

      // 收词输入框也随内容自动长高（64–220px）。
      useEffect(() => {
        const el = collectAreaRef.current
        if (!el) return
        el.style.height = 'auto'
        const next = Math.min(220, Math.max(64, el.scrollHeight + 2))
        el.style.height = next + 'px'
      }, [collectText, collectOpen, noteFocus])

      if (!cwd) {
        return h('div', { style: s.panel }, h('div', { style: s.error }, t('error.noWorkspace')))
      }
      if (!doc) return h('div', { style: s.panel })

      const addTerms = async () => {
        const manual = parseTerms(collectText)
        if (manual.length === 0 && doc.staged.length === 0) return
        if (parentId === null) {
          store.notify(cwd, t('collect.pickParent'))
          return
        }
        const ok = await store.addCollected(cwd, parentId === '' ? '' : parentId, collectText, t)
        if (ok) {
          setParentTouched(false)
          setCollectText('')
        }
      }

      /**
       * 保存我的理解。
       * mode='save'：普通保存；若术语还是「草稿」且这次写了非空内容，保存成功后自动转为「学习中」。
       * mode='known'：保存的同时把状态标记为「已掌握」。
       */
      const persistNote = async (mode) => {
        if (!selected) return
        if (doc.busy) return
        const value = noteDraft
        const targetId = selected.id
        const markKnown = mode === 'known'
        let promoted = false
        let savedStatus = ''
        const ok = await store.commit(
          cwd,
          (draft) => {
            const hit = draft.find((term) => term.id === targetId)
            if (!hit) return draft
            hit.note = value
            hit.updatedAt = nowIso()
            if (markKnown) {
              hit.status = 'known'
            } else if (hit.status === 'draft' && value.trim() !== '') {
              hit.status = 'learning'
              promoted = true
            }
            savedStatus = hit.status
            return draft
          },
          t,
        )
        if (ok) {
          beacon('note.saved', { chars: value.length, mode: markKnown ? 'known' : 'save', status: savedStatus })
          if (markKnown) showToast(t('toast.knownSaved'), 4500)
          else if (promoted) showToast(t('toast.noteSavedLearning'), 4500)
          else showToast(t('toast.noteSaved'), 4500)
        }
      }

      const setStatus = async (status) => {
        if (!selected) return
        const ok = await store.commit(
          cwd,
          (draft) => {
            const hit = draft.find((term) => term.id === selected.id)
            if (hit) {
              hit.status = status
              hit.updatedAt = nowIso()
            }
            return draft
          },
          t,
        )
        if (ok) showToast(fmt(t('toast.statusSaved'), { status: t(`status.${status}`) }))
      }

      const deleteSelected = async () => {
        if (!selected) return
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(t('node.deleteConfirm'))) return
        const targetId = selected.id
        const fallbackParent = selected.parentId || null
        await store.commit(
          cwd,
          (draft) => {
            for (const term of draft) {
              if (term.parentId === targetId) term.parentId = fallbackParent
            }
            return draft.filter((term) => term.id !== targetId)
          },
          t,
        )
        if (doc.focusId === targetId) store.setFocus(cwd, null)
        if (doc.selectedId === targetId) store.select(cwd, null)
      }

      /** 点击「来源会话」胶囊：跳到那条会话，回看当时完整的解释。 */
      const jumpSource = (source) => {
        const sid = source && source.sessionId ? String(source.sessionId) : ''
        if (!sid) {
          showToast(t('toast.noSession'))
          return
        }
        const result = jumpToSession(scope, sid)
        beacon('source.jump', { sessionId: sid, ok: result.ok, error: result.error || '' })
        if (result.ok) {
          showToast(fmt(t('toast.jumped'), { title: sessionLabel(sessionsById, sid) }))
        } else {
          showToast(fmt(t('toast.jumpFailed'), { detail: result.error || '' }))
        }
      }

      /** 面板内快捷键：Ctrl/⌘+S 保存；Ctrl/⌘+Alt+S 保存并标记已掌握。焦点在「我的理解」里时直接生效，不必去点按钮。 */
      const handlePanelKeyDown = (event) => {
        if (!event || event.isComposing) return
        const key = String(event.key || '').toLowerCase()
        if (key !== 's') return
        if (!(event.ctrlKey || event.metaKey)) return
        if (event.shiftKey) return
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        if (event.altKey) persistNote('known')
        else persistNote('save')
      }

      const sourceList = selected && Array.isArray(selected.sources) ? selected.sources.filter((src) => src && typeof src === 'object') : []
      const sourceGroups = []
      const quotes = []
      for (const src of sourceList) {
        const sid = typeof src.sessionId === 'string' ? src.sessionId : ''
        if (sid && !sourceGroups.some((group) => group.id === sid)) {
          sourceGroups.push({ id: sid, label: sessionLabel(sessionsById, sid) })
        }
        const text = typeof src.quote === 'string' ? src.quote.trim() : ''
        if (text && quotes.indexOf(text) === -1) quotes.push(text)
      }
      if (quotes.length > 4) quotes.length = 4

      const toastStyle = toast
        ? {
            position: 'fixed',
            zIndex: 9999,
            pointerEvents: 'none',
            left: toast.rect ? `${toast.rect.left + toast.rect.width / 2}px` : '50%',
            top: toast.rect ? `${toast.rect.top + 12}px` : '16px',
            maxWidth: toast.rect ? `${Math.max(180, toast.rect.width - 24)}px` : 'calc(100vw - 32px)',
            boxSizing: 'border-box',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 16px 9px 12px',
            borderRadius: '10px',
            background: 'linear-gradient(180deg, #17a26b, #0e7c52)',
            border: '1px solid rgba(255,255,255,0.22)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(0,0,0,0.25)',
            color: '#ffffff',
            fontSize: '13px',
            fontWeight: 600,
            lineHeight: 1.4,
            letterSpacing: '0.01em',
            opacity: toast.leaving ? 0 : 1,
            transform: toast.leaving ? 'translate(-50%, -8px) scale(0.98)' : 'translate(-50%, 0) scale(1)',
            transition: 'opacity 260ms ease, transform 260ms ease',
            animation: toast.leaving ? 'none' : 'dshTermsToastIn 200ms ease-out',
          }
        : null

      return h(
        'div',
        { style: s.panel, 'data-dsh-terms-panel': 'true', ref: panelRef, onKeyDown: handlePanelKeyDown },
        h('style', null, TOAST_CSS),
        h(
          'div',
          { style: s.header },
          h('h3', { style: s.title }, t('tab.title') + ' · ' + BUILD),
          h(
            'span',
            { style: Object.assign({}, s.muted, { marginLeft: 'auto' }) },
            fmt(t('tree.count'), { n: doc.terms.length }),
          ),
          h(
            'button',
            {
              type: 'button',
              style: s.iconButton,
              disabled: doc.loading || doc.busy,
              onClick: () => store.load(cwd, true),
            },
            doc.loading ? '…' : t('tree.reload'),
          ),
        ),
        h(
          'div',
          { style: s.row },
          focusTerm
            ? h(
                'span',
                { style: Object.assign({}, s.muted, { wordBreak: 'break-word' }) },
                `${t('focus.label')}: `,
                h('b', { style: { color: color.text } }, focusTerm.term),
                h(
                  'button',
                  {
                    type: 'button',
                    style: Object.assign({}, s.iconButton, { marginLeft: '6px' }),
                    onClick: () => store.setFocus(cwd, null),
                  },
                  t('focus.clear'),
                ),
              )
            : h('span', { style: s.muted }, t('focus.none')),
        ),
        doc.error ? h('div', { style: s.error }, doc.error) : null,
        doc.notice ? h('div', { style: s.notice }, doc.notice) : null,
        !noteFocus && doc.pending
          ? h(
              'div',
              { style: s.banner },
              h('div', null, t('collect.fromMessage')),
              h(
                'div',
                { style: s.row },
                h(
                  'button',
                  { type: 'button', style: s.iconButton, onClick: () => store.clearPending(cwd) },
                  t('collect.clearPending'),
                ),
              ),
            )
          : null,
        noteFocus ? null : h(TermGraph, { doc, cwd, t }),
        noteFocus
          ? null
          : collectOpen
          ? h(
              'div',
              { style: s.card },
              h(
                'div',
                { style: s.row },
                h('span', { style: { fontWeight: 600 } }, t('collect.title')),
                h('span', { style: s.muted }, t('collect.parent')),
                h(ParentPicker, {
                  terms: doc.terms,
                  value: parentId,
                  onChange: (next) => {
                    setParentTouched(true)
                    setParentId(next)
                  },
                  t,
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
                    'aria-label': t('collect.title') + ' · ' + t('card.collapse'),
                    'aria-expanded': true,
                    onClick: () => setCollectOpen(false),
                  },
                  t('card.collapse') + ' ▾',
                ),
              ),
              doc.pending ? h('div', { style: s.muted }, t('collect.stagedHint')) : null,
              doc.staged.length > 0
                ? h(
                    'div',
                    { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
                    doc.staged.map((item) =>
                      h(
                        'span',
                        {
                          key: item.id,
                          style: {
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '2px',
                            padding: '2px 4px 2px 10px',
                            borderRadius: '999px',
                            fontSize: '12px',
                            lineHeight: 1.6,
                            background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14))',
                            color: 'var(--dsw-alias-label-primary, inherit)',
                          },
                        },
                        h('span', null, item.term),
                        h(
                          'button',
                          {
                            type: 'button',
                            'aria-label': t('collect.unstage'),
                            style: {
                              appearance: 'none',
                              border: 'none',
                              background: 'transparent',
                              color: 'inherit',
                              cursor: 'pointer',
                              padding: '0 4px',
                              fontSize: '13px',
                              lineHeight: 1,
                              opacity: 0.7,
                              fontFamily: 'inherit',
                            },
                            onClick: () => store.unstage(cwd, item.id),
                          },
                          '×',
                        ),
                      ),
                    ),
                  )
                : null,
              h('textarea', {
                ref: collectAreaRef,
                style: Object.assign({}, s.textarea, { minHeight: '64px', maxHeight: '220px', overflowY: 'auto' }),
                value: collectText,
                placeholder: t('collect.placeholder'),
                onChange: (event) => setCollectText(event.target.value),
                onKeyDown: (event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault()
                    addTerms()
                  }
                },
              }),
              h(
                'div',
                { style: s.row },
                h(
                  'button',
                  {
                    type: 'button',
                    style: s.primary,
                    disabled: doc.busy || parentId === null || (parseTerms(collectText).length === 0 && doc.staged.length === 0),
                    onClick: addTerms,
                  },
                  doc.busy ? t('collect.adding') : t('collect.add'),
                ),
                h('span', { style: s.muted }, 'Ctrl/⌘ + Enter'),
              ),
            )
          : h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, s.button, { alignSelf: 'flex-start' }),
                'aria-label': t('collect.expand'),
                'aria-expanded': false,
                onClick: () => setCollectOpen(true),
              },
              t('collect.open') + (doc.staged.length > 0 ? ` · ${doc.staged.length}` : ''),
            ),
        selected && detailOpen
          ? h(
              'div',
              {
                style: noteFocus
                  ? Object.assign({}, s.card, { flex: '1 1 auto', minHeight: 0, overflowY: 'auto' })
                  : s.card,
                'data-dsh-terms-detail': 'true',
              },
              h(
                'div',
                { style: s.row },
                h('span', { style: { fontWeight: 600, fontSize: '13px', wordBreak: 'break-word' } }, selected.term),
                h(
                  'span',
                  { style: Object.assign({}, s.muted, { flex: '1 1 60px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }) },
                  pathOf(doc.terms, selected.id).join(' › '),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: s.iconButton,
                    'aria-label': t('note.title') + ' · ' + t('card.collapse'),
                    'aria-expanded': true,
                    onClick: () => {
                      setDetailOpen(false)
                      setNoteFocus(false)
                    },
                  },
                  t('card.collapse') + ' ▾',
                ),
              ),
              h(
                'div',
                { style: s.row },
                ['draft', 'learning', 'known'].map((status) =>
                  h(
                    'button',
                    {
                      key: status,
                      type: 'button',
                      style: Object.assign(
                        {},
                        s.iconButton,
                        selected.status === status
                          ? { borderColor: statusColor(status), color: color.text, fontWeight: 600 }
                          : {},
                      ),
                      disabled: doc.busy,
                      onClick: () => setStatus(status),
                    },
                    t(`status.${status}`),
                  ),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: Object.assign({}, s.iconButton, {
                      marginLeft: 'auto',
                      borderColor: doc.focusId === selected.id ? color.accent : color.border,
                      color: doc.focusId === selected.id ? color.accent : color.muted,
                    }),
                    onClick: () => store.setFocus(cwd, doc.focusId === selected.id ? null : selected.id),
                  },
                  doc.focusId === selected.id ? '◉ ' + t('focus.label') : '◎ ' + t('focus.set'),
                ),
              ),
              sourceList.length > 0
                ? h(
                    'div',
                    {
                      style: { display: 'flex', flexDirection: 'column', gap: '5px', borderLeft: `2px solid ${color.border}`, paddingLeft: '8px' },
                      'data-dsh-terms-sources': 'true',
                    },
                    h(
                      'div',
                      { style: Object.assign({}, s.row, { gap: '5px' }) },
                      h('span', { style: s.muted }, t('node.sourceSessions') + '：'),
                      sourceGroups.length > 0
                        ? sourceGroups.map((group) =>
                            h(
                              'button',
                              {
                                key: group.id,
                                type: 'button',
                                style: s.sourceChip,
                                title: t('node.jumpTitle') + '\n' + group.id,
                                'data-source-session': group.id,
                                onClick: () => jumpSource({ sessionId: group.id }),
                              },
                              h('span', { 'aria-hidden': 'true' }, '↗'),
                              h(
                                'span',
                                { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '220px' } },
                                group.label,
                              ),
                            ),
                          )
                        : h('span', { style: s.muted }, t('node.sourceUnknown')),
                    ),
                    quotes.map((quote, index) =>
                      h(
                        'div',
                        {
                          key: 'quote-' + index,
                          style: {
                            color: color.muted,
                            fontSize: '11.5px',
                            lineHeight: 1.5,
                            maxHeight: '54px',
                            overflow: 'auto',
                            whiteSpace: 'pre-wrap',
                          },
                        },
                        `${t('node.sourceQuote')}：${quote}`,
                      ),
                    ),
                  )
                : null,
              h(
                'div',
                { style: Object.assign({}, s.row, { justifyContent: 'space-between' }) },
                h('span', { style: Object.assign({}, s.muted) }, t('note.title') + (noteFocus ? ' · ' + selected.term : '')),
                noteFocus
                  ? h(
                      'button',
                      { type: 'button', style: s.iconButton, 'aria-expanded': true, onClick: () => setNoteFocus(false) },
                      t('note.focusOff'),
                    )
                  : h(
                      'button',
                      { type: 'button', style: s.iconButton, 'aria-expanded': false, onClick: () => setNoteFocus(true) },
                      t('note.focusOn'),
                    ),
              ),
              h('textarea', {
                ref: noteAreaRef,
                'aria-label': t('note.title') + ' · ' + selected.term,
                style: noteFocus
                  ? Object.assign({}, s.textarea, {
                      flex: '1 1 auto',
                      minHeight: '120px',
                      height: 'auto',
                      maxHeight: 'none',
                      resize: 'none',
                      overflowY: 'auto',
                    })
                  : Object.assign({}, s.textarea, { minHeight: '150px', resize: 'vertical', overflowY: 'auto' }),
                value: noteDraft,
                placeholder: t('note.placeholder'),
                onChange: (event) => setNoteDraft(event.target.value),
              }),
              h(
                'div',
                { style: s.row },
                h(
                  'button',
                  {
                    type: 'button',
                    style: s.primary,
                    disabled: doc.busy,
                    title: t('note.saveTip'),
                    onClick: () => persistNote('save'),
                  },
                  doc.busy ? t('note.saving') : t('note.save'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: s.noteKnown,
                    disabled: doc.busy,
                    title: t('note.knownTip'),
                    'data-dsh-terms-known': 'true',
                    onClick: () => persistNote('known'),
                  },
                  selected.status === 'known' ? t('note.knownDone') : t('note.known'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: s.iconButton,
                    onClick: () => {
                      setCollectOpen(true)
                      setParentTouched(true)
                      setParentId(selected.id)
                      store.notify(cwd, '')
                    },
                  },
                  t('node.addChild'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: Object.assign({}, s.iconButton, { marginLeft: 'auto', color: color.danger }),
                    disabled: doc.busy,
                    onClick: deleteSelected,
                  },
                  t('node.delete'),
                ),
              ),
              h(
                'div',
                { style: Object.assign({}, s.muted, { fontSize: '11px', lineHeight: 1.4 }) },
                t('note.shortcutHint'),
              ),
            )
          : selected
          ? h(
              'div',
              {
                style: Object.assign({}, s.card, { flexDirection: 'row', alignItems: 'center', gap: '8px', padding: '7px 9px' }),
                'data-dsh-terms-detail': 'collapsed',
              },
              h('span', {
                style: { width: '8px', height: '8px', borderRadius: '50%', background: statusColor(selected.status), flex: '0 0 auto' },
              }),
              h(
                'span',
                { style: { fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } },
                selected.term,
              ),
              h('span', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t(`status.${selected.status}`)),
              h(
                'button',
                {
                  type: 'button',
                  style: Object.assign({}, s.iconButton, { marginLeft: 'auto' }),
                  'aria-label': t('note.title') + ' · ' + t('card.expand'),
                  'aria-expanded': false,
                  onClick: () => setDetailOpen(true),
                },
                t('card.expand') + ' ▸',
              ),
            )
          : h('div', { style: Object.assign({}, s.muted, { flex: '0 0 auto' }) }, t('node.noSelection')),
        toast
          ? h(
              'div',
              { role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id, style: toastStyle },
              h(
                'span',
                {
                  'aria-hidden': 'true',
                  style: {
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: 'rgba(255,255,255,0.24)',
                    fontSize: '12px',
                    lineHeight: 1,
                    flex: '0 0 auto',
                  },
                },
                '✓',
              ),
              h('span', { style: { minWidth: 0 } }, toast.text),
            )
          : null,
      )
    }

    /* ─────────── 回复下方的「收词」按钮 ─────────── */

    /** 和 Chat 操作条一致的图标按钮样式：无边框、字色 muted、悬停才有底色。 */
    const barIconStyle = {
      appearance: 'none',
      border: 'none',
      background: 'transparent',
      color: color.muted,
      borderRadius: '6px',
      padding: '2px 5px',
      fontSize: '13px',
      lineHeight: 1.5,
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      fontFamily: 'inherit',
    }

    /** 自绘 tooltip：和界面其它悬浮提示一个样式，替代浏览器原生 title 白框。 */
    function Tip(props) {
      const [open, setOpen] = useState(false)
      return h(
        'span',
        {
          style: { position: 'relative', display: 'inline-flex' },
          onMouseEnter: () => setOpen(true),
          onMouseLeave: () => setOpen(false),
          onFocus: () => setOpen(true),
          onBlur: () => setOpen(false),
          onKeyDown: (event) => {
            if (event.key === 'Escape') setOpen(false)
          },
        },
        props.children,
        open
          ? h(
              'span',
              {
                role: 'tooltip',
                style: {
                  position: 'absolute',
                  bottom: '100%',
                  left: '50%',
                  transform: 'translate(-50%, -6px)',
                  background: 'var(--dsw-alias-tooltip-bg, #1c2026)',
                  color: 'var(--dsw-alias-tooltip-label, #e8eaed)',
                  borderRadius: 'var(--dsw-radius-sm, 8px)',
                  padding: '3px 7px',
                  fontSize: '13px',
                  lineHeight: '20px',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                  zIndex: 30,
                },
              },
              props.label,
            )
          : null,
      )
    }

    function CollectAction(props) {
      const { messageId, sessionId, scope } = props
      const t = scope.locale.bind(NS)
      const [hover, setHover] = useState(false)
      const iconStyle = {
        color: hover ? 'var(--dsw-alias-label-secondary, currentColor)' : 'var(--dsw-alias-label-tertiary, currentColor)',
        background: hover ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.16))' : 'transparent',
      }
      const onClick = (event) => {
        beacon('collect.click')
        const cwd = resolveWorkspaceRoot(scope, sessionId)
        // 操作栏所在的 [data-turn-tail] 节点就是这条最终回复的正文容器（宿主 TurnTailNodeView 把 tail 和 assistant-actions 渲染在同一个 div 里）。
        const button = event && event.currentTarget
        let container = null
        try {
          container = button && typeof button.closest === 'function' ? button.closest('[data-turn-tail]') : null
        } catch {
          container = null
        }
        const turn = container ? String(container.getAttribute('data-turn-tail') || '') : ''
        beacon('collect.cwd', { cwd: cwd || null, sessionId: String(sessionId || ''), turn, hasContainer: Boolean(container) })
        if (cwd) store.requestCollect(cwd, { sessionId, messageId, turn, container })
        try {
          scope.sidebarRight.openTab(TAB_ID)
          beacon('collect.openTab.ok')
        } catch (error) {
          beacon('collect.openTab.error', {
            message: String((error && (error.stack || error.message)) || error).slice(0, 2000),
          })
        }
      }
      return h(
        Tip,
        { label: t('action.title') },
        h(
          'button',
          {
            type: 'button',
            'aria-label': t('action.title'),
            style: Object.assign({}, barIconStyle, iconStyle),
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            onClick,
          },
          '✎',
        ),
      )
    }

    /* ─────────── 输入框上方的入口按钮 ─────────── */

    function DockButton(props) {
      const { sessionId, scope } = props
      const t = scope.locale.bind(NS)
      const [hover, setHover] = useState(false)
      const iconStyle = {
        color: hover ? 'var(--dsw-alias-label-secondary, currentColor)' : 'var(--dsw-alias-label-tertiary, currentColor)',
        background: hover ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.16))' : 'transparent',
      }
      return h(
        Tip,
        { label: t('dock.title') },
        h(
          'button',
          {
            type: 'button',
            'aria-label': t('dock.title'),
            style: Object.assign({}, barIconStyle, iconStyle),
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            onClick: () => {
              beacon('dock.click')
              try {
                scope.sidebarRight.openTab(TAB_ID)
              } catch (error) {
                beacon('dock.openTab.error', {
                  message: String((error && (error.stack || error.message)) || error).slice(0, 2000),
                })
              }
            },
          },
          '🌿',
        ),
      )
    }

    /* ─────────── 选中文字后漂浮操作条里的「收进术语树」 ─────────── */

    function SelectionCollect(props) {
      const { sessionId, readText, clearSelection, dismiss, scope } = props
      const t = scope.locale.bind(NS)
      const onClick = () => {
        const text = readText ? readText() : ''
        const cleaned = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200)
        // 归属校验必须在 clearSelection() 之前做：它一调用，window.getSelection() 就变空了。
        // 只有当前选区确实落在「点了 ✎ 的那条回复」正文容器里，才把来源记到那个 messageId / turn 头上；
        // 否则（在别的回复里划的、或宿主已收起选区）只记「本会话 + 原文」，消息 ID 留空。
        const liveSelection = typeof window !== 'undefined' ? window.getSelection() : null
        const cwd = resolveWorkspaceRoot(scope, sessionId)
        const doc = cwd ? store.get(cwd) : null
        const pending = doc && doc.pending ? doc.pending : null
        let verified = false
        if (cwd && pending && pendingSelectionText(pending, liveSelection) === cleaned) verified = true
        if (clearSelection) clearSelection()
        if (dismiss) dismiss()
        if (!cleaned || !cwd) return
        const source = verified
          ? { sessionId: pending.sessionId || sessionId || '', messageId: pending.messageId || '', turn: pending.turn || '', quote: cleaned }
          : { sessionId: String(sessionId || ''), messageId: '', turn: '', quote: cleaned }
        const result = store.stage(cwd, cleaned, source)
        beacon('selection.click', { chars: cleaned.length, verified, result })
        if (result === 'ok' || result === 'staged') {
          try {
            scope.sidebarRight.openTab(TAB_ID)
          } catch {
            /* 侧栏打不开时暂存仍在，用户可手动点「术语」打开 */
          }
        }
      }
      return h(
        'button',
        {
          type: 'button',
          style: {
            appearance: 'none',
            border: 'none',
            background: 'transparent',
            color: 'inherit',
            borderRadius: '6px',
            padding: '2px 8px',
            fontSize: '12px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            fontFamily: 'inherit',
          },
          onClick,
        },
        `🌿 ${t('selection.collect')}`,
      )
    }

    /* ─────────── 装配 ─────────── */

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        beacon('apply.start')
        const disposers = []
        const keep = (disposer) => {
          if (typeof disposer === 'function') disposers.push(disposer)
        }

        const localeDisposer = ctx.locale.register(NS, { zh: ZH, en: EN })
        keep(localeDisposer)

        keep(
          ctx.sidebarRightTabs.register({
            id: TAB_ID,
            kind: TAB_ID,
            priority: 'extension',
            title: () => ctx.locale.bind(NS)('tab.title'),
            guide: [
              {
                id: 'dsh-terms.open',
                order: 30,
                title: () => ctx.locale.bind(NS)('tab.title'),
                description: () => ctx.locale.bind(NS)('guide.desc'),
              },
            ],
          }),
        )

        keep(
          ctx.slots.inject('sidebar.right.pane.tab', () =>
            ctx.slots.register(
              {
                name: 'sidebar.right.pane.tab',
                key: TAB_ID,
                locale: NS,
                inject: (sessionId) => ({ sessionId, scope: ctx }),
              },
              TermsPanelSafe,
            ),
          ),
        )

        keep(
          ctx.slots.inject('sidebar.right.pane.tab.title', () =>
            ctx.slots.register(
              { name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NS },
              () => h('span', null, ctx.locale.bind(NS)('tab.title')),
            ),
          ),
        )

        keep(
          ctx.slots.inject('conversation.chat.assistant-actions', () =>
            ctx.slots.register(
              {
                name: 'conversation.chat.assistant-actions',
                id: 'dsh-terms/collect',
                order: 80,
                locale: NS,
                inject: (sessionId) => ({ sessionId, scope: ctx }),
              },
              CollectAction,
            ),
          ),
        )

        keep(
          ctx.slots.inject('conversation.composer.dock', () =>
            ctx.slots.register(
              {
                name: 'conversation.composer.dock',
                id: 'dsh-terms/dock',
                order: 60,
                locale: NS,
                inject: (sessionId) => ({ sessionId, scope: ctx }),
              },
              DockButton,
            ),
          ),
        )

        keep(
          ctx.slots.inject('conversation.chat.selection-actions', () =>
            ctx.slots.register(
              {
                name: 'conversation.chat.selection-actions',
                id: 'dsh-terms/collect-selection',
                order: 40,
                label: () => ctx.locale.bind(NS)('selection.collect'),
                inject: (sessionId) => ({ sessionId, scope: ctx }),
              },
              SelectionCollect,
            ),
          ),
        )

        ctx.effect(() => () => {
          for (const disposer of disposers.reverse()) {
            try {
              disposer()
            } catch {
              /* 卸载时忽略单个失败 */
            }
          }
          disposers.length = 0
        })

        beacon('apply.ok')
      },
    }
  },
})
