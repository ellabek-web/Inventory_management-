import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, type Warehouse } from '../api'
import { useAuth } from '../auth'

export default function WarehousesPage() {
  const { user } = useAuth()
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [form, setForm] = useState({ name: '', code: '', locationDescription: '' })
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null)
  const [editForm, setEditForm] = useState({ name: '', code: '', locationDescription: '' })
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function loadWarehouses() {
    setLoading(true)
    try {
      setWarehouses(await api.warehouses())
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load warehouses.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadWarehouses()
  }, [])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.createWarehouse(form)
      setForm({ name: '', code: '', locationDescription: '' })
      setShowForm(false)
      await loadWarehouses()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create warehouse.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleWarehouse(warehouse: Warehouse) {
    try {
      await api.setWarehouseActive(warehouse.id, !warehouse.isActive)
      await loadWarehouses()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update warehouse.')
    }
  }

  function openEdit(warehouse: Warehouse) {
    setError('')
    setEditingWarehouse(warehouse)
    setEditForm({
      name: warehouse.name,
      code: warehouse.code,
      locationDescription: warehouse.locationDescription ?? '',
    })
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingWarehouse) return
    setSaving(true)
    setError('')
    try {
      await api.updateWarehouse(editingWarehouse.id, editForm)
      setEditingWarehouse(null)
      await loadWarehouses()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update warehouse.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div>
          <p className="eyebrow">LOCATIONS / {warehouses.length} RECORDS</p>
          <h2>Warehouses</h2>
        </div>
        {user?.role === 'Admin' && (
          <button className="button primary" onClick={() => setShowForm((visible) => !visible)}>
            {showForm ? 'Close form' : '+ Add warehouse'}
          </button>
        )}
      </div>

      {showForm && (
        <form className="panel create-form" onSubmit={handleCreate}>
          <div className="panel-heading">
            <div><p className="eyebrow">NEW LOCATION</p><h3>Add a warehouse</h3></div>
            <span className="panel-icon">▦</span>
          </div>
          <div className="form-grid">
            <label>Warehouse name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
            <label>Code<input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="MAIN" required /></label>
            <label className="field-wide">Location description<input value={form.locationDescription} onChange={(event) => setForm({ ...form, locationDescription: event.target.value })} /></label>
          </div>
          <div className="form-actions"><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save warehouse'}</button></div>
        </form>
      )}

      {error && <div className="alert error">{error}</div>}

      <section className="warehouse-grid">
        {loading ? (
          <div className="panel loading-state"><span className="spinner" /> Loading warehouses…</div>
        ) : warehouses.length === 0 ? (
          <div className="panel empty-state"><span>▦</span><strong>No warehouses found</strong><small>Add a warehouse to begin tracking stock locations.</small></div>
        ) : warehouses.map((warehouse) => (
          <article className={`warehouse-card ${warehouse.isActive ? '' : 'inactive'}`} key={warehouse.id}>
            <div className="warehouse-card-top">
              <span className="warehouse-icon">▦</span>
              <span className={`status-badge ${warehouse.isActive ? 'success' : 'muted'}`}>{warehouse.isActive ? 'Active' : 'Inactive'}</span>
            </div>
            <h3>{warehouse.name}</h3>
            <p className="mono">{warehouse.code}</p>
            <p className="muted">{warehouse.locationDescription || 'No location description'}</p>
            {user?.role === 'Admin' && <div className="action-group"><button className="text-button" onClick={() => openEdit(warehouse)}>Edit</button><button className="text-button" onClick={() => void toggleWarehouse(warehouse)}>{warehouse.isActive ? 'Deactivate location' : 'Activate location'}</button></div>}
          </article>
        ))}
      </section>
      {editingWarehouse && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setEditingWarehouse(null)
        }}>
          <form className="modal" onSubmit={saveEdit}>
            <div className="modal-heading"><div><p className="eyebrow">LOCATION UPDATE</p><h3>Edit warehouse</h3></div><button type="button" className="icon-button" onClick={() => setEditingWarehouse(null)} aria-label="Close edit form">×</button></div>
            <p className="modal-subtitle">Update <strong>{editingWarehouse.code}</strong> without changing its stock history.</p>
            <div className="modal-form">
              <label>Warehouse name<input value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} required /></label>
              <label>Code<input value={editForm.code} onChange={(event) => setEditForm({ ...editForm, code: event.target.value })} required /></label>
              <label>Location description<input value={editForm.locationDescription} onChange={(event) => setEditForm({ ...editForm, locationDescription: event.target.value })} /></label>
            </div>
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditingWarehouse(null)}>Cancel</button><button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
    </div>
  )
}

