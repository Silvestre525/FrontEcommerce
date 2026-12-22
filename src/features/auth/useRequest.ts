import { useEffect, useRef, useState } from 'react'
import type {
  FieldErrors,
  FieldValues,
  Path,
  UseFormSetError,
  UseFormSetFocus,
} from 'react-hook-form'
import { ApiError } from '../../lib/catalog'
import { normalizeFieldErrors } from '../../lib/account-api'

export function useRequest() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [cooling, setCooling] = useState(false)
  const deadline = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const controller = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      controller.current?.abort()
      window.clearTimeout(timer.current)
    },
    [],
  )
  async function run<T>(
    operation: (signal: AbortSignal) => Promise<T>,
  ): Promise<{ ok: true; data: T } | { ok: false; error: unknown }> {
    if (controller.current || Date.now() < deadline.current)
      return { ok: false, error: null }
    const current = new AbortController()
    controller.current = current
    setBusy(true)
    setError(null)
    try {
      const data = await operation(current.signal)
      if (current.signal.aborted) return { ok: false, error: null }
      return { ok: true, data }
    } catch (error) {
      if (!current.signal.aborted) {
        setError(error)
        if (error instanceof ApiError && error.status === 429) {
          deadline.current = Date.now() + (error.retryAfterMs ?? 30_000)
          setCooling(true)
          const release = () => {
            const remaining = deadline.current - Date.now()
            if (remaining > 0)
              timer.current = window.setTimeout(
                release,
                Math.min(remaining, 2147483647),
              )
            else setCooling(false)
          }
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(
            release,
            Math.min(Math.max(0, deadline.current - Date.now()), 2147483647),
          )
        }
      }
      return { ok: false, error }
    } finally {
      if (!current.signal.aborted) setBusy(false)
      if (controller.current === current) controller.current = null
    }
  }
  return {
    run,
    busy,
    blocked: busy || cooling,
    error,
    clearError: () => setError(null),
  }
}

export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  mapping: Record<string, Path<T>>,
) {
  if (!(error instanceof ApiError)) return

  for (const [field, message] of Object.entries(
    normalizeFieldErrors(error.details),
  )) {
    if (Object.hasOwn(mapping, field)) {
      setError(mapping[field], { type: 'server', message })
    }
  }
}

export function useServerErrorFocus<T extends FieldValues>(
  errors: FieldErrors<T>,
  submitting: boolean,
  focus: UseFormSetFocus<T>,
) {
  useEffect(() => {
    if (submitting) return
    const first = Object.entries(errors).find(
      ([, error]) =>
        error &&
        typeof error === 'object' &&
        'type' in error &&
        error.type === 'server',
    )
    if (first) focus(first[0] as Path<T>)
  }, [errors, submitting, focus])
}
