import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  action?: ReactNode
  centered?: boolean
}

export function PageHeader({ title, description, action, centered = false }: PageHeaderProps) {
  return (
    <div className={`speed-lines-header relative isolate z-10 mb-8 flex flex-wrap items-end gap-4 ${centered ? 'justify-center text-center' : 'justify-between'}`}>
      <div>
        <h1 className="chapter-title">
          <span>{title}</span>
        </h1>
        {description && <p className={`mt-3 max-w-prose text-sm font-medium text-ink-muted ${centered ? 'mx-auto' : ''}`}>{description}</p>}
      </div>
      {action}
    </div>
  )
}
