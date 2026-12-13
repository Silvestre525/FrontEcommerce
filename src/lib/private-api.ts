import { useSession } from '../features/auth/session'
import { ApiError, DEMO_MODE } from './catalog'
import { isRecord } from './validation'

interface PrivateRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
}

function endpoint(path: string): URL {
  try {
    // Only endpoint names relative to the configured API root, never supplied URLs.
    const pathname = path.split('?')[0]
    if (
      !pathname ||
      !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?$/.test(pathname) ||
      /[\\#\s]/.test(path) ||
      [...path].some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    )
      throw new TypeError('Ruta privada no permitida.')
    const base = new URL(
      import.meta.env.VITE_API_BASE_URL?.trim() || '/api',
      globalThis.location?.origin ?? 'http://localhost',
    )
    if (
      !['http:', 'https:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new TypeError('Base de API inválida.')
    base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
    const url = new URL(path, base)
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname))
      throw new TypeError('Ruta privada fuera de la API.')
    return url
  } catch (cause) {
    throw new ApiError(
      'La configuración o ruta de API privada no es válida.',
      0,
      { cause },
    )
  }
}

function retryDelay(value: string | null): number | null {
  if (!value?.trim()) return null
  if (/^\d+$/.test(value.trim())) {
    const delay = Number(value) * 1000
    return Number.isSafeInteger(delay) ? delay : null
  }
  if (!/^[A-Za-z]/.test(value.trim())) return null
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null
}

export async function privateRequest<T>(
  path: string,
  token: string,
  options: PrivateRequestOptions = {},
  decode?: (value: unknown) => T,
): Promise<T> {
  const { signal } = options
  signal?.throwIfAborted()
  if (DEMO_MODE)
    throw new ApiError(
      'Los pedidos y la gestión no están disponibles en modo demostración.',
    )
  if (typeof token !== 'string' || !/^[a-f0-9]{40}$/i.test(token))
    throw new ApiError('Credenciales inválidas.', 401)
  const url = endpoint(path)
  const generation = useSession.getState().generation
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  headers.set('Authorization', `Token ${token}`)
  const multipart = options.body instanceof FormData
  if (multipart || options.body === undefined) headers.delete('Content-Type')
  else headers.set('Content-Type', 'application/json')
  const body =
    options.body === undefined
      ? undefined
      : multipart
        ? (options.body as FormData)
        : JSON.stringify(options.body)
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(
    () =>
      controller.abort(
        new ApiError('La solicitud tardó demasiado. Intentá nuevamente.', 408),
      ),
    15_000,
  )
  let rejectAbort: () => void = () => {}
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(controller.signal.reason)
    controller.signal.addEventListener('abort', rejectAbort, { once: true })
  })

  async function execute(): Promise<T> {
    let response: Response
    try {
      response = await fetch(url.href, {
        method: options.method ?? 'GET',
        headers,
        ...(body === undefined ? {} : { body }),
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      })
    } catch (cause) {
      controller.signal.throwIfAborted()
      throw new ApiError('No se pudo conectar con el servidor.', 0, { cause })
    }
    controller.signal.throwIfAborted()
    if (response.status === 401) {
      const session = useSession.getState()
      // A delayed rejection must not end a newer login, even if its token was reused.
      if (session.token === token && session.generation === generation)
        session.end(
          'Tu sesión venció. Ingresá nuevamente; tu bolsa sigue guardada.',
        )
    }
    const retryAfter = response.headers.get('Retry-After')
    const metadata = { retryAfter, retryAfterMs: retryDelay(retryAfter) }
    if (response.status === 204) return undefined as T
    let data: unknown
    try {
      data = await response.json()
    } catch (cause) {
      controller.signal.throwIfAborted()
      throw new ApiError('La API devolvió JSON inválido.', response.status, {
        ...metadata,
        cause,
      })
    }
    controller.signal.throwIfAborted()
    if (!response.ok)
      throw new ApiError(
        isRecord(data) && typeof data.detail === 'string'
          ? data.detail
          : 'La solicitud fue rechazada.',
        response.status,
        { ...metadata, details: data },
      )
    try {
      return decode ? decode(data) : (data as T)
    } catch (cause) {
      throw new ApiError('La API devolvió datos inválidos.', response.status, {
        ...metadata,
        cause,
      })
    }
  }

  try {
    // Also bounds non-cooperative fetch implementations and stalled JSON readers.
    return await Promise.race([execute(), aborted])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
    controller.signal.removeEventListener('abort', rejectAbort)
  }
}
