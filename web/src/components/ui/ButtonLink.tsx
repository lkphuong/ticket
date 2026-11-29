import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buildButtonClassName } from './buttonStyles.ts'
import type { ButtonSize, ButtonVariant } from './buttonStyles.ts'

interface ButtonLinkProps {
  to: string
  state?: unknown
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  children: ReactNode
}

// Navigation that looks like a Button; a real link so it keeps link semantics, middle-click and open-in-new-tab
export function ButtonLink({ to, state, variant = 'secondary', size = 'md', className = '', children }: ButtonLinkProps) {
  return (
    <Link to={to} state={state} className={buildButtonClassName(variant, size, className)}>
      {children}
    </Link>
  )
}
