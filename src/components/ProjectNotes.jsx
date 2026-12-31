import React, { useState } from 'react'
import apiClient from '../services/api'
import { memberName, shortDate, newId, errorMessage } from './projectSectionUtils'
import { PlusIcon, NoteIcon } from './Icons'
import '../styles/ProjectSections.css'

const noteTitle = (n) => {
  const t = (n.title || '').trim()
  if (t) return t
  const first = (n.body || '').split('\n').find(l => l.trim())
  return first ? first.trim() : 'Untitled note'
}

const notePreview = (n) => {
  const body = (n.body || '').trim()
  if (!(n.title || '').trim()) return body.split('\n').slice(1).join(' ').trim()
  return body.replace(/\n+/g, ' ')
}

const ProjectNotes = ({ notes = [], projectId, onUpdate, canEdit = false, currentUserEmail = '', members = {}, isDemo = false }) => {
  const [localNotes, setLocalNotes] = useState(null) // optimistic copy while saving
  const [editing, setEditing] = useState(null) // { id, title, body, isNew }
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const list = (localNotes || notes).slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  const editable = canEdit && !isDemo

  // Re-read the latest notes before writing so collaborators' edits aren't lost.
  const writeNotes = async (change) => {
    setError(null)
    setLocalNotes(change(notes))
    setSaving(true)
    try {
      const latest = (await apiClient.getProject(projectId))?.notes || []
      await apiClient.updateProject(projectId, { notes: change(latest) })
      await onUpdate?.(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLocalNotes(null)
      setSaving(false)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!editing) return
    const title = editing.title.trim()
    if (!title && !editing.body.trim()) return
    const note = {
      id: editing.id,
      title,
      body: editing.body,
      updatedAt: new Date().toISOString(),
      updatedBy: String(currentUserEmail || '').toLowerCase(),
    }
    setEditing(null)
    await writeNotes(current => {
      const i = current.findIndex(n => n.id === note.id)
      return i >= 0 ? current.map(n => (n.id === note.id ? note : n)) : [...current, note]
    })
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this note?')) return
    setEditing(null)
    await writeNotes(current => current.filter(n => n.id !== id))
  }

  return (
    <div className="section-tab">
      <div className="section-tab-header">
        <span className="section-tab-count">
          {list.length} {list.length === 1 ? 'note' : 'notes'}{saving ? ' · Saving…' : ''}
        </span>
        {editable && (
          <button
            type="button"
            className="tab-add-button"
            onClick={() => setEditing({ id: newId('note'), title: '', body: '', isNew: true })}
            aria-label="New note"
            title="New note"
          >
            <PlusIcon size={18} strokeWidth={2.2} />
          </button>
        )}
      </div>

      {error && <div className="section-error" role="alert">{error}</div>}

      {list.length === 0 ? (
        <div className="tab-empty">
          <NoteIcon size={40} strokeWidth={1.3} />
          <h3>No notes yet</h3>
          <p>Jot down ideas, measurements and decisions for this project.</p>
          {editable && (
            <button type="button" className="tab-primary-button" onClick={() => setEditing({ id: newId('note'), title: '', body: '', isNew: true })}>
              <PlusIcon size={16} strokeWidth={2.2} /> New note
            </button>
          )}
        </div>
      ) : (
        <ul className="notes-list">
          {list.map(n => {
            const preview = notePreview(n)
            const meta = [shortDate(n.updatedAt), memberName(n.updatedBy, members, currentUserEmail)].filter(Boolean).join(' · ')
            return (
              <li key={n.id}>
                <button
                  type="button"
                  className="note-card"
                  onClick={() => setEditing({ id: n.id, title: n.title || '', body: n.body || '', isNew: false })}
                >
                  <span className="note-card-title">{noteTitle(n)}</span>
                  {preview && <span className="note-card-preview">{preview}</span>}
                  {meta && <span className="note-card-meta">{meta}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <div className="section-modal-overlay" onClick={() => setEditing(null)}>
          <form className="section-modal note-editor" onClick={e => e.stopPropagation()} onSubmit={handleSave}>
            <div className="section-modal-header">
              <h3>{editing.isNew ? 'New note' : editable ? 'Edit note' : 'Note'}</h3>
              <button type="button" className="section-modal-close" onClick={() => setEditing(null)} aria-label="Close">×</button>
            </div>
            <input
              className="note-editor-title"
              placeholder="Title"
              value={editing.title}
              maxLength={200}
              readOnly={!editable}
              onChange={e => setEditing({ ...editing, title: e.target.value })}
            />
            <textarea
              className="note-editor-body"
              placeholder={editable ? 'Start writing…' : ''}
              value={editing.body}
              maxLength={20000}
              readOnly={!editable}
              autoFocus={editing.isNew}
              rows={12}
              onChange={e => setEditing({ ...editing, body: e.target.value })}
            />
            {editable && (
              <div className="section-modal-actions">
                {!editing.isNew && (
                  <button type="button" className="section-danger-button" onClick={() => handleDelete(editing.id)}>
                    Delete
                  </button>
                )}
                <span className="section-spacer" />
                <button type="button" className="section-secondary-button" onClick={() => setEditing(null)}>Cancel</button>
                <button
                  type="submit"
                  className="section-primary-button"
                  disabled={!editing.title.trim() && !editing.body.trim()}
                >
                  Save
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  )
}

export default ProjectNotes
