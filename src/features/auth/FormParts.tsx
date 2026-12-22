import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { DEMO_MODE } from '../../lib/catalog'
import { errorMessage } from '../../lib/account-api'

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
}
export function Field({
  label,
  error,
  hint,
  id,
  type = 'text',
  ...props
}: FieldProps) {
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className={password ? 'password-field' : 'input-field'}>
        <input
          {...props}
          id={id}
          type={password && visible ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={
            error ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
        />
        {password && (
          <button
            type="button"
            className="icon-button"
            aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function RequestError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div className="form-message form-message-error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <p>{errorMessage(error)}</p>
    </div>
  )
}

export function AuthShell({
  title,
  description,
  children,
  wide = false,
}: {
  title: string
  description: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <section className={`container auth-page ${wide ? 'auth-page-wide' : ''}`}>
      <div className="breadcrumb">
        <Link to="/">Inicio</Link>
        <span>/</span>
        <span>Tu cuenta</span>
      </div>
      <div className="auth-layout">
        <aside className="auth-story">
          <Link
            to="/catalogo"
            className="auth-story-mark"
            aria-label="a. Explorar catálogo"
          >
            a.
          </Link>
          <h2>
            Tu estilo. <br />
            Tu espacio.
          </h2>
          <p>Un lugar para vos y todo lo que te gusta llevar.</p>
          <Link className="text-link" to="/catalogo">
            Seguí explorando <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <div className="session-note">
            <ShieldCheck size={19} aria-hidden="true" />
            <p>
              Tu sesión se mantiene sólo mientras esta página está abierta. Si
              recargás, te pediremos ingresar de nuevo. Tu bolsa sigue guardada.
            </p>
          </div>
        </aside>
        <div className="auth-content">
          <h1>{title}</h1>
          <p className="auth-description">{description}</p>
          {DEMO_MODE && (
            <div className="form-message demo-account-message" role="status">
              <p>
                Las cuentas no están habilitadas en modo demostración. Iniciá
                con <code>npm run dev</code> para conectarte al backend real. No
                ingreses credenciales en esta vista de ejemplo.
              </p>
            </div>
          )}
          {children}
        </div>
      </div>
    </section>
  )
}

export function EmailRequestSuccess() {
  return (
    <div className="form-message form-message-success" role="status">
      <p>
        Si la cuenta y la configuración de correo lo permiten, recibirás un
        enlace con los próximos pasos. Revisá también el correo no deseado. Esta
        respuesta no confirma que el mensaje haya sido entregado.
      </p>
    </div>
  )
}
