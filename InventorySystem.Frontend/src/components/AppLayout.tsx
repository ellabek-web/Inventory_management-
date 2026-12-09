import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

const navigation = [
  { label: 'Overview', path: '/', icon: '⌂' },
  { label: 'Products', path: '/products', icon: '◈' },
  { label: 'Warehouses', path: '/warehouses', icon: '▦' },
  { label: 'Purchases', path: '/purchases', icon: '↓' },
  { label: 'Sales', path: '/sales', icon: '↑' },
  { label: 'Stock control', path: '/stock', icon: '⇄' },
  { label: 'Reports', path: '/reports', icon: '⌁' },
  { label: 'Users', path: '/users', icon: '+', adminOnly: true },
]

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const currentLabel =
    navigation.find((item) => item.path === location.pathname)?.label ?? 'Workspace'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="brand">
            <div className="brand-mark">IS</div>
            <div>
              <strong>InventoryOS</strong>
              <span>Operations console</span>
            </div>
          </div>
          <button
            type="button"
            className="mobile-logout-button"
            onClick={() => {
              logout()
              navigate('/login')
            }}
          >
            Sign out ↗
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="primary-nav">
          {navigation.filter((item) => !item.adminOnly || user?.role === 'Admin').map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="secure-note">
            <span className="status-dot" />
            API connected
          </div>
          <button
            className="user-card"
            onClick={() => {
              logout()
              navigate('/login')
            }}
          >
            <span className="avatar">{user?.email.slice(0, 1).toUpperCase()}</span>
            <span className="user-details">
              <strong>{user?.email}</strong>
              <small>{user?.role} account · Sign out</small>
            </span>
            <span className="logout-icon">↗</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">ELIAS PLC / {currentLabel.toUpperCase()}</p>
            <h1>{currentLabel}</h1>
          </div>
          <div className="topbar-meta">
            <span className="live-pill"><span className="status-dot" /> Live data</span>
            <span className="date-label">{new Date().toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}</span>
          </div>
        </header>
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

