import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Field, EmailRequestSuccess } from './FormParts'

describe('account controls', () => {
  it('labels passwords, toggles visibility and links errors', () => {
    render(
      <Field
        id="password"
        label="Contraseña"
        type="password"
        error="Usá una contraseña segura."
      />,
    )
    const input = screen.getByLabelText('Contraseña', { exact: true })
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('aria-describedby', 'password-error')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(input).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(input).toHaveAttribute('type', 'password')
  })
  it('does not claim mail delivery or account existence', () => {
    render(<EmailRequestSuccess />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Si la cuenta y la configuración de correo lo permiten',
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'no confirma que el mensaje haya sido entregado',
    )
  })
})
