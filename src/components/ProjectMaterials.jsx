import React, { useState, useEffect } from 'react'
import '../styles/ProjectMaterials.css'
import apiClient from '../services/api'
import { PlusIcon, TrashIcon, BagIcon, PencilIcon, CheckIcon } from './Icons'
import { suppliesPatch } from '../utils/suppliesUtils'

/** Shorten a URL for display (e.g. show domain or truncate). href stays full URL. */
function shortLinkDisplay(url, maxLength = 50) {
  if (!url || typeof url !== 'string') return url
  const trimmed = url.trim()
  if (trimmed.length <= maxLength) return trimmed
  try {
    const fullUrl = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`
    const u = new URL(fullUrl)
    const host = u.hostname.replace(/^www\./, '')
    const path = u.pathname === '/' ? '' : u.pathname
    const combined = path ? `${host}${path}` : host
    if (combined.length <= maxLength) return combined
    return combined.slice(0, maxLength - 3) + '…'
  } catch {
    return trimmed.length > maxLength ? trimmed.slice(0, maxLength - 3) + '…' : trimmed
  }
}

const ProjectMaterials = ({ materials = [], projectId, onUpdate, isDemo = false }) => {
  const [localSupplies, setLocalSupplies] = useState(materials)
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [quickAddInput, setQuickAddInput] = useState('')
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [selectedSupplyIds, setSelectedSupplyIds] = useState(new Set())
  const [deletingSelected, setDeletingSelected] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    quantity: '',
    size: '',
    shoppingLink: '',
    notes: '',
  })

  useEffect(() => {
    setLocalSupplies(materials)
  }, [projectId, materials])

  const persistSupplies = async (updated) => {
    if (!projectId || isDemo) {
      setLocalSupplies(updated)
      return
    }
    await apiClient.updateProject(projectId, suppliesPatch(updated))
    setLocalSupplies(updated)
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    setError(null)
  }

  const buildItemFromForm = (base = null) => {
    let shoppingLink = formData.shoppingLink.trim()
    if (shoppingLink && !shoppingLink.match(/^https?:\/\//i)) {
      shoppingLink = 'https://' + shoppingLink
    }
    return {
      id: base?.id || `supply-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: formData.name.trim(),
      quantity: formData.quantity.trim() || '',
      size: formData.size.trim() || '',
      shoppingLink: shoppingLink || '',
      notes: formData.notes.trim() || '',
      category: base?.category || 'General',
      essential: base?.essential ?? false,
      purchased: base?.purchased ?? false,
    }
  }

  const resetForm = () => {
    setFormData({ name: '', quantity: '', size: '', shoppingLink: '', notes: '' })
    setQuickAddInput('')
    setShowAddForm(false)
    setEditingId(null)
    setError(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    if (!formData.name.trim()) {
      setError('Item name is required')
      return
    }
    setIsSubmitting(true)
    try {
      const itemData = buildItemFromForm(
        editingId ? localSupplies.find((s) => s.id === editingId) : null
      )
      const updated = editingId
        ? localSupplies.map((s) => (s.id === editingId ? itemData : s))
        : [...localSupplies, itemData]
      await persistSupplies(updated)
      resetForm()
    } catch (err) {
      console.error('Failed to save supply:', err)
      setError(err.message || 'Failed to save item. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEdit = (item) => {
    setFormData({
      name: item.name || '',
      quantity: item.quantity || '',
      size: item.size || '',
      shoppingLink: item.shoppingLink || '',
      notes: item.notes || '',
    })
    setEditingId(item.id)
    setShowAddForm(true)
    setError(null)
  }

  const handleDelete = async (itemId) => {
    if (!window.confirm('Are you sure you want to delete this item?')) return
    try {
      const updated = localSupplies.filter((s) => s.id !== itemId)
      await persistSupplies(updated)
    } catch (err) {
      console.error('Failed to delete supply:', err)
      alert('Failed to delete item. Please try again.')
    }
  }

  const handleTogglePurchased = async (itemId) => {
    if (isDemo || !projectId) return
    try {
      const updated = localSupplies.map((s) =>
        s.id === itemId ? { ...s, purchased: !s.purchased } : s
      )
      await persistSupplies(updated)
    } catch (err) {
      console.error('Failed to update item:', err)
      alert('Failed to update item. Please try again.')
    }
  }

  const handleQuickAdd = async () => {
    const itemName = quickAddInput.trim()
    if (!itemName) return
    try {
      const itemData = {
        id: `supply-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: itemName,
        quantity: '',
        size: '',
        shoppingLink: '',
        notes: '',
        category: 'General',
        essential: false,
        purchased: false,
      }
      await persistSupplies([...localSupplies, itemData])
      setQuickAddInput('')
    } catch (err) {
      console.error('Failed to add item:', err)
      alert('Failed to add item. Please try again.')
    }
  }

  const handleQuickAddKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleQuickAdd()
    }
  }

  const handleEnterSelectionMode = () => {
    setIsSelectionMode(true)
    setSelectedSupplyIds(new Set())
  }

  const handleExitSelectionMode = () => {
    setIsSelectionMode(false)
    setSelectedSupplyIds(new Set())
  }

  const handleToggleSelectSupply = (supplyId) => {
    setSelectedSupplyIds(prev => {
      const next = new Set(prev)
      if (next.has(supplyId)) next.delete(supplyId)
      else next.add(supplyId)
      return next
    })
  }

  const handleSelectAllSupplies = () => {
    if (selectedSupplyIds.size === localSupplies.length) {
      setSelectedSupplyIds(new Set())
    } else {
      setSelectedSupplyIds(new Set(localSupplies.map(s => s.id)))
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedSupplyIds.size === 0) return
    const count = selectedSupplyIds.size
    if (!window.confirm(`Delete ${count} selected item${count !== 1 ? 's' : ''}? This cannot be undone.`)) return
    setDeletingSelected(true)
    try {
      const updated = localSupplies.filter(s => !selectedSupplyIds.has(s.id))
      await persistSupplies(updated)
      handleExitSelectionMode()
    } catch (err) {
      console.error('Failed to delete supplies:', err)
      alert(err.message || 'Failed to delete items. Please try again.')
    } finally {
      setDeletingSelected(false)
    }
  }

  if (localSupplies.length === 0 && !projectId) {
    return (
      <div className="materials-empty">
        <div className="empty-state">
          <span className="empty-icon">🛠️</span>
          <h3>No supplies listed</h3>
          <p>Items you need for this project will appear here.</p>
        </div>
      </div>
    )
  }

  const boughtCount = localSupplies.filter(s => s.purchased).length

  return (
    <div className="project-materials">
      {isSelectionMode ? (
        <div className="tab-action-row tab-action-row--selecting">
          <button type="button" className="tab-text-button" onClick={handleExitSelectionMode} disabled={deletingSelected}>Cancel</button>
          <span className="tab-action-title">{selectedSupplyIds.size} selected</span>
          <button type="button" className="tab-text-button" onClick={handleSelectAllSupplies}>
            {selectedSupplyIds.size === localSupplies.length ? 'Deselect all' : 'Select all'}
          </button>
        </div>
      ) : (
        <div className="tab-action-row">
          <span className="tab-action-count">
            {localSupplies.length} {localSupplies.length === 1 ? 'item' : 'items'}
            {boughtCount > 0 && ` · ${boughtCount} bought`}
          </span>
          <span className="section-spacer" />
          {projectId && !isDemo && localSupplies.length > 0 && (
            <button type="button" className="tab-text-button" onClick={handleEnterSelectionMode}>Select</button>
          )}
          {projectId && !isDemo && (
            <button type="button" className="tab-add-button" onClick={() => setShowAddForm(true)} aria-label="Add item" title="Add item with details">
              <PlusIcon size={18} strokeWidth={2.2} />
            </button>
          )}
        </div>
      )}

      {localSupplies.length === 0 && (
        <div className="tab-empty tab-empty--compact">
          <BagIcon size={40} strokeWidth={1.3} />
          <h3>No supplies yet</h3>
          <p>List what you need to buy or gather. Tick items off as you get them.</p>
        </div>
      )}

      <SuppliesList
        supplies={localSupplies}
        onToggle={isDemo || !projectId || isSelectionMode ? null : handleTogglePurchased}
        onEdit={isDemo || !projectId || isSelectionMode ? null : handleEdit}
        onDelete={isDemo || !projectId || isSelectionMode ? null : handleDelete}
        isSelectionMode={isSelectionMode}
        selectedIds={selectedSupplyIds}
        onSelect={handleToggleSelectSupply}
      />

      {isSelectionMode && (
        <div className="selection-delete-bar">
          <button
            type="button"
            className="selection-delete-button"
            onClick={handleDeleteSelected}
            disabled={selectedSupplyIds.size === 0 || deletingSelected}
          >
            <TrashIcon size={16} />
            {deletingSelected ? 'Deleting…' : `Delete${selectedSupplyIds.size > 0 ? ` ${selectedSupplyIds.size}` : ''}`}
          </button>
        </div>
      )}

      {projectId && !isDemo && !isSelectionMode && (
        <div className="supplies-composer">
          <span className="task-composer-icon" aria-hidden="true"><PlusIcon size={16} strokeWidth={2.2} /></span>
          <input
            type="text"
            className="quick-add-input"
            placeholder="Add an item — press Enter to save"
            aria-label="Add an item"
            value={quickAddInput}
            onChange={(e) => setQuickAddInput(e.target.value)}
            onKeyDown={handleQuickAddKeyDown}
          />
        </div>
      )}

      {showAddForm && projectId && !isDemo && (
        <div className="form-modal-overlay" onClick={resetForm}>
          <div className="form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="form-header">
              <h3>{editingId ? 'Edit item' : 'Add item'}</h3>
              <button className="close-button" onClick={resetForm} type="button">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="material-form">
              {error && <div className="form-error">{error}</div>}

              <div className="form-group">
                <label htmlFor="name">Item name *</label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  required
                  autoFocus={!editingId}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="quantity">Quantity</label>
                  <input
                    type="text"
                    id="quantity"
                    name="quantity"
                    value={formData.quantity}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="size">Size</label>
                  <input
                    type="text"
                    id="size"
                    name="size"
                    value={formData.size}
                    onChange={handleInputChange}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="shoppingLink">Shopping link</label>
                <input
                  type="url"
                  id="shoppingLink"
                  name="shoppingLink"
                  value={formData.shoppingLink}
                  onChange={handleInputChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="notes">Notes</label>
                <textarea
                  id="notes"
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  rows={3}
                />
              </div>

              <div className="form-actions">
                <button type="button" onClick={resetForm} className="cancel-button">
                  Cancel
                </button>
                <button type="submit" className="submit-button" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : editingId ? 'Update' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const SuppliesList = ({ supplies, onToggle, onEdit, onDelete, isSelectionMode, selectedIds, onSelect }) => {
  if (supplies.length === 0) return null

  return (
    <div className="materials-list-simple">
      {supplies.map((item) => {
        const isSelected = isSelectionMode && selectedIds?.has(item.id)
        return (
        <div
          key={item.id}
          className={`material-item-simple ${item.purchased && !isSelectionMode ? 'checked' : ''}${isSelected ? ' material-item-selected' : ''}`}
          onClick={isSelectionMode ? () => onSelect(item.id) : undefined}
          style={isSelectionMode ? { cursor: 'pointer' } : undefined}
        >
          <div className="item-checkbox-simple">
            {isSelectionMode ? (
              <div className={`item-select-checkbox${isSelected ? ' item-select-checkbox--checked' : ''}`}>
                {isSelected && <span className="item-select-check"><CheckIcon size={13} strokeWidth={3} /></span>}
              </div>
            ) : (
              <>
                <input
                  type="checkbox"
                  id={`supply-${item.id}`}
                  checked={!!item.purchased}
                  onChange={onToggle ? () => onToggle(item.id) : undefined}
                  readOnly={!onToggle}
                />
                <label htmlFor={`supply-${item.id}`} className="checkbox-label-simple">
                  <span className="checkmark-simple"><CheckIcon size={13} strokeWidth={3} /></span>
                </label>
              </>
            )}
          </div>

          <div className="item-content-simple">
            <div className="item-header-simple">
              <h6 className="item-name-simple">{item.name}</h6>
              {!isSelectionMode && (onEdit || onDelete) && (
                <div className="item-actions-simple">
                  {onEdit && (
                    <button
                      type="button"
                      className="edit-button-simple"
                      onClick={() => onEdit(item)}
                      title="Edit"
                      aria-label="Edit"
                    >
                      <PencilIcon size={16} />
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      className="delete-button-simple"
                      onClick={() => onDelete(item.id)}
                      title="Delete"
                      aria-label="Delete"
                    >
                      <TrashIcon size={16} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {(item.quantity || item.size || item.shoppingLink) && (
              <div className="item-meta-inline">
                {item.quantity && <span>{item.quantity}</span>}
                {item.size && <span>{item.size}</span>}
                {item.shoppingLink && (
                  <a
                    href={item.shoppingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shopping-link-simple"
                    title={item.shoppingLink}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {shortLinkDisplay(item.shoppingLink)} ↗
                  </a>
                )}
              </div>
            )}
            {item.notes && <p className="item-notes-inline">{item.notes}</p>}
          </div>
        </div>
        )
      })}
    </div>
  )
}

export default ProjectMaterials
