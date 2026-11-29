import { useLayoutEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes, ReactNode } from 'react'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-tabs'
const load = () => import('../../../vendor/sakuga-vfx/tabs.js')

interface TabsElement extends HTMLElement {
  selected: number
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-tabs': DetailedHTMLProps<ReactHTMLAttributes<TabsElement>, TabsElement> & {
        label: string
        selected?: number
      }
    }
  }
}

export interface SakugaTabOption {
  value: string
  label: string
}

interface SakugaTabsProps {
  label: string
  options: readonly SakugaTabOption[]
  value: string
  onChange: (value: string) => void
  fallback: ReactNode
}

// Animated tab strip; the caller's native tab list renders until the element is available
export function SakugaTabs({ label, options, value, onChange, fallback }: SakugaTabsProps) {
  const ready = useSakugaElement(TAG, load)
  const ref = useRef<TabsElement>(null)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const handleChange = (event: Event) => onChange((event as CustomEvent<{ value: string }>).detail.value)
    element.addEventListener('change', handleChange)
    return () => element.removeEventListener('change', handleChange)
  }, [ready, onChange])

  useLayoutEffect(() => {
    const element = ref.current
    if (element && element.selected !== selectedIndex) element.selected = selectedIndex
  }, [ready, selectedIndex])

  if (!ready) return fallback

  return (
    <sakuga-tabs ref={ref} label={label} selected={selectedIndex} className="sakuga-tabs">
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </sakuga-tabs>
  )
}
