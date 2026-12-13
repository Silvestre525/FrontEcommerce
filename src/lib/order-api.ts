import { z } from 'zod'
import { ApiError, type Page } from './catalog'
import { priceToCents } from './money'
import { privateRequest } from './private-api'

export const ORDER_LABELS = {
  PENDING: 'Pendiente de pago',
  PAID: 'Pagado',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
} as const
export type OrderStatus = keyof typeof ORDER_LABELS

export interface ShippingAddress {
  recipient: string
  line1: string
  line2?: string
  city: string
  province: string
  postal_code: string
  country: string
}
export interface CheckoutPayload {
  items: Array<{ product: number; quantity: number }>
  shipping_address?: ShippingAddress
}

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const money = z.string().refine((value) => {
  try {
    priceToCents(value)
    return true
  } catch {
    return false
  }
}, 'Importe inválido.')
const date = z
  .string()
  .refine(
    (value) => value.trim().length > 0 && Number.isFinite(Date.parse(value)),
    'Fecha inválida.',
  )
const status = z.enum(['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED'])
const address = z.object({
  recipient: z.string(),
  line1: z.string(),
  line2: z.string().optional(),
  city: z.string(),
  province: z.string(),
  postal_code: z.string(),
  country: z.string(),
})
const emptySnapshot = z.object({}).strict()
const customerSnapshot = z.object({
  name: z.string(),
  last_name: z.string(),
  dni: z.string(),
  email: z.string(),
})
const productSnapshot = z.object({
  id,
  name: z.string(),
  color_id: id.nullable(),
  size_id: id.nullable(),
})
const summary = z.object({
  id,
  total: money,
  currency: z.literal('ARS'),
  status,
  creation_date: date,
  person: id,
  expires_at: date.nullable(),
  legacy_incomplete: z.boolean(),
})
const detail = summary.extend({
  customer_snapshot: z.union([customerSnapshot, emptySnapshot]),
  shipping_address: z.union([address, emptySnapshot]),
  inventory_released_at: date.nullable(),
  details: z.array(
    z.object({
      id,
      product: id,
      product_name: z.string(),
      product_snapshot: z.union([productSnapshot, emptySnapshot]),
      quantity: id,
      price_at_purchase: money,
      subtotal: money,
    }),
  ),
  events: z.array(
    z.object({
      from_status: z.union([status, z.literal(''), z.null()]),
      to_status: status,
      reason: z.string(),
      created_at: date,
    }),
  ),
  payment: z
    .object({
      provider: z.string(),
      reference: z.string(),
      amount: money,
      currency: z.literal('ARS'),
      confirmed_at: date,
    })
    .nullable()
    .optional()
    .transform((value) => value ?? null),
})

export interface OrderSummary {
  id: number
  total: string
  currency: 'ARS'
  status: OrderStatus
  creation_date: string
  person: number
  expires_at: string | null
  legacy_incomplete: boolean
}
export interface OrderDetail extends OrderSummary {
  customer_snapshot: z.infer<typeof detail>['customer_snapshot']
  shipping_address: z.infer<typeof detail>['shipping_address']
  inventory_released_at: string | null
  details: z.infer<typeof detail>['details']
  events: z.infer<typeof detail>['events']
  payment: z.infer<typeof detail>['payment']
}

function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success)
    throw new ApiError('Revisá los datos ingresados.', 400, {
      details: z.flattenError(parsed.error).fieldErrors,
    })
  return parsed.data
}
function orderPath(value: number): string {
  return `order/${validate(id, value)}/`
}
function decodeDetail(value: unknown, expectedId?: number): OrderDetail {
  const parsed = detail.parse(value)
  if (expectedId !== undefined && parsed.id !== expectedId)
    throw new TypeError('El pedido recibido no corresponde al solicitado.')
  return parsed
}

export async function createOrder(
  token: string,
  payload: CheckoutPayload,
  key: string,
  signal?: AbortSignal,
): Promise<OrderDetail> {
  if (typeof key !== 'string' || !/^[\x21-\x7e]{1,128}$/.test(key))
    throw new ApiError('La clave de idempotencia no es válida.', 400)
  const body = validate(
    z.object({
      items: z
        .array(z.object({ product: id, quantity: id.max(10000) }))
        .min(1)
        .max(100),
      shipping_address: address
        .extend({
          recipient: z.string().trim().min(1).max(200),
          line1: z.string().trim().min(1).max(200),
          line2: z.string().trim().max(200).optional(),
          city: z.string().trim().min(1).max(100),
          province: z.string().trim().min(1).max(100),
          postal_code: z.string().trim().min(1).max(20),
          country: z
            .string()
            .regex(/^[A-Za-z]{2}$/)
            .transform((value) => value.toUpperCase()),
        })
        .optional(),
    }),
    payload,
  )
  return privateRequest(
    'order/',
    token,
    {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': key },
      signal,
    },
    (data) => decodeDetail(data),
  )
}

export async function getOrders(
  token: string,
  filters: { page?: number; status?: string } = {},
  administrative = false,
  signal?: AbortSignal,
): Promise<Page<OrderSummary>> {
  const params = new URLSearchParams()
  if (filters.page !== undefined)
    params.set('page', String(validate(id, filters.page)))
  if (filters.status) params.set('status', validate(status, filters.status))
  const query = params.size ? `?${params}` : ''
  return privateRequest(
    `order/${administrative ? '' : 'my_orders/'}${query}`,
    token,
    { signal },
    (data) => {
      const parsed = z
        .object({
          count: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
          next: z.string().min(1).nullable(),
          previous: z.string().min(1).nullable(),
          results: z.array(summary),
        })
        .parse(data)
      if (parsed.results.length > parsed.count)
        throw new TypeError('Página inválida.')
      return parsed
    },
  )
}

export async function getOrder(
  token: string,
  id: number,
  signal?: AbortSignal,
): Promise<OrderDetail> {
  return privateRequest(orderPath(id), token, { signal }, (data) =>
    decodeDetail(data, id),
  )
}
export async function cancelOrder(
  token: string,
  id: number,
  reason: string,
  signal?: AbortSignal,
): Promise<OrderDetail> {
  const body = validate(z.object({ reason: z.string().max(500) }), { reason })
  return privateRequest(
    `${orderPath(id)}cancel/`,
    token,
    { method: 'POST', body, signal },
    (data) => decodeDetail(data, id),
  )
}
export async function recordPayment(
  token: string,
  id: number,
  payload: { reference: string; amount: string; currency: 'ARS' },
  signal?: AbortSignal,
): Promise<OrderDetail> {
  const body = validate(
    z.object({
      reference: z.string().regex(/^[A-Za-z0-9_.:/-]{1,128}$/),
      amount: money,
      currency: z.literal('ARS'),
    }),
    payload,
  )
  return privateRequest(
    `${orderPath(id)}record_payment/`,
    token,
    { method: 'POST', body, signal },
    (data) => decodeDetail(data, id),
  )
}
export async function transitionOrder(
  token: string,
  id: number,
  payload: { status: 'SHIPPED' | 'DELIVERED'; reason: string },
  signal?: AbortSignal,
): Promise<OrderDetail> {
  const body = validate(
    z.object({
      status: z.enum(['SHIPPED', 'DELIVERED']),
      reason: z.string().max(500),
    }),
    payload,
  )
  return privateRequest(
    `${orderPath(id)}transition/`,
    token,
    { method: 'POST', body, signal },
    (data) => decodeDetail(data, id),
  )
}

export function formatOrderDate(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value)))
    return 'Sin fecha registrada'
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
