import { create } from 'zustand'
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from 'zustand/middleware'
import { DEMO_MODE, priceToCents, type Product } from '../../lib/catalog'
import { isRecord, parseProduct } from '../../lib/validation'

export interface CartItem {
  product: Product
  quantity: number
}
export interface CartState {
  items: CartItem[]
  add: (product: Product, quantity?: number) => void
  setQuantity: (id: number, quantity: number) => void
  remove: (id: number) => void
  clear: () => void
}

const MAX_QUANTITY = 10000

// Access can throw even when localStorage exists (privacy settings, quota, SSR).
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return globalThis.localStorage?.getItem(name) ?? null
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    try {
      globalThis.localStorage?.setItem(name, value)
    } catch {
      /* Keep the in-memory cart usable. */
    }
  },
  removeItem: (name) => {
    try {
      globalThis.localStorage?.removeItem(name)
    } catch {
      /* Storage is optional. */
    }
  },
}

function validQuantity(quantity: unknown): quantity is number {
  return (
    typeof quantity === 'number' &&
    Number.isSafeInteger(quantity) &&
    quantity > 0
  )
}

function hydrateItems(value: unknown): CartItem[] {
  if (!isRecord(value) || !Array.isArray(value.items)) return []
  const grouped = new Map<number, CartItem>()
  for (const item of value.items) {
    if (!isRecord(item) || !validQuantity(item.quantity)) continue
    try {
      const product = parseProduct(item.product)
      const previous = grouped.get(product.id)?.quantity ?? 0
      grouped.set(product.id, {
        product,
        quantity: Math.min(
          MAX_QUANTITY,
          previous + Math.min(MAX_QUANTITY, item.quantity),
        ),
      })
    } catch {
      // Persisted data is untrusted; retain valid lines instead of trusting the whole snapshot.
    }
  }
  return [...grouped.values()]
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      add: (value, quantity = 1) => {
        if (!validQuantity(quantity)) return
        let product: Product
        try {
          product = parseProduct(value)
        } catch {
          return
        }
        const increment = Math.min(MAX_QUANTITY, quantity)
        set((state) => {
          const existing = state.items.find(
            (item) => item.product.id === product.id,
          )
          return {
            items: existing
              ? state.items.map((item) =>
                  item.product.id === product.id
                    ? {
                        product,
                        quantity: Math.min(
                          MAX_QUANTITY,
                          item.quantity + increment,
                        ),
                      }
                    : item,
                )
              : [...state.items, { product, quantity: increment }],
          }
        })
      },
      setQuantity: (id, quantity) => {
        if (!Number.isSafeInteger(quantity)) return
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((item) => item.product.id !== id)
              : state.items.map((item) =>
                  item.product.id === id
                    ? { ...item, quantity: Math.min(MAX_QUANTITY, quantity) }
                    : item,
                ),
        }))
      },
      remove: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.product.id !== id),
        })),
      clear: () => set({ items: [] }),
    }),
    {
      name: `ecommerce:cart:${DEMO_MODE ? 'demo' : 'live'}:v1`,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ items: state.items }),
      // Unknown schema versions are discarded rather than interpreted as current data.
      migrate: () => ({ items: [] }),
      merge: (persisted, current) => ({
        ...current,
        items: hydrateItems(persisted),
      }),
    },
  ),
)

/** Integer cents only; reject totals that cannot be represented safely. */
export function subtotalCents(items: readonly CartItem[]): number {
  let total = 0
  for (const { product, quantity } of items) {
    if (!validQuantity(quantity) || quantity > MAX_QUANTITY) {
      throw new RangeError('Cantidad de carrito inválida.')
    }
    const line = priceToCents(product.price) * quantity
    if (!Number.isSafeInteger(line) || !Number.isSafeInteger(total + line)) {
      throw new RangeError('El subtotal excede el rango monetario seguro.')
    }
    total += line
  }
  return total
}
