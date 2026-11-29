import { useEffect, useRef } from 'react'
import type { DetailedHTMLProps, HTMLAttributes as ReactHTMLAttributes } from 'react'
import './sakugaControls.css'

interface ToastElement extends HTMLElement {
  show: (message: string) => void
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-toast': DetailedHTMLProps<ReactHTMLAttributes<ToastElement>, ToastElement>
    }
  }
}

interface SakugaToastProps {
  // Identifies the notification so each new one replays the arrival animation
  notificationId: string | null
  message: string | null
}

export function SakugaToast({ notificationId, message }: SakugaToastProps) {
  const ref = useRef<ToastElement>(null)

  useEffect(() => {
    if (notificationId && message) ref.current?.show(message)
  }, [notificationId, message])

  return <sakuga-toast ref={ref} className="sakuga-toast" />
}
