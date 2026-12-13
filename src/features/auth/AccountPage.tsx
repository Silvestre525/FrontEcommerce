import { useState } from 'react'
import { CheckCircle2, LogOut, Mail, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../lib/catalog'
import { requestEmailVerification } from '../../lib/account-api'
import { EmailRequestSuccess, RequestError } from './FormParts'
import { useProfile } from './useProfile'
import { useSession } from './session'
import { useRequest } from './useRequest'
import { logoutSession } from './logoutSession'

export function AccountPage() {
  const profile = useProfile()
  const session = useSession()

  const logout = useRequest()
  const verification = useRequest()
  const [requested, setRequested] = useState(false)
  const signOut = () => logout.run(() => logoutSession())
  async function verify() {
    if (!session.token) return
    const generation = session.generation
    const result = await verification.run((signal) =>
      requestEmailVerification(session.token!, signal),
    )
    if (useSession.getState().generation !== generation) return
    if (result.ok) setRequested(true)
    else if (result.error instanceof ApiError && result.error.status === 401)
      useSession
        .getState()
        .end('Tu sesión venció. Ingresá nuevamente; tu bolsa sigue guardada.')
  }
  const data = profile.data
  return (
    <section className="container account-page">
      <div className="breadcrumb">
        <Link to="/">Inicio</Link>
        <span>/</span>
        <span>Mi cuenta</span>
      </div>
      <div className="account-heading">
        <div>
          <h1>
            {data
              ? `Hola, ${data.persona?.name || data.username}.`
              : 'Tu espacio en Andar.'}
          </h1>
          <p>Tu cuenta, con lo importante a mano.</p>
          <Link className="text-link" to="/pedidos">
            Ver mis pedidos
          </Link>
        </div>
        <button
          className="button button-outline"
          type="button"
          disabled={logout.blocked}
          onClick={() => void signOut()}
        >
          <LogOut size={17} aria-hidden="true" />
          {logout.busy ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </div>
      {profile.isPending ? (
        <div className="account-loading" role="status">
          Cargando tus datos…
        </div>
      ) : profile.isError ? (
        <>
          <RequestError error={profile.error} />
          <button
            className="button button-outline"
            type="button"
            onClick={() => void profile.refetch()}
            disabled={profile.isFetching}
          >
            Volver a cargar perfil
          </button>
        </>
      ) : (
        data && (
          <div className="account-grid">
            <section
              className="account-details"
              aria-labelledby="personal-data-title"
            >
              <div className="account-section-heading">
                <ShieldCheck size={20} aria-hidden="true" />
                <h2 id="personal-data-title">Tus datos</h2>
              </div>
              <dl className="profile-data">
                <div>
                  <dt>Usuario</dt>
                  <dd>{data.username}</dd>
                </div>
                <div>
                  <dt>Correo electrónico</dt>
                  <dd>{data.email || 'Sin correo registrado'}</dd>
                </div>
                <div>
                  <dt>Nombre</dt>
                  <dd>{data.persona?.name || 'Sin completar'}</dd>
                </div>
                <div>
                  <dt>Apellido</dt>
                  <dd>{data.persona?.last_name || 'Sin completar'}</dd>
                </div>
                <div>
                  <dt>Documento</dt>
                  <dd>{data.persona?.dni || 'Sin completar'}</dd>
                </div>
              </dl>
              <p className="account-help">
                Los datos se muestran en modo lectura. La edición no está
                disponible en esta versión.
              </p>
              {data.groups.includes('Administrador') && (
                <p className="account-help">
                  Tu cuenta tiene rol de administrador.{' '}
                  <Link className="text-link" to="/gestion">
                    Abrir gestión de productos y pedidos
                  </Link>
                </p>
              )}
            </section>
            <section
              className="account-verification"
              aria-labelledby="verification-title"
            >
              <div className="account-section-heading">
                {data.email_verified ? (
                  <CheckCircle2 size={21} aria-hidden="true" />
                ) : (
                  <Mail size={21} aria-hidden="true" />
                )}
                <h2 id="verification-title">Tu correo</h2>
              </div>
              <span
                className={
                  data.email_verified
                    ? 'verification-badge verified'
                    : 'verification-badge'
                }
              >
                {data.email_verified
                  ? 'Verificado'
                  : 'Pendiente de verificación'}
              </span>
              <p>
                {data.email_verified
                  ? 'Tu correo ya está verificado. No necesitás realizar otra acción.'
                  : 'Podés solicitar un enlace para verificar el correo registrado. Por ahora no es un requisito para ingresar ni comprar.'}
              </p>
              {!data.email_verified && (
                <>
                  <RequestError error={verification.error} />
                  {requested ? (
                    <EmailRequestSuccess />
                  ) : (
                    <button
                      className="button button-blue"
                      type="button"
                      disabled={verification.blocked || !data.email}
                      onClick={() => void verify()}
                    >
                      {verification.busy
                        ? 'Solicitando enlace…'
                        : 'Solicitar verificación'}
                    </button>
                  )}
                </>
              )}
              <div className="account-session-note">
                <h3>Tu sesión es temporal</h3>
                <p>
                  Al recargar o cerrar esta página tendrás que ingresar otra
                  vez. Cerrar sesión revoca el token compartido por tus
                  clientes; el cierre afecta también a las sesiones que lo estén
                  usando.
                </p>
              </div>
              <Link className="text-link" to="/password-reset/">
                Solicitar cambio de contraseña
              </Link>
            </section>
          </div>
        )
      )}
    </section>
  )
}
