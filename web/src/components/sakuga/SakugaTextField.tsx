import { useLayoutEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes, ReactNode } from 'react'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-input'
const load = () => import('../../../vendor/sakuga-vfx/input.js')

interface InputElement extends HTMLElement {
  value: string
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-input': DetailedHTMLProps<ReactHTMLAttributes<InputElement>, InputElement> & {
        label: string
        type?: string
        name?: string
        autocomplete?: string
        placeholder?: string
      }
    }
  }
}

interface SakugaTextFieldProps {
  id?: string
  label: string
  type: 'text' | 'password' | 'search'
  name: string
  autoComplete?: string
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  value: string
  onChange: (value: string) => void
  fallback: ReactNode
}

// Dust-kicking text field; the caller's native input renders until the element is available
export function SakugaTextField({ id, label, type, name, autoComplete = 'off', placeholder, invalid, describedBy, value, onChange, fallback }: SakugaTextFieldProps) {
  const ready = useSakugaElement(TAG, load, typeof HTMLElement.prototype.attachInternals === 'function')
  const ref = useRef<InputElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const input = element.shadowRoot?.querySelector('input') ?? element
    const handleInput = () => onChange(element.value)
    // The input lives in a shadow root, so the browser's implicit Enter submission never reaches the form
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && !event.isComposing) element.closest('form')?.requestSubmit()
    }
    input.addEventListener('input', handleInput)
    element.addEventListener('keydown', handleKeyDown)
    return () => {
      input.removeEventListener('input', handleInput)
      element.removeEventListener('keydown', handleKeyDown)
    }
  }, [ready, onChange])

  useLayoutEffect(() => {
    const element = ref.current
    if (element && element.value !== value) element.value = value
  }, [ready, value])

  if (!ready) return fallback

  return (
    <sakuga-input
      ref={ref}
      id={id}
      label={label}
      type={type}
      name={name}
      autocomplete={autoComplete}
      placeholder={placeholder}
      aria-invalid={invalid ? 'true' : undefined}
      aria-describedby={describedBy}
      className="sakuga-field"
    />
  )
}
