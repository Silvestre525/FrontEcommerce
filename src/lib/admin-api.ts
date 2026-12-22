import { ApiError, resolveImage, type Page } from './catalog'
import { priceToCents } from './money'
import { isRecord } from './validation'
import { privateRequest } from './private-api'

export interface VariantOption {
  id: number
  title: string
}
export interface RelationOption {
  id: number
  name: string
  is_active?: boolean
}
export interface ManagementProduct {
  id: number
  name: string
  stock: number
  price: string
  is_active: boolean
  img: string | null
  color_name: string
  size_name: string
  total_categories: number
  is_low_stock: boolean
  is_available: boolean
  creation_date: string
}
export interface ProductDetail {
  id: number
  name: string
  stock: number
  price: string
  is_active: boolean
  img: string | null
  color: VariantOption
  size: VariantOption
  categories: string[]
  suppliers: string[]
  category_ids?: number[]
  supplier_ids?: number[]
  is_available: boolean
  is_low_stock: boolean
}
export interface ProductFilters {
  search?: string
  categories?: string
  color?: string
  size?: string
  is_active?: 'true' | 'false'
  ordering?: string
  page?: number
  page_size?: number
  stock?: 'all' | 'low' | 'empty'
}
export interface ProductFields {
  name: string
  price: string
  is_active: boolean
  img?: File | null
}
export interface ProductRelationsFields {
  categories?: number[]
  suppliers?: number[]
}
export interface CreateProductFields
  extends ProductFields, ProductRelationsFields {
  stock: number
  color: number
  size: number
}
export interface ProductActionResult {
  product: ProductDetail
  message: string
}
export interface StockAdjustmentResult extends ProductActionResult {
  previous_stock: number
  current_stock: number
}

const MAX_INT = 2147483647
const MAX_OPTION_PAGES = 50
const MAX_OPTIONS = 5000
const mutations = new Set<string>()
export const PRODUCT_ORDERINGS = [
  'name',
  '-name',
  'stock',
  '-stock',
  'price',
  '-price',
  'creation_date',
  '-creation_date',
  'update_date',
  '-update_date',
] as const

function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new TypeError('Objeto de gestión inválido.')
  return value
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Texto inválido.')
  return value
}
function integer(value: unknown, minimum = 0): number {
  if (
    !Number.isSafeInteger(value) ||
    (value as number) < minimum ||
    (value as number) > MAX_INT
  )
    throw new TypeError('Cantidad entera inválida.')
  return value as number
}
function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new TypeError('Estado inválido.')
  return value
}
function names(value: unknown): string[] {
  if (!Array.isArray(value)) throw new TypeError('Relaciones inválidas.')
  return value.map(text)
}
function relationIds(value: unknown): number[] {
  if (!Array.isArray(value)) throw new TypeError('Relaciones inválidas.')
  const seen = new Set<number>()
  return Array.from(value, (value) => {
    const id = integer(value, 1)
    if (seen.has(id)) throw new TypeError('Relaciones duplicadas.')
    seen.add(id)
    return id
  })
}
function relationFields(
  fields: ProductRelationsFields,
): ProductRelationsFields {
  const result: ProductRelationsFields = {}
  for (const key of ['categories', 'suppliers'] as const) {
    if (Object.hasOwn(fields, key) && fields[key] !== undefined)
      result[key] = relationIds(fields[key])
  }
  return result
}
function price(value: unknown): string {
  const result = text(value)
  if (priceToCents(result) > 9999999999)
    throw new TypeError('Precio fuera de rango.')
  return result
}
function image(value: unknown): string | null {
  if (value === null) return null
  return resolveImage(text(value))
}
function parseOption(value: unknown): VariantOption {
  const data = record(value)
  const title = text(data.title)
  if (!title.trim()) throw new TypeError('Opción sin título.')
  return { id: integer(data.id, 1), title }
}
function common(value: unknown) {
  const data = record(value)
  return {
    id: integer(data.id, 1),
    name: text(data.name),
    stock: integer(data.stock),
    price: price(data.price),
    is_active: boolean(data.is_active),
    img: image(data.img),
    is_available: boolean(data.is_available),
    is_low_stock: boolean(data.is_low_stock),
  }
}
function parseProduct(value: unknown): ManagementProduct {
  const data = record(value)
  return {
    ...common(data),
    color_name: text(data.color_name),
    size_name: text(data.size_name),
    total_categories: integer(data.total_categories),
    creation_date: text(data.creation_date),
  }
}
function parseDetail(value: unknown): ProductDetail {
  const data = record(value)
  return {
    ...common(data),
    color: parseOption(data.color),
    size: parseOption(data.size),
    categories: names(data.categories),
    suppliers: names(data.suppliers),
    // A missing ID array from an older API must never become a clear operation.
    ...(data.category_ids === undefined
      ? {}
      : { category_ids: relationIds(data.category_ids) }),
    ...(data.supplier_ids === undefined
      ? {}
      : { supplier_ids: relationIds(data.supplier_ids) }),
  }
}
function parsePage<T>(value: unknown, decode: (item: unknown) => T): Page<T> {
  const data = record(value)
  const count = integer(data.count)
  if (
    !Array.isArray(data.results) ||
    data.results.length > count ||
    !(
      data.next === null ||
      (typeof data.next === 'string' && data.next.trim())
    ) ||
    !(
      data.previous === null ||
      (typeof data.previous === 'string' && data.previous.trim())
    )
  )
    throw new TypeError('Página de gestión inválida.')
  return {
    count,
    next: data.next as string | null,
    previous: data.previous as string | null,
    results: data.results.map(decode),
  }
}
function parseAction(value: unknown): ProductActionResult {
  const data = record(value)
  return { product: parseDetail(data.product), message: text(data.message) }
}
function productPath(id: number) {
  return `product/${integer(id, 1)}/`
}

