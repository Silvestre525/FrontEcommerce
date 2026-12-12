import { ApiError, DEMO_MODE } from './catalog'
import { isRecord } from './validation'

export interface Credentials {
  username: string
  password: string
}

export interface Persona {
  name: string
  last_name: string
  dni: string
  city: number
}

export interface Registration extends Credentials {
  email: string
  persona: Persona
}

export interface AuthResult {
  token: string
  user_id: number
  username: string
}

export interface Profile {
  username: string
  email: string
  email_verified: boolean
  persona: Persona | null
  groups: string[]
}

export interface LocationOption {
  id: number
  name: string
}

export interface DetailResult {
  detail: string
}

const TIMEOUT_MS = 15000
const MAX_GEO_PAGES = 100
const MAX_GEO_RESULTS = 10000
const DEMO_MESSAGE =
  'Las cuentas y las ubicaciones no están disponibles en modo demo. Desactivá VITE_DEMO_MODE para usar la API real.'
const TIMEOUT_MESSAGE =
  'La solicitud tardó demasiado. Revisá tu conexión e intentá nuevamente.'
const INVALID_MESSAGE = 'La API devolvió una respuesta inválida.'
const TOKEN_PATTERN = /^[a-f\d]{40}$/i

/** Flattens DRF field errors; summary errors belong in the form-level message. */
export function normalizeFieldErrors(details: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  const seen = new WeakSet<object>()
  const skipped = new Set([
    'detail',
    'error',
    'non_field_errors',
    '__proto__',
    'constructor',
    'prototype',
  ])
  function visit(value: unknown, path: string, depth: number): void {
    if (depth > 16) return
    if (typeof value === 'string') {
      if (path && value.trim()) result[path] = value.trim()
      return
    }
    if (!isRecord(value) && !Array.isArray(value)) return
    if (seen.has(value)) return
    seen.add(value)
    if (
      Array.isArray(value) &&
      value.every((item) => typeof item === 'string')
    ) {
      const message = value
        .map((item) => item.trim())
        .filter(Boolean)
        .join(' ')
      if (path && message) result[path] = message
    } else {
      for (const [key, item] of Object.entries(value)) {
        if (!skipped.has(key))
          visit(item, path ? `${path}.${key}` : key, depth + 1)
      }
    }
    seen.delete(value)
  }
  visit(details, '', 0)
  return result
}

/** Never presents server bodies, arbitrary Error.message values or tokens. */
export function errorMessage(error: unknown): string {
  if (isRecord(error) && error.name === 'AbortError')
    return 'La solicitud fue cancelada.'
  if (!(error instanceof ApiError))
    return 'No se pudo completar la solicitud. Intentá nuevamente.'
  if (error.message === DEMO_MESSAGE) return DEMO_MESSAGE
  if (error.message === TIMEOUT_MESSAGE) return TIMEOUT_MESSAGE
  switch (error.status) {
    case 0:
      return 'No se pudo conectar con el servidor. Revisá tu conexión e intentá nuevamente.'
    case 400:
    case 422:
      return 'Revisá los datos ingresados e intentá nuevamente.'
    case 401:
      return 'Credenciales inválidas. Revisá tu usuario y contraseña o iniciá sesión nuevamente.'
    case 403:
      return 'No tenés permiso para realizar esta acción.'
    case 404:
      return 'No se encontró el recurso solicitado.'
    case 408:
    case 504:
      return TIMEOUT_MESSAGE
    case 409:
      return 'Los datos entran en conflicto con un registro existente.'
    case 429:
      return error.retryAfterMs !== null &&
        Number.isFinite(error.retryAfterMs) &&
        error.retryAfterMs > 0
        ? `Demasiados intentos. Volvé a intentarlo en ${Math.ceil(error.retryAfterMs / 1000)} segundos.`
        : 'Demasiados intentos. Esperá un momento antes de volver a intentar.'
    default:
      return error.status >= 500
        ? 'El servicio no está disponible en este momento. Intentá más tarde.'
        : 'No se pudo completar la solicitud. Intentá nuevamente.'
  }
}

function ensureAvailable(signal?: AbortSignal): void {
  signal?.throwIfAborted()
  if (DEMO_MODE) throw new ApiError(DEMO_MESSAGE)
}

function httpUrl(value: string, base: string): URL {
  const url = new URL(value, base)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new TypeError('URL de API no permitida.')
  return url
}

function endpoint(path: string): URL {
  try {
    const base = httpUrl(
      import.meta.env.VITE_API_BASE_URL?.trim() || '/api',
      globalThis.location?.origin ?? 'http://localhost',
    )
    if (base.search || base.hash) throw new TypeError('Base de API inválida.')
    base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
    return httpUrl(path, base.href)
  } catch (cause) {
    throw new ApiError('VITE_API_BASE_URL no es válida.', 0, { cause })
  }
}

function retryDelay(value: string | null): number | null {
  if (!value?.trim()) return null
  if (/^\d+$/.test(value.trim())) {
    const delay = Number(value) * 1000
    return Number.isSafeInteger(delay) ? delay : null
  }
  // Do not let Date.parse interpret malformed numeric delays as calendar dates.
  if (!/^[A-Za-z]/.test(value.trim())) return null
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null
}

