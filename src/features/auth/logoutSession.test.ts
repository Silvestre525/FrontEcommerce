import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/catalog'
import { useSession } from './session'
import { logoutSession } from './logoutSession'

const { logoutAccount } = vi.hoisted(() => ({ logoutAccount: vi.fn() }))
vi.mock('../../lib/account-api', () => ({ logoutAccount }))
beforeEach(() => {
  useSession.getState().end()
  logoutAccount.mockReset()
})

describe('session-scoped logout', () => {
  it('deduplicates revocations and ends the captured session', async () => {
    let resolve!: () => void
    logoutAccount.mockImplementation(
      () =>
        new Promise<void>((done) => {
          resolve = done
        }),
    )
    useSession.getState().start('a'.repeat(40))
    const first = logoutSession()
    const second = logoutSession()
    expect(logoutAccount).toHaveBeenCalledTimes(1)
    resolve()
    await Promise.all([first, second])
    expect(useSession.getState().token).toBeNull()
  })
  it('does not clear a newer session when an older logout completes', async () => {
    let resolve!: () => void
    logoutAccount.mockImplementation(
      () =>
        new Promise<void>((done) => {
          resolve = done
        }),
    )
    useSession.getState().start('a'.repeat(40))
    const previous = logoutSession()
    useSession.getState().start('b'.repeat(40))
    resolve()
    await previous
    expect(useSession.getState().token).toBe('b'.repeat(40))
  })
  it('reports remote revocation as unconfirmed on network failure', async () => {
    logoutAccount.mockRejectedValue(new ApiError('Unavailable', 503))
    useSession.getState().start('a'.repeat(40))
    await logoutSession()
    expect(useSession.getState().token).toBeNull()
    expect(useSession.getState().notice).toContain(
      'no pudimos confirmar la revocación',
    )
  })
})
