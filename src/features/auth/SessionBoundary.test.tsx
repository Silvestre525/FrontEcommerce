import { act, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/catalog'
import { SessionBoundary } from './SessionBoundary'
import { useSession } from './session'

const { getProfile } = vi.hoisted(() => ({ getProfile: vi.fn() }))
vi.mock('../../lib/account-api', () => ({ getProfile }))

beforeEach(() => {
  useSession.getState().end()
  getProfile.mockReset()
})

describe('private session boundary', () => {
  it('clears private queries when switching users and does not use a token as query key', async () => {
    getProfile.mockResolvedValue({
      username: 'ana',
      email: 'ana@example.com',
      email_verified: false,
      persona: null,
      groups: ['Visitante'],
    })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <SessionBoundary />
      </QueryClientProvider>,
    )
    client.setQueryData(['private', 'old-order'], {
      email: 'another@example.com',
    })
    act(() => useSession.getState().start('a'.repeat(40)))
    await waitFor(() => expect(getProfile).toHaveBeenCalledTimes(1))
    expect(client.getQueryData(['private', 'old-order'])).toBeUndefined()
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.queryKey),
      ),
    ).not.toContain('a'.repeat(40))
    act(() => useSession.getState().end())
    expect(
      client
        .getQueryCache()
        .getAll()
        .filter((query) => query.queryKey[0] === 'private' && query.state.data),
    ).toHaveLength(0)
    client.clear()
  })
  it('expires a session on authenticated 401 without retrying credentials', async () => {
    getProfile.mockRejectedValue(new ApiError('Expired', 401))
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <SessionBoundary />
      </QueryClientProvider>,
    )
    act(() => useSession.getState().start('a'.repeat(40)))
    await waitFor(() => expect(useSession.getState().token).toBeNull())
    expect(useSession.getState().notice).toContain('venció')
    expect(getProfile).toHaveBeenCalledTimes(1)
    client.clear()
  })
})
