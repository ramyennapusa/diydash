import React, { useEffect, useRef, useState } from 'react'
import '../styles/ProjectReferences.css'
import apiClient from '../services/api'
import { PlusIcon, TrashIcon, LinkIcon, PencilIcon, MoreIcon, CheckIcon, CopyIcon } from './Icons'
import { BRAND_ICONS } from './brandIcons'
import {
  detectSource, normalizeURL, sourceCaption, fallbackTitle, faviconURL, SOURCE_NAMES,
} from './linkSources'

// The source's icon on a rounded tile: a white brand mark on the brand colour, or the
// website's own small icon (favicon) on a neutral tile.
export const LinkSourceIcon = ({ source, url, size = 36 }) => {
  const [faviconFailed, setFaviconFailed] = useState(false)
  const brand = BRAND_ICONS[source]
  const favicon = source === 'website' && url ? faviconURL(url) : null
  useEffect(() => { setFaviconFailed(false) }, [favicon])

  return (
    <span
      className={`link-source-icon link-source-icon--${source}`}
      style={{ width: size, height: size, ...(brand && source !== 'instagram' ? { background: brand.hex } : {}) }}
      role="img"
      aria-label={SOURCE_NAMES[source] || 'Website'}
    >
      {brand ? (
        <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} aria-hidden="true">
          <path d={brand.path} fill="#fff" />
        </svg>
      ) : favicon && !faviconFailed ? (
        <img src={favicon} alt="" width={size * 0.55} height={size * 0.55} onError={() => setFaviconFailed(true)} />
      ) : (
        <LinkIcon size={size * 0.5} strokeWidth={1.8} />
      )}
    </span>
  )
}

const emptyForm = { title: '', url: '', description: '' }

