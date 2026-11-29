import { createElement } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import { useSakugaElement } from '../sakuga/useSakugaElement.ts'
import '../sakuga/sakugaControls.css'
import { buildButtonClassName } from './buttonStyles.ts'
import type { ButtonSize, ButtonVariant } from './buttonStyles.ts'

const SAKUGA_TAG = 'sakuga-button'
const loadSakugaButton = () => import('../../../vendor/sakuga-vfx/button.js')

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

// Submit, ghost and disclosure buttons stay native to preserve their behavior and accessibility attributes.
export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', disabled, onClick, children, ...rest }: ButtonProps) {
  const sakugaReady = useSakugaElement(SAKUGA_TAG, loadSakugaButton)

  if (sakugaReady && type === 'button' && variant !== 'ghost' && rest['aria-expanded'] === undefined) {
    const sakugaClass = `sakuga-action ${size === 'sm' ? 'sakuga-action-sm' : ''} ${variant === 'danger' ? 'sakuga-action-danger' : ''} ${className}`
    return createElement(
      SAKUGA_TAG,
      {
        variant: variant === 'primary' || variant === 'danger' ? undefined : 'secondary',
        disabled: disabled || undefined,
        className: sakugaClass,
        title: rest.title,
        'aria-label': rest['aria-label'],
        onClick: disabled ? undefined : onClick,
      },
      children,
    )
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={buildButtonClassName(variant, size, className)}
      {...rest}
    >
      {children}
    </button>
  )
}
