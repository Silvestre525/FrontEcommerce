import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Menu,
  Search,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react'
import {
  Link,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { DEMO_MODE } from '../lib/catalog'
import { useCart } from '../features/cart/store'
import { HomePage, CatalogPage } from '../features/catalog/CatalogPages'
import { ProductPage } from '../features/catalog/ProductPage'
import { CartPage } from '../features/cart/CartPage'
import { LoginPage } from '../features/auth/LoginPage'
import { RegisterPage } from '../features/auth/RegisterPage'
import { AccountPage } from '../features/auth/AccountPage'
import {
  PasswordResetPage,
  PasswordConfirmPage,
  EmailConfirmPage,
} from '../features/auth/EmailPages'
import {
  RequireSession,
  SessionBoundary,
} from '../features/auth/SessionBoundary'
import { useSession } from '../features/auth/session'
const CheckoutPage = lazy(() =>
  import('../features/checkout/CheckoutPage').then((module) => ({
    default: module.CheckoutPage,
  })),
)
const OrdersPage = lazy(() =>
  import('../features/orders').then((module) => ({
    default: module.OrdersPage,
  })),
)
const OrderDetailPage = lazy(() =>
  import('../features/orders').then((module) => ({
    default: module.OrderDetailPage,
  })),
)
const ManagementLayout = lazy(() =>
  import('../features/management').then((module) => ({
    default: module.ManagementLayout,
  })),
)
const ManagementProductsPage = lazy(() =>
  import('../features/management').then((module) => ({
    default: module.ManagementProductsPage,
  })),
)
const ProductEditorPage = lazy(() =>
  import('../features/management').then((module) => ({
    default: module.ProductEditorPage,
  })),
)
import { RequireAdministrator } from '../features/management/RequireAdministrator'

function RouteFocus() {
  const { pathname } = useLocation()
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current !== pathname) {
      previous.current = pathname
      window.scrollTo({ top: 0, behavior: 'instant' })
      document
        .querySelector<HTMLElement>('#main-content')
        ?.focus({ preventScroll: true })
    }
  }, [pathname])
  return null
}

