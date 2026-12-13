import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CreateProductFields,
  ProductFields,
  ProductRelationsFields,
} from './admin-api'

const token = 'ab'.repeat(20)
const fetchMock = vi.fn<typeof fetch>()
const detail = {
  id: 7,
  name: 'Camisa Andar',
  price: '12500.50',
  stock: 8,
  is_active: true,
  img: '/media/camisa.webp',
  color: { id: 42, title: 'Azul' },
  size: { id: 63, title: 'M' },
  categories: ['Camisas'],
  suppliers: ['Proveedor original'],
  category_ids: [5],
  supplier_ids: [9],
  is_available: true,
  is_low_stock: true,
}
const product = {
  id: 7,
  name: detail.name,
  price: detail.price,
  stock: 8,
  is_active: true,
  img: detail.img,
  color_name: 'Azul',
  size_name: 'M',
  total_categories: 1,
  is_available: true,
  is_low_stock: true,
  creation_date: '2026-12-01T12:00:00Z',
}
const fields: ProductFields = {
  name: 'Camisa Andar',
  price: '12500.50',
  is_active: true,
}
const create: CreateProductFields = { ...fields, stock: 8, color: 42, size: 63 }
const page = (
  results: unknown[],
  next: string | null = null,
  count = results.length,
) => ({ count, next, previous: null, results })
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const load = () => import('./admin-api')
const invalidRelations: unknown[] = [
  null,
  '',
  '5',
  5,
  {},
  [0],
  [-1],
  [1.5],
  ['5'],
  [true],
  [null],
  [undefined],
  [NaN],
  [Infinity],
  [2147483648],
  [Number.MAX_SAFE_INTEGER + 1],
  [5, 5],
  [5, []],
]

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubGlobal('location', { origin: 'https://shop.example' })
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('management product API', () => {
  it('lists private products with the exact filters and a generation-independent transport', async () => {
    fetchMock.mockResolvedValue(
      json({ ...page([product]), statistics: { ignored: true } }),
    )
    const { listManagementProducts } = await load()
    const result = await listManagementProducts(token, {
      search: 'camisa azul',
      categories: '5',
      color: '42',
      size: '63',
      is_active: 'false',
      ordering: '-price',
      page: 2,
      page_size: 24,
    })
    const [url, init] = fetchMock.mock.calls[0]!
    const parsed = new URL(String(url))
    expect(parsed.pathname).toBe('/api/product/')
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      search: 'camisa azul',
      categories: '5',
      color: '42',
      size: '63',
      is_active: 'false',
      ordering: '-price',
      page: '2',
      page_size: '24',
    })
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      `Token ${token}`,
    )
    expect(init).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    expect(result.results[0]).toMatchObject({
      ...product,
      img: 'https://shop.example/media/camisa.webp',
    })
    expect(result).not.toHaveProperty('statistics')
  })
  it.each([
    ['low', 'low_stock/', '10'],
    ['empty', 'out_of_stock/', null],
  ] as const)(
    'uses the paginated %s stock action',
    async (stock, path, threshold) => {
      fetchMock.mockResolvedValue(json(page([product])))
      const { listManagementProducts } = await load()
      await listManagementProducts(token, {
        stock,
        search: 'Azul',
        is_active: 'true',
      })
      const url = new URL(String(fetchMock.mock.calls[0]![0]))
      expect(url.pathname).toBe(`/api/product/${path}`)
      expect(url.searchParams.get('threshold')).toBe(threshold)
      expect(url.searchParams.get('search')).toBe('Azul')
      expect(url.searchParams.get('is_active')).toBe('true')
    },
  )
  it('reads details and sanitizes unsafe image URLs', async () => {
    fetchMock.mockResolvedValue(json({ ...detail, img: 'javascript:alert(1)' }))
    const { getManagementProduct } = await load()
    expect(await getManagementProduct(token, 7)).toMatchObject({
      ...detail,
      img: null,
    })
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://shop.example/api/product/7/',
    )
  })
  it.each([
    { ...product, stock: 1.5 },
    { ...product, price: 'NaN' },
    { ...product, is_active: 'true' },
    { ...product, id: -1 },
  ])('rejects malformed list records %#', async (invalid) => {
    fetchMock.mockResolvedValue(json(page([invalid])))
    const { listManagementProducts } = await load()
    await expect(listManagementProducts(token)).rejects.toMatchObject({
      status: 200,
    })
  })
  it('creates multipart data with real variant IDs and optional relations', async () => {
    fetchMock.mockResolvedValue(json(detail, 201))
    const { createManagementProduct } = await load()
    const file = new File(['image'], 'camisa.webp', { type: 'image/webp' })
    await createManagementProduct(token, {
      ...create,
      name: ' Camisa Andar ',
      categories: [5, 8],
      suppliers: [9],
      img: file,
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://shop.example/api/product/')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
    const form = init?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('name')).toBe('Camisa Andar')
    expect(form.get('price')).toBe('12500.50')
    expect(form.get('stock')).toBe('8')
    expect(form.get('is_active')).toBe('true')
    expect(form.get('color')).toBe('42')
    expect(form.get('size')).toBe('63')
    expect(form.getAll('categories')).toEqual(['5', '8'])
    expect(form.getAll('suppliers')).toEqual(['9'])
    expect(form.get('img')).toBeInstanceOf(File)
  })
  it('omits optional relations on creation and never uses backend default IDs', async () => {
    fetchMock.mockResolvedValue(json(detail, 201))
    const { createManagementProduct } = await load()
    await createManagementProduct(token, create)
    const form = fetchMock.mock.calls[0]![1]?.body as FormData
    expect(form.has('categories')).toBe(false)
    expect(form.has('suppliers')).toBe(false)
    await expect(
      createManagementProduct(token, {
        ...create,
        color: undefined,
      } as unknown as CreateProductFields),
    ).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('keeps multipart product edits separate from relations and never sends stock', async () => {
    fetchMock.mockResolvedValue(json(detail))
    const { updateManagementProduct } = await load()
    await updateManagementProduct(token, 7, {
      ...fields,
      stock: 900,
      color: 1,
      size: 1,
      categories: [],
      suppliers: [],
    } as ProductFields)
    const init = fetchMock.mock.calls[0]![1]!
    expect(init.method).toBe('PATCH')
    expect(new Headers(init.headers).has('Content-Type')).toBe(false)
    expect(Object.fromEntries((init.body as FormData).entries())).toEqual({
      name: fields.name,
      price: fields.price,
      is_active: 'true',
    })
  })
  it('removes an image with an empty nullable multipart field', async () => {
    fetchMock.mockResolvedValue(json({ ...detail, img: null }))
    const { updateManagementProduct } = await load()
    await updateManagementProduct(token, 7, { ...fields, img: null })
    expect((fetchMock.mock.calls[0]![1]?.body as FormData).get('img')).toBe('')
  })
  it.each([-1, 1.1, NaN, Infinity, 2147483648, true])(
    'rejects invalid initial stock %s without sending a request',
    async (stock) => {
      const { createManagementProduct } = await load()
      await expect(
        createManagementProduct(token, { ...create, stock: stock as number }),
      ).rejects.toThrow()
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
  it.each([0, -1, 1.5, NaN, 2147483648, true])(
    'rejects invalid stock adjustment %s',
    async (quantity) => {
      const { adjustManagementStock } = await load()
      await expect(
        adjustManagementStock(token, 7, 'add', quantity as number),
      ).rejects.toThrow()
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
  it('adjusts stock through the dedicated PATCH action', async () => {
    fetchMock.mockResolvedValue(
      json({
        product: { ...detail, stock: 11 },
        previous_stock: 8,
        current_stock: 11,
        message: 'Stock actualizado',
      }),
    )
    const { adjustManagementStock } = await load()
    expect(await adjustManagementStock(token, 7, 'add', 3)).toMatchObject({
      previous_stock: 8,
      current_stock: 11,
      product: { stock: 11 },
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://shop.example/api/product/7/update_stock/')
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(String(init?.body))).toEqual({
      action: 'add',
      quantity: 3,
    })
  })
  it('toggles with an empty JSON body and handles protected deletion without retry', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({
          product: { ...detail, is_active: false },
          message: 'Desactivado',
        }),
      )
      .mockResolvedValueOnce(json({ detail: 'Referencias protegidas' }, 409))
    const { toggleManagementProduct, deleteManagementProduct } = await load()
    expect(await toggleManagementProduct(token, 7)).toMatchObject({
      product: { is_active: false },
      message: 'Desactivado',
    })
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://shop.example/api/product/7/toggle_status/',
    )
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      method: 'PATCH',
      body: '{}',
    })
    await expect(deleteManagementProduct(token, 7)).rejects.toMatchObject({
      status: 409,
    })
    expect(fetchMock.mock.calls[1]![1]?.method).toBe('DELETE')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('accepts an empty 204 deletion response', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    const { deleteManagementProduct } = await load()
    await expect(deleteManagementProduct(token, 7)).resolves.toBeUndefined()
  })
  it('locks simultaneous mutations globally per product and releases after failure', async () => {
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const { adjustManagementStock, toggleManagementProduct } = await load()
    const pending = adjustManagementStock(token, 7, 'add', 1)
    await expect(toggleManagementProduct(token, 7)).rejects.toThrow(
      'operación en curso',
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
    finish(json({ detail: 'Falló' }, 500))
    await expect(pending).rejects.toMatchObject({ status: 500 })
    fetchMock.mockResolvedValueOnce(
      json({ product: detail, message: 'Actualizado' }),
    )
    await toggleManagementProduct(token, 7)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('locks double creation across callers', async () => {
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const { createManagementProduct } = await load()
    const pending = createManagementProduct(token, create)
    await expect(createManagementProduct(token, create)).rejects.toThrow(
      'operación en curso',
    )
    finish(json(detail, 201))
    await pending
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('validates MIME type, empty files and the 5 MiB limit before fetch', async () => {
    const { validateProductImage, createManagementProduct } = await load()
    expect(() =>
      validateProductImage(
        new File(['<svg/>'], 'fake.png', { type: 'image/svg+xml' }),
      ),
    ).toThrow('JPEG')
    expect(() =>
      validateProductImage(new File([], 'empty.png', { type: 'image/png' })),
    ).toThrow('vacía')
    const large = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.jpg', {
      type: 'image/jpeg',
    })
    await expect(
      createManagementProduct(token, { ...create, img: large }),
    ).rejects.toThrow('5 MiB')
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each([
    { price: '0' },
    { price: '1.001' },
    { price: '-1' },
    { price: '100000000.00' },
    { name: 'a' },
  ])('validates product fields before mutation %#', async (invalid) => {
    const { createManagementProduct } = await load()
    await expect(
      createManagementProduct(token, { ...create, ...invalid }),
    ).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('propagates abort without sending an already aborted request', async () => {
    const { listManagementProducts } = await load()
    const controller = new AbortController()
    controller.abort()
    await expect(
      listManagementProducts(token, {}, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('clears only the matching generation on authenticated 401', async () => {
    const { useSession } = await import('../features/auth/session')
    const { listManagementProducts } = await load()
    useSession.getState().start(token)
    fetchMock.mockResolvedValueOnce(json({ detail: 'Expired' }, 401))
    await expect(listManagementProducts(token)).rejects.toMatchObject({
      status: 401,
    })
    expect(useSession.getState().token).toBeNull()
    useSession.getState().start(token)
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const pending = listManagementProducts(token)
    useSession.getState().start(token)
    finish(json({ detail: 'Old session' }, 401))
    await expect(pending).rejects.toMatchObject({ status: 401 })
    expect(useSession.getState().token).toBe(token)
    useSession.getState().end()
  })
})

describe('private product relation IDs', () => {
  it('keeps absent legacy IDs undefined without inferring IDs from labels', async () => {
    const legacy: Record<string, unknown> = { ...detail }
    delete legacy.category_ids
    delete legacy.supplier_ids
    fetchMock.mockResolvedValue(json(legacy))
    const { getManagementProduct } = await load()
    const result = await getManagementProduct(token, 7)
    expect(result.categories).toEqual(['Camisas'])
    expect(result.suppliers).toEqual(['Proveedor original'])
    expect(result.category_ids).toBeUndefined()
    expect(result.supplier_ids).toBeUndefined()
    expect(result).not.toHaveProperty('category_ids')
    expect(result).not.toHaveProperty('supplier_ids')
  })
  it('distinguishes explicit empty IDs from absent IDs independently', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ ...detail, category_ids: [], supplier_ids: undefined }),
    )
    const { getManagementProduct } = await load()
    const result = await getManagementProduct(token, 7)
    expect(result.category_ids).toEqual([])
    expect(result.supplier_ids).toBeUndefined()
    fetchMock.mockResolvedValueOnce(
      json({ ...detail, category_ids: undefined, supplier_ids: [] }),
    )
    const other = await getManagementProduct(token, 7)
    expect(other.category_ids).toBeUndefined()
    expect(other.supplier_ids).toEqual([])
  })
  it('preserves exact IDs and order even when display labels are identical', async () => {
    fetchMock.mockResolvedValue(
      json({
        ...detail,
        categories: ['Igual', 'Igual'],
        suppliers: ['Igual', 'Igual'],
        category_ids: [81, 5],
        supplier_ids: [2147483647, 9],
      }),
    )
    const { getManagementProduct } = await load()
    expect(await getManagementProduct(token, 7)).toMatchObject({
      categories: ['Igual', 'Igual'],
      suppliers: ['Igual', 'Igual'],
      category_ids: [81, 5],
      supplier_ids: [2147483647, 9],
    })
  })
  describe.each(['category_ids', 'supplier_ids'] as const)('%s', (key) => {
    it.each(invalidRelations.map((ids) => [ids]))(
      'rejects malformed detail IDs %#',
      async (ids) => {
        fetchMock.mockResolvedValue(json({ ...detail, [key]: ids }))
        const { getManagementProduct } = await load()
        await expect(getManagementProduct(token, 7)).rejects.toMatchObject({
          status: 200,
        })
      },
    )
  })
})

describe('dedicated JSON relation updates', () => {
  it('PATCHes exact allowed IDs once, ignoring stock, read-only IDs and all other fields', async () => {
    fetchMock.mockResolvedValue(
      json({ ...detail, category_ids: [81, 5], supplier_ids: [9, 2147483647] }),
    )
    const { updateProductRelations } = await load()
    const input = {
      categories: [81, 5],
      suppliers: [9, 2147483647],
      category_ids: [100],
      supplier_ids: [200],
      stock: 999,
      name: 'No cambiar',
      price: '1.00',
      is_active: false,
      color: 1,
      size: 1,
      img: new File(['image'], 'foto.webp', { type: 'image/webp' }),
    }
    expect(await updateProductRelations(token, 7, input)).toMatchObject({
      category_ids: [81, 5],
      supplier_ids: [9, 2147483647],
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://shop.example/api/product/7/')
    expect(init?.method).toBe('PATCH')
    expect(new Headers(init?.headers).get('Content-Type')).toBe(
      'application/json',
    )
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      `Token ${token}`,
    )
    expect(JSON.parse(String(init?.body))).toEqual({
      categories: [81, 5],
      suppliers: [9, 2147483647],
    })
    expect(input.categories).toEqual([81, 5])
  })
  it.each([
    [{}, {}],
    [{ categories: undefined, suppliers: undefined }, {}],
    [{ categories: [5] }, { categories: [5] }],
    [{ suppliers: [9] }, { suppliers: [9] }],
    [{ categories: [], suppliers: undefined }, { categories: [] }],
    [{ suppliers: [] }, { suppliers: [] }],
    [
      { categories: [], suppliers: [] },
      { categories: [], suppliers: [] },
    ],
    [
      { categories: [5], suppliers: [] },
      { categories: [5], suppliers: [] },
    ],
  ] satisfies [ProductRelationsFields, ProductRelationsFields][])(
    'preserves omitted relations and sends explicit empty arrays as JSON %#',
    async (input, expected) => {
      fetchMock.mockResolvedValue(json(detail))
      const { updateProductRelations } = await load()
      await updateProductRelations(token, 7, input)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual(
        expected,
      )
    },
  )
  it('ignores inherited relations rather than clearing or replacing them', async () => {
    fetchMock.mockResolvedValue(json(detail))
    const { updateProductRelations } = await load()
    const input = Object.create({
      categories: [],
      suppliers: [9],
    }) as ProductRelationsFields
    input.categories = [5]
    await updateProductRelations(token, 7, input)
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({
      categories: [5],
    })
  })
  describe.each(['categories', 'suppliers'] as const)('%s', (key) => {
    it.each([...invalidRelations, Array(1)].map((ids) => [ids]))(
      'rejects malformed input IDs before fetch %#',
      async (ids) => {
        const { updateProductRelations, createManagementProduct } = await load()
        await expect(
          updateProductRelations(token, 7, {
            [key]: ids,
          } as ProductRelationsFields),
        ).rejects.toThrow(TypeError)
        await expect(
          createManagementProduct(token, {
            ...create,
            [key]: ids,
          } as CreateProductFields),
        ).rejects.toThrow(TypeError)
        expect(fetchMock).not.toHaveBeenCalled()
      },
    )
  })
  it('shares its lock with all product mutations and releases it after failure', async () => {
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const api = await load()
    const pending = api.updateProductRelations(token, 7, { categories: [] })
    const operations = [
      () => api.updateProductRelations(token, 7, { suppliers: [] }),
      () => api.updateManagementProduct(token, 7, fields),
      () => api.adjustManagementStock(token, 7, 'add', 1),
      () => api.toggleManagementProduct(token, 7),
      () => api.deleteManagementProduct(token, 7),
    ]
    for (const operation of operations)
      await expect(operation()).rejects.toThrow('operación en curso')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    finish(json({ detail: 'Falló' }, 500))
    await expect(pending).rejects.toMatchObject({ status: 500 })
    fetchMock.mockResolvedValueOnce(json(detail))
    await api.updateManagementProduct(token, 7, fields)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('cannot run while an image/product edit holds the same lock', async () => {
    let finish!: (value: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const { updateManagementProduct, updateProductRelations } = await load()
    const pending = updateManagementProduct(token, 7, { ...fields, img: null })
    await expect(
      updateProductRelations(token, 7, { categories: [] }),
    ).rejects.toThrow('operación en curso')
    finish(json(detail))
    await pending
    fetchMock.mockResolvedValueOnce(json(detail))
    await updateProductRelations(token, 7, { categories: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('propagates abort and releases its lock without sending an aborted request', async () => {
    const { updateProductRelations } = await load()
    const controller = new AbortController()
    controller.abort()
    await expect(
      updateProductRelations(token, 7, { categories: [] }, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(json(detail))
    await updateProductRelations(token, 7, { suppliers: [] })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it.each([400, 401, 403, 409, 429, 500])(
    'propagates HTTP %s without retries and releases the lock',
    async (status) => {
      fetchMock.mockResolvedValueOnce(json({ detail: 'Rechazado' }, status))
      const { updateProductRelations } = await load()
      await expect(
        updateProductRelations(token, 7, { categories: [] }),
      ).rejects.toMatchObject({ status })
      fetchMock.mockResolvedValueOnce(json(detail))
      await updateProductRelations(token, 7, { suppliers: [] })
      expect(fetchMock).toHaveBeenCalledTimes(2)
    },
  )
  it('uses the authenticated transport to expire only the matching session on 401', async () => {
    const { useSession } = await import('../features/auth/session')
    const { updateProductRelations } = await load()
    useSession.getState().start(token)
    fetchMock.mockResolvedValueOnce(json({ detail: 'Expired' }, 401))
    await expect(
      updateProductRelations(token, 7, { categories: [] }),
    ).rejects.toMatchObject({ status: 401 })
    expect(useSession.getState().token).toBeNull()
  })
})

describe('real catalogs and bounded pagination', () => {
  it('loads all suppliers locally, keeps duplicate labels and strips contact fields', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json(
          page(
            [
              {
                id: 91,
                company_name: 'Mismo proveedor',
                is_active: false,
                contact_person: 'Privado',
                contact_email: 'private@example.com',
                adress: 'Privado',
                city: 3,
              },
            ],
            'https://evil.example/steal?page=2',
            2,
          ),
        ),
      )
      .mockResolvedValueOnce(
        json(
          page(
            [{ id: 9, company_name: 'Mismo proveedor', is_active: true }],
            null,
            2,
          ),
        ),
      )
    const { getManagementSuppliers } = await load()
    expect(await getManagementSuppliers(token)).toEqual([
      { id: 91, name: 'Mismo proveedor', is_active: false },
      { id: 9, name: 'Mismo proveedor', is_active: true },
    ])
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'https://shop.example/api/suppliers/?page=1&page_size=100',
      'https://shop.example/api/suppliers/?page=2&page_size=100',
    ])
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.method).toBe('GET')
      expect(new Headers(init?.headers).get('Authorization')).toBe(
        `Token ${token}`,
      )
    }
  })
  it('returns only category identity and optional activity without merging duplicate names', async () => {
    fetchMock.mockResolvedValueOnce(
      json(
        page([
          { id: 81, name: 'Igual', is_active: false, description: 'Extra' },
          { id: 5, name: 'Igual', is_active: true },
          { id: 3, name: 'Igual' },
        ]),
      ),
    )
    const { getManagementCategories } = await load()
    expect(await getManagementCategories(token)).toEqual([
      { id: 81, name: 'Igual', is_active: false },
      { id: 5, name: 'Igual', is_active: true },
      { id: 3, name: 'Igual' },
    ])
  })
  it('does not invent supplier activity or fall back to an unrelated name field', async () => {
    const { getManagementSuppliers } = await load()
    fetchMock.mockResolvedValueOnce(
      json(page([{ id: 9, company_name: 'Original', name: 'No usar' }])),
    )
    expect(await getManagementSuppliers(token)).toEqual([
      { id: 9, name: 'Original' },
    ])
    fetchMock.mockResolvedValueOnce(json(page([{ id: 9, name: 'No inferir' }])))
    await expect(getManagementSuppliers(token)).rejects.toMatchObject({
      status: 200,
    })
  })
  it.each(['getManagementCategories', 'getManagementSuppliers'] as const)(
    'validates optional activity and forwards cancellation in %s',
    async (name) => {
      const api = await load()
      fetchMock.mockResolvedValueOnce(
        json(
          page([
            {
              id: 5,
              name: 'Camisas',
              company_name: 'Proveedor',
              is_active: 'false',
            },
          ]),
        ),
      )
      await expect(api[name](token)).rejects.toMatchObject({ status: 200 })
      const controller = new AbortController()
      controller.abort()
      await expect(api[name](token, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      })
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )
  it('rejects incomplete or repeated supplier pages instead of returning partial options', async () => {
    const { getManagementSuppliers } = await load()
    fetchMock.mockResolvedValueOnce(
      json(page([{ id: 9, company_name: 'Proveedor' }], null, 2)),
    )
    await expect(getManagementSuppliers(token)).rejects.toThrow('incompleto')
    fetchMock
      .mockResolvedValueOnce(
        json(page([{ id: 9, company_name: 'Proveedor' }], '?page=2', 2)),
      )
      .mockResolvedValueOnce(
        json(page([{ id: 9, company_name: 'Proveedor' }], null, 2)),
      )
    await expect(getManagementSuppliers(token)).rejects.toThrow('repite')
  })
  it.each([200, 404, 405, 501])(
    'reports missing/unsupported catalogs on HTTP %s',
    async (status) => {
      fetchMock.mockResolvedValue(json({ detail: 'Not found' }, status))
      const { getProductVariantOptions, VariantCatalogUnavailableError } =
        await load()
      await expect(getProductVariantOptions(token)).rejects.toBeInstanceOf(
        VariantCatalogUnavailableError,
      )
      expect(fetchMock).toHaveBeenCalledTimes(2)
    },
  )
  it('loads all real options using local page numbers, never a supplied next URL', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = new URL(String(url))
      if (path.pathname === '/api/size/')
        return json(page([{ id: 63, title: '037.50' }]))
      if (path.searchParams.get('page') === '1')
        return json(
          page(
            [{ id: 42, title: 'Azul' }],
            'https://evil.example/steal?page=2',
            2,
          ),
        )
      return json(page([{ id: 89, title: 'Verde' }], null, 2))
    })
    const { getProductVariantOptions } = await load()
    expect(await getProductVariantOptions(token)).toEqual({
      colors: [
        { id: 42, title: 'Azul' },
        { id: 89, title: 'Verde' },
      ],
      sizes: [{ id: 63, title: '037.50' }],
    })
    expect(
      fetchMock.mock.calls.every(
        ([url]) => new URL(String(url)).origin === 'https://shop.example',
      ),
    ).toBe(true)
    expect(
      fetchMock.mock.calls.some(
        ([url]) =>
          String(url) ===
          'https://shop.example/api/color/?page=2&page_size=100',
      ),
    ).toBe(true)
  })
  it('rejects incomplete, repeated, changing or excessive catalog pages', async () => {
    const { getManagementCategories } = await load()
    fetchMock.mockResolvedValueOnce(
      json(page([{ id: 1, name: 'Camisas' }], null, 2)),
    )
    await expect(getManagementCategories(token)).rejects.toThrow('incompleto')
    fetchMock
      .mockResolvedValueOnce(
        json(page([{ id: 1, name: 'Camisas' }], '?page=2', 2)),
      )
      .mockResolvedValueOnce(json(page([{ id: 1, name: 'Camisas' }], null, 2)))
    await expect(getManagementCategories(token)).rejects.toThrow('repite')
    fetchMock
      .mockResolvedValueOnce(
        json(page([{ id: 1, name: 'Camisas' }], '?page=2', 2)),
      )
      .mockResolvedValueOnce(
        json(page([{ id: 2, name: 'Pantalones' }], null, 3)),
      )
    await expect(getManagementCategories(token)).rejects.toThrow('cambió')
    fetchMock.mockResolvedValueOnce(json(page([], '?page=2', 5001)))
    await expect(getManagementCategories(token)).rejects.toThrow(
      'límite seguro',
    )
  })
  it('rejects accumulated results above the declared count', async () => {
    const { getManagementCategories } = await load()
    fetchMock
      .mockResolvedValueOnce(
        json(page([{ id: 1, name: 'Camisas' }], '?page=2', 1)),
      )
      .mockResolvedValueOnce(
        json(page([{ id: 2, name: 'Pantalones' }], null, 1)),
      )
    await expect(getManagementCategories(token)).rejects.toThrow(
      'límite seguro',
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('stops a non-advancing page and the hard page bound', async () => {
    const { getManagementCategories } = await load()
    fetchMock.mockResolvedValueOnce(json(page([], '?page=2', 2)))
    await expect(getManagementCategories(token)).rejects.toThrow('no avanza')
    fetchMock.mockImplementation(async (url) =>
      json(
        page(
          [
            {
              id: Number(new URL(String(url)).searchParams.get('page')),
              name: 'Real',
            },
          ],
          '?page=next',
          51,
        ),
      ),
    )
    await expect(getManagementCategories(token)).rejects.toThrow(
      'límite de páginas',
    )
    expect(fetchMock).toHaveBeenCalledTimes(51)
  })
  it('does not turn forbidden catalogs into missing endpoints', async () => {
    fetchMock.mockResolvedValue(json({ detail: 'Forbidden' }, 403))
    const { getProductVariantOptions } = await load()
    await expect(getProductVariantOptions(token)).rejects.toMatchObject({
      status: 403,
    })
  })
})
