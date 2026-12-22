import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createOrder } = vi.hoisted(() => ({ createOrder: vi.fn() }))
vi.mock('../../lib/order-api', () => ({ createOrder }))
const product = {
  id: 1,
  name: 'Remera',
  price: '12000.50',
  img: null,
  stock_available: true,
  color_name: 'Negro',
  size_name: 'M',
  categories: ['Ropa'],
}
const cart = [{ product, quantity: 2 }]
const payload = { items: [{ product: 1, quantity: 2 }] }
const token = 'a'.repeat(40)
const confirmed = {
  id: 31,
  total: '24001.00',
  currency: 'ARS',
  status: 'PENDING',
  expires_at: '2026-12-12T18:00:00Z',
}
function storage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
    clear: () => map.clear(),
  }
}
beforeEach(() => {
  vi.resetModules()
  createOrder.mockReset()
  vi.stubGlobal('sessionStorage', storage())
  vi.stubGlobal('localStorage', storage())
})
async function load() {
  const attempts = await import('./attempts')
  const { useSession } = await import('../auth/session')
  const { useCart } = await import('../cart/store')
  useSession.getState().start(token, 11)
  useCart.setState({ items: cart })
  const { ApiError } = await import('../../lib/catalog')
  return { ...attempts, useSession, useCart, ApiError }
}

