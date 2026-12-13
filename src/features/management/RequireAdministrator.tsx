import { Link, Outlet } from 'react-router-dom'
import { useProfile } from '../auth/useProfile'
import { RequestError } from '../auth/FormParts'

export function RequireAdministrator() {
  const profile = useProfile()
  if (profile.isPending)
    return (
      <section className="container management" role="status">
        Comprobando permisos de gestión…
      </section>
    )
  if (profile.isError)
    return (
      <section className="container management">
        <RequestError error={profile.error} />
        <button
          className="button button-outline"
          onClick={() => void profile.refetch()}
          disabled={profile.isFetching}
        >
          Volver a comprobar permisos
        </button>
      </section>
    )
  if (!profile.data?.groups.includes('Administrador'))
    return (
      <section className="container not-found">
        <h1>Esta sección es para administradores.</h1>
        <p>
          Tu cuenta no tiene permisos de gestión. La API verifica también los
          permisos de cada operación.
        </p>
        <Link className="button button-blue" to="/cuenta">
          Ir a mi cuenta
        </Link>
      </section>
    )
  return <Outlet />
}
