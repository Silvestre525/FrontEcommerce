import { DEMO_CATEGORIES, DEMO_PRODUCTS } from './demo'
import { priceToCents } from './money'
import { isRecord, parseCategory, parseProduct } from './validation'

export { formatPrice, priceToCents } from './money'

export interface Product {
  id: number
  name: string
  price: string
  img: string | null
  stock_available: boolean
  color_name: string
  size_name: string
  categories: string[]
}

export interface Category {
  id: number
  name: string
}
export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}
export interface CatalogFilters {
  search?: string
  category?: string
  ordering?: string
  page?: number
}

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
const PAGE_SIZE = 12
const MAX_CATEGORY_PAGES = 100
const MAX_CATEGORIES = 10000

interface ErrorMetadata {
  details?: unknown
  retryAfter?: string | null
  retryAfterMs?: number | null
  cause?: unknown
}

/** status=0 indicates a network/configuration failure; malformed responses keep their HTTP status. */
export class ApiError extends Error {
  readonly status: number
  readonly details: unknown
  readonly retryAfter: string | null
  readonly retryAfterMs: number | null
  override readonly cause: unknown

  constructor(message: string, status = 0, metadata: ErrorMetadata = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = metadata.details
    this.retryAfter = metadata.retryAfter ?? null
    this.retryAfterMs = metadata.retryAfterMs ?? null
    this.cause = metadata.cause
  }
}

function origin(): string {
  return globalThis.location?.origin ?? 'http://localhost'
}

function httpUrl(value: string, base: string): URL {
  const url = new URL(value, base)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new TypeError('La URL debe ser HTTP(S) y no contener credenciales.')
  }
  return url
}

function endpoint(path: string): URL {
  try {
    const base = httpUrl(
      import.meta.env.VITE_API_BASE_URL?.trim() || '/api',
      origin(),
    )
    if (base.search || base.hash)
      throw new TypeError('La base de API no admite query ni fragmentos.')
    base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
    return httpUrl(path, base.href)
  } catch (cause) {
    throw new ApiError('VITE_API_BASE_URL no es válida.', 0, { cause })
  }
}

/** Unsafe/absent images resolve to null, never to an executable URL. */
export function resolveImage(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const mediaBase = import.meta.env.VITE_MEDIA_BASE_URL?.trim()
    const base = mediaBase
      ? httpUrl(mediaBase, origin())
      : new URL(endpoint('').origin)
    // A media base is a directory prefix; root-relative backend paths still resolve at its origin.
    if (mediaBase) base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
    return httpUrl(value.trim(), base.href).href
  } catch {
    return null
  }
}

function checkAbort(signal?: AbortSignal): void {
  signal?.throwIfAborted()
}

function retryDelay(value: string | null): number | null {
  if (!value) return null
  if (/^\d+$/.test(value.trim())) {
    const delay = Number(value) * 1000
    return Number.isSafeInteger(delay) ? delay : null
  }
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null
}

async function request<T>(
  url: URL,
  decode: (value: unknown) => T,
  signal?: AbortSignal,
): Promise<T> {
  checkAbort(signal)
  let response: Response
  try {
    response = await fetch(url.href, {
      method: 'GET',
      signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
    })
  } catch (cause) {
    checkAbort(signal)
    if (
      typeof cause === 'object' &&
      cause !== null &&
      'name' in cause &&
      cause.name === 'AbortError'
    )
      throw cause
    throw new ApiError('No se pudo conectar con el catálogo.', 0, { cause })
  }
  const retryAfter = response.headers.get('Retry-After')
  const metadata: ErrorMetadata = {
    retryAfter,
    retryAfterMs: retryDelay(retryAfter),
  }
  let data: unknown
  try {
    data = await response.json()
  } catch (cause) {
    checkAbort(signal)
    if (
      typeof cause === 'object' &&
      cause !== null &&
      'name' in cause &&
      cause.name === 'AbortError'
    )
      throw cause
    throw new ApiError(
      response.ok
        ? 'La API devolvió JSON inválido.'
        : `Error HTTP ${response.status}.`,
      response.status,
      { ...metadata, cause },
    )
  }
  checkAbort(signal)
  if (!response.ok) {
    const message =
      isRecord(data) && typeof data.detail === 'string' && data.detail.trim()
        ? data.detail
        : `Error HTTP ${response.status}.`
    throw new ApiError(message, response.status, { ...metadata, details: data })
  }
  try {
    return decode(data)
  } catch (cause) {
    throw new ApiError('La API devolvió datos inválidos.', response.status, {
      ...metadata,
      cause,
    })
  }
}

function parsePage<T>(value: unknown, parse: (item: unknown) => T): Page<T> {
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
  ) {
    throw new TypeError('Página pública inválida.')
  }
  return {
    count: value.count as number,
    next: value.next as string | null,
    previous: value.previous as string | null,
    results: value.results.map(parse),
  }
}

