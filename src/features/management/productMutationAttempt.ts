import { isRecord } from '../../lib/validation'

export type ProductMutationAttempt =
  | { key: string; kind: 'toggle' }
  | { key: string; kind: 'stock'; action: 'add' | 'reduce'; quantity: number }

const storageError =
  'No pudimos guardar o recuperar la operación en esta pestaña. Revisá el producto y consultá el historial antes de restablecer el almacenamiento.'

function storageKey(userId: number, productId: number) {
  return `andar:management:operation:v1:${userId}:${productId}`
}

function parseAttempt(value: unknown): ProductMutationAttempt {
  if (
    !isRecord(value) ||
    typeof value.key !== 'string' ||
    !/^[!-~]{1,128}$/.test(value.key)
  )
    throw new Error(storageError)

  const { key, kind, action, quantity } = value
  if (kind === 'toggle') return { key, kind }
  if (
    kind === 'stock' &&
    (action === 'add' || action === 'reduce') &&
    typeof quantity === 'number' &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    quantity <= 2147483647
  )
    return { key, kind, action, quantity }
  throw new Error(storageError)
}

export function readProductMutation(userId: number, productId: number) {
  try {
    const saved = sessionStorage.getItem(storageKey(userId, productId))
    return {
      attempt: saved === null ? null : parseAttempt(JSON.parse(saved)),
      error: '',
    }
  } catch {
    return { attempt: null, error: storageError }
  }
}

export function writeProductMutation(
  userId: number,
  productId: number,
  attempt: ProductMutationAttempt | null,
) {
  const key = storageKey(userId, productId)
  try {
    const serialized = attempt ? JSON.stringify(attempt) : null
    if (serialized !== null) sessionStorage.setItem(key, serialized)
    else sessionStorage.removeItem(key)
    if (sessionStorage.getItem(key) !== serialized)
      throw new Error(storageError)
  } catch {
    throw new Error(storageError)
  }
}
