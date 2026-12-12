import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProductImage } from './ProductImage'

describe('ProductImage', () => {
  it('exposes accessible fallback for absent images', () => {
    render(<ProductImage src={null} alt="Campera" />)
    expect(
      screen.getByRole('img', { name: 'Campera: imagen no disponible' }),
    ).toBeInTheDocument()
  })
  it('recovers from broken remote images without looping', () => {
    render(<ProductImage src="https://example.com/photo.jpg" alt="Remera" />)
    fireEvent.error(screen.getByRole('img', { name: 'Remera' }))
    expect(
      screen.getByRole('img', { name: 'Remera: imagen no disponible' }),
    ).toBeInTheDocument()
  })
})
