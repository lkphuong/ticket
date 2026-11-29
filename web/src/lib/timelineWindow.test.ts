import { describe, expect, it } from 'vitest'
import type { TimelineStep } from './ticketTimeline.ts'
import { collapseTimeline } from './timelineWindow.ts'

function makeSteps(states: TimelineStep['state'][]): TimelineStep[] {
  return states.map((state, index) => ({ label: `Step ${index}`, status: 'open', state }) as TimelineStep)
}

describe('collapseTimeline', () => {
  it('should_return_every_step_when_history_fits_the_limit', () => {
    const steps = makeSteps(['done', 'current', 'upcoming'])
    expect(collapseTimeline(steps, 5)).toBe(steps)
  })

  it('should_end_at_the_current_step_when_history_is_longer_than_the_limit', () => {
    const steps = makeSteps(['done', 'done', 'done', 'done', 'done', 'current', 'upcoming'])
    const result = collapseTimeline(steps, 3)
    expect(result.map((step) => step.label)).toEqual(['Step 3', 'Step 4', 'Step 5'])
  })

  it('should_end_at_the_last_done_step_when_there_is_no_current_step', () => {
    const steps = makeSteps(['done', 'done', 'done', 'done', 'upcoming', 'upcoming'])
    const result = collapseTimeline(steps, 2)
    expect(result.map((step) => step.label)).toEqual(['Step 2', 'Step 3'])
  })
})
