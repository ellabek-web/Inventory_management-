import { useEffect, useState } from 'react'
import { api, type UserRecord } from '../api'

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')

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

  return (
    <div className="resource-page">
      <div className="resource-toolbar"><div><p className="eyebrow">TEAM / {users.length} ACCOUNTS</p><h2>User management</h2></div><button className="button primary" onClick={() => setShowForm(!showForm)}>{showForm ? 'Close form' : '+ Add staff'}</button></div>
      {showForm && <section className="panel create-form"><div className="panel-heading"><div><p className="eyebrow">NEW ACCOUNT</p><h3>Create staff account</h3></div><span className="panel-icon">+</span></div><div className="form-grid"><label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Password<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label></div><div className="form-actions"><button className="button primary" onClick={() => void createStaff()}>Create staff</button></div></section>}
      {error && <div className="alert error">{error}</div>}
      <section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Created</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><div className="entity-cell"><span className="avatar light-avatar">{user.email.slice(0, 1)}</span><strong>{user.email}</strong></div></td><td><button className="role-pill" onClick={() => void toggleRole(user)}>{user.role}</button></td><td>{new Date(user.createdAtUtc).toLocaleDateString()}</td><td><span className={`status-badge ${user.isActive ? 'success' : 'muted'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => void toggleActive(user)}>{user.isActive ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table>{users.length === 0 && <div className="empty-state"><strong>No users found</strong></div>}</div></section>
    </div>
  )
}

