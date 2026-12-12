import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_PRODUCTS } from '../../lib/demo'

const product = DEMO_PRODUCTS[0]!
const other = DEMO_PRODUCTS[1]!
const liveKey = 'ecommerce:cart:live:v1'
const demoKey = 'ecommerce:cart:demo:v1'
let data: Map<string, string>
let storage: Storage

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  data = new Map()
  storage = {
    get length() {
      return data.size
    },
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value)
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key)
    }),
    clear: vi.fn(() => data.clear()),
    key: vi.fn((index: number) => [...data.keys()][index] ?? null),
  }
  vi.stubGlobal('localStorage', storage)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function persist(items: unknown, version = 1) {
  data.set(liveKey, JSON.stringify({ state: { items }, version }))
}

describe('cart actions and grouping', () => {
  it('groups products by ID, uses the newest snapshot, and keeps different IDs separate', async () => {
    const { useCart } = await import('./store')
    useCart.getState().add(product)
    useCart.getState().add({ ...product, name: 'Updated', price: '10.50' }, 2)
    useCart.getState().add(other, 4)
    expect(useCart.getState().items).toEqual([
      { product: { ...product, name: 'Updated', price: '10.50' }, quantity: 3 },
      { product: other, quantity: 4 },
    ])
  })

  it('caps quantities at 10000 when adding and setting', async () => {
    const { useCart } = await import('./store')
    useCart.getState().add(product, 9999)
    useCart.getState().add(product, 2)
    expect(useCart.getState().items[0]!.quantity).toBe(10000)
    useCart.getState().add(product, Number.MAX_SAFE_INTEGER)
    expect(useCart.getState().items[0]!.quantity).toBe(10000)
    useCart.getState().setQuantity(product.id, 2)
    expect(useCart.getState().items[0]!.quantity).toBe(2)
    useCart.getState().setQuantity(product.id, 20000)
    expect(useCart.getState().items[0]!.quantity).toBe(10000)
  })

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'ignores invalid add quantity %s',
    async (quantity) => {
      const { useCart } = await import('./store')
      useCart.getState().add(product, quantity)
      expect(useCart.getState().items).toEqual([])
    },
  )

  it('ignores non-integer set quantities and removes quantities <= zero', async () => {
    const { useCart } = await import('./store')
    useCart.getState().add(product, 2)
    for (const quantity of [NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      useCart.getState().setQuantity(product.id, quantity)
      expect(useCart.getState().items[0]!.quantity).toBe(2)
    }
    useCart.getState().setQuantity(123, 4)
    expect(useCart.getState().items).toHaveLength(1)
    useCart.getState().setQuantity(product.id, 0)
    expect(useCart.getState().items).toEqual([])
    useCart.getState().add(product)
    useCart.getState().setQuantity(product.id, -1)
    expect(useCart.getState().items).toEqual([])
  })

  it('removes individual items and clears the cart', async () => {
    const { useCart } = await import('./store')
    useCart.getState().add(product)
    useCart.getState().add(other)
    useCart.getState().remove(product.id)
    expect(useCart.getState().items).toEqual([{ product: other, quantity: 1 }])
    useCart.getState().clear()
    expect(useCart.getState().items).toEqual([])
    expect(JSON.parse(data.get(liveKey)!).state.items).toEqual([])
  })

  it('validates and copies products at the action boundary', async () => {
    const { useCart } = await import('./store')
    useCart.getState().add({ ...product, price: '1.001' })
    expect(useCart.getState().items).toEqual([])
    const input = { ...product, categories: [...product.categories] }
    useCart.getState().add(input)
    input.categories.push('mutated')
    expect(useCart.getState().items[0]!.product.categories).toEqual(
      product.categories,
    )
  })
})

