interface BurstProps {
  className?: string
}

// Twelve-point impact star used as a manga sound-effect accent
export function Burst({ className = 'size-8' }: BurstProps) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        d="M24 2l4.6 11.2L39.4 7l-3.4 12 12 1.6-9.6 7.6L45 38l-12-2.4L29 47l-5-9.8L19 47l-4-11.4L3 38l8.6-9.8L2 20.6 14 19 10.6 7l10.8 6.2z"
        fill="currentColor"
        stroke="#1f1715"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
