import { useEffect, useState } from 'react'

export function useReservationExpired(expiresAt: string | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!expiresAt) return
    const deadline = Date.parse(expiresAt)
    if (deadline <= now) return
    const remaining = deadline - Date.now()
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(Math.max(0, remaining + 1), 2147483647),
    )
    return () => window.clearTimeout(timer)
  }, [expiresAt, now])
  return expiresAt !== null && Date.parse(expiresAt) <= now
}
