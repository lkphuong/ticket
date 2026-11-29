import { createElement } from 'react'
import { Button } from '../ui/Button.tsx'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-button'
const load = () => import('../../../vendor/sakuga-vfx/button.js')

interface SakugaSubmitButtonProps {
  children: string
  disabled: boolean
  fullWidth?: boolean
}

export function SakugaSubmitButton({ children, disabled, fullWidth = false }: SakugaSubmitButtonProps) {
  const ready = useSakugaElement(TAG, load)

  return (
    <>
      {/* The native submitter also handles implicit Enter submission from a form field. */}
      <Button
        type="submit"
        disabled={disabled}
        aria-hidden={ready || undefined}
        tabIndex={ready ? -1 : undefined}
        className={ready ? 'sr-only' : undefined}
      >
        {children}
      </Button>
      {ready && createElement(TAG, {
        type: 'submit',
        disabled,
        className: fullWidth ? 'sakuga-submit sakuga-submit-block' : 'sakuga-submit',
      }, children)}
    </>
  )
}
