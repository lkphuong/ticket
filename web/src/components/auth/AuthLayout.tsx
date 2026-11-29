import type { ReactNode } from 'react'

interface AuthLayoutProps {
  readonly children: ReactNode
}

// Manga cover: radiating speed lines and halftone behind a big lettered title, one sign-in sheet in front
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#1f1715] px-4 py-10 text-[#f3e9d8]">
      <div aria-hidden="true" className="auth-speed-lines absolute inset-0 -z-10" />
      <div aria-hidden="true" className="auth-halftone absolute inset-0 -z-10" />
      <h1 className="auth-logo font-display relative z-10 text-center text-7xl leading-none sm:text-8xl">
        <span>VTDesk</span>
      </h1>
      <p className="relative z-10 mt-4 mb-8 max-w-sm text-center text-base font-bold text-balance text-[#f3e9d8]">
        Gửi, điều phối và nghiệm thu yêu cầu giữa các phòng ban tại một nơi.
      </p>
      <div className="auth-sheet relative z-10 w-full max-w-sm rounded-[18px] border-[3px] border-[#f3e9d8] bg-surface p-6 text-ink shadow-[7px_8px_0_#d8402a] sm:p-8">
        {children}
      </div>
    </main>
  )
}
