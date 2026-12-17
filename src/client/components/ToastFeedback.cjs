'use strict'

const { h } = require('../runtime.cjs')
const { Icon } = require('./Icon.cjs')

/** 纯展示：面板顶部居中的保存/操作提示。停留时长、淡出计时与位置由容器负责。 */
function ToastFeedback(props) {
  const toast = props && props.toast
  if (!toast) return null
  const style = {
    left: toast.rect ? `${toast.rect.left + toast.rect.width / 2}px` : '50%',
    top: toast.rect ? `${toast.rect.top + 12}px` : '16px',
    maxWidth: toast.rect ? `${Math.max(180, toast.rect.width - 24)}px` : 'calc(100vw - 32px)',
    transform: toast.leaving ? 'translate(-50%, -8px) scale(.97)' : 'translate(-50%, 0) scale(1)',
  }
  const error = toast.kind === 'error'
  return h(
    'div',
    {
      role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id,
      className: `dt-toast${error ? ' is-error' : ''}${toast.leaving ? ' is-leaving' : ''}`,
      style,
    },
    h('span', { className: 'dt-toast-icon', 'aria-hidden': 'true' }, h(Icon, { name: error ? 'alert' : 'check', size: 12, strokeWidth: 2 })),
    h('span', { style: { minWidth: 0 } }, toast.text),
  )
}

module.exports = { ToastFeedback }
