import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { DEMO_MODE } from '../../lib/catalog'
import { loginAccount } from '../../lib/account-api'
import { AuthShell, Field, RequestError } from './FormParts'
import { loginSchema, type LoginValues } from './schemas'
import { safeReturnTo, useSession } from './session'
import { applyFieldErrors, useRequest, useServerErrorFocus } from './useRequest'

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeReturnTo(params.get('next'))
  const { token, notice, start } = useSession()
  const task = useRequest()
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })
  useServerErrorFocus(errors, isSubmitting || task.busy, setFocus)
  if (token) return <Navigate to={next} replace />
  async function submit(values: LoginValues) {
    const result = await task.run((signal) => loginAccount(values, signal))
    resetField('password')
    if (result.ok) {
      start(result.data.token, result.data.user_id)
      navigate(next, { replace: true })
    } else
      applyFieldErrors(result.error, setError, {
        username: 'username',
        password: 'password',
      })
  }
  return (
    <AuthShell
      title="Qué bueno verte."
      description="Ingresá a tu cuenta y seguí desde donde estabas."
    >
      {notice && (
        <div className="form-message" role="status">
          <p>{notice}</p>
        </div>
      )}
      <RequestError error={task.error} />
      <form className="account-form" noValidate onSubmit={handleSubmit(submit)}>
        <fieldset disabled={DEMO_MODE || task.busy}>
          <Field
            id="login-username"
            label="Usuario"
            autoComplete="username"
            maxLength={150}
            error={errors.username?.message}
            {...register('username')}
          />
          <Field
            id="login-password"
            label="Contraseña"
            type="password"
            autoComplete="current-password"
            maxLength={4096}
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="form-secondary-link">
            <Link className="text-link" to="/password-reset/">
              Olvidé mi contraseña
            </Link>
          </div>
          <button
            className="button button-blue form-submit"
            disabled={DEMO_MODE || task.blocked}
            type="submit"
          >
            {task.busy ? 'Ingresando…' : 'Ingresar'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </fieldset>
      </form>
      <p className="auth-switch">
        ¿Es tu primera vez?{' '}
        <Link
          className="text-link"
          to={`/registro?next=${encodeURIComponent(next)}`}
        >
          Creá tu cuenta
        </Link>
      </p>
    </AuthShell>
  )
}
