import { create } from 'zustand'

interface SessionState {
  token: string | null
  userId: number | null
  generation: number
  notice: string | null
  start: (token: string, userId?: number) => void
  end: (notice?: string) => void
}

// Deliberately no persistence: browser storage must never contain credentials.
export const useSession = create<SessionState>((set) => ({
  token: null,
  userId: null,
  generation: 0,
  notice: null,
  start: (token, userId) =>
    set((state) => ({
      token,
      userId:
        userId && Number.isSafeInteger(userId) && userId > 0 ? userId : null,
      generation: state.generation + 1,
      notice: null,
    })),
  end: (notice) =>
    set((state) => ({
      token: null,
      userId: null,
      generation: state.generation + 1,
      notice: notice ?? null,
    })),
}))

export function safeReturnTo(value: string | null | undefined): string {
  if (
    !value ||
    value.includes('\\') ||
    [...value].some(
      (character) =>
        character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
    )
  )
    return '/cuenta'
  try {
    const url = new URL(value, 'https://andar.invalid')
    if (
      !value.startsWith('/') ||
      value.startsWith('//') ||
      url.origin !== 'https://andar.invalid'
    )
      return '/cuenta'
    if (
      !/^\/(?:cuenta|bolsa|catalogo|checkout|pedidos(?:\/\d+)?|gestion(?:\/(?:nuevo|productos\/\d+|pedidos(?:\/\d+)?))?|producto\/\d+)\/?$/.test(
        url.pathname,
      )
    )
      return '/cuenta'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/cuenta'
  }
}
