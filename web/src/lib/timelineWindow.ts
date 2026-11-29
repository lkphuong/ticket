import type { TimelineStep } from './ticketTimeline.ts'

export const COLLAPSED_TIMELINE_STEPS = 5

// Keeps the most recent steps up to the current one, so a long history shows where the ticket stands without scrolling
export function collapseTimeline(steps: TimelineStep[], limit: number = COLLAPSED_TIMELINE_STEPS): TimelineStep[] {
  if (steps.length <= limit) return steps
  const currentIndex = steps.findLastIndex((step) => step.state === 'current')
  const lastDoneIndex = steps.findLastIndex((step) => step.state === 'done')
  const anchor = currentIndex >= 0 ? currentIndex : lastDoneIndex >= 0 ? lastDoneIndex : steps.length - 1
  const end = anchor + 1
  return steps.slice(Math.max(0, end - limit), end)
}
