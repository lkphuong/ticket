import type { TextareaHTMLAttributes } from 'react'
import './sakugaControls.css'

type SakugaTextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement>

// Multi-line field in the Sakuga style: thick ink outline, hard offset shadow and a spring pop on focus
export function SakugaTextArea({ className = '', ...rest }: SakugaTextAreaProps) {
  return <textarea {...rest} className={`sakuga-textarea ${className}`.trim()} />
}