function catalogUrl(filters: CatalogFilters): URL {
  const url = endpoint('product/public_catalog/')
  if (filters.search) url.searchParams.set('search', filters.search)
  if (filters.category) url.searchParams.set('categories', filters.category)
  if (filters.ordering) url.searchParams.set('ordering', filters.ordering)
  url.searchParams.set('page', String(filters.page ?? 1))
  url.searchParams.set('page_size', String(PAGE_SIZE))
  return url
}

function demoCatalog(filters: CatalogFilters): Page<Product> {
  const terms = (filters.search ?? '')
    .trim()
    .toLocaleLowerCase('es-AR')
    .split(/\s+/)
    .filter(Boolean)
  const category = DEMO_CATEGORIES.find(
    (item) => String(item.id) === filters.category,
  )
  const products = DEMO_PRODUCTS.filter((product) => {
    const searchable =
      `${product.name} ${product.color_name} ${product.size_name}`.toLocaleLowerCase(
        'es-AR',
      )
    return (
      terms.every((term) => searchable.includes(term)) &&
      (!filters.category ||
        (!!category && product.categories.includes(category.name)))
    )
  })
  const ordering = (filters.ordering ?? 'name')
    .split(',')
    .filter((field) => ['name', '-name', 'price', '-price'].includes(field))
  products.sort((a, b) => {
    for (const field of ordering.length ? ordering : ['name']) {
      const direction = field.startsWith('-') ? -1 : 1
      const comparison =
        field.replace(/^-/, '') === 'price'
          ? priceToCents(a.price) - priceToCents(b.price)
          : a.name.localeCompare(b.name, 'es-AR')
      if (comparison) return comparison * direction
    }
    return a.id - b.id
  })
  const page = filters.page ?? 1
  const offset = (page - 1) * PAGE_SIZE
  if (page > 1 && offset >= products.length)
    throw new ApiError('Página demo inexistente.', 404)
  return {
    count: products.length,
    next:
      offset + PAGE_SIZE < products.length
        ? catalogUrl({ ...filters, page: page + 1 }).href
        : null,
    previous: page > 1 ? catalogUrl({ ...filters, page: page - 1 }).href : null,
    results: products.slice(offset, offset + PAGE_SIZE).map(parseProduct),
  }
}

export async function getCatalog(
  filters: CatalogFilters = {},
  signal?: AbortSignal,
): Promise<Page<Product>> {
  checkAbort(signal)
  if (
    filters.page !== undefined &&
    (!Number.isSafeInteger(filters.page) || filters.page < 1)
  ) {
    throw new ApiError('La página debe ser un entero positivo.', 400)
  }
  if (DEMO_MODE) return demoCatalog(filters)
  return request(
    catalogUrl(filters),
    (data) => parsePage(data, parseProduct),
    signal,
  )
}

export async function getProduct(
  id: number,
  signal?: AbortSignal,
): Promise<Product> {
  checkAbort(signal)
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError('ID de producto inválido.', 400)
  if (DEMO_MODE) {
    const product = DEMO_PRODUCTS.find((item) => item.id === id)
    if (!product) throw new ApiError('Producto demo inexistente.', 404)
    return parseProduct(product)
  }
  return request(
    endpoint(`product/${id}/public_detail/`),
    (data) => {
      const product = parseProduct(data)
      if (product.id !== id)
        throw new TypeError(
          'El ID recibido no corresponde al producto solicitado.',
        )
      return product
    },
    signal,
  )
}

export async function getCategories(signal?: AbortSignal): Promise<Category[]> {
  checkAbort(signal)
  if (DEMO_MODE) return DEMO_CATEGORIES.map(parseCategory)
  const first = endpoint('category/public_list/')
  first.searchParams.set('page_size', '100')
  let url: URL | null = first
  const seen = new Set<string>()
  const categories = new Map<number, Category>()
  let totalResults = 0
  while (url) {
    checkAbort(signal)
    if (
      url.origin !== first.origin ||
      url.pathname !== first.pathname ||
      url.username ||
      url.password ||
      url.hash
    ) {
      throw new ApiError('Enlace de paginación de categorías no permitido.')
    }
    url.searchParams.sort()
    if (seen.has(url.href) || seen.size >= MAX_CATEGORY_PAGES) {
      throw new ApiError(
        'La paginación de categorías excede el límite o contiene un ciclo.',
      )
    }
    seen.add(url.href)
    const page: Page<Category> = await request(
      url,
      (data) => parsePage(data, parseCategory),
      signal,
    )
    totalResults += page.results.length
    if (page.count > MAX_CATEGORIES || totalResults > MAX_CATEGORIES) {
      throw new ApiError(
        'El catálogo de categorías excede el límite permitido.',
      )
    }
    for (const category of page.results) categories.set(category.id, category)
    try {
      url = page.next === null ? null : httpUrl(page.next, url.href)
    } catch (cause) {
      throw new ApiError('Enlace de paginación de categorías inválido.', 0, {
        cause,
      })
    }
  }
  return [...categories.values()]
}
