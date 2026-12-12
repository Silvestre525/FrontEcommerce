import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/catalog'
import { useRequest } from './useRequest'

afterEach(() => vi.useRealTimers())

describe('account requests', () => {
  it('prevents simultaneous submissions', async () => {
    const { result } = renderHook(() => useRequest())
    let resolve!: (value: string) => void
    const operation = vi.fn(
      () =>
        new Promise<string>((done) => {
          resolve = done
        }),
    )
    let pending!: ReturnType<typeof result.current.run<string>>
    act(() => {
      pending = result.current.run(operation)
    })
    expect(result.current.busy).toBe(true)
    await act(async () => {
      expect(await result.current.run(operation)).toEqual({
        ok: false,
        error: null,
      })
    })
    expect(operation).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolve('done')
      await pending
    })
    expect(result.current.busy).toBe(false)
  })
  it('respects Retry-After and unlocks without automatic resubmission', async () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useRequest())
    const operation = vi
      .fn()
      .mockRejectedValue(
        new ApiError('Rate limit', 429, { retryAfterMs: 2000 }),
      )
    await act(async () => {
      await result.current.run(operation)
    })
    expect(result.current.blocked).toBe(true)
    await act(async () => {
      await result.current.run(operation)
    })
    expect(operation).toHaveBeenCalledTimes(1)
    act(() => vi.advanceTimersByTime(2000))
    expect(result.current.blocked).toBe(false)
    expect(operation).toHaveBeenCalledTimes(1)
  })
  it('aborts in-flight requests on unmount', async () => {
    const { result, unmount } = renderHook(() => useRequest())
    let signal: AbortSignal | undefined
    const operation = vi.fn((value: AbortSignal) => {
      signal = value
      return new Promise<never>((_, reject) =>
        value.addEventListener('abort', () => reject(value.reason)),
      )
    })
    let pending!: ReturnType<typeof result.current.run<never>>
    act(() => {
      pending = result.current.run(operation)
    })
    unmount()
    expect(signal?.aborted).toBe(true)
    await pending
  })
})
