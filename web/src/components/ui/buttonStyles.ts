export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
export type ButtonSize = 'md' | 'sm'

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-1.5 rounded-[12px] border-2 font-sans font-extrabold transition-[background-color,color,transform,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-600/40 disabled:cursor-not-allowed disabled:opacity-50 no-underline whitespace-nowrap'

// Solid variants carry the inked offset shadow; ghost stays flat for low-emphasis text actions
const RAISED_CLASSES = 'border-ink shadow-[2px_2px_0_var(--color-pop)] active:translate-x-px active:translate-y-px active:shadow-none'

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-10 px-4 text-sm',
  sm: 'min-h-8 px-3 text-[13px]',
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: `${RAISED_CLASSES} bg-accent-600 text-on-accent hover:bg-accent-700`,
  secondary: `${RAISED_CLASSES} bg-surface text-ink hover:bg-accent-100`,
  danger: `${RAISED_CLASSES} bg-brick-500 text-on-accent hover:bg-brick-700`,
  ghost: 'border-transparent bg-transparent text-ink-muted hover:border-ink hover:bg-accent-100 hover:text-ink',
}

// Single source of the native button look, shared by buttons and by links that must look like buttons
export function buildButtonClassName(variant: ButtonVariant, size: ButtonSize, className = ''): string {
  return `${BASE_CLASSES} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim()
}
