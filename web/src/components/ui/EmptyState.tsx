import type { ReactNode } from 'react'
import { Burst } from './Burst.tsx'

interface EmptyStateProps {
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="tone-dots flex flex-col items-center px-6 py-12 text-center">
      <Burst className="size-12 text-pop" />
      <p className="mt-3 font-display text-2xl text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm font-medium text-ink-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
