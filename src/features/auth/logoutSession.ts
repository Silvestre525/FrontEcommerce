import { logoutAccount } from '../../lib/account-api'
import { ApiError } from '../../lib/catalog'
import { useSession } from './session'

let pending: { generation: number; promise: Promise<void> } | null = null

// Revocation belongs to the session, not the lifetime of the account screen.
export async function logoutSession(): Promise<void> {
  const { token, generation } = useSession.getState()
  if (!token) return
  if (pending?.generation === generation) return pending.promise
  const operation = (async () => {
    let revoked = false
    try {
      await logoutAccount(token)
      revoked = true
    } catch (error) {
      revoked = error instanceof ApiError && error.status === 401
    }
    if (useSession.getState().generation === generation) {
      useSession
        .getState()
        .end(
          revoked
            ? 'Cerraste sesión. Tu bolsa sigue guardada.'
            : 'Se cerró tu sesión en esta página, pero no pudimos confirmar la revocación en el servidor. Volvé a ingresar y cerrá sesión cuando recuperes la conexión.',
        )
    }
  })()
  pending = { generation, promise: operation }
  try {
    await operation
  } finally {
    if (pending?.promise === operation) pending = null
  }
}
