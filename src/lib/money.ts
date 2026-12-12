const ars = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Parse decimal ARS amounts without floating-point multiplication or rounding. */
export function priceToCents(price: string): number {
  if (typeof price !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(price)) {
    throw new TypeError(
      'El precio debe ser un decimal no negativo con hasta dos decimales.',
    )
  }
  const [whole, fraction = ''] = price.split('.')
  const cents = Number(`${whole}${fraction.padEnd(2, '0')}`)
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError('El precio excede el rango monetario seguro.')
  }
  return cents
}

export function formatPrice(price: string | number): string {
  const cents = priceToCents(typeof price === 'number' ? String(price) : price)
  // Format the integer part separately to preserve cents even near MAX_SAFE_INTEGER.
  return ars
    .formatToParts(BigInt(Math.floor(cents / 100)))
    .map((part) =>
      part.type === 'fraction'
        ? String(cents % 100).padStart(2, '0')
        : part.value,
    )
    .join('')
}
