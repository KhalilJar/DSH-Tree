'use strict'

const { callApi } = require('./api.cjs')
const { fmt, errText, uid, parseTerms, nowIso } = require('./utils.cjs')

/**
 * Client 端唯一可写状态（按工作区 cwd 分桶）。
 * 磁盘真源在 Host；这里只保存草稿、选中/焦点、待收词暂存与串行提交队列。
 */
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
    stage(cwd, text, source, t) {
      const cleaned = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200)
      if (!cleaned) return 'invalid'
      const doc = ensure(cwd)
      const key = cleaned.toLowerCase()
      const existing = doc.terms.find((term) => String(term.term).toLowerCase() === key)
      if (existing) {
        doc.selectedId = existing.id
        doc.notice = fmt(t ? t('selection.exists') : 'selection.exists', { term: existing.term })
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

module.exports = { store }
