import { useLayoutEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes, ReactNode } from 'react'
import { useSakugaElement } from './useSakugaElement.ts'
import './sakugaControls.css'

const TAG = 'sakuga-rating'
const load = () => import('../../../vendor/sakuga-vfx/rating.js')

interface RatingElement extends HTMLElement {
  value: number
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-rating': DetailedHTMLProps<ReactHTMLAttributes<RatingElement>, RatingElement> & {
        label: string
        'star-label': string
      }
    }
  }
}

interface SakugaRatingProps {
  value: number
  onChange: (value: number) => void
  fallback: ReactNode
}

export function SakugaRating({ value, onChange, fallback }: SakugaRatingProps) {
  const ready = useSakugaElement(TAG, load, typeof HTMLElement.prototype.attachInternals === 'function')
  const ref = useRef<RatingElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const change = () => onChange(element.value)
    element.addEventListener('change', change)
    return () => element.removeEventListener('change', change)
  }, [ready, onChange])

  useLayoutEffect(() => {
    const element = ref.current
    if (element && element.value !== value) element.value = value
  }, [ready, value])

  if (!ready) return fallback

  return <sakuga-rating ref={ref} label="Điểm nghiệm thu" star-label="{n} sao" className="sakuga-rating" />
}
