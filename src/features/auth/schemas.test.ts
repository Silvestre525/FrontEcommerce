import { describe, expect, it } from 'vitest'
import { loginSchema, passwordSchema, registrationSchema } from './schemas'

const valid = {
  username: 'ana',
  email: 'Ana@example.com',
  password: 'A-safe-password-123',
  confirmation: 'A-safe-password-123',
  name: 'Ana',
  last_name: 'Pérez',
  dni: '12345678',
  country: '1',
  province: '2',
  city: '3',
}

describe('account form validation', () => {
  it('normalizes username and email but never trims passwords', () => {
    expect(
      loginSchema.parse({ username: ' ana ', password: ' password ' }),
    ).toEqual({ username: 'ana', password: ' password ' })
    expect(registrationSchema.parse(valid).email).toBe('ana@example.com')
  })
  it('requires matching passwords before any account request', () => {
    expect(
      registrationSchema.safeParse({ ...valid, confirmation: 'different' })
        .success,
    ).toBe(false)
    expect(
      passwordSchema.safeParse({
        new_password: 'A-safe-password-123',
        confirmation: 'different',
      }).success,
    ).toBe(false)
  })
  it.each(['', '0', '-1', '1.2', 'inventada'])(
    'rejects invalid city %s',
    (city) =>
      expect(registrationSchema.safeParse({ ...valid, city }).success).toBe(
        false,
      ),
  )
  it('keeps the server as the authority for password security', () => {
    expect(
      passwordSchema.safeParse({ new_password: 'short', confirmation: 'short' })
        .success,
    ).toBe(false)
    expect(
      passwordSchema.safeParse({
        new_password: 'A-safe-password-123',
        confirmation: 'A-safe-password-123',
      }).success,
    ).toBe(true)
  })
})