const ProjectReferences = ({ references = [], projectId, onUpdate, isDemo = false }) => {
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formData, setFormData] = useState(emptyForm)
  const [titleIsAuto, setTitleIsAuto] = useState(false)
  const [fetchingTitle, setFetchingTitle] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [selectedRefIds, setSelectedRefIds] = useState(new Set())
  const [deletingSelected, setDeletingSelected] = useState(false)
  const [openMenuId, setOpenMenuId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const titleRequest = useRef(0)
  const lastFetchedURL = useRef('')

  const formSource = detectSource(formData.url)
  const formURL = normalizeURL(formData.url)

  // Close the ⋯ menu on an outside click or Escape.
  useEffect(() => {
    if (!openMenuId) return undefined
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'mousedown' && e.target.closest?.('.link-card-menu-wrap')) return
      setOpenMenuId(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [openMenuId])

  // Fill in the page title shortly after a link is typed or pasted, unless the person wrote their own.
  useEffect(() => {
    if (!showAddForm || isDemo) return undefined
    if (!formURL || formURL === lastFetchedURL.current) return undefined
    if (formData.title.trim() && !titleIsAuto) return undefined
    const timer = setTimeout(async () => {
      const request = ++titleRequest.current
      lastFetchedURL.current = formURL
      setFetchingTitle(true)
      try {
        const title = await apiClient.getLinkPreview(formURL)
        if (request !== titleRequest.current) return
        if (title) {
          setFormData((prev) => (prev.title.trim() && !titleIsAuto ? prev : { ...prev, title }))
          setTitleIsAuto(true)
        }
      } catch {
        // No title is fine: the placeholder shows what will be used.
      } finally {
        if (request === titleRequest.current) setFetchingTitle(false)
      }
    }, 600)
    return () => clearTimeout(timer)
  }, [formURL, showAddForm, isDemo, titleIsAuto, formData.title])

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (name === 'title') setTitleIsAuto(false)
    setError(null)
  }

  const openAddForm = () => {
    setFormData(emptyForm)
    setEditingId(null)
    setTitleIsAuto(false)
    lastFetchedURL.current = ''
    setError(null)
    setShowAddForm(true)
  }

  const handleCancel = () => {
    titleRequest.current += 1
    setFormData(emptyForm)
    setShowAddForm(false)
    setEditingId(null)
    setFetchingTitle(false)
    setTitleIsAuto(false)
    setError(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)

    if (!formURL) {
      setError('Please enter a valid link')
      return
    }

    setIsSubmitting(true)
    try {
      const newReference = {
        id: editingId || `ref-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title: formData.title.trim() || fallbackTitle(formSource, formURL),
        url: formURL,
        description: formData.description.trim(),
        sourceType: formSource,
        addedDate: editingId
          ? references.find((r) => r.id === editingId)?.addedDate || new Date().toISOString()
          : new Date().toISOString(),
      }

      const updatedReferences = editingId
        ? references.map((ref) => (ref.id === editingId ? newReference : ref))
        : [...references, newReference]

      await apiClient.updateProject(projectId, { references: updatedReferences })
      handleCancel()
      if (onUpdate) onUpdate()
    } catch (err) {
      console.error('Failed to save link:', err)
      setError(err.message || 'Failed to save link. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEdit = (reference) => {
    setOpenMenuId(null)
    setFormData({
      title: reference.title || '',
      url: reference.url || '',
      description: reference.description || '',
    })
    lastFetchedURL.current = normalizeURL(reference.url)
    setTitleIsAuto(false)
    setEditingId(reference.id)
    setError(null)
    setShowAddForm(true)
  }

  const handleDelete = async (referenceId) => {
    setOpenMenuId(null)
    if (!window.confirm('Delete this link?')) return
    try {
      const updatedReferences = references.filter((ref) => ref.id !== referenceId)
      await apiClient.updateProject(projectId, { references: updatedReferences })
      if (onUpdate) onUpdate()
    } catch (err) {
      console.error('Failed to delete link:', err)
      alert('Failed to delete link. Please try again.')
    }
  }

  const handleCopy = async (reference) => {
    try {
      await navigator.clipboard.writeText(reference.url)
      setCopiedId(reference.id)
      setTimeout(() => setCopiedId((id) => (id === reference.id ? null : id)), 1500)
    } catch {
      window.prompt('Copy this link:', reference.url)
    }
    setOpenMenuId(null)
  }

  const handleEnterSelectionMode = () => {
    setOpenMenuId(null)
    setIsSelectionMode(true)
    setSelectedRefIds(new Set())
  }

  const handleExitSelectionMode = () => {
    setIsSelectionMode(false)
    setSelectedRefIds(new Set())
  }

  const handleToggleSelectRef = (refId) => {
    setSelectedRefIds((prev) => {
      const next = new Set(prev)
      if (next.has(refId)) next.delete(refId)
      else next.add(refId)
      return next
    })
  }

  const handleSelectAllRefs = () => {
    if (selectedRefIds.size === references.length) setSelectedRefIds(new Set())
    else setSelectedRefIds(new Set(references.map((r) => r.id)))
  }

  const handleDeleteSelected = async () => {
    if (selectedRefIds.size === 0) return
    const count = selectedRefIds.size
    if (!window.confirm(`Delete ${count} selected link${count !== 1 ? 's' : ''}? This cannot be undone.`)) return
    setDeletingSelected(true)
    try {
      const updatedReferences = references.filter((r) => !selectedRefIds.has(r.id))
      await apiClient.updateProject(projectId, { references: updatedReferences })
      handleExitSelectionMode()
      if (onUpdate) onUpdate()
    } catch (err) {
      console.error('Failed to delete links:', err)
      alert(err.message || 'Failed to delete links. Please try again.')
    } finally {
      setDeletingSelected(false)
    }
  }

  const formModal = showAddForm && !isDemo && (
    <div className="form-modal-overlay" onClick={handleCancel}>
      <div className="form-modal link-form-modal" role="dialog" aria-modal="true" aria-labelledby="link-form-title" onClick={(e) => e.stopPropagation()}>
        <div className="form-header">
          <h3 id="link-form-title">{editingId ? 'Edit link' : 'Add link'}</h3>
          <button type="button" className="close-button" onClick={handleCancel} aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="reference-form">
          {error && <div className="form-error">{error}</div>}

          <div className="form-group">
            <label htmlFor="link-url">Link</label>
            <div className="link-url-field">
              <LinkSourceIcon source={formSource} url={formURL} size={30} />
              <input
                type="text"
                id="link-url"
                name="url"
                value={formData.url}
                onChange={handleInputChange}
                placeholder="Paste a link"
                autoFocus
                autoComplete="off"
                inputMode="url"
              />
            </div>
            {formURL && <p className="link-field-hint">{sourceCaption(formSource, formURL)}</p>}
          </div>

          <div className="form-group">
            <label htmlFor="link-title">
              Title
              {fetchingTitle && <span className="link-title-status" role="status"> · Finding the title…</span>}
            </label>
            <input
              type="text"
              id="link-title"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              placeholder={formURL ? fallbackTitle(formSource, formURL) : 'Filled in from the link'}
              maxLength={200}
            />
          </div>

          <div className="form-group">
            <label htmlFor="link-note">Note (optional)</label>
            <textarea
              id="link-note"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              placeholder="Why you saved it"
              rows="2"
            />
          </div>

          <div className="form-actions">
            <button type="button" onClick={handleCancel} className="cancel-button">Cancel</button>
            <button type="submit" className="submit-button" disabled={isSubmitting || !formURL}>
              {isSubmitting ? 'Saving…' : (editingId ? 'Save' : 'Add')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )

  if (!references || references.length === 0) {
    return (
      <div className="references-empty">
        <div className="tab-empty">
          <LinkIcon size={40} strokeWidth={1.3} />
          <h3>No links yet</h3>
          <p>Save tutorials, videos and inspiration from social media and websites.</p>
          {!isDemo && (
            <button type="button" className="tab-primary-button" onClick={openAddForm}>
              <PlusIcon size={16} strokeWidth={2.2} /> Add a link
            </button>
          )}
        </div>
        {formModal}
      </div>
    )
  }

  return (
    <div className="project-references">
      {isSelectionMode ? (
        <div className="tab-action-row tab-action-row--selecting">
          <button type="button" className="tab-text-button" onClick={handleExitSelectionMode} disabled={deletingSelected}>Cancel</button>
          <span className="tab-action-title">{selectedRefIds.size} selected</span>
          <button type="button" className="tab-text-button" onClick={handleSelectAllRefs}>
            {selectedRefIds.size === references.length ? 'Deselect all' : 'Select all'}
          </button>
        </div>
      ) : (
        <div className="tab-action-row">
          <span className="tab-action-count">
            {references.length} {references.length === 1 ? 'link' : 'links'}
          </span>
          <span className="section-spacer" />
          {!isDemo && (
            <button type="button" className="tab-text-button" onClick={handleEnterSelectionMode}>Select</button>
          )}
          {!isDemo && (
            <button type="button" className="tab-add-button" onClick={openAddForm} aria-label="Add link" title="Add link">
              <PlusIcon size={18} strokeWidth={2.2} />
            </button>
          )}
        </div>
      )}

      {isSelectionMode && (
        <div className="selection-delete-bar selection-delete-bar--top">
          <button
            type="button"
            className="selection-delete-button"
            onClick={handleDeleteSelected}
            disabled={selectedRefIds.size === 0 || deletingSelected}
          >
            <TrashIcon size={16} />
            {deletingSelected ? 'Deleting…' : `Delete${selectedRefIds.size > 0 ? ` ${selectedRefIds.size}` : ''}`}
          </button>
        </div>
      )}

      <div className="link-grid">
        {references.map((reference) => {
          const source = detectSource(reference.url, reference.sourceType)
          const title = (reference.title || '').trim() || fallbackTitle(source, reference.url)
          const isSelected = selectedRefIds.has(reference.id)
          const body = (
            <>
              <LinkSourceIcon source={source} url={reference.url} />
              <span className="link-card-title">{title}</span>
              {reference.description && <span className="link-card-note">{reference.description}</span>}
              <span className="link-card-caption">
                {copiedId === reference.id ? 'Link copied' : sourceCaption(source, reference.url)}
              </span>
            </>
          )

          return (
            <div
              key={reference.id}
              className={`link-card${isSelected ? ' link-card--selected' : ''}${openMenuId === reference.id ? ' link-card--menu-open' : ''}`}
            >
              {isSelectionMode ? (
                <button
                  type="button"
                  className="link-card-main"
                  onClick={() => handleToggleSelectRef(reference.id)}
                  aria-pressed={isSelected}
                >
                  {body}
                </button>
              ) : (
                <a className="link-card-main" href={reference.url} target="_blank" rel="noopener noreferrer">
                  {body}
                </a>
              )}

              {isSelectionMode && (
                <span className={`link-card-check${isSelected ? ' is-checked' : ''}`} aria-hidden="true">
                  {isSelected && <CheckIcon size={13} strokeWidth={3} />}
                </span>
              )}

              {!isDemo && !isSelectionMode && (
                <div className="link-card-menu-wrap">
                  <button
                    type="button"
                    className="link-card-more"
                    onClick={() => setOpenMenuId(openMenuId === reference.id ? null : reference.id)}
                    aria-label={`More options for ${title}`}
                    aria-haspopup="menu"
                    aria-expanded={openMenuId === reference.id}
                  >
                    <MoreIcon size={18} />
                  </button>
                  {openMenuId === reference.id && (
                    <div className="link-card-menu" role="menu">
                      <a
                        className="link-card-menu-item"
                        role="menuitem"
                        href={reference.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpenMenuId(null)}
                      >
                        <LinkIcon size={15} /> Open link
                      </a>
                      <button type="button" className="link-card-menu-item" role="menuitem" onClick={() => handleCopy(reference)}>
                        <CopyIcon size={15} /> Copy link
                      </button>
                      <button type="button" className="link-card-menu-item" role="menuitem" onClick={() => handleEdit(reference)}>
                        <PencilIcon size={15} /> Edit
                      </button>
                      <div className="link-card-menu-divider" />
                      <button type="button" className="link-card-menu-item is-danger" role="menuitem" onClick={() => handleDelete(reference.id)}>
                        <TrashIcon size={15} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {formModal}
    </div>
  )
}

export default ProjectReferences