describe('durable idempotent checkout attempts', () => {
  it('uses the original cart as the reconciliation baseline after accepting a new price', async () => {
    const app = await load()
    app.prepareAttempt(11, payload, cart)
    createOrder.mockResolvedValue({ ...confirmed, total: '26001.00' })
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(app.useCart.getState().items).toHaveLength(0)
  })
  it('blocks a corrupted confirmation amount while preserving its saved key', async () => {
    const first = await load()
    const attempt = first.prepareAttempt(11, payload, cart)
    const saved = JSON.parse(sessionStorage.getItem(first.ATTEMPT_STORAGE)!)
    saved.attempts['11'] = {
      ...saved.attempts['11'],
      status: 'confirmed',
      confirmation: { ...confirmed, total: 'invalid' },
    }
    sessionStorage.setItem(first.ATTEMPT_STORAGE, JSON.stringify(saved))
    vi.resetModules()
    const second = await load()
    expect(second.useCheckoutAttempts.getState().storageError).toBeTruthy()
    expect(sessionStorage.getItem(second.ATTEMPT_STORAGE)).toContain(
      attempt.key,
    )
    expect(() => second.prepareAttempt(11, payload, cart)).toThrow()
  })
  it('persists the exact intent before POST and never stores credentials', async () => {
    const app = await load()
    const attempt = app.prepareAttempt(11, payload, cart)
    createOrder.mockImplementation(async (_token, actualPayload, key) => {
      const saved = sessionStorage.getItem(app.ATTEMPT_STORAGE)!
      expect(saved).toContain(key)
      expect(saved).not.toContain(token)
      expect(actualPayload).toEqual(payload)
      return confirmed
    })
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(createOrder).toHaveBeenCalledTimes(1)
    expect(createOrder.mock.calls[0][2]).toBe(attempt.key)
    expect(app.useCart.getState().items).toHaveLength(0)
    expect(
      app.useCheckoutAttempts.getState().attempts['11'].confirmation?.id,
    ).toBe(31)
  })
  it('recovers an uncertain result with the same key and immutable body', async () => {
    const app = await load()
    const first = app.prepareAttempt(11, payload, cart)
    createOrder
      .mockRejectedValueOnce(new app.ApiError('Network error', 0))
      .mockResolvedValueOnce(confirmed)
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(app.useCheckoutAttempts.getState().attempts['11'].status).toBe(
      'uncertain',
    )
    app.startAnotherAttempt(11)
    expect(
      app.prepareAttempt(11, { items: [{ product: 1, quantity: 1 }] }, [
        { product, quantity: 1 },
      ]).key,
    ).toBe(first.key)
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(createOrder.mock.calls[1].slice(1)).toEqual(
      createOrder.mock.calls[0].slice(1),
    )
  })
  it('deduplicates simultaneous confirmations and preserves new cart edits', async () => {
    const app = await load()
    let resolve!: (value: unknown) => void
    createOrder.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    app.prepareAttempt(11, payload, cart)
    const first = app.submitAttempt(
      token,
      11,
      app.useSession.getState().generation,
    )
    const second = app.submitAttempt(
      token,
      11,
      app.useSession.getState().generation,
    )
    app.useCart.setState({
      items: [
        { product, quantity: 3 },
        { product: { ...product, id: 2 }, quantity: 1 },
      ],
    })
    expect(createOrder).toHaveBeenCalledTimes(1)
    resolve(confirmed)
    await Promise.all([first, second])
    expect(app.useCart.getState().items.map((item) => item.quantity)).toEqual([
      3, 1,
    ])
  })
  it('restores a sending attempt as uncertain after a page reload', async () => {
    const first = await load()
    const attempt = first.prepareAttempt(11, payload, cart)
    vi.resetModules()
    const second = await load()
    expect(second.useCheckoutAttempts.getState().attempts['11']).toMatchObject({
      key: attempt.key,
      payload,
      status: 'uncertain',
    })
  })
  it('does not clear a different session cart when a delayed POST succeeds', async () => {
    const app = await load()
    let resolve!: (value: unknown) => void
    createOrder.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    app.prepareAttempt(11, payload, cart)
    const pending = app.submitAttempt(
      token,
      11,
      app.useSession.getState().generation,
    )
    app.useSession.getState().start('b'.repeat(40), 22)
    app.useCart.setState({ items: [{ product, quantity: 7 }] })
    resolve(confirmed)
    await pending
    expect(app.useCart.getState().items[0].quantity).toBe(7)
    expect(app.useCheckoutAttempts.getState().attempts['11'].status).toBe(
      'confirmed',
    )
    expect(app.useCheckoutAttempts.getState().attempts['22']).toBeUndefined()
  })
  it('does not POST if the intent cannot be persisted first', async () => {
    const app = await load()
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('Quota exceeded')
      },
    })
    expect(() => app.prepareAttempt(11, payload, cart)).toThrow()
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(createOrder).not.toHaveBeenCalled()
    expect(app.useCheckoutAttempts.getState().storageError).toBeTruthy()
  })
  it('blocks corrupted saved intents rather than creating another key silently', async () => {
    sessionStorage.setItem('andar:checkout:live:v1', '{bad')
    const app = await load()
    expect(app.useCheckoutAttempts.getState().storageError).toBeTruthy()
    expect(() => app.prepareAttempt(11, payload, cart)).toThrow()
    expect(createOrder).not.toHaveBeenCalled()
  })
  it('only releases a definitely rejected attempt for a new review', async () => {
    const app = await load()
    const previous = app.prepareAttempt(11, payload, cart)
    createOrder.mockRejectedValue(
      new app.ApiError('Stock insuficiente para el producto 1.', 409),
    )
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(app.useCheckoutAttempts.getState().attempts['11'].status).toBe(
      'rejected',
    )
    app.startAnotherAttempt(11)
    expect(app.prepareAttempt(11, payload, cart).key).not.toBe(previous.key)
  })
  it.each([409, 500, 408, 201])(
    'keeps the intent on ambiguous failure %s',
    async (status) => {
      const app = await load()
      app.prepareAttempt(11, payload, cart)
      createOrder.mockRejectedValue(
        new app.ApiError('Ambiguous result', status),
      )
      await app.submitAttempt(token, 11, app.useSession.getState().generation)
      expect(app.useCheckoutAttempts.getState().attempts['11'].status).toBe(
        'uncertain',
      )
      app.startAnotherAttempt(11)
      expect(app.useCheckoutAttempts.getState().attempts['11']).toBeDefined()
    },
  )
  it('does not discard uncertainty if recovery is later rejected', async () => {
    const app = await load()
    app.prepareAttempt(11, payload, cart)
    createOrder
      .mockRejectedValueOnce(new app.ApiError('Network', 0))
      .mockRejectedValueOnce(new app.ApiError('Validation', 400))
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    await app.submitAttempt(token, 11, app.useSession.getState().generation)
    expect(app.useCheckoutAttempts.getState().attempts['11'].status).toBe(
      'uncertain',
    )
  })
  it('preserves an uncertain 503 across reload and waits before retrying the same key', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    try {
      const first = await load()
      const attempt = first.prepareAttempt(11, payload, cart)
      createOrder
        .mockRejectedValueOnce(
          new first.ApiError('Unavailable', 503, { retryAfterMs: 15_000 }),
        )
        .mockResolvedValueOnce(confirmed)
      await first.submitAttempt(
        token,
        11,
        first.useSession.getState().generation,
      )
      vi.resetModules()
      const second = await load()
      expect(
        second.useCheckoutAttempts.getState().attempts['11'],
      ).toMatchObject({
        key: attempt.key,
        status: 'uncertain',
        retryAt: 1_800_000_015_000,
      })
      await second.submitAttempt(
        token,
        11,
        second.useSession.getState().generation,
      )
      expect(createOrder).toHaveBeenCalledTimes(1)
      now.mockReturnValue(1_800_000_015_000)
      await second.submitAttempt(
        token,
        11,
        second.useSession.getState().generation,
      )
      expect(createOrder).toHaveBeenLastCalledWith(token, payload, attempt.key)
      expect(second.useCheckoutAttempts.getState().attempts['11'].status).toBe(
        'confirmed',
      )
    } finally {
      now.mockRestore()
    }
  })
})
