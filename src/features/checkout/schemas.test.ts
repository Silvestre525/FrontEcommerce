import { describe, expect, it } from 'vitest'
import { checkoutPayloadSchema, shippingSchema } from './schemas'

describe('checkout contract', () => {
  it('normalizes an optional address without inventing shipping costs', () => {
    const shipping = shippingSchema.parse({
      recipient: ' Ana ',
      line1: ' Calle 123 ',
      city: 'Posadas',
      province: 'Misiones',
      postal_code: '3300',
      country: 'ar',
    })
    expect(shipping.country).toBe('AR')
    expect(shipping.recipient).toBe('Ana')
    expect(
      checkoutPayloadSchema.parse({
        items: [{ product: 5, quantity: 2 }],
        shipping_address: shipping,
      }),
    ).not.toHaveProperty('total')
  })
  it.each([0, -1, 1.5, 10001])('rejects invalid quantity %s', (quantity) =>
    expect(
      checkoutPayloadSchema.safeParse({ items: [{ product: 1, quantity }] })
        .success,
    ).toBe(false),
  )
  it('rejects more than 100 lines, duplicates and client-calculated totals', () => {
    expect(
      checkoutPayloadSchema.safeParse({
        items: Array.from({ length: 101 }, (_, i) => ({
          product: i + 1,
          quantity: 1,
        })),
      }).success,
    ).toBe(false)
    expect(
      checkoutPayloadSchema.safeParse({
        items: [
          { product: 1, quantity: 1 },
          { product: 1, quantity: 1 },
        ],
      }).success,
    ).toBe(false)
    expect(
      checkoutPayloadSchema.safeParse({
        items: [{ product: 1, quantity: 1 }],
        total: '0',
      }).success,
    ).toBe(false)
  })
})
