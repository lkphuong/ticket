import type { TicketPriority, TicketStatus } from '../../domain/ticket.ts'

export const STATUS_TONE_CLASSES: Record<TicketStatus, string> = {
  open: 'bg-sea-100 text-sea-700',
  in_progress: 'bg-blue-100 text-blue-700',
  waiting: 'bg-ochre-100 text-ochre-800',
  resolved: 'bg-moss-100 text-moss-700',
  pending_approval: 'bg-ochre-100 text-ochre-800',
  closed: 'bg-ash-200 text-ash-700',
}

// Solid fills used where a status is drawn as a tile rather than written
export const STATUS_MARK_CLASSES: Record<TicketStatus, string> = {
  open: 'bg-sea-700',
  in_progress: 'bg-blue-700',
  waiting: 'bg-ochre-500',
  resolved: 'bg-moss-700',
  pending_approval: 'bg-ochre-500',
  closed: 'bg-ash-700',
}

// Priority badges share the inked frame; only high and urgent carry a fill
export const PRIORITY_TONE_CLASSES: Record<TicketPriority, string> = {
  low: 'bg-surface text-ash-700',
  medium: 'bg-surface text-ink',
  high: 'bg-ochre-100 text-ochre-800',
  urgent: 'bg-brick-500 text-on-accent',
}

// Frames that carry status on a department tile
export const STATUS_RING_CLASSES: Record<TicketStatus, string> = {
  open: 'ring-sea-700',
  in_progress: 'ring-blue-700',
  waiting: 'ring-ochre-500',
  resolved: 'ring-moss-700',
  pending_approval: 'ring-ochre-500',
  closed: 'ring-ash-700',
}

export const OVERDUE_RING_CLASS = 'ring-ink'

export const OVERDUE_MARK_CLASS = 'bg-ink'
