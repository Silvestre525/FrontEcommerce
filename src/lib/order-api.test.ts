import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { orderFixture } from '../features/orders/test-data'

const fetchMock = vi.fn<typeof fetch>()
const token = 'a1'.repeat(20)
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status })
const load = () => import('./order-api')
const page = (results: unknown[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
})
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => json(orderFixture()))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return {
    url: String(url),
    init: init!,
    body: init!.body ? JSON.parse(String(init!.body)) : undefined,
  }
}

describe('orders API', () => {
  it('creates with exact checkout fields and the caller idempotency key, without retry', async () => {
    const { createOrder } = await load()
    const payload = {
      items: [{ product: 5, quantity: 2, price: '1.00' }],
      shipping_address: {
        recipient: 'Ana Pérez',
        line1: 'Calle 123',
        city: 'Córdoba',
        province: 'Córdoba',
        postal_code: '5000',
        country: 'AR',
        ignored: 'not-sent',
        line2: 'Piso 2',
      },
      total: '1.00',
      person: 999,
      status: 'PAID',
    }
    expect(await createOrder(token, payload, 'checkout-123')).toEqual(
      orderFixture(),
    )
    const { url, init, body } = lastRequest()
    expect(url).toBe(`${location.origin}/api/order/`)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Idempotency-Key')).toBe(
      'checkout-123',
    )
    expect(body).toEqual({
      items: [{ product: 5, quantity: 2 }],
      shipping_address: { ...orderFixture().shipping_address, line2: 'Piso 2' },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('omits absent shipping address and never retries conflicts', async () => {
    const { createOrder } = await load()
    fetchMock.mockResolvedValue(
      json({ detail: 'Idempotencia en conflicto.' }, 409),
    )
    await expect(
      createOrder(token, { items: [{ product: 5, quantity: 1 }] }, 'key'),
    ).rejects.toMatchObject({ status: 409 })
    expect(lastRequest().body).toEqual({ items: [{ product: 5, quantity: 1 }] })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it.each([false, true])(
    'lists the correct customer/admin endpoint (%j) with status and page',
    async (administrative) => {
      const { getOrders } = await load()
      fetchMock.mockResolvedValue(json(page([orderFixture()])))
      const result = await getOrders(
        token,
        { page: 2, status: 'PAID' },
        administrative,
      )
      expect(result.results[0]!.id).toBe(17)
      expect(lastRequest().url).toBe(
        `${location.origin}/api/order/${administrative ? '' : 'my_orders/'}?page=2&status=PAID`,
      )
      expect(lastRequest().init.method).toBe('GET')
      expect(lastRequest().body).toBeUndefined()
    },
  )
  it('reads detail and sends action-specific POST payloads only', async () => {
    const api = await load()
    expect(await api.getOrder(token, 17)).toEqual(orderFixture())
    expect(lastRequest().url).toBe(`${location.origin}/api/order/17/`)
    await api.cancelOrder(token, 17, 'Ya no lo necesito')
    expect(lastRequest()).toMatchObject({
      url: `${location.origin}/api/order/17/cancel/`,
      body: { reason: 'Ya no lo necesito' },
      init: { method: 'POST' },
    })
    await api.recordPayment(token, 17, {
      reference: 'manual/ABC:123-_.',
      amount: '25000.00',
      currency: 'ARS',
      verified: true,
      provider: 'invented',
    } as Parameters<typeof api.recordPayment>[2])
    expect(lastRequest()).toMatchObject({
      url: `${location.origin}/api/order/17/record_payment/`,
      body: {
        reference: 'manual/ABC:123-_.',
        amount: '25000.00',
        currency: 'ARS',
      },
      init: { method: 'POST' },
    })
    await api.transitionOrder(token, 17, {
      status: 'SHIPPED',
      reason: 'Despachado',
      total: '0',
    } as Parameters<typeof api.transitionOrder>[2])
    expect(lastRequest()).toMatchObject({
      url: `${location.origin}/api/order/17/transition/`,
      body: { status: 'SHIPPED', reason: 'Despachado' },
      init: { method: 'POST' },
    })
    await api.transitionOrder(token, 17, { status: 'DELIVERED', reason: '' })
    expect(lastRequest().body).toEqual({ status: 'DELIVERED', reason: '' })
  })
  it('accepts safe empty legacy snapshots and absent or null payment, without inventing data', async () => {
    const api = await load()
    const legacy = orderFixture({
      legacy_incomplete: true,
      customer_snapshot: {},
      shipping_address: {},
      details: [{ ...orderFixture().details[0]!, product_snapshot: {} }],
    })
    const { payment: omitted, ...withoutPayment } = legacy
    expect(omitted).toBeNull()
    fetchMock.mockResolvedValue(json(withoutPayment))
    expect(await api.getOrder(token, 17)).toEqual(legacy)
    fetchMock.mockResolvedValue(json(legacy))
    expect((await api.getOrder(token, 17)).payment).toBeNull()
  })
  it('decodes confirmed payment and status history', async () => {
    const api = await load()
    const paid = orderFixture({
      status: 'PAID',
      payment: {
        provider: 'manual',
        reference: 'REF-1',
        amount: '25000.00',
        currency: 'ARS',
        confirmed_at: '2026-12-01T11:00:00Z',
      },
      events: [
        {
          from_status: 'PENDING',
          to_status: 'PAID',
          reason: 'Verificado',
          created_at: '2026-12-01T11:00:00Z',
        },
      ],
    })
    fetchMock.mockResolvedValue(json(paid))
    expect(await api.getOrder(token, 17)).toEqual(paid)
  })
  it.each([
    { id: 18 },
    { total: 25000 },
    { total: '1e4' },
    { currency: 'USD' },
    { status: 'REFUNDED' },
    { person: '3' },
    { expires_at: 'bad' },
    { legacy_incomplete: 'false' },
    { customer_snapshot: { name: 'Partial' } },
    { shipping_address: { line1: 'Partial' } },
    { details: [{ ...orderFixture().details[0], quantity: 0 }] },
    {
      details: [{ ...orderFixture().details[0], product_snapshot: { id: 5 } }],
    },
    { payment: { provider: 'manual' } },
    { events: [{ to_status: 'UNKNOWN' }] },
  ])('rejects malformed detail %#', async (invalid) => {
    const { getOrder } = await load()
    fetchMock.mockResolvedValue(json({ ...orderFixture(), ...invalid }))
    await expect(getOrder(token, 17)).rejects.toMatchObject({
      status: 200,
      name: 'ApiError',
    })
  })
  it.each([
    { count: -1 },
    { next: 2 },
    { results: [{}] },
    { count: 0, results: [orderFixture()] },
  ])('rejects malformed pagination %#', async (invalid) => {
    const { getOrders } = await load()
    fetchMock.mockResolvedValue(json({ ...page([]), ...invalid }))
    await expect(getOrders(token)).rejects.toMatchObject({ status: 200 })
  })
  it('rejects invalid arguments before network', async () => {
    const api = await load()
    const calls = [
      () => api.getOrder(token, 0),
      () => api.getOrders(token, { page: -1 }),
      () => api.getOrders(token, { status: 'BAD' }),
      () => api.createOrder(token, { items: [] }, 'key'),
      () =>
        api.createOrder(token, { items: [{ product: 5, quantity: 0 }] }, 'key'),
      () =>
        api.createOrder(
          token,
          { items: [{ product: 5, quantity: 1 }] },
          'bad\nkey',
        ),
      () => api.cancelOrder(token, 17, 'a'.repeat(501)),
      () =>
        api.recordPayment(token, 17, {
          reference: 'invalid ref',
          amount: '25000.00',
          currency: 'ARS',
        }),
      () =>
        api.recordPayment(token, 17, {
          reference: 'a'.repeat(129),
          amount: '25000.00',
          currency: 'ARS',
        }),
      () =>
        api.transitionOrder(token, 17, {
          status: 'PAID' as 'SHIPPED',
          reason: '',
        }),
    ]
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ status: 400 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('formats valid dates and safely handles a missing date', async () => {
    const { formatOrderDate, ORDER_LABELS } = await load()
    expect(formatOrderDate(null)).toBe('Sin fecha registrada')
    expect(formatOrderDate('bad')).toBe('Sin fecha registrada')
    expect(formatOrderDate('2026-12-01T11:00:00Z')).toContain('2026')
    expect(Object.keys(ORDER_LABELS)).toEqual([
      'PENDING',
      'PAID',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
    ])
  })
})
