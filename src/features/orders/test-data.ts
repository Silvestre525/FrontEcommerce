import type { OrderDetail } from '../../lib/order-api'

export function orderFixture(
  overrides: Partial<OrderDetail> = {},
): OrderDetail {
  return {
    id: 17,
    total: '25000.00',
    currency: 'ARS',
    status: 'PENDING',
    creation_date: '2026-12-01T10:00:00Z',
    person: 3,
    expires_at: '2099-12-01T10:00:00Z',
    legacy_incomplete: false,
    customer_snapshot: {
      name: 'Ana',
      last_name: 'Pérez',
      dni: '12345678',
      email: 'ana@example.test',
    },
    shipping_address: {
      recipient: 'Ana Pérez',
      line1: 'Calle 123',
      city: 'Córdoba',
      province: 'Córdoba',
      postal_code: '5000',
      country: 'AR',
    },
    inventory_released_at: null,
    details: [
      {
        id: 1,
        product: 5,
        product_name: 'Zapatilla al comprar',
        product_snapshot: {
          id: 5,
          name: 'Zapatilla al comprar',
          color_id: 2,
          size_id: 4,
        },
        quantity: 2,
        price_at_purchase: '12500.00',
        subtotal: '25000.00',
      },
    ],
    events: [
      {
        from_status: '',
        to_status: 'PENDING',
        reason: '',
        created_at: '2026-12-01T10:00:00Z',
      },
    ],
    payment: null,
    ...overrides,
  }
}
