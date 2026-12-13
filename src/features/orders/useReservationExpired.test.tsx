import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useReservationExpired } from './useReservationExpired'

const start = new Date('2026-12-01T10:00:00Z')
afterEach(() => vi.useRealTimers())

describe('reservation deadline', () => {
  it('updates at expiry without a reload and cleans up its timer on unmount', () => {
    vi.useFakeTimers()
    vi.setSystemTime(start)
    const { result, unmount } = renderHook(() =>
      useReservationExpired('2026-12-01T10:00:01Z'),
    )
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1001))
    expect(result.current).toBe(true)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('handles a changed deadline already in the past and null reservations', () => {
    vi.useFakeTimers()
    vi.setSystemTime(start)
    const { result, rerender } = renderHook(
      ({ date }: { date: string | null }) => useReservationExpired(date),
      { initialProps: { date: null as string | null } },
    )
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(2000))
    rerender({ date: '2026-12-01T10:00:01Z' })
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)
    rerender({ date: null })
    expect(result.current).toBe(false)
  })
})
