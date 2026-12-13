import { useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { DEMO_MODE } from '../../lib/catalog'
import {
  errorMessage,
  getCities,
  getCountries,
  getProvinces,
  registerAccount,
  type LocationOption,
} from '../../lib/account-api'
import { AuthShell, Field, RequestError } from './FormParts'
import { registrationSchema, type RegistrationValues } from './schemas'
import { safeReturnTo, useSession } from './session'
import { applyFieldErrors, useRequest, useServerErrorFocus } from './useRequest'
import type { UseFormRegisterReturn } from 'react-hook-form'

function LocationSelect({
  id,
  label,
  options,
  loading,
  disabled,
  error,
  registration,
}: {
  id: string
  label: string
  options: LocationOption[] | undefined
  loading: boolean
  disabled: boolean
  error?: string
  registration: UseFormRegisterReturn
}) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        {...registration}
        disabled={disabled || loading}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <option value="">
          {loading ? 'Cargando…' : `Elegí ${label.toLowerCase()}`}
        </option>
        {options?.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

export function RegisterPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeReturnTo(params.get('next'))
  const { token, start } = useSession()
  const task = useRequest()
  const {
    register,
    handleSubmit,
    control,
    resetField,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { country: '', province: '', city: '' },
  })
  useServerErrorFocus(errors, isSubmitting || task.busy, setFocus)
  const country = useWatch({ control, name: 'country' })
  const province = useWatch({ control, name: 'province' })
  const countries = useQuery({
    queryKey: ['geo', 'countries'],
    queryFn: ({ signal }) => getCountries(signal),
    enabled: !DEMO_MODE,
    staleTime: 600_000,
  })
  const provinces = useQuery({
    queryKey: ['geo', 'provinces', country],
    queryFn: ({ signal }) => getProvinces(Number(country), signal),
    enabled: !!country && !DEMO_MODE,
    staleTime: 600_000,
  })
  const cities = useQuery({
    queryKey: ['geo', 'cities', province],
    queryFn: ({ signal }) => getCities(Number(province), signal),
    enabled: !!province && !DEMO_MODE,
    staleTime: 600_000,
  })
  if (token) return <Navigate to={next} replace />
  async function submit(values: RegistrationValues) {
    const result = await task.run((signal) =>
      registerAccount(
        {
          username: values.username,
          email: values.email,
          password: values.password,
          persona: {
            name: values.name,
            last_name: values.last_name,
            dni: values.dni,
            city: Number(values.city),
          },
        },
        signal,
      ),
    )
    resetField('password')
    resetField('confirmation')
    if (result.ok) {
      start(result.data.token, result.data.user_id)
      navigate(next, { replace: true })
    } else
      applyFieldErrors(result.error, setError, {
        username: 'username',
        email: 'email',
        password: 'password',
        'persona.name': 'name',
        'persona.last_name': 'last_name',
        'persona.dni': 'dni',
        'persona.city': 'city',
      })
  }
  const geoFailure = countries.error || provinces.error || cities.error
  const noLocations =
    !DEMO_MODE &&
    ((countries.isSuccess && !countries.data.length) ||
      (country && provinces.isSuccess && !provinces.data.length) ||
      (province && cities.isSuccess && !cities.data.length))
  return (
    <AuthShell
      title="Hacé lugar para vos."
      description="Creá tu cuenta para preparar tus próximos pedidos."
      wide
    >
      <RequestError error={task.error} />
      {geoFailure && (
        <div className="form-message form-message-error" role="alert">
          <p>
            No pudimos cargar tu ubicación. {errorMessage(geoFailure)}{' '}
            <button
              className="text-link"
              type="button"
              onClick={() => {
                if (countries.isError) void countries.refetch()
                if (provinces.isError) void provinces.refetch()
                if (cities.isError) void cities.refetch()
              }}
            >
              Volver a cargar ubicaciones
            </button>
          </p>
        </div>
      )}
      {noLocations && (
        <div className="form-message" role="status">
          <p>
            No hay ubicaciones disponibles para esta selección. Elegí otra o
            volvé más tarde; no podemos registrar una ciudad inventada.
          </p>
        </div>
      )}
      <form className="account-form" noValidate onSubmit={handleSubmit(submit)}>
        <fieldset disabled={DEMO_MODE || task.busy}>
          <legend>Tus datos</legend>
          <div className="form-row">
            <Field
              id="register-name"
              label="Nombre"
              autoComplete="given-name"
              maxLength={150}
              error={errors.name?.message}
              {...register('name')}
            />
            <Field
              id="register-lastname"
              label="Apellido"
              autoComplete="family-name"
              maxLength={150}
              error={errors.last_name?.message}
              {...register('last_name')}
            />
          </div>
          <Field
            id="register-dni"
            label="Documento"
            maxLength={40}
            error={errors.dni?.message}
            {...register('dni')}
          />
          <div className="form-row">
            <LocationSelect
              id="register-country"
              label="País"
              options={countries.data}
              loading={countries.isFetching}
              disabled={DEMO_MODE}
              error={errors.country?.message}
              registration={register('country', {
                onChange: () => {
                  resetField('province')
                  resetField('city')
                },
              })}
            />
            <LocationSelect
              id="register-province"
              label="Provincia"
              options={provinces.data}
              loading={!!country && provinces.isFetching}
              disabled={!country || DEMO_MODE}
              error={errors.province?.message}
              registration={register('province', {
                onChange: () => resetField('city'),
              })}
            />
          </div>
          <LocationSelect
            id="register-city"
            label="Ciudad"
            options={cities.data}
            loading={!!province && cities.isFetching}
            disabled={!province || DEMO_MODE}
            error={errors.city?.message}
            registration={register('city')}
          />
          <div className="form-section-label">Tu acceso</div>
          <Field
            id="register-username"
            label="Usuario"
            autoComplete="username"
            maxLength={150}
            error={errors.username?.message}
            {...register('username')}
          />
          <Field
            id="register-email"
            label="Correo electrónico"
            type="email"
            autoComplete="email"
            maxLength={254}
            error={errors.email?.message}
            {...register('email')}
          />
          <Field
            id="register-password"
            label="Contraseña"
            type="password"
            autoComplete="new-password"
            hint="Al menos 8 caracteres. Evitá datos personales y contraseñas comunes; el servidor validará su seguridad."
            maxLength={4096}
            error={errors.password?.message}
            {...register('password')}
          />
          <Field
            id="register-confirm"
            label="Repetir contraseña"
            type="password"
            autoComplete="new-password"
            maxLength={4096}
            error={errors.confirmation?.message}
            {...register('confirmation')}
          />
          <p className="form-privacy">
            Estos datos se usan para identificar tu cuenta y asociar tus
            pedidos. No se guardan credenciales en el navegador.
          </p>
          <button
            className="button button-blue form-submit"
            type="submit"
            disabled={
              DEMO_MODE || task.blocked || !!geoFailure || !!noLocations
            }
          >
            {task.busy ? 'Creando cuenta…' : 'Crear mi cuenta'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </fieldset>
      </form>
      <p className="auth-switch">
        ¿Ya tenés cuenta?{' '}
        <Link
          className="text-link"
          to={`/ingresar?next=${encodeURIComponent(next)}`}
        >
          Ingresá
        </Link>
      </p>
    </AuthShell>
  )
}
