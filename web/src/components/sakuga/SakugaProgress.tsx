import { useId, useLayoutEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import './sakugaControls.css'

interface ProgressElement extends HTMLElement {
  set(value: number, instant?: boolean): void
  reset(): void
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-progress': DetailedHTMLProps<ReactHTMLAttributes<ProgressElement>, ProgressElement> & {
        label: string
        'done-label': string
      }
    }
  }
}

interface SakugaProgressProps {
  label: string
  value: number
  onDone: () => void
}

export function SakugaProgress({ label, value, onDone }: SakugaProgressProps) {
  const ref = useRef<ProgressElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const available = Boolean(window.customElements?.get('sakuga-progress'))

  useLayoutEffect(() => {
    const previousFocus = document.activeElement
    const app = document.getElementById('root')
    const wasInert = app?.inert ?? false

    // A fixed portal keeps the shared Sakuga canvas above the dialog.
    if (app) app.inert = true
    dialogRef.current?.focus({ preventScroll: true })

    return () => {
      if (app) app.inert = wasInert
      if (previousFocus instanceof HTMLElement) {
        queueMicrotask(() => previousFocus.focus({ preventScroll: true }))
      }
    }
  }, [])

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.reset()
    element.addEventListener('sakuga:done', onDone)
    return () => element.removeEventListener('sakuga:done', onDone)
  }, [available, onDone])

  useLayoutEffect(() => {
    const element = ref.current
    if (element) element.set(value, matchMedia('(prefers-reduced-motion: reduce)').matches)
    else if (value === 1) onDone()
  }, [value, onDone, available])

  return createPortal(
    <div className="fixed inset-0 z-[100] flex overflow-auto overscroll-contain bg-black/40 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Tab') event.preventDefault()
        }}
        className="m-auto w-full max-w-sm rounded-2xl bg-surface px-5 pt-6 pb-5 text-center text-ink shadow-xl outline-none sm:px-7"
      >
        <h2 id={titleId} className="text-balance font-display text-xl">{label}</h2>
        <div className="mt-13 grid min-h-52 items-center">
          {available ? (
            <sakuga-progress ref={ref} className="sakuga-task-progress" label={label} done-label="Hoàn tất" />
          ) : (
            <progress className="mx-auto w-64 max-w-full" aria-label={label} max={1} value={value} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