describe('validated persistence', () => {
  it('persists only items and hydrates them on a fresh module load', async () => {
    let { useCart } = await import('./store')
    useCart.getState().add(product, 3)
    expect(JSON.parse(data.get(liveKey)!)).toEqual({
      state: { items: [{ product, quantity: 3 }] },
      version: 1,
    })
    vi.resetModules()
    ;({ useCart } = await import('./store'))
    expect(useCart.persist.hasHydrated()).toBe(true)
    expect(useCart.getState().items).toEqual([{ product, quantity: 3 }])
    expect(typeof useCart.getState().add).toBe('function')
  })

  it('validates each persisted line, groups duplicates and clamps quantities', async () => {
    persist([
      { product, quantity: 9000 },
      { product: { ...product, name: 'New snapshot' }, quantity: 2000 },
      { product: other, quantity: 50000 },
      { product: { ...product, id: -1 }, quantity: 1 },
      { product: { ...product, price: 'Infinity' }, quantity: 1 },
      { product: { ...product, price: 10 }, quantity: 1 },
      { product: { ...product, categories: 'Ropa' }, quantity: 1 },
      { product, quantity: 1.5 },
      { product, quantity: '3' },
      { product, quantity: 0 },
      { product, quantity: -1 },
      null,
      {},
    ])
    const { useCart } = await import('./store')
    expect(useCart.getState().items).toEqual([
      { product: { ...product, name: 'New snapshot' }, quantity: 10000 },
      { product: other, quantity: 10000 },
    ])
  })

  it.each([null, [], 'bad', {}, { items: null }, { items: 'bad' }])(
    'ignores invalid root state %#',
    async (state) => {
      data.set(liveKey, JSON.stringify({ state, version: 1 }))
      const { useCart } = await import('./store')
      expect(useCart.getState().items).toEqual([])
      expect(typeof useCart.getState().clear).toBe('function')
    },
  )

  it('never hydrates action methods from persisted data', async () => {
    data.set(
      liveKey,
      JSON.stringify({
        state: {
          items: [{ product, quantity: 1 }],
          add: 'not a function',
          clear: null,
        },
        version: 1,
      }),
    )
    const { useCart } = await import('./store')
    expect(typeof useCart.getState().add).toBe('function')
    expect(typeof useCart.getState().clear).toBe('function')
    useCart.getState().add(product)
    expect(useCart.getState().items[0]!.quantity).toBe(2)
  })

  it('remains usable after malformed JSON', async () => {
    data.set(liveKey, '{broken')
    const { useCart } = await import('./store')
    expect(useCart.getState().items).toEqual([])
    useCart.getState().add(product)
    expect(useCart.getState().items).toHaveLength(1)
  })

  it('discards unknown persistence versions', async () => {
    persist([{ product, quantity: 3 }], 99)
    const { useCart } = await import('./store')
    expect(useCart.getState().items).toEqual([])
  })

  it('isolates demo and live storage namespaces', async () => {
    persist([{ product, quantity: 3 }])
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const { useCart } = await import('./store')
    expect(useCart.persist.getOptions().name).toBe(demoKey)
    expect(useCart.getState().items).toEqual([])
    useCart.getState().add(other)
    expect(JSON.parse(data.get(demoKey)!).state.items).toEqual([
      { product: other, quantity: 1 },
    ])
    expect(JSON.parse(data.get(liveKey)!).state.items).toEqual([
      { product, quantity: 3 },
    ])
  })

  it('works without localStorage', async () => {
    vi.stubGlobal('localStorage', undefined)
    const { useCart } = await import('./store')
    useCart.getState().add(product)
    expect(useCart.getState().items).toEqual([{ product, quantity: 1 }])
    expect(() => useCart.persist.clearStorage()).not.toThrow()
  })

  it('works when all storage operations throw', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('Access denied')
      },
      setItem: () => {
        throw new Error('Quota exceeded')
      },
      removeItem: () => {
        throw new Error('Access denied')
      },
    })
    const { useCart } = await import('./store')
    useCart.getState().add(product, 2)
    expect(useCart.getState().items[0]!.quantity).toBe(2)
    expect(() => useCart.persist.clearStorage()).not.toThrow()
    expect(() => useCart.getState().clear()).not.toThrow()
  })

  it('works when merely reading the localStorage property throws', async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError')
      },
    })
    try {
      const { useCart } = await import('./store')
      useCart.getState().add(product)
      expect(useCart.getState().items).toHaveLength(1)
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })
})

describe('subtotalCents', () => {
  it('sums exact integer cents instead of floating-point prices', async () => {
    const { subtotalCents } = await import('./store')
    expect(subtotalCents([])).toBe(0)
    expect(
      subtotalCents([
        { product: { ...product, price: '0.10' }, quantity: 3 },
        { product: { ...other, price: '0.20' }, quantity: 1 },
        { product: { ...other, price: '19.99' }, quantity: 2 },
      ]),
    ).toBe(4048)
  })

  it('rejects invalid quantities, line overflow and total overflow', async () => {
    const { subtotalCents } = await import('./store')
    for (const quantity of [0, -1, 1.5, NaN, Infinity, 10001]) {
      expect(() => subtotalCents([{ product, quantity }])).toThrow()
    }
    expect(() =>
      subtotalCents([
        { product: { ...product, price: '90071992547409.91' }, quantity: 2 },
      ]),
    ).toThrow(RangeError)
    expect(() =>
      subtotalCents([
        { product: { ...product, price: '90071992547409.91' }, quantity: 1 },
        { product: { ...other, price: '0.01' }, quantity: 1 },
      ]),
    ).toThrow(RangeError)
  })
})
