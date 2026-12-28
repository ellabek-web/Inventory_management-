import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, type ContactRecord } from '../api'
import { useAuth } from '../auth'
import Pagination from '../components/Pagination'

type ContactsPageProps = {
  kind: 'suppliers' | 'customers'
}

const emptyForm = { name: '', phone: '', email: '', address: '' }

export default function ContactsPage({ kind }: ContactsPageProps) {
  const { user } = useAuth()
  const isSupplier = kind === 'suppliers'
  const singular = isSupplier ? 'supplier' : 'customer'
  const title = isSupplier ? 'Suppliers' : 'Customers'
  const canEdit = isSupplier ? user?.role === 'Admin' : Boolean(user)

  const [items, setItems] = useState<ContactRecord[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('true')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState<ContactRecord | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = isSupplier
        ? await api.suppliers({ search, isActive: activeFilter, page, pageSize: 10 })
        : await api.customers({ search, isActive: activeFilter, page, pageSize: 10 })
      setItems(res.items)
      setTotalCount(res.totalCount)
      setTotalPages(res.totalPages)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Unable to load ${kind}.`)
    }
  }, [isSupplier, kind, search, activeFilter, page])

  useEffect(() => {
    void load()
  }, [load])

  async function saveCreate(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name,
        phone: form.phone || undefined,
        email: form.email || undefined,
        address: form.address || undefined,
      }
      if (isSupplier) {
        await api.createSupplier(payload)
      } else {
        await api.createCustomer(payload)
      }
      setForm(emptyForm)
      setShowForm(false)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Unable to create ${singular}.`)
    } finally {
      setSaving(false)
    }
  }

  function openEdit(record: ContactRecord) {
    setEditing(record)
    setForm({
      name: record.name,
      phone: record.phone ?? '',
      email: record.email ?? '',
      address: record.address ?? '',
    })
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name,
        phone: form.phone || undefined,
        email: form.email || undefined,
        address: form.address || undefined,
      }
      if (isSupplier) {
        await api.updateSupplier(editing.id, payload)
      } else {
        await api.updateCustomer(editing.id, payload)
      }
      setEditing(null)
      setForm(emptyForm)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Unable to update ${singular}.`)
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(record: ContactRecord) {
    try {
      if (isSupplier) {
        await api.setSupplierActive(record.id, !record.isActive)
      } else {
        await api.setCustomerActive(record.id, !record.isActive)
      }
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Unable to update ${singular}.`)
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div>
          <p className="eyebrow">DIRECTORY / {totalCount} RECORDS</p>
          <h2>{title}</h2>
        </div>
        {canEdit && (
          <button
            className="button primary"
            onClick={() => {
              setForm(emptyForm)
              setShowForm((visible) => !visible)
            }}
          >
            {showForm ? 'Close form' : `+ Add ${singular}`}
          </button>
        )}
      </div>

      {showForm && (
        <form className="panel create-form" onSubmit={(event) => void saveCreate(event)}>
          <div className="panel-heading">
            <div><p className="eyebrow">NEW RECORD</p><h3>Add {singular}</h3></div>
            <span className="panel-icon">◎</span>
          </div>
          <div className="form-grid">
            <label>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
            <label>Phone<input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
            <label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            <label>Address<input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
          </div>
          <div className="form-actions">
            <button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : `Save ${singular}`}</button>
          </div>
        </form>
      )}

      {error && <div className="alert error">{error}</div>}

      <section className="panel table-panel">
        <div className="table-toolbar">
          <label className="search-field">
            <span>⌕</span>
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
              placeholder={`Search ${singular} name, phone, or email`}
            />
          </label>
          <select value={activeFilter} onChange={(event) => { setActiveFilter(event.target.value); setPage(1) }}>
            <option value="true">Active {kind}</option>
            <option value="false">Inactive {kind}</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Address</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((record) => (
                <tr key={record.id}>
                  <td><strong>{record.name}</strong></td>
                  <td>{record.phone || '—'}</td>
                  <td>{record.email || '—'}</td>
                  <td>{record.address || '—'}</td>
                  <td><span className={`status-badge ${record.isActive ? 'success' : 'muted'}`}>{record.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="action-group">
                      {canEdit && <button className="text-button" onClick={() => openEdit(record)}>Edit</button>}
                      {user?.role === 'Admin' && (
                        <button className="text-button" onClick={() => void toggleActive(record)}>
                          {record.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && (
            <div className="empty-state">
              <span>◎</span>
              <strong>No {kind} found</strong>
              <small>Add a {singular} record to manage your directory.</small>
            </div>
          )}
        </div>
        <Pagination page={page} totalPages={totalPages} totalCount={totalCount} onPageChange={setPage} />
      </section>

      {editing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null) }}>
          <form className="modal modal-wide" onSubmit={(event) => void saveEdit(event)}>
            <div className="modal-heading">
              <div><p className="eyebrow">UPDATE RECORD</p><h3>Edit {singular}</h3></div>
              <button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Close edit form">×</button>
            </div>
            <div className="form-grid modal-form-grid">
              <label>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
              <label>Phone<input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
              <label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
              <label>Address<input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
