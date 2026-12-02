import { useState } from 'react'
import { applyTheme, isTheme, toggleTheme, writeStoredTheme } from '../../lib/theme.ts'
import type { Theme } from '../../lib/theme.ts'
import { Icon } from './Icon.tsx'

// The inline script in index.html has already set the attribute before React mounts
function readAppliedTheme(): Theme {
  const applied = document.documentElement.dataset.theme
  return isTheme(applied) ? applied : 'light'
}

type ThemeTogglePlacement = 'floating' | 'inline'

interface ThemeToggleProps {
  // Floating pins the control to the screen corner for pages without a header; inline suits the app header
  placement?: ThemeTogglePlacement
}

const FLOATING_CLASSES =
  'fixed z-40 size-11 border border-line-strong bg-surface text-ink shadow-lift hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600'
const INLINE_CLASSES = 'size-8 text-white/90 hover:bg-white/20 hover:text-white focus-visible:outline-white'

// The floating placement sits below modals (z-50) and toasts (z-60) and clears device safe areas
export function ThemeToggle({ placement = 'floating' }: ThemeToggleProps) {
  const [theme, setTheme] = useState<Theme>(readAppliedTheme)
  const next = toggleTheme(theme)
  const label = next === 'dark' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'

  function handleToggle() {
    applyTheme(next)
    writeStoredTheme(next)
    setTheme(next)
  }

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={handleToggle}
      style={
        placement === 'floating'
          ? { right: 'max(1rem, env(safe-area-inset-right))', bottom: 'max(1rem, env(safe-area-inset-bottom))' }
          : undefined
      }
      className={`inline-flex items-center justify-center rounded-full transition-colors print:hidden ${
        placement === 'floating' ? FLOATING_CLASSES : INLINE_CLASSES
      }`}
    >
      <Icon name={next === 'dark' ? 'moon' : 'sun'} className={placement === 'floating' ? 'size-5' : 'size-4'} />
    </button>
  )
}
