import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_PRODUCTS } from './demo'

const product = DEMO_PRODUCTS[0]!
const fetchMock = vi.fn<typeof fetch>()
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
const page = (
  results: unknown[],
  next: string | null = null,
  count = results.length,
) => ({
  count,
  next,
  previous: null,
  results,
})

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubEnv('VITE_MEDIA_BASE_URL', '')
  vi.stubGlobal('location', { origin: 'https://shop.example' })
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('public catalog API', () => {
  it('maps filters, uses the proxy base, passes the signal and omits credentials', async () => {
    fetchMock.mockResolvedValue(json(page([product])))
    const { getCatalog, DEMO_MODE } = await import('./catalog')
    const controller = new AbortController()
    expect(DEMO_MODE).toBe(false)
    expect(
      (
        await getCatalog(
          {
            search: 'buzo & remera',
            category: '3',
            ordering: '-price',
            page: 2,
          },
          controller.signal,
        )
      ).results,
    ).toEqual([product])
    const [input, init] = fetchMock.mock.calls[0]!
    const url = new URL(String(input))
    expect(url.origin + url.pathname).toBe(
      'https://shop.example/api/product/public_catalog/',
    )
    expect(Object.fromEntries(url.searchParams)).toEqual({
      search: 'buzo & remera',
      categories: '3',
      ordering: '-price',
      page: '2',
      page_size: '12',
    })
    expect(init).toEqual({
      method: 'GET',
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
    })
  })

  it('uses an explicit API base including /api and the public detail route', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example/store/api/')
    fetchMock.mockResolvedValue(json(product))
    const { getProduct } = await import('./catalog')
    expect(await getProduct(product.id)).toEqual(product)
    expect(fetchMock.mock.calls[0]![0]).toBe(
      `https://api.example/store/api/product/${product.id}/public_detail/`,
    )
  })

  it('rejects mismatched product IDs', async () => {
    fetchMock.mockResolvedValue(json(product))
    const { getProduct } = await import('./catalog')
    await expect(getProduct(product.id + 1)).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it.each([0, -1, 1.5, NaN, Infinity])(
    'rejects invalid pages and IDs %s without fetching',
    async (value) => {
      const { getCatalog, getProduct } = await import('./catalog')
      await expect(getCatalog({ page: value })).rejects.toMatchObject({
        status: 400,
      })
      await expect(getProduct(value)).rejects.toMatchObject({ status: 400 })
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('preserves HTTP detail and Retry-After seconds without retrying or falling back', async () => {
    fetchMock.mockResolvedValue(
      json({ detail: 'Demasiadas solicitudes.' }, 429, { 'Retry-After': '15' }),
    )
    const { getCatalog, ApiError } = await import('./catalog')
    const error = await getCatalog().catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 429,
      message: 'Demasiadas solicitudes.',
      retryAfter: '15',
      retryAfterMs: 15000,
      details: { detail: 'Demasiadas solicitudes.' },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('parses Retry-After HTTP dates', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T00:00:00Z'))
    try {
      fetchMock.mockResolvedValue(
        json({}, 503, { 'Retry-After': 'Thu, 01 Jan 2026 00:00:30 GMT' }),
      )
      const { getCatalog } = await import('./catalog')
      await expect(getCatalog()).rejects.toMatchObject({
        status: 503,
        retryAfterMs: 30000,
      })
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('handles non-JSON HTTP errors with retry metadata', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Unavailable</html>', {
        status: 503,
        headers: { 'Retry-After': '5' },
      }),
    )
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toMatchObject({
      status: 503,
      retryAfterMs: 5000,
    })
  })

  it('rejects invalid successful JSON', async () => {
    fetchMock.mockResolvedValue(new Response('not JSON', { status: 200 }))
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it.each([
    {},
    [],
    { results: [] },
    page([{ ...product, price: 10 }]),
    page([{ ...product, price: '1.001' }]),
    page([{ ...product, stock_available: 'true' }]),
    page([{ ...product, categories: [1] }]),
    page([{ ...product, id: -1 }]),
    page([{ ...product, name: ' ' }]),
    { ...page([product]), count: -1 },
    { ...page([product]), next: 123 },
  ])('rejects malformed response %#', async (data) => {
    fetchMock.mockResolvedValue(json(data))
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it('wraps network failures without returning demo products', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    })
  })

  it('honors a signal already aborted without fetching', async () => {
    const controller = new AbortController()
    controller.abort()
    const { getCatalog, getProduct, getCategories } = await import('./catalog')
    await expect(getCatalog({}, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    await expect(
      getProduct(product.id, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    await expect(getCategories(controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('preserves fetch abort errors rather than wrapping them', async () => {
    const error = new DOMException('Aborted', 'AbortError')
    fetchMock.mockRejectedValue(error)
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toBe(error)
  })

  it('rejects API bases containing credentials before making a request', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://user:password@api.example/api')
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog()).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('safe category pagination', () => {
  it('loads all same-origin pages and deduplicates IDs, retaining only public fields', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json(
          page(
            [{ id: 1, name: 'Ropa', description: 'ignored' }],
            '?page=2&page_size=100',
            3,
          ),
        ),
      )
      .mockResolvedValueOnce(
        json(
          page(
            [
              { id: 1, name: 'Ropa' },
              { id: 2, name: 'Zapatillas' },
            ],
            null,
            3,
          ),
        ),
      )
    const { getCategories } = await import('./catalog')
    expect(await getCategories()).toEqual([
      { id: 1, name: 'Ropa' },
      { id: 2, name: 'Zapatillas' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(
      fetchMock.mock.calls.every(
        ([, init]) => init?.credentials === 'omit' && init.redirect === 'error',
      ),
    ).toBe(true)
  })

  it.each([
    'https://evil.example/api/category/public_list/?page=2',
    '//evil.example/api/category/public_list/?page=2',
    '/api/product/public_catalog/?page=2',
    'https://user:password@shop.example/api/category/public_list/?page=2',
    '?page=2#fragment',
    'javascript:alert(1)',
  ])('rejects an unsafe next link %s before following it', async (next) => {
    fetchMock.mockResolvedValue(json(page([{ id: 1, name: 'Ropa' }], next, 2)))
    const { getCategories } = await import('./catalog')
    await expect(getCategories()).rejects.toMatchObject({ name: 'ApiError' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('detects pagination loops', async () => {
    fetchMock.mockResolvedValue(json(page([], '?page_size=100', 1)))
    const { getCategories } = await import('./catalog')
    await expect(getCategories()).rejects.toThrow(/ciclo/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('bounds the number of pages even when each next URL is unique', async () => {
    let number = 1
    fetchMock.mockImplementation(async () =>
      json(page([], `?page=${++number}`, 1)),
    )
    const { getCategories } = await import('./catalog')
    await expect(getCategories()).rejects.toThrow(/límite/)
    expect(fetchMock).toHaveBeenCalledTimes(100)
  })

  it('rejects excessive category counts', async () => {
    fetchMock.mockResolvedValue(json(page([], null, 10001)))
    const { getCategories } = await import('./catalog')
    await expect(getCategories()).rejects.toThrow(/límite/)
  })

  it('rejects malformed categories', async () => {
    fetchMock.mockResolvedValue(json(page([{ id: '1', name: 'Ropa' }])))
    const { getCategories } = await import('./catalog')
    await expect(getCategories()).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })
})

describe('image resolution', () => {
  it('uses the API origin for relative media, not the /api path', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example/api')
    const { resolveImage } = await import('./catalog')
    expect(resolveImage('/media/a.jpg')).toBe('https://api.example/media/a.jpg')
    expect(resolveImage('media/a.jpg')).toBe('https://api.example/media/a.jpg')
    expect(resolveImage('https://images.unsplash.com/a.jpg')).toBe(
      'https://images.unsplash.com/a.jpg',
    )
  })

  it('resolves an explicit media directory base', async () => {
    vi.stubEnv('VITE_MEDIA_BASE_URL', 'https://cdn.example/assets')
    const { resolveImage } = await import('./catalog')
    expect(resolveImage('a.jpg')).toBe('https://cdn.example/assets/a.jpg')
    expect(resolveImage('/media/a.jpg')).toBe('https://cdn.example/media/a.jpg')
  })

  it('handles proxy media and rejects missing or unsafe URLs', async () => {
    const { resolveImage } = await import('./catalog')
    expect(resolveImage('/media/a.jpg')).toBe(
      'https://shop.example/media/a.jpg',
    )
    for (const value of [
      null,
      undefined,
      '',
      ' ',
      'javascript:alert(1)',
      'data:image/svg+xml,test',
      'https://user:pass@cdn.example/a',
    ]) {
      expect(resolveImage(value)).toBeNull()
    }
  })
})

describe('explicit demo mode', () => {
  beforeEach(() => vi.stubEnv('VITE_DEMO_MODE', 'true'))

  it('returns eight synthetic products and three categories without networking', async () => {
    const { DEMO_MODE, getCatalog, getCategories } = await import('./catalog')
    expect(DEMO_MODE).toBe(true)
    const result = await getCatalog()
    expect(result).toMatchObject({ count: 8, next: null, previous: null })
    expect(
      result.results.every(
        (item) => item.id >= 900001 && typeof item.price === 'string',
      ),
    ).toBe(true)
    expect((await getCategories()).map((category) => category.name)).toEqual([
      'Ropa',
      'Zapatillas',
      'Accesorios',
    ])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('filters by category ID, search terms and sorts by numeric prices', async () => {
    const { getCatalog } = await import('./catalog')
    const result = await getCatalog({
      category: '2',
      search: 'ZAPATILLAS',
      ordering: '-price',
    })
    expect(result.count).toBe(2)
    expect(result.results.map((item) => item.id)).toEqual([900006, 900005])
    expect(
      (await getCatalog({ search: 'buzo negro' })).results.map(
        (item) => item.id,
      ),
    ).toEqual([900002])
    expect((await getCatalog({ category: '999' })).count).toBe(0)
    expect((await getCatalog({ search: 'no existe' })).results).toEqual([])
  })

  it('orders by name ascending and descending', async () => {
    const { getCatalog } = await import('./catalog')
    const ascending = (await getCatalog({ ordering: 'name' })).results.map(
      (item) => item.name,
    )
    const descending = (await getCatalog({ ordering: '-name' })).results.map(
      (item) => item.name,
    )
    expect(descending).toEqual([...ascending].reverse())
  })

  it('provides details as independent copies and reports missing details/pages', async () => {
    const { getCatalog, getProduct } = await import('./catalog')
    const first = await getProduct(900001)
    first.categories.push('mutated')
    expect((await getProduct(900001)).categories).toEqual(['Ropa'])
    await expect(getProduct(1)).rejects.toMatchObject({ status: 404 })
    await expect(getCatalog({ page: 2 })).rejects.toMatchObject({ status: 404 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('honors cancellation in demo mode as well', async () => {
    const controller = new AbortController()
    controller.abort()
    const { getCatalog } = await import('./catalog')
    await expect(getCatalog({}, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
