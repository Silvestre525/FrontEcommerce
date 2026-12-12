import type { Category, Product } from './catalog'
import { priceToCents } from './money'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseProduct(value: unknown): Product {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.id) ||
    (value.id as number) <= 0 ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    typeof value.price !== 'string' ||
    !(value.img === null || typeof value.img === 'string') ||
    typeof value.stock_available !== 'boolean' ||
    typeof value.color_name !== 'string' ||
    typeof value.size_name !== 'string' ||
    !Array.isArray(value.categories) ||
    !value.categories.every((category) => typeof category === 'string')
  ) {
    throw new TypeError('Producto público inválido.')
  }
  priceToCents(value.price)
  return {
    id: value.id as number,
    name: value.name,
    price: value.price,
    img: value.img,
    stock_available: value.stock_available,
    color_name: value.color_name,
    size_name: value.size_name,
    categories: [...value.categories] as string[],
  }
}

export function parseCategory(value: unknown): Category {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.id) ||
    (value.id as number) <= 0 ||
    typeof value.name !== 'string' ||
    !value.name.trim()
  ) {
    throw new TypeError('Categoría pública inválida.')
  }
  return { id: value.id as number, name: value.name }
}
