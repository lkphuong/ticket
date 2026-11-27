import type { ReactNode } from 'react'

interface AuthLayoutProps {
  readonly children: ReactNode
}

// A single card centred on the screen; the brand sits on top of it
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-10 items-center justify-center rounded-lg bg-accent-600 text-base font-bold tracking-wider text-white"
        >
          ND
        </span>
        <span className="text-xl font-bold tracking-tight text-ink">VTDesk</span>
      </div>
      <div className="w-full overflow-hidden rounded-lg border border-line bg-surface shadow-lift">
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </main>
  )
}
