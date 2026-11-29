import type { ReactNode } from 'react'
import { SakugaHint } from '../sakuga/SakugaHint.tsx'

interface FormFieldProps {
  id: string
  label: string
  hint?: string
  help?: string
  error?: string
  children: ReactNode
}

export function FormField({ id, label, hint, help, error, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {help && <SakugaHint text={help} label={`Gợi ý: ${label}`} />}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-brick-700">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-ink-muted">{hint}</p>
      ) : null}
    </div>
  )
}
