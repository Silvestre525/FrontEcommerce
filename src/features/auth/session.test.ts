import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { safeReturnTo, useSession } from './session'

const storage = {
  setItem: vi.fn(),
  getItem: vi.fn(),
  clear: vi.fn(),
  length: 0,
}
beforeEach(() => {
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('sessionStorage', storage)
  storage.setItem.mockClear()
  useSession.getState().end()
})
afterEach(() => vi.unstubAllGlobals())

describe('memory-only sessions', () => {
  it('never persists credentials and changes the cache identity on each session', () => {
    const first = useSession.getState().generation
    useSession.getState().start('a'.repeat(40))
    expect(useSession.getState().token).toBe('a'.repeat(40))
    expect(useSession.getState().generation).toBe(first + 1)
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(storage.setItem).not.toHaveBeenCalled()
    useSession.getState().end('Sesión terminada')
    expect(useSession.getState().token).toBeNull()
    expect(useSession.getState().notice).toBe('Sesión terminada')
    expect(useSession.getState().generation).toBe(first + 2)
    useSession.getState().start('b'.repeat(40))
    expect(useSession.getState().notice).toBeNull()
  })
  it.each([
    '/bolsa',
    '/cuenta',
    '/catalogo?search=remera',
    '/producto/123',
    '/catalogo#buscar',
    '/checkout',
    '/pedidos',
    '/pedidos/31',
    '/gestion',
    '/gestion/pedidos/31',
  ])('allows local return route %s', (path) =>
    expect(safeReturnTo(path)).toBe(path),
  )
  it.each([
    null,
    undefined,
    '',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/ingresar',
    '/registro',
    'javascript:alert(1)',
    '/%2f%2fevil.example',
    '/cuenta\n',
    '/cuenta/../ingresar',
    '/gestion/inexistente',
    '/cuenta con espacios',
  ])('rejects unsafe or looping return target %s', (path) =>
    expect(safeReturnTo(path)).toBe('/cuenta'),
  )
})
