import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_TIMER_DELAY_MS } from '../src/config.js'
import { armRunDeadline } from '../src/run.js'

describe('long run deadlines', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps a deadline beyond Node timer limit instead of firing immediately or becoming unlimited', () => {
    vi.useFakeTimers()
    const fired = vi.fn()
    const cancel = armRunDeadline(MAX_TIMER_DELAY_MS + 1_000, fired)

    vi.advanceTimersByTime(MAX_TIMER_DELAY_MS)
    expect(fired).not.toHaveBeenCalled()

    vi.advanceTimersByTime(999)
    expect(fired).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(fired).toHaveBeenCalledTimes(1)

    cancel?.()
  })

  it('does not arm a timer for the explicitly unlimited deadline', () => {
    vi.useFakeTimers()
    const fired = vi.fn()
    const cancel = armRunDeadline(0, fired)

    vi.runOnlyPendingTimers()
    expect(fired).not.toHaveBeenCalled()
    expect(cancel).toBeUndefined()
  })
})
