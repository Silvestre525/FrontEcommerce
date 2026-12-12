import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ApiError } from '../../lib/catalog'
import { useProfile } from './useProfile'
import { safeReturnTo, useSession } from './session'

export function SessionBoundary() {
  const client = useQueryClient()
  const profile = useProfile()
  const generation = useSession((state) => state.generation)
  useEffect(
    () =>
      useSession.subscribe((state, previous) => {
        if (state.generation !== previous.generation) {
          void client.cancelQueries({ queryKey: ['private'] })
          client.removeQueries({ queryKey: ['private'] })
        }
      }),
    [client],
  )
  useEffect(() => {
    if (
      profile.error instanceof ApiError &&
      profile.error.status === 401 &&
      useSession.getState().generation === generation &&
      useSession.getState().token
    ) {
      useSession
        .getState()
        .end(
          'Tu sesión venció o fue revocada. Iniciá sesión nuevamente; tu bolsa sigue guardada.',
        )
    }
  }, [profile.error, generation])
  return null
}

export function RequireSession() {
  const token = useSession((state) => state.token)
  const location = useLocation()
  if (!token) {
    const next = safeReturnTo(`${location.pathname}${location.search}`)
    return (
      <Navigate to={`/ingresar?next=${encodeURIComponent(next)}`} replace />
    )
  }
  return <Outlet />
}