export function listManagementProducts(
  token: string,
  filters: ProductFilters = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams()
  for (const field of [
    'search',
    'categories',
    'color',
    'size',
    'is_active',
  ] as const) {
    const value = filters[field]
    if (value) params.set(field, value)
  }
  if (
    filters.ordering &&
    PRODUCT_ORDERINGS.includes(
      filters.ordering as (typeof PRODUCT_ORDERINGS)[number],
    )
  )
    params.set('ordering', filters.ordering)
  params.set('page', String(integer(filters.page ?? 1, 1)))
  params.set(
    'page_size',
    String(Math.min(integer(filters.page_size ?? 12, 1), 100)),
  )
  const action =
    filters.stock === 'low'
      ? 'low_stock/'
      : filters.stock === 'empty'
        ? 'out_of_stock/'
        : ''
  if (filters.stock === 'low') params.set('threshold', '10')
  return privateRequest(
    `product/${action}?${params}`,
    token,
    { signal },
    (value) => parsePage(value, parseProduct),
  )
}
export function getManagementProduct(
  token: string,
  id: number,
  signal?: AbortSignal,
) {
  return privateRequest(productPath(id), token, { signal }, parseDetail)
}

export class VariantCatalogUnavailableError extends Error {
  constructor() {
    super('Faltan los catálogos de talles y colores en la API')
    this.name = 'VariantCatalogUnavailableError'
  }
}

async function loadOptions<T extends { id: number }>(
  token: string,
  path: string,
  decode: (item: unknown) => T,
  signal?: AbortSignal,
): Promise<T[]> {
  const result: T[] = []
  const seen = new Set<number>()
  let expectedCount: number | undefined
  for (let page = 1; page <= MAX_OPTION_PAGES; page++) {
    signal?.throwIfAborted()
    // Never follow a server-provided pagination URL with an Authorization header.
    const data = await privateRequest(
      `${path}?page=${page}&page_size=100`,
      token,
      { signal },
      (value) => parsePage(value, decode),
    )
    if (
      data.count > MAX_OPTIONS ||
      result.length + data.results.length > data.count ||
      (expectedCount !== undefined && expectedCount !== data.count)
    )
      throw new Error(
        'El catálogo cambió o supera el límite seguro. Volvé a cargarlo.',
      )
    expectedCount = data.count
    for (const option of data.results) {
      if (seen.has(option.id))
        throw new Error('La paginación del catálogo repite opciones.')
      seen.add(option.id)
      result.push(option)
    }
    if (!data.next) {
      if (result.length !== data.count)
        throw new Error('El catálogo llegó incompleto. Volvé a cargarlo.')
      return result
    }
    if (!data.results.length)
      throw new Error('La paginación del catálogo no avanza.')
  }
  throw new Error('El catálogo supera el límite de páginas seguro.')
}

/** Read-only variant catalogs: preserve real IDs and titles without inferring options. */
export async function getProductVariantOptions(
  token: string,
  signal?: AbortSignal,
) {
  try {
    const [colors, sizes] = await Promise.all([
      loadOptions(token, 'color/', parseOption, signal),
      loadOptions(token, 'size/', parseOption, signal),
    ])
    return { colors, sizes }
  } catch (error) {
    if (
      error instanceof ApiError &&
      [200, 404, 405, 501].includes(error.status)
    )
      throw new VariantCatalogUnavailableError()
    throw error
  }
}
function parseRelationOption(
  value: unknown,
  nameKey: 'name' | 'company_name',
): RelationOption {
  const data = record(value)
  return {
    id: integer(data.id, 1),
    name: text(data[nameKey]),
    ...(data.is_active === undefined
      ? {}
      : { is_active: boolean(data.is_active) }),
  }
}
export function getManagementCategories(
  token: string,
  signal?: AbortSignal,
): Promise<RelationOption[]> {
  return loadOptions(
    token,
    'category/',
    (value) => parseRelationOption(value, 'name'),
    signal,
  )
}
export function getManagementSuppliers(
  token: string,
  signal?: AbortSignal,
): Promise<RelationOption[]> {
  return loadOptions(
    token,
    'suppliers/',
    (value) => parseRelationOption(value, 'company_name'),
    signal,
  )
}

