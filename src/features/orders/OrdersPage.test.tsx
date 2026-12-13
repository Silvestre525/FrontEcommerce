import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../lib/order-api'
import { ApiError } from '../../lib/catalog'
import { useSession } from '../auth/session'
import { OrderDetailPage } from './OrderDetailPage'
import { OrdersPage } from './OrdersPage'
import { orderFixture } from './test-data'
import { orderKeys } from './queries'

vi.mock('../../lib/order-api', async (load) => ({
  ...(await load<typeof import('../../lib/order-api')>()),
  getOrders: vi.fn(),
  getOrder: vi.fn(),
  cancelOrder: vi.fn(),
  recordPayment: vi.fn(),
  transitionOrder: vi.fn(),
}))
const token = 'a1'.repeat(20)
const clients: QueryClient[] = []
function LocationProbe() {
  return <span aria-label="URL actual">{useLocation().search}</span>
}
function mount({
  detail = false,
  administrative = false,
  entry = detail ? '/pedidos/17' : '/pedidos',
}: { detail?: boolean; administrative?: boolean; entry?: string } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocationProbe />
        <Routes>
          <Route
            path="/pedidos"
            element={<OrdersPage administrative={administrative} />}
          />
          <Route
            path="/pedidos/:id"
            element={<OrderDetailPage administrative={administrative} />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}
beforeEach(() => {
  vi.clearAllMocks()
  useSession.getState().start(token)
  vi.mocked(api.getOrder).mockResolvedValue(orderFixture())
  vi.mocked(api.getOrders).mockResolvedValue({
    count: 1,
    next: null,
    previous: null,
    results: [orderFixture()],
  })
  vi.mocked(api.cancelOrder).mockResolvedValue(
    orderFixture({ status: 'CANCELLED' }),
  )
  vi.mocked(api.recordPayment).mockResolvedValue(
    orderFixture({ status: 'PAID' }),
  )
  vi.mocked(api.transitionOrder).mockResolvedValue(
    orderFixture({ status: 'SHIPPED' }),
  )
})
afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
  useSession.getState().end()
})