interface RequestOptions {
  method: 'GET' | 'POST'
  body?: unknown
  authToken?: string
  empty?: boolean
}

async function request<T>(
  url: URL,
  decode: (data: unknown) => T,
  options: RequestOptions,
  signal?: AbortSignal,
): Promise<T> {
  ensureAvailable(signal)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if ('authToken' in options) {
    if (
      typeof options.authToken !== 'string' ||
      !TOKEN_PATTERN.test(options.authToken)
    )
      throw new ApiError('Credenciales inválidas.', 401)
    headers.Authorization = `Token ${options.authToken}`
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  const controller = new AbortController()
  const onAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(
    () => controller.abort(new ApiError(TIMEOUT_MESSAGE)),
    TIMEOUT_MS,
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
        method: options.method,
        headers,
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      })
    } catch (cause) {
      controller.signal.throwIfAborted()
      throw new ApiError('No se pudo conectar con el servidor.', 0, { cause })
    }
    controller.signal.throwIfAborted()
    const retryAfter = response.headers.get('Retry-After')
    const metadata = { retryAfter, retryAfterMs: retryDelay(retryAfter) }
    if (options.empty && response.status === 204) return decode(undefined)
    let data: unknown
    try {
      data = await response.json()
    } catch {
      controller.signal.throwIfAborted()
      throw new ApiError(INVALID_MESSAGE, response.status, metadata)
    }
    controller.signal.throwIfAborted()
    if (!response.ok)
      throw new ApiError('La solicitud fue rechazada.', response.status, {
        ...metadata,
        details: data,
      })
    try {
      if (options.empty) throw new TypeError('Se esperaba HTTP 204.')
      return decode(data)
    } catch (cause) {
      throw new ApiError(INVALID_MESSAGE, response.status, {
        ...metadata,
        cause,
      })
    }
  }

  try {
    // Racing also bounds an unresponsive body reader or a non-cooperative fetch.
    return await Promise.race([execute(), aborted])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
    controller.signal.removeEventListener('abort', rejectAbort)
  }
}

async function call<T>(
  path: string,
  decode: (data: unknown) => T,
  options: RequestOptions,
  signal?: AbortSignal,
): Promise<T> {
  ensureAvailable(signal)
  return request(endpoint(path), decode, options, signal)
}

function positiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function parsePersona(value: unknown): Persona {
  if (
    !isRecord(value) ||
    typeof value.name !== 'string' ||
    typeof value.last_name !== 'string' ||
    typeof value.dni !== 'string' ||
    !positiveId(value.city)
  )
    throw new TypeError('Persona inválida.')
  return {
    name: value.name,
    last_name: value.last_name,
    dni: value.dni,
    city: value.city,
  }
}

function parseAuth(value: unknown): AuthResult {
  if (
    !isRecord(value) ||
    typeof value.token !== 'string' ||
    !TOKEN_PATTERN.test(value.token) ||
    !positiveId(value.user_id) ||
    typeof value.username !== 'string' ||
    !value.username.trim()
  )
    throw new TypeError('Respuesta de autenticación inválida.')
  return {
    token: value.token,
    user_id: value.user_id,
    username: value.username,
  }
}

function parseProfile(value: unknown): Profile {
  if (
    !isRecord(value) ||
    typeof value.username !== 'string' ||
    !value.username.trim() ||
    typeof value.email !== 'string' ||
    typeof value.email_verified !== 'boolean' ||
    !Array.isArray(value.groups) ||
    !value.groups.every((group) => typeof group === 'string')
  )
    throw new TypeError('Perfil inválido.')
  return {
    username: value.username,
    email: value.email,
    email_verified: value.email_verified,
    persona: value.persona === null ? null : parsePersona(value.persona),
    groups: [...value.groups],
  }
}

function parseDetail(value: unknown): DetailResult {
  if (
    !isRecord(value) ||
    typeof value.detail !== 'string' ||
    !value.detail.trim()
  )
    throw new TypeError('Respuesta de confirmación inválida.')
  return { detail: value.detail }
}

export async function loginAccount(
  credentials: Credentials,
  signal?: AbortSignal,
): Promise<AuthResult> {
  return call(
    'login/',
    parseAuth,
    {
      method: 'POST',
      body: { username: credentials.username, password: credentials.password },
    },
    signal,
  )
}

export async function registerAccount(
  data: Registration,
  signal?: AbortSignal,
): Promise<AuthResult> {
  return call(
    'register/',
    parseAuth,
    {
      method: 'POST',
      body: {
        username: data.username,
        email: data.email,
        password: data.password,
        persona: {
          name: data.persona.name,
          last_name: data.persona.last_name,
          dni: data.persona.dni,
          city: data.persona.city,
        },
      },
    },
    signal,
  )
}

export async function getProfile(
  token: string,
  signal?: AbortSignal,
): Promise<Profile> {
  return call(
    'profile/',
    parseProfile,
    { method: 'GET', authToken: token },
    signal,
  )
}