export function validateProductImage(file: File): void {
  if (file.size > 5 * 1024 * 1024)
    throw new Error('La imagen no puede superar 5 MiB.')
  if (
    !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)
  )
    throw new Error('Elegí una imagen JPEG, PNG, GIF o WebP.')
  if (!file.size) throw new Error('La imagen está vacía.')
}
function productForm(fields: ProductFields): FormData {
  if (fields.name.trim().length < 2 || fields.name.trim().length > 100)
    throw new Error('El nombre debe tener entre 2 y 100 caracteres.')
  const cents = priceToCents(fields.price)
  if (cents > 9999999999 || (fields.is_active && cents === 0))
    throw new Error(
      'Usá un precio válido, mayor a cero si el producto está activo.',
    )
  boolean(fields.is_active)
  const form = new FormData()
  form.set('name', fields.name.trim())
  form.set('price', fields.price)
  form.set('is_active', String(fields.is_active))
  if (fields.img instanceof File) {
    validateProductImage(fields.img)
    form.set('img', fields.img)
  } else if (fields.img === null) {
    // DRF maps an empty multipart ImageField to null when allow_null=True.
    form.set('img', '')
  }
  return form
}
async function exclusive<T>(
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  if (mutations.has(key))
    throw new Error('Ya hay una operación en curso para este producto.')
  mutations.add(key)
  try {
    return await operation()
  } finally {
    mutations.delete(key)
  }
}
export function createManagementProduct(
  token: string,
  fields: CreateProductFields,
  signal?: AbortSignal,
) {
  return exclusive('create', () => {
    const body = productForm(fields)
    body.set('stock', String(integer(fields.stock)))
    body.set('color', String(integer(fields.color, 1)))
    body.set('size', String(integer(fields.size, 1)))
    const relations = relationFields(fields)
    for (const key of ['categories', 'suppliers'] as const)
      for (const id of relations[key] ?? []) body.append(key, String(id))
    return privateRequest(
      'product/',
      token,
      { method: 'POST', body, signal },
      parseDetail,
    )
  })
}
export function updateManagementProduct(
  token: string,
  id: number,
  fields: ProductFields,
  signal?: AbortSignal,
) {
  const path = productPath(id)
  // Explicit allowlist: stock and relations are omitted even if a caller supplies extra keys.
  return exclusive(path, () =>
    privateRequest(
      path,
      token,
      { method: 'PATCH', body: productForm(fields), signal },
      parseDetail,
    ),
  )
}
/** Use separately from image edits: JSON preserves explicit empty relation arrays. */
export function updateProductRelations(
  token: string,
  id: number,
  fields: ProductRelationsFields,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  const path = productPath(id)
  return exclusive(path, () =>
    privateRequest(
      path,
      token,
      { method: 'PATCH', body: relationFields(fields), signal },
      parseDetail,
    ),
  )
}
export function adjustManagementStock(
  token: string,
  id: number,
  action: 'add' | 'reduce',
  quantity: number,
  signal?: AbortSignal,
  key?: string,
) {
  const path = productPath(id)
  return exclusive(path, () => {
    if (action !== 'add' && action !== 'reduce')
      throw new TypeError('Acción de stock inválida.')
    const body = { action, quantity: integer(quantity, 1) }
    return privateRequest(
      `${path}update_stock/`,
      token,
      {
        method: 'PATCH',
        body,
        signal,
        ...(key && { headers: { 'Idempotency-Key': key } }),
      },
      (value): StockAdjustmentResult => {
        const data = record(value)
        return {
          ...parseAction(data),
          previous_stock: integer(data.previous_stock),
          current_stock: integer(data.current_stock),
        }
      },
    )
  })
}
export function toggleManagementProduct(
  token: string,
  id: number,
  signal?: AbortSignal,
  key?: string,
) {
  const path = productPath(id)
  return exclusive(path, () =>
    privateRequest(
      `${path}toggle_status/`,
      token,
      {
        method: 'PATCH',
        body: {},
        signal,
        ...(key && { headers: { 'Idempotency-Key': key } }),
      },
      parseAction,
    ),
  )
}
export function deleteManagementProduct(
  token: string,
  id: number,
  signal?: AbortSignal,
) {
  const path = productPath(id)
  return exclusive(path, () =>
    privateRequest<void>(path, token, { method: 'DELETE', signal }),
  )
}