describe('orders screens', () => {
  it('keeps filters and page in the URL, resets page when filtering, and does not follow server URLs', async () => {
    vi.mocked(api.getOrders).mockResolvedValue({
      count: 30,
      next: 'https://untrusted.test/next',
      previous: '/anything',
      results: [orderFixture()],
    })
    const client = mount({
      administrative: true,
      entry: '/pedidos?page=2&status=PAID',
    })
    expect(
      await screen.findByRole('link', { name: 'Pedido #17' }),
    ).toHaveAttribute('href', '/gestion/pedidos/17')
    expect(api.getOrders).toHaveBeenLastCalledWith(
      token,
      { page: 2, status: 'PAID' },
      true,
      expect.any(AbortSignal),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() =>
      expect(api.getOrders).toHaveBeenLastCalledWith(
        token,
        { page: 3, status: 'PAID' },
        true,
        expect.any(AbortSignal),
      ),
    )
    fireEvent.change(screen.getByLabelText('Estado del pedido'), {
      target: { value: 'PENDING' },
    })
    await waitFor(() =>
      expect(api.getOrders).toHaveBeenLastCalledWith(
        token,
        { page: 1, status: 'PENDING' },
        true,
        expect.any(AbortSignal),
      ),
    )
    expect(screen.getByLabelText('URL actual')).toHaveTextContent(
      '?page=1&status=PENDING',
    )
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.queryKey),
      ),
    ).not.toContain(token)
    expect(
      client
        .getQueryCache()
        .getAll()
        .every((query) => query.queryKey[0] === 'private'),
    ).toBe(true)
  })
  it('shows loading, empty and error states without automatic retry', async () => {
    let resolve!: (value: Awaited<ReturnType<typeof api.getOrders>>) => void
    vi.mocked(api.getOrders).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    mount()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando pedidos')
    await act(async () =>
      resolve({ count: 0, next: null, previous: null, results: [] }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Todavía no hay pedidos.' }),
    ).toBeInTheDocument()
    expect(api.getOrders).toHaveBeenCalledTimes(1)
  })
  it('shows private 403 without ending the session', async () => {
    vi.mocked(api.getOrders).mockRejectedValue(new ApiError('Forbidden', 403))
    mount()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No tenés permiso',
    )
    expect(useSession.getState().token).toBe(token)
    expect(api.getOrders).toHaveBeenCalledTimes(1)
  })
  it('shows purchased snapshots, not live products, and distinguishes an expired reservation from cancellation', async () => {
    vi.mocked(api.getOrder).mockResolvedValue(
      orderFixture({ expires_at: '2020-01-01T12:00:00Z' }),
    )
    mount({ detail: true })
    expect(await screen.findByText('Zapatilla al comprar')).toBeInTheDocument()
    expect(screen.getAllByText('Pendiente de pago')).toHaveLength(2)
    expect(screen.getByText(/El plazo de reserva venció/)).toHaveTextContent(
      'El vencimiento no confirma la cancelación',
    )
    expect(
      screen.getByText('Sin pago confirmado registrado'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Cancelado')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Registrar pago manual' }),
    ).not.toBeInTheDocument()
  })
  it('keeps incomplete historical orders prominently read-only without fabricated snapshots', async () => {
    vi.mocked(api.getOrder).mockResolvedValue(
      orderFixture({
        legacy_incomplete: true,
        customer_snapshot: {},
        shipping_address: {},
      }),
    )
    mount({ detail: true, administrative: true })
    expect(
      await screen.findByRole('heading', {
        name: 'Pedido histórico · Solo lectura',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('No se registró una dirección de envío.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('No se registraron datos históricos del comprador.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Cancelar pedido' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Registrar pago manual' }),
    ).not.toBeInTheDocument()
  })
  it('requires inline confirmation for cancellation, prevents duplicate clicks and invalidates only relevant caches', async () => {
    let resolve!: (value: api.OrderDetail) => void
    vi.mocked(api.cancelOrder).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    const client = mount({ detail: true })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar pedido' }),
    )
    expect(api.cancelOrder).not.toHaveBeenCalled()
    await user.type(
      screen.getByLabelText('Motivo (opcional)'),
      'Cambio de planes',
    )
    const confirm = screen.getByRole('button', {
      name: 'Confirmar cancelación',
    })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(api.cancelOrder).toHaveBeenCalledTimes(1))
    expect(api.cancelOrder).toHaveBeenCalledWith(
      token,
      17,
      'Cambio de planes',
      expect.any(AbortSignal),
    )
    vi.mocked(api.getOrder).mockResolvedValue(
      orderFixture({ status: 'CANCELLED' }),
    )
    await act(async () => resolve(orderFixture({ status: 'CANCELLED' })))
    expect(await screen.findByText('Cancelado')).toBeInTheDocument()
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: orderKeys.all(useSession.getState().generation),
    })
    const publicInvalidation = invalidate.mock.calls.find(
      ([options]) => options?.predicate,
    )?.[0]
    expect(
      publicInvalidation?.predicate?.({ queryKey: ['catalog'] } as never),
    ).toBe(true)
    expect(
      publicInvalidation?.predicate?.({ queryKey: ['product', 5] } as never),
    ).toBe(true)
    expect(
      publicInvalidation?.predicate?.({
        queryKey: ['private', 'profile'],
      } as never),
    ).toBe(false)
  })
  it('requires verification for manual payment and sends exactly the order total in ARS', async () => {
    const user = userEvent.setup()
    mount({ detail: true, administrative: true })
    await user.click(
      await screen.findByRole('button', { name: 'Registrar pago manual' }),
    )
    expect(screen.getByLabelText('Importe total (ARS)')).toHaveAttribute(
      'readonly',
    )
    await user.type(screen.getByLabelText('Referencia del pago'), 'REF-123')
    await user.click(
      screen.getByRole('button', { name: 'Confirmar registro de pago' }),
    )
    expect(api.recordPayment).not.toHaveBeenCalled()
    expect(
      await screen.findByText(
        'Confirmá la verificación manual del pago antes de registrarlo.',
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    const paid = orderFixture({
      status: 'PAID',
      payment: {
        provider: 'manual',
        reference: 'REF-123',
        amount: '25000.00',
        currency: 'ARS',
        confirmed_at: '2026-12-01T11:00:00Z',
      },
    })
    vi.mocked(api.recordPayment).mockResolvedValue(paid)
    vi.mocked(api.getOrder).mockResolvedValue(paid)
    await user.click(
      screen.getByRole('button', { name: 'Confirmar registro de pago' }),
    )
    await waitFor(() =>
      expect(api.recordPayment).toHaveBeenCalledWith(
        token,
        17,
        { reference: 'REF-123', amount: '25000.00', currency: 'ARS' },
        expect.any(AbortSignal),
      ),
    )
    expect(await screen.findByText('Pago confirmado')).toBeInTheDocument()
  })
  it('disables payment for an expired reservation but leaves pending cancellation available', async () => {
    vi.mocked(api.getOrder).mockResolvedValue(
      orderFixture({ expires_at: '2020-01-01T10:00:00Z' }),
    )
    mount({ detail: true, administrative: true })
    expect(
      await screen.findByRole('button', { name: 'Registrar pago manual' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Cancelar pedido' }),
    ).toBeEnabled()
    expect(api.recordPayment).not.toHaveBeenCalled()
  })
  it.each(['PAID', 'SHIPPED'] as const)(
    'allows only the next fulfillment step from %s',
    async (status) => {
      vi.mocked(api.getOrder).mockResolvedValue(orderFixture({ status }))
      const user = userEvent.setup()
      mount({ detail: true, administrative: true })
      const shipped = status === 'PAID'
      await user.click(
        await screen.findByRole('button', {
          name: shipped ? 'Registrar envío' : 'Registrar entrega',
        }),
      )
      expect(
        screen.queryByRole('button', { name: 'Cancelar pedido' }),
      ).not.toBeInTheDocument()
      await user.click(
        screen.getByRole('button', {
          name: shipped ? 'Confirmar envío' : 'Confirmar entrega',
        }),
      )
      await waitFor(() =>
        expect(api.transitionOrder).toHaveBeenCalledWith(
          token,
          17,
          { status: shipped ? 'SHIPPED' : 'DELIVERED', reason: '' },
          expect.any(AbortSignal),
        ),
      )
    },
  )
  it('refetches detail on 409 and explains how to proceed, without retrying the mutation', async () => {
    vi.mocked(api.cancelOrder).mockRejectedValue(
      new ApiError('State conflict', 409),
    )
    const user = userEvent.setup()
    mount({ detail: true })
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar pedido' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Confirmar cancelación' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Revisá el resumen actualizado',
    )
    await waitFor(() => expect(api.getOrder).toHaveBeenCalledTimes(2))
    expect(api.cancelOrder).toHaveBeenCalledTimes(1)
  })
  it('maps server field errors to focusable fields', async () => {
    vi.mocked(api.cancelOrder).mockRejectedValue(
      new ApiError('Invalid', 400, {
        details: { reason: ['Revisá este motivo.'] },
      }),
    )
    const user = userEvent.setup()
    mount({ detail: true })
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar pedido' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Confirmar cancelación' }),
    )
    expect(await screen.findByText('Revisá este motivo.')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByLabelText('Motivo (opcional)')).toHaveFocus(),
    )
  })
  it('aborts an unmounted mutation and does not populate or invalidate a newer session cache', async () => {
    let resolve!: (value: api.OrderDetail) => void
    let mutationSignal!: AbortSignal
    vi.mocked(api.cancelOrder).mockImplementation(
      (_token, _id, _reason, signal) => {
        mutationSignal = signal!
        return new Promise((done) => {
          resolve = done
        })
      },
    )
    const client = mount({ detail: true })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar pedido' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Confirmar cancelación' }),
    )
    await waitFor(() => expect(api.cancelOrder).toHaveBeenCalledTimes(1))
    const nextOrder = orderFixture({ id: 17, total: '50000.00' })
    vi.mocked(api.getOrder).mockResolvedValue(nextOrder)
    act(() => useSession.getState().start('b2'.repeat(20)))
    await waitFor(() => expect(mutationSignal.aborted).toBe(true))
    await act(async () => resolve(orderFixture({ status: 'CANCELLED' })))
    expect(
      client.getQueryData(
        orderKeys.detail(useSession.getState().generation, 17),
      ),
    ).toEqual(nextOrder)
    expect(invalidate).not.toHaveBeenCalled()
    expect(screen.queryByText('Cancelado')).not.toBeInTheDocument()
  })
  it('rejects an invalid route id without requesting detail', () => {
    mount({ detail: true, entry: '/pedidos/invalid' })
    expect(
      screen.getByRole('heading', { name: 'Pedido no válido' }),
    ).toBeInTheDocument()
    expect(api.getOrder).not.toHaveBeenCalled()
  })
})
