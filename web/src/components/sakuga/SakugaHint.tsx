import { createElement } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes } from 'react'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-tooltip'
const load = () => import('../../../vendor/sakuga-vfx/tooltip.js')

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-tooltip': DetailedHTMLProps<ReactHTMLAttributes<HTMLElement>, HTMLElement> & {
        text: string
        label: string
      }
    }
  }
}

interface SakugaHintProps {
  text: string
  label: string
}

// Help bubble beside a field; renders nothing until the element is available because the hint is optional
export function SakugaHint({ text, label }: SakugaHintProps) {
  const ready = useSakugaElement(TAG, load)
  if (!ready) return null
  return createElement(TAG, { text, label, class: 'sakuga-hint' })
}
