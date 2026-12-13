import { NavLink, Outlet } from 'react-router-dom'

export function ManagementLayout() {
  return (
    <section className="container management">
      <header className="management-header">
        <div>
          <h1>Gestión</h1>
          <p>Productos, existencias y pedidos de Andar.</p>
        </div>
        <nav className="management-nav" aria-label="Gestión">
          <NavLink to="/gestion" end>
            Productos
          </NavLink>
          <NavLink to="/gestion/nuevo">Nuevo producto</NavLink>
          <NavLink to="/gestion/pedidos">Pedidos</NavLink>
        </nav>
      </header>
      <Outlet />
    </section>
  )
}
