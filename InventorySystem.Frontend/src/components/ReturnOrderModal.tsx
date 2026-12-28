import { useState, type FormEvent } from 'react'
import type { Warehouse } from '../api'

type ReturnableItem = {
  productId: string
  productName: string
  maxQuantity: number
}

type ReturnOrderModalProps = {
  title: string
  subtitle: string
  warehouses: Warehouse[]
  defaultWarehouseId?: string
  items: ReturnableItem[]
  onClose: () => void
  onSubmit: (payload: {
    warehouseId: string
    note?: string
    items: { productId: string; quantity: number }[]
  }) => Promise<void>
}

export default function ReturnOrderModal({
  title,
  subtitle,
  warehouses,
  defaultWarehouseId = '',
  items,
  onClose,
  onSubmit,
}: ReturnOrderModalProps) {
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId)
  const [note, setNote] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.productId, '0'])),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!warehouseId) {
      setError('Select a warehouse.')
      return
    }

    const selectedItems = items
      .map((item) => ({
        productId: item.productId,
        quantity: Number(quantities[item.productId] || 0),
        maxQuantity: item.maxQuantity,
      }))
      .filter((item) => item.quantity > 0)

    if (selectedItems.length === 0) {
      setError('Enter a return quantity greater than 0 for at least one item.')
      return
    }

    if (selectedItems.some((item) => item.quantity > item.maxQuantity)) {
      setError('Return quantity cannot exceed the original order quantity.')
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSubmit({
        warehouseId,
        note: note.trim() || undefined,
        items: selectedItems.map(({ productId, quantity }) => ({ productId, quantity })),
      })
      onClose()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to record return.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <form className="modal modal-wide" role="dialog" aria-modal="true" onSubmit={(event) => void handleSubmit(event)}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">ORDER RETURN</p>
            <h3>{title}</h3>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close return form">
            ×
          </button>
        </div>
        <p className="modal-subtitle">{subtitle}</p>
        <div className="modal-form">
          <label>
            Warehouse
            <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} required>
              <option value="">Select warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </label>
          <div className="detail-list">
            {items.map((item) => (
              <div className="detail-row" key={item.productId}>
                <div>
                  <strong>{item.productName}</strong>
                  <small>Original qty: {item.maxQuantity}</small>
                </div>
                <input
                  type="number"
                  min="0"
                  max={item.maxQuantity}
                  step="0.001"
                  aria-label={`Return quantity for ${item.productName}`}
                  value={quantities[item.productId] ?? '0'}
                  onChange={(event) =>
                    setQuantities((current) => ({ ...current, [item.productId]: event.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          <label>
            Reason / Note <span className="optional-label">Optional</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Damaged, wrong item, customer return…"
            />
          </label>
        </div>
        {error && <div className="alert error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? 'Recording…' : 'Record return'}
          </button>
        </div>
      </form>
    </div>
  )
}
