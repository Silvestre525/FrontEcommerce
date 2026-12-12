import { describe, expect, it } from 'vitest'
import { formatPrice, priceToCents } from './money'

describe('integer-cent monetary helpers', () => {
  it.each([
    ['0', 0],
    ['0.01', 1],
    ['0.10', 10],
    ['0.29', 29],
    ['1.1', 110],
    ['123456.78', 12345678],
    ['90071992547409.91', Number.MAX_SAFE_INTEGER],
  ])('converts %s exactly', (price, cents) => {
    expect(priceToCents(price)).toBe(cents)
  })

  it.each([
    '',
    ' ',
    '-1',
    '+1',
    '1,99',
    '1.001',
    'NaN',
    'Infinity',
    '1e3',
    '.50',
    '1.',
    '90071992547409.92',
  ])('rejects malformed or unsafe price %s', (price) => {
    expect(() => priceToCents(price)).toThrow()
  })

  it('formats ARS with Argentine separators and two decimals', () => {
    expect(formatPrice('1234.56').replace(/\s/g, '')).toBe('$1.234,56')
    expect(formatPrice(0.1).replace(/\s/g, '')).toBe('$0,10')
    expect(formatPrice('90071992547409.91').replace(/\s/g, '')).toBe(
      '$90.071.992.547.409,91',
    )
  })

  it('does not round floating-point artifacts silently', () => {
    expect(() => formatPrice(0.1 + 0.2)).toThrow()
    expect(() => priceToCents(1 as unknown as string)).toThrow()
  })
})
