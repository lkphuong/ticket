interface BadgeProps {
  label: string
  toneClass: string
}

export function Badge({ label, toneClass }: BadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-[6px] border-[1.5px] border-ink px-2 py-px text-xs font-extrabold whitespace-nowrap ${toneClass}`}>
      {label}
    </span>
  )
}
