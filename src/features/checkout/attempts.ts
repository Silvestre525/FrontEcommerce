import { create } from 'zustand'
import { z } from 'zod'
import { ApiError, DEMO_MODE, priceToCents } from '../../lib/catalog'
import { parseProduct } from '../../lib/validation'
import {
  createOrder,
  type CheckoutPayload,
  type OrderDetail,
} from '../../lib/order-api'
import { useCart, type CartItem } from '../cart/store'
import { useSession } from '../auth/session'
import { errorMessage } from '../../lib/account-api'
import { checkoutPayloadSchema } from './schemas'

export const ATTEMPT_STORAGE = 'andar:checkout:live:v1'
const confirmationSchema = z.object({
  id: z.number().int().positive(),
  total: z.string().refine((value) => {
    try {
      priceToCents(value)
      return true
    } catch {
      return false
    }
  }),
  currency: z.literal('ARS'),
  status: z.enum(['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
  expires_at: z.string().nullable(),
})
const attemptSchema = z
  .object({
    userId: z.number().int().positive(),
    key: z.string().regex(/^[!-~]{1,128}$/),
    payload: checkoutPayloadSchema,
    cart: z
      .array(
        z.object({
          product: z.unknown().transform((value) => parseProduct(value)),
          quantity: z.number().int().min(1).max(10000),
        }),
      )
      .min(1)
      .max(100),
    status: z.enum(['sending', 'uncertain', 'rejected', 'confirmed']),
    error: z.string().optional(),
    retryAt: z.number().nonnegative().optional(),
    confirmation: confirmationSchema.optional(),
  })
  .refine((attempt) => {
    const lines = new Map(
      attempt.payload.items.map((item) => [item.product, item.quantity]),
    )
    return (
      attempt.cart.length === lines.size &&
      new Set(attempt.cart.map((item) => item.product.id)).size ===
        lines.size &&
      attempt.cart.every(
        (item) => lines.get(item.product.id) === item.quantity,
      ) &&
      (attempt.status !== 'confirmed' || !!attempt.confirmation)
    )
  })
export type CheckoutAttempt = z.infer<typeof attemptSchema>
type Attempts = Record<string, CheckoutAttempt>
interface AttemptsState {
  attempts: Attempts
  storageError: string | null
}
const storageMessage =
  'No pudimos guardar o recuperar el intento en esta pestaña. Revisá tus pedidos antes de restablecer el almacenamiento del navegador. No iniciaremos otra compra automáticamente.'

function initialState(): AttemptsState {
  try {
    if (DEMO_MODE) return { attempts: {}, storageError: null }
    const raw = sessionStorage.getItem(ATTEMPT_STORAGE)
    if (!raw) return { attempts: {}, storageError: null }
    const parsed = z
      .object({
        version: z.literal(1),
        attempts: z.record(z.string(), attemptSchema),
      })
      .parse(JSON.parse(raw))
    for (const [key, attempt] of Object.entries(parsed.attempts)) {
      if (key !== String(attempt.userId)) throw new Error('Owner mismatch')
      if (attempt.status === 'sending') {
        attempt.status = 'uncertain'
        attempt.error =
          'La página se cerró durante la confirmación. Recuperá el mismo intento.'
      }
    }
    return { attempts: parsed.attempts, storageError: null }
  } catch {
    return { attempts: {}, storageError: storageMessage }
  }
}
export const useCheckoutAttempts = create<AttemptsState>(() => initialState())

function write(attempts: Attempts, required: boolean) {
  const serialized = JSON.stringify({ version: 1, attempts })
  try {
    sessionStorage.setItem(ATTEMPT_STORAGE, serialized)
    if (sessionStorage.getItem(ATTEMPT_STORAGE) !== serialized)
      throw new Error('Storage unavailable')
    useCheckoutAttempts.setState({ attempts, storageError: null })
  } catch {
    if (!required)
      useCheckoutAttempts.setState({ attempts, storageError: storageMessage })
    else {
      useCheckoutAttempts.setState({ storageError: storageMessage })
      throw new Error(storageMessage)
    }
  }
}
function update(attempt: CheckoutAttempt, required = false) {
  write(
    {
      ...useCheckoutAttempts.getState().attempts,
      [String(attempt.userId)]: attempt,
    },
    required,
  )
}
export function prepareAttempt(
  userId: number,
  payload: CheckoutPayload,
  cart: CartItem[],
): CheckoutAttempt {
  if (DEMO_MODE || !Number.isSafeInteger(userId) || userId < 1)
    throw new Error('Ingresá nuevamente para confirmar tu identidad.')
  if (useCheckoutAttempts.getState().storageError)
    throw new Error(storageMessage)
  const existing = useCheckoutAttempts.getState().attempts[String(userId)]
  if (existing) return existing
  const attempt = attemptSchema.parse({
    userId,
    key: crypto.randomUUID(),
    payload: checkoutPayloadSchema.parse(payload),
    cart,
    status: 'sending',
  })
  update(attempt, true)
  return attempt
}
export function startAnotherAttempt(userId: number) {
  const attempts = { ...useCheckoutAttempts.getState().attempts }
  const current = attempts[String(userId)]
  if (!current || !['rejected', 'confirmed'].includes(current.status)) return
  delete attempts[String(userId)]
  write(attempts, true)
}

export function reconcileCart(
  snapshot: CartItem[],
  current: CartItem[],
): CartItem[] {
  const bought = new Map(snapshot.map((item) => [item.product.id, item]))
  return current.filter((item) => {
    const previous = bought.get(item.product.id)
    return (
      !previous ||
      previous.quantity !== item.quantity ||
      previous.product.price !== item.product.price
    )
  })
}
function definitelyRejected(error: unknown, recovering: boolean) {
  if (recovering || !(error instanceof ApiError)) return false
  if ([400, 403, 404, 405, 422, 429].includes(error.status)) return true
  return (
    error.status === 409 &&
    /^(Stock insuficiente para el producto|El producto \d+ no está disponible para la venta|El inventario cambió durante la compra)/.test(
      error.message,
    )
  )
}
function failureText(error: unknown, rejected: boolean) {
  if (rejected) {
    if (error instanceof ApiError && error.status === 409) return error.message
    return errorMessage(error)
  }
  const recovery =
    'No pudimos conocer el resultado de la confirmación. Puede existir un pedido: conservamos la misma clave y el mismo contenido para recuperarlo sin duplicarlo.'
  return error instanceof ApiError && [429, 503].includes(error.status)
    ? `${errorMessage(error)} ${recovery}`
    : recovery
}
const inFlight = new Map<string, Promise<void>>()
export async function submitAttempt(
  token: string,
  userId: number,
  generation: number,
  onConfirmed?: (order: OrderDetail) => void,
): Promise<void> {
  const attempt = useCheckoutAttempts.getState().attempts[String(userId)]
  if (
    !attempt ||
    attempt.status === 'confirmed' ||
    Date.now() < (attempt.retryAt ?? 0)
  )
    return
  if (inFlight.has(attempt.key)) return inFlight.get(attempt.key)
  const session = useSession.getState()
  if (
    session.token !== token ||
    session.generation !== generation ||
    session.userId !== userId
  )
    return
  const recovering = attempt.status === 'uncertain'
  update({ ...attempt, status: 'sending', error: undefined }, true)
  const operation = (async () => {
    try {
      // Intentionally not tied to a screen AbortSignal; timeout still bounds the request.
      const order = await createOrder(token, attempt.payload, attempt.key)
      if (!order?.id)
        throw new ApiError('Respuesta de confirmación incompleta.', 204)
      update({
        ...attempt,
        status: 'confirmed',
        confirmation: {
          id: order.id,
          total: order.total,
          currency: order.currency,
          status: order.status,
          expires_at: order.expires_at,
        },
        error: undefined,
      })
      const current = useSession.getState()
      if (
        current.token === token &&
        current.generation === generation &&
        current.userId === userId
      ) {
        useCart.setState((cart) => ({
          items: reconcileCart(attempt.cart, cart.items),
        }))
        onConfirmed?.(order)
      }
    } catch (error) {
      const rejected = definitelyRejected(error, recovering)
      const delay =
        error instanceof ApiError && [429, 503].includes(error.status)
          ? (error.retryAfterMs ?? (error.status === 429 ? 30_000 : null))
          : null
      const retryAt =
        delay === null
          ? undefined
          : Math.min(Number.MAX_SAFE_INTEGER, Date.now() + delay)
      update({
        ...attempt,
        status: rejected ? 'rejected' : 'uncertain',
        error: failureText(error, rejected),
        retryAt,
      })
    }
  })()
  inFlight.set(attempt.key, operation)
  try {
    await operation
  } finally {
    inFlight.delete(attempt.key)
  }
}
