'use strict'

const { h } = require('../runtime.cjs')

/** 纯展示：面板顶部居中的绿色保存/操作提示。停留时长、淡出计时由容器负责。 */
function ToastFeedback(props) {
  const toast = props && props.toast
  if (!toast) return null
  const style = {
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
    background: 'var(--dsw-alias-state-success-primary, #17a26b)',
    border: '1px solid color-mix(in srgb, var(--dsw-alias-label-on-color, #ffffff) 24%, transparent)',
    boxShadow: '0 10px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(0,0,0,0.25)',
    color: 'var(--dsw-alias-label-on-color, #ffffff)',
    fontSize: '13px',
    fontWeight: 600,
    lineHeight: 1.4,
    letterSpacing: '0.01em',
    opacity: toast.leaving ? 0 : 1,
    transform: toast.leaving ? 'translate(-50%, -8px) scale(0.98)' : 'translate(-50%, 0) scale(1)',
    transition: 'opacity 260ms ease, transform 260ms ease',
    animation: toast.leaving ? 'none' : 'dshTermsToastIn 200ms ease-out',
  }
  return h(
    'div',
    { role: 'status', 'aria-live': 'polite', 'data-dsh-terms-toast': toast.id, style },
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
          background: 'color-mix(in srgb, var(--dsw-alias-label-on-color, #ffffff) 24%, transparent)',
          fontSize: '12px',
          lineHeight: 1,
          flex: '0 0 auto',
        },
      },
      '✓',
    ),
    h('span', { style: { minWidth: 0 } }, toast.text),
  )
}

module.exports = { ToastFeedback }
