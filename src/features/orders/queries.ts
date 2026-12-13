import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from '../auth/session'
import { getOrder, getOrders, type OrderDetail } from '../../lib/order-api'

export const orderKeys = {
  all: (generation: number) => ['private', 'orders', generation] as const,
  list: (
    generation: number,
    administrative: boolean,
    page: number,
    status: string,
  ) =>
    [
      ...orderKeys.all(generation),
      'list',
      administrative,
      { page, status },
    ] as const,
  detail: (generation: number, id: number) =>
    [...orderKeys.all(generation), 'detail', id] as const,
}

export function isCurrentSession(token: string, generation: number) {
  const current = useSession.getState()
  return current.token === token && current.generation === generation
}

function assertCurrentSession(
  token: string,
  generation: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (!isCurrentSession(token, generation))
    throw new DOMException('La sesión cambió.', 'AbortError')
}

export function useOrders(
  administrative: boolean,
  page: number,
  status: string,
) {
  const { token, generation } = useSession()
  return useQuery({
    queryKey: orderKeys.list(generation, administrative, page, status),
    queryFn: async ({ signal }) => {
      const data = await getOrders(
        token!,
        { page, status },
        administrative,
        signal,
      )
      assertCurrentSession(token!, generation, signal)
      return data
    },
    enabled: !!token,
    retry: false,
    gcTime: 0,
  })
}

export function useOrder(id: number) {
  const { token, generation } = useSession()
  return useQuery({
    queryKey: orderKeys.detail(generation, id),
    queryFn: async ({ signal }) => {
      const data = await getOrder(token!, id, signal)
      assertCurrentSession(token!, generation, signal)
      return data
    },
    enabled: !!token && Number.isSafeInteger(id) && id > 0,
    retry: false,
    gcTime: 0,
  })
}

export function useOrderRefresh() {
  const client = useQueryClient()
  return (token: string, generation: number, data?: OrderDetail) => {
    if (!isCurrentSession(token, generation)) return
    if (data) client.setQueryData(orderKeys.detail(generation, data.id), data)
    void client.invalidateQueries({ queryKey: orderKeys.all(generation) })
    void client.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === 'catalog' || queryKey[0] === 'product',
    })
  }
}