export async function logoutAccount(
  token: string,
  signal?: AbortSignal,
): Promise<void> {
  return call(
    'logout/',
    () => undefined,
    {
      method: 'POST',
      authToken: token,
      empty: true,
    },
    signal,
  )
}

export async function requestPasswordReset(
  email: string,
  signal?: AbortSignal,
): Promise<DetailResult> {
  return call(
    'password-reset/',
    parseDetail,
    { method: 'POST', body: { email } },
    signal,
  )
}

export async function confirmPasswordReset(
  data: { uid: string; token: string; new_password: string },
  signal?: AbortSignal,
): Promise<DetailResult> {
  return call(
    'password-reset/confirm/',
    parseDetail,
    {
      method: 'POST',
      body: {
        uid: data.uid,
        token: data.token,
        new_password: data.new_password,
      },
    },
    signal,
  )
}

export async function requestEmailVerification(
  authToken: string,
  signal?: AbortSignal,
): Promise<DetailResult> {
  return call(
    'email-verification/',
    parseDetail,
    { method: 'POST', authToken },
    signal,
  )
}

export async function confirmEmailVerification(
  data: { uid: string; token: string },
  signal?: AbortSignal,
): Promise<DetailResult> {
  return call(
    'email-verification/confirm/',
    parseDetail,
    {
      method: 'POST',
      body: { uid: data.uid, token: data.token },
    },
    signal,
  )
}

interface LocationPage {
  count: number
  next: string | null
  results: LocationOption[]
}

function parseLocationPage(value: unknown): LocationPage {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.count) ||
    (value.count as number) < 0 ||
    !(
      value.next === null ||
      (typeof value.next === 'string' && value.next.trim())
    ) ||
    !(
      value.previous === null ||
      (typeof value.previous === 'string' && value.previous.trim())
    ) ||
    !Array.isArray(value.results) ||
    value.results.length > (value.count as number)
  )
    throw new TypeError('Página de ubicaciones inválida.')
  const results = value.results.map((item: unknown): LocationOption => {
    if (
      !isRecord(item) ||
      !positiveId(item.id) ||
      typeof item.name !== 'string' ||
      !item.name.trim()
    )
      throw new TypeError('Ubicación inválida.')
    return { id: item.id, name: item.name }
  })
  return {
    count: value.count as number,
    next: value.next as string | null,
    results,
  }
}

async function getLocations(
  path: string,
  parent: { key: string; id: number } | null,
  signal?: AbortSignal,
): Promise<LocationOption[]> {
  ensureAvailable(signal)
  if (parent && !positiveId(parent.id))
    throw new ApiError('La ubicación debe ser un entero positivo.', 400)
  const first = endpoint(path)
  first.searchParams.set('page_size', '100')
  if (parent) first.searchParams.set(parent.key, String(parent.id))
  let url: URL | null = first
  const seen = new Set<string>()
  const locations = new Map<number, LocationOption>()
  let totalResults = 0
  while (url) {
    signal?.throwIfAborted()
    if (
      url.origin !== first.origin ||
      url.pathname !== first.pathname ||
      url.username ||
      url.password ||
      url.hash
    )
      throw new ApiError('Enlace de paginación de ubicaciones no permitido.')
    if (parent) {
      const values = url.searchParams.getAll(parent.key)
      if (
        values.length > 1 ||
        (values.length === 1 && values[0] !== String(parent.id))
      )
        throw new ApiError('La paginación cambió el filtro de ubicación.')
      // DRF/proxies can omit the parent on a relative next link; never broaden the query.
      url.searchParams.set(parent.key, String(parent.id))
    }
    url.searchParams.sort()
    if (seen.has(url.href) || seen.size >= MAX_GEO_PAGES)
      throw new ApiError(
        'La paginación de ubicaciones excede el límite o contiene un ciclo.',
      )
    seen.add(url.href)
    const page: LocationPage = await request(
      url,
      parseLocationPage,
      { method: 'GET' },
      signal,
    )
    totalResults += page.results.length
    if (page.count > MAX_GEO_RESULTS || totalResults > MAX_GEO_RESULTS)
      throw new ApiError('Las ubicaciones exceden el límite permitido.')
    for (const item of page.results) locations.set(item.id, item)
    try {
      url = page.next === null ? null : httpUrl(page.next, url.href)
    } catch (cause) {
      throw new ApiError('Enlace de paginación de ubicaciones inválido.', 0, {
        cause,
      })
    }
  }
  return [...locations.values()]
}

export async function getCountries(
  signal?: AbortSignal,
): Promise<LocationOption[]> {
  return getLocations('geo/countries/', null, signal)
}

export async function getProvinces(
  countryId: number,
  signal?: AbortSignal,
): Promise<LocationOption[]> {
  return getLocations(
    'geo/provinces/',
    { key: 'country_id', id: countryId },
    signal,
  )
}

export async function getCities(
  provinceId: number,
  signal?: AbortSignal,
): Promise<LocationOption[]> {
  return getLocations(
    'geo/cities/',
    { key: 'province_id', id: provinceId },
    signal,
  )
}
