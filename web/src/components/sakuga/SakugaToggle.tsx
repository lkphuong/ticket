import { useLayoutEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes, ReactNode } from 'react'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-toggle'
const load = () => import('../../../vendor/sakuga-vfx/toggle.js')

interface ToggleElement extends HTMLElement {
  checked: boolean
  disabled: boolean
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-toggle': DetailedHTMLProps<ReactHTMLAttributes<ToggleElement>, ToggleElement> & {
        label: string
      }
    }
  }
}

interface SakugaToggleProps {
  label: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
  // Changes whenever the owner finishes an async update, so a refused flip snaps back to the real state
  settledKey: string
  fallback: ReactNode
}

// Animated switch; the caller's native switch renders until the element is available
export function SakugaToggle({ label, checked, disabled, onChange, settledKey, fallback }: SakugaToggleProps) {
  const ready = useSakugaElement(TAG, load, typeof HTMLElement.prototype.attachInternals === 'function')
  const ref = useRef<ToggleElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const handleChange = () => onChange(element.checked)
    element.addEventListener('change', handleChange)
    return () => element.removeEventListener('change', handleChange)
  }, [ready, onChange])

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    if (element.checked !== checked) element.checked = checked
    element.disabled = disabled
  }, [ready, checked, disabled, settledKey])

  if (!ready) return fallback

  return <sakuga-toggle ref={ref} label={label} className="sakuga-toggle" />
}
