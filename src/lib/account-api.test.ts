import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Profile, Registration } from './account-api'

const fetchMock = vi.fn<typeof fetch>()
const authToken = 'a1'.repeat(20)
const credentials = { username: 'ana', password: 'private-password' }
const persona = { name: 'Ana', last_name: 'Pérez', dni: '12345678', city: 7 }
const registration: Registration = {
  ...credentials,
  email: 'ana@example.test',
  persona,
}
const auth = { token: authToken, user_id: 1, username: 'ana' }
const profile: Profile = {
  username: 'ana',
  email: '',
  email_verified: false,
  persona,
  groups: ['customer'],
}
const detail = {
  detail: 'Si corresponde, recibirás un correo con instrucciones.',
}
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
const page = (
  results: unknown[] = [],
  next: string | null = null,
  count = results.length,
) => ({ count, next, previous: null, results })
const load = () => import('./account-api')

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubGlobal('location', { origin: 'https://shop.example' })
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('account API contract and transport', () => {
  it('logs in with the exact public payload and safe transport, without persisting the token', async () => {
    fetchMock.mockResolvedValue(json({ ...auth, ignored: 'extra' }))
    const localStorageSpy = vi.spyOn(Storage.prototype, 'setItem')
    const { loginAccount } = await load()
    const caller = new AbortController()
    expect(
      await loginAccount(
        { ...credentials, token: 'not-sent' } as typeof credentials,
        caller.signal,
      ),
    ).toEqual(auth)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://shop.example/api/login/')
    expect(init).toEqual({
      method: 'POST',
      body: JSON.stringify(credentials),
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: expect.any(AbortSignal),
    })
    expect(init!.signal).not.toBe(caller.signal)
    expect(localStorageSpy).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('registers with nested persona and no Authorization header', async () => {
    fetchMock.mockResolvedValue(json(auth, 201))
    const { registerAccount } = await load()
    expect(await registerAccount(registration)).toEqual(auth)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://shop.example/api/register/',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      }),
    )
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual(
      registration,
    )
  })

  it.each([profile, { ...profile, persona: null, groups: [], email: '' }])(
    'decodes a profile including blank email and nullable persona %#',
    async (data) => {
      fetchMock.mockResolvedValue(json(data))
      const { getProfile } = await load()
      expect(await getProfile(authToken)).toEqual(data)
      expect(fetchMock).toHaveBeenCalledWith(
        'https://shop.example/api/profile/',
        expect.objectContaining({
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Token ${authToken}`,
          },
        }),
      )
      expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty('body')
    },
  )

  it('logs out with POST, no body and HTTP 204 without reading JSON', async () => {
    const response = new Response(null, { status: 204 })
    const read = vi.spyOn(response, 'json')
    fetchMock.mockResolvedValue(response)
    const { logoutAccount } = await load()
    expect(await logoutAccount(authToken)).toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://shop.example/api/logout/',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Token ${authToken}`,
        },
      }),
    )
    expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty('body')
    expect(read).not.toHaveBeenCalled()
  })

  it('rejects a logout response other than 204', async () => {
    fetchMock.mockResolvedValue(json(detail))
    const { logoutAccount } = await load()
    await expect(logoutAccount(authToken)).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it('uses public reset/confirmation routes, and authenticates only the verification request', async () => {
    fetchMock.mockImplementation(async () => json(detail))
    const api = await load()
    const reset = {
      uid: 'encoded-id',
      token: 'reset-secret',
      new_password: 'new-password',
    }
    const verification = { uid: 'encoded-id', token: 'verify-secret' }
    expect(await api.requestPasswordReset('ana@example.test')).toEqual(detail)
    expect(await api.confirmPasswordReset(reset)).toEqual(detail)
    expect(await api.requestEmailVerification(authToken)).toEqual(detail)
    expect(await api.confirmEmailVerification(verification)).toEqual(detail)
    const expected = [
      ['password-reset/', { email: 'ana@example.test' }, false],
      ['password-reset/confirm/', reset, false],
      ['email-verification/', undefined, true],
      ['email-verification/confirm/', verification, false],
    ] as const
    expected.forEach(([path, body, authenticated], index) => {
      const [url, init] = fetchMock.mock.calls[index]!
      expect(url).toBe(`https://shop.example/api/${path}`)
      expect(init).toMatchObject({
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      })
      const headers = new Headers(init!.headers)
      expect(headers.get('Authorization')).toBe(
        authenticated ? `Token ${authToken}` : null,
      )
      expect(headers.get('Content-Type')).toBe(body ? 'application/json' : null)
      if (body) expect(JSON.parse(String(init!.body))).toEqual(body)
      else expect(init).not.toHaveProperty('body')
      expect(String(url)).not.toContain(authToken)
      expect(String(url)).not.toContain('secret')
    })
  })

  it.each([
    'https://api.example/store/api',
    '/backend/api/',
    ' /backend/api/// ',
  ])('honors configured API base %s', async (base) => {
    vi.stubEnv('VITE_API_BASE_URL', base)
    fetchMock.mockResolvedValue(json(auth))
    const { loginAccount } = await load()
    await loginAccount(credentials)
    expect(fetchMock.mock.calls[0]![0]).toBe(
      base.startsWith('https:')
        ? 'https://api.example/store/api/login/'
        : 'https://shop.example/backend/api/login/',
    )
  })

  it.each([
    'javascript:alert(1)',
    'https://user:pass@api.example/api',
    '/api?key=secret',
    '/api#fragment',
    'https://[',
  ])('rejects unsafe API base %s before fetch', async (base) => {
    vi.stubEnv('VITE_API_BASE_URL', base)
    const { loginAccount } = await load()
    await expect(loginAccount(credentials)).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['', 'bad', `Token ${authToken}`, `${authToken}\r\nX: injected`])(
    'rejects an invalid auth token without fetching %#',
    async (token) => {
      const api = await load()
      await expect(api.getProfile(token)).rejects.toMatchObject({ status: 401 })
      await expect(api.logoutAccount(token)).rejects.toMatchObject({
        status: 401,
      })
      await expect(api.requestEmailVerification(token)).rejects.toMatchObject({
        status: 401,
      })
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
})

describe('strict response decoding', () => {
  it.each([
    null,
    [],
    {},
    { ...auth, token: 'secret' },
    { ...auth, token: 'z'.repeat(40) },
    { ...auth, token: `${authToken} ` },
    { ...auth, user_id: '1' },
    { ...auth, user_id: 0 },
    { ...auth, user_id: 1.5 },
    { ...auth, username: '' },
  ])('rejects malformed auth result %#', async (data) => {
    fetchMock.mockImplementation(async () => json(data))
    const api = await load()
    await expect(api.loginAccount(credentials)).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
    await expect(api.registerAccount(registration)).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it.each([
    {},
    { ...profile, username: null },
    { ...profile, email: null },
    { ...profile, email_verified: 'false' },
    { ...profile, email_verified: undefined },
    { ...profile, persona: undefined },
    { ...profile, persona: {} },
    { ...profile, persona: { ...persona, city: '7' } },
    { ...profile, persona: { ...persona, city: null } },
    { ...profile, persona: { ...persona, city: 1.5 } },
    { ...profile, persona: { ...persona, dni: 123 } },
    { ...profile, persona: { ...persona, last_name: null } },
    { ...profile, groups: 'customer' },
    { ...profile, groups: [1] },
  ])('rejects malformed profile %#', async (data) => {
    fetchMock.mockResolvedValue(json(data))
    const { getProfile } = await load()
    await expect(getProfile(authToken)).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it.each([null, {}, [], { detail: '' }, { detail: 42 }])(
    'rejects malformed detail on every detail endpoint %#',
    async (data) => {
      fetchMock.mockImplementation(async () => json(data))
      const api = await load()
      for (const operation of [
        () => api.requestPasswordReset('a@example.test'),
        () =>
          api.confirmPasswordReset({ uid: 'u', token: 't', new_password: 'p' }),
        () => api.requestEmailVerification(authToken),
        () => api.confirmEmailVerification({ uid: 'u', token: 't' }),
      ])
        await expect(operation()).rejects.toMatchObject({
          name: 'ApiError',
          status: 200,
        })
    },
  )

  it('wraps invalid JSON without exposing its body in the message', async () => {
    fetchMock.mockResolvedValue(new Response(`not-json ${authToken}`))
    const api = await load()
    const error = await api
      .loginAccount(credentials)
      .catch((reason: unknown) => reason)
    expect(error).toMatchObject({ name: 'ApiError', status: 200 })
    expect(api.errorMessage(error)).not.toContain(authToken)
    expect(api.errorMessage(error)).not.toContain('not-json')
    expect(String(error)).not.toContain(authToken)
  })
})

describe('failures, retry metadata and error helpers', () => {
  it('retains field-error metadata but uses safe form-level messages, without retrying', async () => {
    const details = { username: ['Ya existe.'], detail: `private ${authToken}` }
    fetchMock.mockResolvedValue(json(details, 400))
    const api = await load()
    const { ApiError } = await import('./catalog')
    const error = await api
      .registerAccount(registration)
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, details })
    expect(
      api.normalizeFieldErrors(
        (error as InstanceType<typeof ApiError>).details,
      ),
    ).toEqual({ username: 'Ya existe.' })
    expect(api.errorMessage(error)).toMatch(/Revisá los datos/)
    expect(String(error)).not.toContain(authToken)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['15', 15000],
    ['0', 0],
    ['Thu, 01 Jan 2026 00:00:30 GMT', 30000],
    ['Wed, 31 Dec 2025 23:59:00 GMT', 0],
    ['invalid', null],
    ['-5', null],
    ['1.5', null],
    ['999999999999999999', null],
  ])('parses Retry-After %s', async (header, delay) => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T00:00:00Z'))
    fetchMock.mockResolvedValue(
      json({ detail: authToken }, 429, { 'Retry-After': header }),
    )
    const api = await load()
    const error = await api
      .loginAccount(credentials)
      .catch((reason: unknown) => reason)
    expect(error).toMatchObject({
      status: 429,
      retryAfter: header,
      retryAfterMs: delay,
    })
    expect(api.errorMessage(error)).toMatch(/Demasiados intentos/)
    expect(api.errorMessage(error)).not.toContain(authToken)
    if (delay === 15000)
      expect(api.errorMessage(error)).toContain('15 segundos')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('preserves HTTP status and retry headers on a non-JSON error', async () => {
    fetchMock.mockResolvedValue(
      new Response(`<html>${authToken}</html>`, {
        status: 503,
        headers: { 'Retry-After': '5' },
      }),
    )
    const api = await load()
    const error = await api
      .requestPasswordReset('a@example.test')
      .catch((reason: unknown) => reason)
    expect(error).toMatchObject({
      status: 503,
      retryAfter: '5',
      retryAfterMs: 5000,
    })
    expect(api.errorMessage(error)).toMatch(/servicio no está disponible/)
    expect(String(error)).not.toContain(authToken)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('wraps network errors with cause, never returning their raw message', async () => {
    const cause = new TypeError(`network ${authToken}`)
    fetchMock.mockRejectedValue(cause)
    const api = await load()
    const error = await api
      .loginAccount(credentials)
      .catch((reason: unknown) => reason)
    expect(error).toMatchObject({ name: 'ApiError', status: 0, cause })
    expect(api.errorMessage(error)).toMatch(/conectar/)
    expect(api.errorMessage(error)).not.toContain(authToken)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    [0, /conectar/],
    [400, /datos/],
    [401, /Credenciales inválidas/],
    [403, /permiso/],
    [404, /encontró/],
    [408, /tardó/],
    [409, /conflicto/],
    [422, /datos/],
    [429, /Demasiados/],
    [500, /servicio/],
    [504, /tardó/],
    [200, /No se pudo completar/],
  ])('returns safe Spanish messages for status %i', async (status, message) => {
    const api = await load()
    const { ApiError } = await import('./catalog')
    const result = api.errorMessage(
      new ApiError(authToken, status, { details: { token: authToken } }),
    )
    expect(result).toMatch(message)
    expect(result).not.toContain(authToken)
  })

  it('handles arbitrary errors and cancellation without trusting their messages', async () => {
    const { errorMessage } = await load()
    for (const error of [
      authToken,
      new Error(authToken),
      null,
      { message: authToken },
    ])
      expect(errorMessage(error)).toBe(
        'No se pudo completar la solicitud. Intentá nuevamente.',
      )
    expect(errorMessage(new DOMException(authToken, 'AbortError'))).toMatch(
      /cancelada/,
    )
  })

  it('flattens nested field errors, joins messages and skips summaries at every level', async () => {
    const { normalizeFieldErrors } = await load()
    expect(
      normalizeFieldErrors({
        username: [' Requerido. ', 'Usá otro nombre.'],
        persona: {
          name: ['Ingresá tu nombre.'],
          city: 'Seleccioná una ciudad.',
          non_field_errors: ['summary'],
        },
        detail: 'summary',
        error: 'summary',
        non_field_errors: ['summary'],
        ignored: null,
        number: 7,
        empty: [' ', ''],
        rows: [{ name: ['Falta.'] }],
      }),
    ).toEqual({
      username: 'Requerido. Usá otro nombre.',
      'persona.name': 'Ingresá tu nombre.',
      'persona.city': 'Seleccioná una ciudad.',
      'rows.0.name': 'Falta.',
    })
    for (const data of [null, 'summary', 4, ['summary'], undefined])
      expect(normalizeFieldErrors(data)).toEqual({})
  })

  it('does not recurse forever or mutate prototypes on hostile field-error objects', async () => {
    const { normalizeFieldErrors } = await load()
    const data: Record<string, unknown> = JSON.parse(
      '{"__proto__":["bad"],"constructor":{"prototype":"bad"},"name":["Valid."]}',
    )
    data.circular = data
    expect(normalizeFieldErrors(data)).toEqual({ name: 'Valid.' })
    expect(Object.getPrototypeOf(normalizeFieldErrors(data))).toBe(
      Object.prototype,
    )
  })
})

describe('cancellation and bounded timeout', () => {
  it('does not fetch when the caller is already aborted and preserves its reason', async () => {
    const caller = new AbortController()
    const reason = new Error('caller cancellation')
    caller.abort(reason)
    const api = await load()
    await expect(api.loginAccount(credentials, caller.signal)).rejects.toBe(
      reason,
    )
    await expect(api.getCountries(caller.signal)).rejects.toBe(reason)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('propagates caller abort to the internal controller even if fetch ignores cancellation', async () => {
    const api = await load()
    const caller = new AbortController()
    const remove = vi.spyOn(caller.signal, 'removeEventListener')
    fetchMock.mockImplementation(() => new Promise(() => {}))
    const pending = api.getProfile(authToken, caller.signal)
    const reason = new DOMException('Stop', 'AbortError')
    caller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    const internal = fetchMock.mock.calls[0]![1]!.signal!
    expect(internal).not.toBe(caller.signal)
    expect(internal.aborted).toBe(true)
    expect(internal.reason).toBe(reason)
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('bounds a hanging fetch at 15 seconds without aborting the caller or retrying', async () => {
    const api = await load()
    vi.useFakeTimers()
    const caller = new AbortController()
    fetchMock.mockImplementation(() => new Promise(() => {}))
    const pending = api.loginAccount(credentials, caller.signal)
    const rejection = expect(pending).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      message: expect.stringMatching(/tardó demasiado/),
    })
    await vi.advanceTimersByTimeAsync(15000)
    await rejection
    expect(caller.signal.aborted).toBe(false)
    expect(fetchMock.mock.calls[0]![1]!.signal!.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('also times out a hanging response body', async () => {
    const api = await load()
    vi.useFakeTimers()
    const response = json(auth)
    vi.spyOn(response, 'json').mockImplementation(() => new Promise(() => {}))
    fetchMock.mockResolvedValue(response)
    const pending = api.loginAccount(credentials)
    const rejection = expect(pending).rejects.toMatchObject({
      status: 0,
      message: expect.stringMatching(/tardó demasiado/),
    })
    await vi.advanceTimersByTimeAsync(15000)
    await rejection
    expect(vi.getTimerCount()).toBe(0)
  })

  it('preserves caller cancellation during body decoding', async () => {
    const api = await load()
    const caller = new AbortController()
    const response = json(auth)
    vi.spyOn(response, 'json').mockImplementation(() => {
      caller.abort('body cancelled')
      return new Promise(() => {})
    })
    fetchMock.mockResolvedValue(response)
    await expect(api.loginAccount(credentials, caller.signal)).rejects.toBe(
      'body cancelled',
    )
  })

  it('cleans up timers and caller listeners after success and HTTP failure', async () => {
    const api = await load()
    vi.useFakeTimers()
    const caller = new AbortController()
    const remove = vi.spyOn(caller.signal, 'removeEventListener')
    fetchMock
      .mockResolvedValueOnce(json(auth))
      .mockResolvedValueOnce(json({}, 403))
    await api.loginAccount(credentials, caller.signal)
    await expect(
      api.getProfile(authToken, caller.signal),
    ).rejects.toMatchObject({ status: 403 })
    expect(vi.getTimerCount()).toBe(0)
    expect(remove).toHaveBeenCalledTimes(2)
  })
})

describe('public GEO pagination', () => {
  it('loads all countries and deduplicates IDs with safe unauthenticated requests', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json(page([{ id: 1, name: 'Argentina' }], '?page=2&page_size=100', 2)),
      )
      .mockResolvedValueOnce(
        json(
          page(
            [
              { id: 1, name: 'Argentina' },
              { id: 2, name: 'Uruguay' },
            ],
            null,
            2,
          ),
        ),
      )
    const { getCountries } = await load()
    expect(await getCountries()).toEqual([
      { id: 1, name: 'Argentina' },
      { id: 2, name: 'Uruguay' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const [input, init] of fetchMock.mock.calls) {
      const url = new URL(String(input))
      expect(url.origin + url.pathname).toBe(
        'https://shop.example/api/geo/countries/',
      )
      expect(init).toMatchObject({
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      })
      expect(new Headers(init!.headers).get('Authorization')).toBeNull()
      expect(init).not.toHaveProperty('body')
    }
  })

  it.each([
    ['getProvinces', 'provinces', 'country_id'],
    ['getCities', 'cities', 'province_id'],
  ] as const)(
    'preserves parent filters for %s, including relative next links',
    async (fn, path, key) => {
      fetchMock
        .mockResolvedValueOnce(
          json(page([{ id: 7, name: 'Primera' }], '?page=2', 2)),
        )
        .mockResolvedValueOnce(
          json(page([{ id: 8, name: 'Segunda' }], null, 2)),
        )
      const api = await load()
      expect(await api[fn](3)).toHaveLength(2)
      for (const [input, init] of fetchMock.mock.calls) {
        const url = new URL(String(input))
        expect(url.pathname).toBe(`/api/geo/${path}/`)
        expect(url.searchParams.getAll(key)).toEqual(['3'])
        expect(new Headers(init!.headers).get('Authorization')).toBeNull()
      }
    },
  )

  it.each([
    'https://evil.example/api/geo/provinces/?country_id=3&page=2',
    'https://shop.example/api/profile/',
    'https://user:pass@shop.example/api/geo/provinces/?page=2',
    '/api/geo/provinces/?country_id=3&page=2#secret',
    '?country_id=4&page=2',
    '?country_id=3&country_id=4&page=2',
    'javascript:alert(1)',
    'https://[',
  ])('rejects unsafe next link %s before a second fetch', async (next) => {
    fetchMock.mockResolvedValue(json(page([], next)))
    const { getProvinces } = await load()
    await expect(getProvinces(3)).rejects.toMatchObject({ name: 'ApiError' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('detects cycles even when query order changes', async () => {
    fetchMock.mockResolvedValue(json(page([], '?page_size=100&country_id=3')))
    const { getProvinces } = await load()
    await expect(getProvinces(3)).rejects.toMatchObject({
      message: expect.stringMatching(/ciclo/),
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('loads exactly 100 pages when complete', async () => {
    let current = 0
    fetchMock.mockImplementation(async () => {
      current += 1
      return json(
        page(
          [{ id: current, name: `País ${current}` }],
          current < 100 ? `?page=${current + 1}` : null,
          100,
        ),
      )
    })
    const { getCountries } = await load()
    expect(await getCountries()).toHaveLength(100)
    expect(fetchMock).toHaveBeenCalledTimes(100)
  })

  it('rejects page 101 without requesting it or returning partial results', async () => {
    let current = 0
    fetchMock.mockImplementation(async () =>
      json(page([], `?page=${++current + 1}`)),
    )
    const { getCountries } = await load()
    await expect(getCountries()).rejects.toMatchObject({
      message: expect.stringMatching(/límite/),
    })
    expect(fetchMock).toHaveBeenCalledTimes(100)
  })

  it('rejects advertised counts above 10000', async () => {
    fetchMock.mockResolvedValue(json(page([], null, 10001)))
    const { getCountries } = await load()
    await expect(getCountries()).rejects.toMatchObject({
      message: expect.stringMatching(/límite/),
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('counts duplicate results toward the 10000-result limit', async () => {
    const many = Array.from({ length: 10000 }, () => ({
      id: 1,
      name: 'Repeated',
    }))
    fetchMock
      .mockResolvedValueOnce(json(page(many, '?page=2', 10000)))
      .mockResolvedValueOnce(
        json(page([{ id: 1, name: 'Repeated' }], null, 10000)),
      )
    const { getCountries } = await load()
    await expect(getCountries()).rejects.toMatchObject({
      message: expect.stringMatching(/límite/),
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([
    [],
    {},
    { results: [] },
    { ...page(), count: -1 },
    { ...page(), next: 2 },
    { ...page(), previous: undefined },
    page([{ id: '1', name: 'Invalid' }]),
    page([{ id: 0, name: 'Invalid' }]),
    page([{ id: 1, name: '' }]),
    page([{ id: 1, name: 42 }]),
    page([{ id: 1, name: 'Extra' }], null, 0),
  ])('rejects malformed GEO page %#', async (data) => {
    fetchMock.mockResolvedValue(json(data))
    const { getCountries } = await load()
    await expect(getCountries()).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
    })
  })

  it.each([0, -1, 1.5, NaN, Infinity])(
    'rejects invalid parent ID %s before fetching',
    async (id) => {
      const api = await load()
      await expect(api.getProvinces(id)).rejects.toMatchObject({ status: 400 })
      await expect(api.getCities(id)).rejects.toMatchObject({ status: 400 })
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('stops pagination on caller cancellation', async () => {
    const caller = new AbortController()
    fetchMock.mockImplementation(async () => {
      caller.abort('cancel geo')
      return json(page([], '?page=2'))
    })
    const { getCities } = await load()
    await expect(getCities(3, caller.signal)).rejects.toBe('cancel geo')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('demo mode', () => {
  it('rejects every account and GEO operation before any fetch, without faking an identity', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const api = await load()
    const { ApiError } = await import('./catalog')
    const operations = [
      () => api.loginAccount(credentials),
      () => api.registerAccount(registration),
      () => api.getProfile(authToken),
      () => api.logoutAccount(authToken),
      () => api.requestPasswordReset('a@example.test'),
      () =>
        api.confirmPasswordReset({ uid: 'u', token: 't', new_password: 'p' }),
      () => api.requestEmailVerification(authToken),
      () => api.confirmEmailVerification({ uid: 'u', token: 't' }),
      () => api.getCountries(),
      () => api.getProvinces(1),
      () => api.getCities(1),
    ]
    for (const operation of operations) {
      const error = await operation().catch((reason: unknown) => reason)
      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({
        message: expect.stringContaining('modo demo'),
      })
      expect(api.errorMessage(error)).toContain('VITE_DEMO_MODE')
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
