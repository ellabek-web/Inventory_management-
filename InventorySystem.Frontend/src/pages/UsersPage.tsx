import { useEffect, useState, type FormEvent } from 'react'
import { api, type UserRecord } from '../api'

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [resetUser, setResetUser] = useState<UserRecord | null>(null)
  const [resetForm, setResetForm] = useState({ newPassword: '', confirmPassword: '' })
  const [resetError, setResetError] = useState('')
  const [resetSaving, setResetSaving] = useState(false)

  async function load() {
    try {
      const response = await api.users()
      setUsers(response.users)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load users.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function createStaff() {
    try {
      await api.createStaff(form)
      setForm({ email: '', password: '' })
      setShowForm(false)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create staff account.')
    }
  }

  async function toggleActive(user: UserRecord) {
    try {
      await api.setUserActive(user.id, !user.isActive)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update user.')
    }
  }

  async function toggleRole(user: UserRecord) {
    try {
      await api.updateUserRole(user.id, user.role === 'Admin' ? 'Staff' : 'Admin')
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update role.')
    }
  }

  function openResetModal(user: UserRecord) {
    setResetUser(user)
    setResetForm({ newPassword: '', confirmPassword: '' })
    setResetError('')
    setNotice('')
  }

  async function submitResetPassword(event: FormEvent) {
    event.preventDefault()
    if (!resetUser) return

    if (resetForm.newPassword.length < 8) {
      setResetError('New password must be at least 8 characters long.')
      return
    }
    if (resetForm.newPassword !== resetForm.confirmPassword) {
      setResetError('New password and confirmation do not match.')
      return
    }

    setResetSaving(true)
    setResetError('')
    try {
      const result = await api.resetUserPassword(resetUser.id, resetForm.newPassword)
      setNotice(result.message)
      setResetUser(null)
    } catch (requestError) {
      setResetError(requestError instanceof Error ? requestError.message : 'Unable to reset password.')
    } finally {
      setResetSaving(false)
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar"><div><p className="eyebrow">TEAM / {users.length} ACCOUNTS</p><h2>User management</h2></div><button className="button primary" onClick={() => setShowForm(!showForm)}>{showForm ? 'Close form' : '+ Add staff'}</button></div>
      {showForm && <section className="panel create-form"><div className="panel-heading"><div><p className="eyebrow">NEW ACCOUNT</p><h3>Create staff account</h3></div><span className="panel-icon">+</span></div><div className="form-grid"><label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Password<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label></div><div className="form-actions"><button className="button primary" onClick={() => void createStaff()}>Create staff</button></div></section>}
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}
      <section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Created</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><div className="entity-cell"><span className="avatar light-avatar">{user.email.slice(0, 1)}</span><strong>{user.email}</strong></div></td><td><button className="role-pill" onClick={() => void toggleRole(user)}>{user.role}</button></td><td>{new Date(user.createdAtUtc).toLocaleDateString()}</td><td><span className={`status-badge ${user.isActive ? 'success' : 'muted'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td><td><div className="action-group"><button className="text-button" onClick={() => void toggleActive(user)}>{user.isActive ? 'Deactivate' : 'Activate'}</button><button className="text-button" onClick={() => openResetModal(user)}>Reset password</button></div></td></tr>)}</tbody></table>{users.length === 0 && <div className="empty-state"><strong>No users found</strong></div>}</div></section>
      {resetUser && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setResetUser(null)
          }}
        >
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="reset-password-title" onSubmit={(event) => void submitResetPassword(event)}>
            <div className="modal-heading">
              <div>
                <p className="eyebrow">USER SECURITY</p>
                <h3 id="reset-password-title">Reset password</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setResetUser(null)}
                aria-label="Close reset password form"
              >
                ×
              </button>
            </div>
            <p className="modal-subtitle">Set a new password for <strong>{resetUser.email}</strong> (minimum 8 characters).</p>
            <div className="modal-form">
              <label>
                New password
                <input
                  type="password"
                  minLength={8}
                  value={resetForm.newPassword}
                  onChange={(event) => setResetForm({ ...resetForm, newPassword: event.target.value })}
                  required
                  autoFocus
                />
              </label>
              <label>
                Confirm password
                <input
                  type="password"
                  minLength={8}
                  value={resetForm.confirmPassword}
                  onChange={(event) => setResetForm({ ...resetForm, confirmPassword: event.target.value })}
                  required
                />
              </label>
            </div>
            {resetError && <div className="alert error">{resetError}</div>}
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setResetUser(null)}>Cancel</button>
              <button type="submit" className="button primary" disabled={resetSaving}>
                {resetSaving ? 'Resetting…' : 'Reset password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

