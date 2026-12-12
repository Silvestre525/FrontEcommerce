import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { DEMO_MODE } from '../../lib/catalog'
import {
  confirmEmailVerification,
  confirmPasswordReset,
  requestPasswordReset,
} from '../../lib/account-api'
import {
  AuthShell,
  EmailRequestSuccess,
  Field,
  RequestError,
} from './FormParts'
import { emailSchema, passwordSchema, type PasswordValues } from './schemas'
import { useSession } from './session'
import { applyFieldErrors, useRequest, useServerErrorFocus } from './useRequest'

export function PasswordResetPage() {
  const task = useRequest()
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(emailSchema) })
  useServerErrorFocus(errors, isSubmitting || task.busy, setFocus)
  async function submit({ email }: { email: string }) {
    const result = await task.run((signal) =>
      requestPasswordReset(email, signal),
    )
    if (result.ok) {
      reset()
      setSent(true)
    } else applyFieldErrors(result.error, setError, { email: 'email' })
  }
  return (
    <AuthShell
      title="Volvé a tu espacio."
      description="Ingresá el correo de tu cuenta para solicitar un enlace de recuperación."
    >
      {sent ? (
        <EmailRequestSuccess />
      ) : (
        <>
          <RequestError error={task.error} />
          <form
            className="account-form"
            noValidate
            onSubmit={handleSubmit(submit)}
          >
            <fieldset disabled={DEMO_MODE || task.busy}>
              <Field
                id="reset-email"
                label="Correo electrónico"
                type="email"
                autoComplete="email"
                maxLength={254}
                error={errors.email?.message}
                {...register('email')}
              />
              <button
                className="button button-blue form-submit"
                disabled={DEMO_MODE || task.blocked}
                type="submit"
              >
                {task.busy ? 'Solicitando enlace…' : 'Solicitar enlace'}
              </button>
            </fieldset>
          </form>
        </>
      )}
      <p className="auth-switch">
        <Link className="text-link" to="/ingresar">
          Volver a ingresar
        </Link>
      </p>
    </AuthShell>
  )
}

function useEmailLink() {
  const location = useLocation()
  const navigate = useNavigate()
  const [link] = useState(() => {
    const query = new URLSearchParams(location.search)
    const uid = query.get('uid') || ''
    const token = query.get('token') || ''
    return /^[A-Za-z0-9_-]{1,128}$/.test(uid) &&
      /^[A-Za-z0-9_-]{1,256}$/.test(token)
      ? { uid, token }
      : null
  })
  useEffect(() => {
    if (location.search)
      navigate(
        { pathname: location.pathname, search: '', hash: '' },
        { replace: true },
      )
  }, [location.pathname, location.search, navigate])
  return link
}

function MissingLink() {
  return (
    <div className="form-message" role="alert">
      <p>
        El enlace no está disponible en esta pestaña. Abrí nuevamente el enlace
        completo del correo. Si ya venció, solicitá uno nuevo.
      </p>
    </div>
  )
}

export function PasswordConfirmPage() {
  const link = useEmailLink()
  const task = useRequest()
  const [done, setDone] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema) })
  useServerErrorFocus(errors, isSubmitting || task.busy, setFocus)
  async function submit(values: PasswordValues) {
    if (!link) return
    const result = await task.run((signal) =>
      confirmPasswordReset(
        { ...link, new_password: values.new_password },
        signal,
      ),
    )
    reset()
    if (result.ok) {
      useSession
        .getState()
        .end(
          'Tu contraseña fue actualizada. Iniciá sesión con la nueva contraseña.',
        )
      setDone(true)
    } else
      applyFieldErrors(result.error, setError, { new_password: 'new_password' })
  }
  return (
    <AuthShell
      title="Una nueva contraseña."
      description="Elegí una contraseña segura para volver a ingresar."
    >
      {done ? (
        <div className="confirmation-success" role="status">
          <CheckCircle2 size={30} aria-hidden="true" />
          <h2>Contraseña actualizada.</h2>
          <p>
            Las sesiones anteriores fueron revocadas. Ingresá con tu nueva
            contraseña.
          </p>
          <Link className="button button-blue" to="/ingresar">
            Ingresar
          </Link>
        </div>
      ) : !link ? (
        <MissingLink />
      ) : (
        <>
          <RequestError error={task.error} />
          <form
            className="account-form"
            noValidate
            onSubmit={handleSubmit(submit)}
          >
            <fieldset disabled={DEMO_MODE || task.busy}>
              <Field
                id="new-password"
                label="Nueva contraseña"
                type="password"
                autoComplete="new-password"
                maxLength={4096}
                hint="Usá al menos 8 caracteres; el servidor comprobará su seguridad."
                error={errors.new_password?.message}
                {...register('new_password')}
              />
              <Field
                id="new-password-confirm"
                label="Repetir contraseña"
                type="password"
                autoComplete="new-password"
                maxLength={4096}
                error={errors.confirmation?.message}
                {...register('confirmation')}
              />
              <button
                className="button button-blue form-submit"
                type="submit"
                disabled={DEMO_MODE || task.blocked}
              >
                {task.busy ? 'Actualizando…' : 'Actualizar contraseña'}
              </button>
            </fieldset>
          </form>
        </>
      )}
      {!done && (
        <p className="auth-switch">
          <Link className="text-link" to="/password-reset/">
            Solicitar otro enlace
          </Link>
        </p>
      )}
    </AuthShell>
  )
}

export function EmailConfirmPage() {
  const link = useEmailLink()
  const task = useRequest()
  const client = useQueryClient()
  const [done, setDone] = useState(false)
  async function confirm() {
    if (!link) return
    const result = await task.run((signal) =>
      confirmEmailVerification(link, signal),
    )
    if (result.ok) {
      setDone(true)
      void client.invalidateQueries({ queryKey: ['private', 'profile'] })
    }
  }
  return (
    <AuthShell
      title="Confirmá que sos vos."
      description="Verificá el correo de tu cuenta con una acción explícita."
    >
      {done ? (
        <div className="confirmation-success" role="status">
          <CheckCircle2 size={30} aria-hidden="true" />
          <h2>Correo verificado.</h2>
          <p>El correo asociado a este enlace quedó verificado.</p>
          <Link className="button button-blue" to="/cuenta">
            Ir a mi cuenta
          </Link>
        </div>
      ) : !link ? (
        <MissingLink />
      ) : (
        <>
          <RequestError error={task.error} />
          <p className="verification-explainer">
            Abrir esta página no modifica tu cuenta. Presioná el botón para
            confirmar el correo; el servidor validará que el enlace sea vigente.
          </p>
          <button
            type="button"
            className="button button-blue form-submit"
            disabled={DEMO_MODE || task.blocked}
            onClick={() => void confirm()}
          >
            {task.busy ? 'Verificando…' : 'Confirmar mi correo'}
          </button>
        </>
      )}
    </AuthShell>
  )
}
