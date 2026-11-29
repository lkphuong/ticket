import type { ChangeEvent } from 'react'

interface FileInputProps {
  id: string
  selectedCount: number
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  invalid?: boolean
  describedBy?: string
}

// Themed picker so the labels stay Vietnamese regardless of browser language
export function FileInput({ id, selectedCount, onChange, invalid, describedBy }: FileInputProps) {
  return (
    <div className="flex items-center gap-3">
      <input id={id} type="file" multiple onChange={onChange} aria-invalid={invalid || undefined} aria-describedby={describedBy} className="peer sr-only" />
      <label
        htmlFor={id}
        className="cursor-pointer rounded-[12px] border-2 border-ink bg-surface px-3 py-1.5 text-sm font-bold text-ink hover:bg-accent-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-600"
      >
        Chọn tệp
      </label>
      <span className="text-sm text-ink-muted">{selectedCount > 0 ? `${selectedCount} tệp đã chọn` : 'Chưa chọn tệp'}</span>
    </div>
  )
}
