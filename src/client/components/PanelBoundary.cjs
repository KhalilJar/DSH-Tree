'use strict'

const { React, h } = require('../runtime.cjs')
const { beacon } = require('../beacon.cjs')

/* ─────────── 右侧面板的错误边界 ─────────── */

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

module.exports = { PanelBoundary }