function Header() {
  const [open, setOpen] = useState(false)
  const token = useSession((state) => state.token)
  const menuButton = useRef<HTMLButtonElement>(null)
  const count = useCart((state) =>
    state.items.reduce((sum, item) => sum + item.quantity, 0),
  )
  const location = useLocation()
  const close = () => setOpen(false)
  function closeAndFocusMenu() {
    close()
    menuButton.current?.focus()
  }
  return (
    <>
      <div className="top-line">
        <span>Ropa, zapatillas y accesorios. A tu manera.</span>
        <span className="top-line-right">Hecho para tu día a día</span>
      </div>
      <header
        className="site-header"
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') {
            event.preventDefault()
            closeAndFocusMenu()
          }
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) close()
        }}
      >
        <Link
          to="/"
          className="brand"
          aria-label="Andar, inicio"
          onClick={close}
        >
          andar<span className="brand-dot">.</span>
        </Link>
        <nav className="desktop-nav" aria-label="Navegación principal">
          <NavLink to="/" end>
            Inicio
          </NavLink>
          <NavLink to="/catalogo">Explorar catálogo</NavLink>
          <Link to="/catalogo?search=zapatillas">
            Zapatillas
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </nav>
        <div className="header-actions">
          <Link
            to="/catalogo#buscar"
            className="icon-button desktop-search"
            aria-label="Buscar productos"
          >
            <Search size={21} />
          </Link>
          <Link
            to={token ? '/cuenta' : '/ingresar'}
            className="icon-button account-link"
            aria-label={token ? 'Mi cuenta' : 'Ingresar a mi cuenta'}
            onClick={close}
          >
            <UserRound size={21} aria-hidden="true" />
          </Link>
          <NavLink to="/bolsa" className="bag-link" onClick={close}>
            <ShoppingBag size={21} aria-hidden="true" />
            <span className="bag-label">Bolsa</span>
            <span className="bag-count">{count}</span>
            <span className="sr-only">
              {count === 1 ? 'artículo' : 'artículos'}
            </span>
          </NavLink>
          <button
            ref={menuButton}
            className="icon-button mobile-toggle"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>
        <nav
          id="mobile-navigation"
          className="mobile-nav"
          aria-label="Navegación móvil"
          hidden={!open}
        >
          <Link to="/" onClick={closeAndFocusMenu}>
            Inicio
          </Link>
          <Link to="/catalogo" onClick={closeAndFocusMenu}>
            Explorar catálogo
          </Link>
          <Link to="/catalogo?search=zapatillas" onClick={closeAndFocusMenu}>
            Zapatillas
          </Link>
          <Link to="/bolsa" onClick={closeAndFocusMenu}>
            Mi bolsa
          </Link>
          <Link
            to={token ? '/cuenta' : '/ingresar'}
            onClick={closeAndFocusMenu}
          >
            {token ? 'Mi cuenta' : 'Ingresar'}
          </Link>
        </nav>
      </header>
      {DEMO_MODE && (
        <div className="demo-notice" role="note">
          <span className="demo-dot" />
          Modo demostración · Productos, precios e imágenes de ejemplo. No se
          realizan compras.
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {location.pathname === '/bolsa' ? 'Mi bolsa' : 'Tienda Andar'}
      </span>
    </>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div>
          <Link className="brand" to="/">
            andar<span className="brand-dot">.</span>
          </Link>
          <p>
            Menos reglas.
            <br />
            Más vos.
          </p>
        </div>
        <div className="footer-nav">
          <h2>Encontrá tu próxima combinación</h2>
          <Link to="/catalogo">
            Explorar todo <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/bolsa">Ver mi bolsa</Link>
        </div>
        <div className="footer-note">
          <p>
            Una selección de ropa,
            <br />
            zapatillas y accesorios
            <br />
            para moverte a tu manera.
          </p>
          <span>Argentina · Precios en ARS</span>
        </div>
      </div>
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} Andar. Nombre de marca provisional.
        </span>
        <span>Fotografía editorial de referencia · Unsplash</span>
      </div>
    </footer>
  )
}

function Layout() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      <RouteFocus />
      <SessionBoundary />
      <Header />
      <main id="main-content" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="container detail-loading" role="status">
              Cargando pantalla…
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </>
  )
}

function NotFound() {
  return (
    <section className="container not-found">
      <span className="error-number">404</span>
      <h1>Nos salimos del camino.</h1>
      <p>
        Esta página no existe. Tu próxima combinación puede estar en el
        catálogo.
      </p>
      <Link className="button button-dark" to="/catalogo">
        Explorar catálogo <ArrowUpRight size={18} />
      </Link>
    </section>
  )
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="catalogo" element={<CatalogPage />} />
        <Route path="producto/:id" element={<ProductPage />} />
        <Route path="bolsa" element={<CartPage />} />
        <Route path="ingresar" element={<LoginPage />} />
        <Route path="registro" element={<RegisterPage />} />
        <Route path="password-reset" element={<PasswordResetPage />} />
        <Route
          path="password-reset/confirm"
          element={<PasswordConfirmPage />}
        />
        <Route
          path="email-verification/confirm"
          element={<EmailConfirmPage />}
        />
        <Route element={<RequireSession />}>
          <Route path="cuenta" element={<AccountPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="pedidos" element={<OrdersPage />} />
          <Route path="pedidos/:id" element={<OrderDetailPage />} />
          <Route element={<RequireAdministrator />}>
            <Route path="gestion" element={<ManagementLayout />}>
              <Route index element={<ManagementProductsPage />} />
              <Route path="nuevo" element={<ProductEditorPage />} />
              <Route path="productos/:id" element={<ProductEditorPage />} />
              <Route path="pedidos" element={<OrdersPage administrative />} />
              <Route
                path="pedidos/:id"
                element={<OrderDetailPage administrative />}
              />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
