import { useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'

const navigation = [
  { label: 'Overview', path: '/', icon: '⌂' },
  { label: 'Products', path: '/products', icon: '◈' },
  { label: 'Warehouses', path: '/warehouses', icon: '▦' },
  { label: 'Suppliers', path: '/suppliers', icon: '◎' },
  { label: 'Customers', path: '/customers', icon: '◉' },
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
  const tenantLabel = (user?.businessName?.trim() || 'WORKSPACE').toUpperCase()

  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)

  function openPasswordModal() {
    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setPasswordError('')
    setPasswordSuccess('')
    setShowPasswordModal(true)
  }

  async function submitChangePassword(event: FormEvent) {
    event.preventDefault()
    if (passwordForm.newPassword.length < 12) {
      setPasswordError('New password must be at least 12 characters long.')
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation do not match.')
      return
    }

    setPasswordSaving(true)
    setPasswordError('')
    try {
      const result = await api.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      })
      setPasswordSuccess(result.message)
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (requestError) {
      setPasswordError(requestError instanceof Error ? requestError.message : 'Unable to change password.')
    } finally {
      setPasswordSaving(false)
    }
  }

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
            type="button"
            className="text-button"
            onClick={openPasswordModal}
          >
            Change password
          </button>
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
            <p className="eyebrow">{tenantLabel} / {currentLabel.toUpperCase()}</p>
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
      {showPasswordModal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPasswordModal(false)
          }}
        >
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="change-password-title" onSubmit={(event) => void submitChangePassword(event)}>
            <div className="modal-heading">
              <div>
                <p className="eyebrow">ACCOUNT SECURITY</p>
                <h3 id="change-password-title">Change password</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowPasswordModal(false)}
                aria-label="Close change password form"
              >
                ×
              </button>
            </div>
            <p className="modal-subtitle">Use at least 12 characters for your new password.</p>
            <div className="modal-form">
              <label>
                Current password
                <input
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })}
                  required
                  autoFocus
                />
              </label>
              <label>
                New password
                <input
                  type="password"
                  minLength={12}
                  value={passwordForm.newPassword}
                  onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
                  required
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  minLength={12}
                  value={passwordForm.confirmPassword}
                  onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })}
                  required
                />
              </label>
            </div>
            {passwordError && <div className="alert error">{passwordError}</div>}
            {passwordSuccess && <div className="alert success">{passwordSuccess}</div>}
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setShowPasswordModal(false)}>
                Close
              </button>
              <button type="submit" className="button primary" disabled={passwordSaving}>
                {passwordSaving ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

