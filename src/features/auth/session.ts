import { create } from 'zustand'

interface SessionState {
  token: string | null
  generation: number
  notice: string | null
  start: (token: string) => void
  end: (notice?: string) => void
}

// Deliberately no persistence: browser storage must never contain credentials.
export const useSession = create<SessionState>((set) => ({
  token: null,
  generation: 0,
  notice: null,
  start: (token) =>
    set((state) => ({ token, generation: state.generation + 1, notice: null })),
  end: (notice) =>
    set((state) => ({
      token: null,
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
    if (!/^\/(?:cuenta|bolsa|catalogo|producto\/\d+)\/?$/.test(url.pathname))
      return '/cuenta'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/cuenta'
  }
}
