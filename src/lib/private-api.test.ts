import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchMock = vi.fn<typeof fetch>()
const token = 'a1'.repeat(20)
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers })
const load = () => import('./private-api')

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('private transport', () => {
  it('uses protected headers, safe transport and no credential persistence', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }))
    const storage = vi.spyOn(Storage.prototype, 'setItem')
    const { privateRequest } = await load()
    const decode = vi.fn(() => 'decoded')
    expect(
      await privateRequest(
        'order/?page=2',
        token,
        {
          method: 'POST',
          body: { reason: 'pedido' },
          headers: {
            authorization: 'Bearer attacker',
            'Idempotency-Key': 'checkout-1',
          },
        },
        decode,
      ),
    ).toBe('decoded')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe(`${location.origin}/api/order/?page=2`)
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      body: '{"reason":"pedido"}',
      signal: expect.any(AbortSignal),
    })
    expect(new Headers(init!.headers).get('Authorization')).toBe(
      `Token ${token}`,
    )
    expect(new Headers(init!.headers).get('Idempotency-Key')).toBe('checkout-1')
    expect(new Headers(init!.headers).get('Content-Type')).toBe(
      'application/json',
    )
    expect(storage).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('supports an explicitly configured API base', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/v2/')
    fetchMock.mockResolvedValue(json({}))
    const { privateRequest } = await load()
    await privateRequest('product/1/', token)
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://api.example.test/v2/product/1/',
    )
  })

  it.each([
    'https://evil.test/order/',
    '//evil.test/order/',
    '/order/',
    '../order/',
    'order/../profile/',
    'order/%2e%2e/profile/',
    'order/%2Fprofile/',
    'order\\profile/',
    'order/#fragment',
    'order/\n',
  ])('rejects unsafe endpoint %j before fetch', async (path) => {
    const { privateRequest } = await load()
    await expect(privateRequest(path, token)).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it.each(['', 'secret', 'g'.repeat(40), `${token}\n`])(
    'rejects invalid token %j',
    async (value) => {
      const { privateRequest } = await load()
      await expect(privateRequest('order/', value)).rejects.toMatchObject({
        status: 401,
      })
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
  it('rejects demonstration mode', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const { privateRequest } = await load()
    await expect(privateRequest('order/', token)).rejects.toThrow(
      'demostración',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('sends multipart without Content-Type and handles 204 without JSON or decoding', async () => {
    const response = new Response(null, { status: 204 })
    const read = vi.spyOn(response, 'json')
    fetchMock.mockResolvedValue(response)
    const { privateRequest } = await load()
    const form = new FormData()
    form.set('name', 'Nombre')
    const decode = vi.fn()
    expect(
      await privateRequest(
        'product/',
        token,
        { method: 'POST', body: form, headers: { 'Content-Type': 'wrong' } },
        decode,
      ),
    ).toBeUndefined()
    const init = fetchMock.mock.calls[0]![1]!
    expect(init.body).toBe(form)
    expect(new Headers(init.headers).has('Content-Type')).toBe(false)
    expect(read).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
  it.each([400, 403, 404, 409, 429, 500])(
    'preserves HTTP %i, fields and Retry-After without retries or logout',
    async (status) => {
      const { useSession } = await import('../features/auth/session')
      useSession.getState().start(token)
      const generation = useSession.getState().generation
      const details = { reference: ['Referencia inválida.'] }
      fetchMock.mockResolvedValue(
        json(details, status, { 'Retry-After': '12' }),
      )
      const { privateRequest } = await load()
      await expect(privateRequest('order/', token)).rejects.toMatchObject({
        status,
        details,
        retryAfter: '12',
        retryAfterMs: 12000,
      })
      expect(useSession.getState()).toMatchObject({ token, generation })
      expect(fetchMock).toHaveBeenCalledTimes(1)
    },
  )
  it('supports HTTP-date Retry-After and rejects malformed values', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const { privateRequest } = await load()
    fetchMock.mockResolvedValueOnce(
      json({}, 429, { 'Retry-After': 'Tue, 01 Dec 2026 10:01:00 GMT' }),
    )
    await expect(privateRequest('order/', token)).rejects.toMatchObject({
      retryAfterMs: 60000,
    })
    fetchMock.mockResolvedValueOnce(json({}, 429, { 'Retry-After': '-1' }))
    await expect(privateRequest('order/', token)).rejects.toMatchObject({
      retryAfterMs: null,
    })
  })
  it.each([false, true])(
    'ends only the matching session on 401, including malformed JSON (%j)',
    async (malformed) => {
      const { useSession } = await import('../features/auth/session')
      useSession.getState().start(token)
      fetchMock.mockResolvedValue(
        malformed ? new Response('oops', { status: 401 }) : json({}, 401),
      )
      const { privateRequest } = await load()
      await expect(privateRequest('order/', token)).rejects.toMatchObject({
        status: 401,
      })
      expect(useSession.getState().token).toBeNull()
    },
  )
  it.each([token, 'b2'.repeat(20)])(
    'does not end a newer generation with token %j after a delayed 401',
    async (newToken) => {
      const { useSession } = await import('../features/auth/session')
      useSession.getState().start(token)
      let resolve!: (response: Response) => void
      fetchMock.mockImplementation(
        () =>
          new Promise((done) => {
            resolve = done
          }),
      )
      const { privateRequest } = await load()
      const pending = privateRequest('order/', token)
      useSession.getState().start(newToken)
      resolve(json({}, 401))
      await expect(pending).rejects.toMatchObject({ status: 401 })
      expect(useSession.getState().token).toBe(newToken)
    },
  )
  it('preserves malformed JSON status, wraps decoding errors and network errors', async () => {
    const { privateRequest } = await load()
    fetchMock.mockResolvedValueOnce(new Response('bad', { status: 502 }))
    await expect(privateRequest('order/', token)).rejects.toMatchObject({
      status: 502,
    })
    fetchMock.mockResolvedValueOnce(json({}))
    await expect(
      privateRequest('order/', token, {}, () => {
        throw new Error('shape')
      }),
    ).rejects.toMatchObject({ status: 200, cause: expect.any(Error) })
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(privateRequest('order/', token)).rejects.toMatchObject({
      status: 0,
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
  it('honors pre-abort and aborts a non-cooperative fetch without retries', async () => {
    const { privateRequest } = await load()
    const before = new AbortController()
    before.abort()
    await expect(
      privateRequest('order/', token, { signal: before.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockImplementation(() => new Promise(() => {}))
    const caller = new AbortController()
    const promise = privateRequest('order/', token, { signal: caller.signal })
    const check = expect(promise).rejects.toMatchObject({ name: 'AbortError' })
    caller.abort()
    await check
    expect(fetchMock.mock.calls[0]![1]!.signal!.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it.each(['fetch', 'body'])(
    'times out a stalled %s after 15 seconds',
    async (stage) => {
      vi.useFakeTimers()
      const { privateRequest } = await load()
      if (stage === 'fetch')
        fetchMock.mockImplementation(() => new Promise(() => {}))
      else {
        const response = json({})
        vi.spyOn(response, 'json').mockImplementation(
          () => new Promise(() => {}),
        )
        fetchMock.mockResolvedValue(response)
      }
      const promise = privateRequest('order/', token)
      const check = expect(promise).rejects.toMatchObject({ status: 408 })
      await vi.advanceTimersByTimeAsync(15000)
      await check
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock.mock.calls[0]![1]!.signal!.aborted).toBe(true)
    },
  )
})
