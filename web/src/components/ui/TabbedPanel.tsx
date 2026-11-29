import { useId, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

export interface TabbedPanelTab {
  id: string
  label: string
  content: ReactNode
}

interface TabbedPanelProps {
  ariaLabel: string
  tabs: readonly TabbedPanelTab[]
}

// Panel whose header holds the tab strip; only the active tab's content is rendered so long lists do not stack up
export function TabbedPanel({ ariaLabel, tabs }: TabbedPanelProps) {
  const baseId = useId()
  const [activeId, setActiveId] = useState(tabs[0]?.id)
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeId))
  const active = tabs[activeIndex]

  const tabId = (id: string) => `${baseId}-tab-${id}`
  const panelId = (id: string) => `${baseId}-panel-${id}`

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const step = event.key === 'ArrowRight' ? 1 : -1
    const next = tabs[(activeIndex + step + tabs.length) % tabs.length]
    setActiveId(next.id)
    document.getElementById(tabId(next.id))?.focus()
  }

  if (!active) return null

  return (
    <section className="manga-panel">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-wrap gap-1 rounded-t-[11px] border-b-[2.5px] border-ink bg-accent-100 px-3 pt-2"
      >
        {tabs.map((tab) => {
          const selected = tab.id === active.id
          return (
            <button
              key={tab.id}
              id={tabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(tab.id)}
              onKeyDown={handleKeyDown}
              className={`-mb-[2.5px] rounded-t-[8px] border-[2.5px] border-b-0 px-4 py-1.5 font-display text-lg whitespace-nowrap transition-colors ${
                selected ? 'border-ink bg-surface text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
      <div id={panelId(active.id)} role="tabpanel" aria-labelledby={tabId(active.id)}>
        {active.content}
      </div>
    </section>
  )
}
