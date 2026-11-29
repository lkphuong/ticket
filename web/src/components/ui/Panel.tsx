import type { ReactNode } from 'react'

interface PanelProps {
  title: string
  aside?: ReactNode
  children: ReactNode
}

export function Panel({ title, aside, children }: PanelProps) {
  return (
    <section className="manga-panel">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-t-[11px] border-b-[2.5px] border-ink bg-accent-100 px-4 py-2.5">
        <h2 className="font-display text-xl whitespace-nowrap text-ink">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  )
}
