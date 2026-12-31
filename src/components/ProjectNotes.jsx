import React, { useCallback, useEffect, useRef, useState } from 'react'
import apiClient from '../services/api'
import { memberName, shortDate, errorMessage } from './projectSectionUtils'
import '../styles/ProjectSections.css'

const NOTE_ID = 'main'
const SAVE_DELAY_MS = 1200

/**
 * A project has one shared note, stored as a single-item `notes` array.
 * Older projects with several notes are shown merged (oldest first) and
 * saved back as one note on the next edit.
 */
const mergeNotes = (notes = []) =>
  notes
    .slice()
    .sort((a, b) => (a.updatedAt || '').localeCompare(b.updatedAt || ''))
    .map(n => [(n.title || '').trim(), (n.body || '').trim()].filter(Boolean).join('\n'))
    .filter(Boolean)
    .join('\n\n')

const ProjectNotes = ({ notes = [], projectId, onUpdate, canEdit = false, currentUserEmail = '', members = {}, isDemo = false }) => {
  const editable = canEdit && !isDemo
  const [text, setText] = useState(() => mergeNotes(notes))
  const [savedText, setSavedText] = useState(() => mergeNotes(notes))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [focused, setFocused] = useState(false)
  const timerRef = useRef(null)
  const latest = useRef({ text, savedText })
  latest.current = { text, savedText }

  // Pick up collaborators' changes when nothing local is unsaved.
  const merged = mergeNotes(notes)
  useEffect(() => {
    if (focused || latest.current.text !== latest.current.savedText) return
    setText(merged)
    setSavedText(merged)
  }, [merged, focused])

  const save = useCallback(async () => {
    clearTimeout(timerRef.current)
    const snapshot = latest.current.text
    if (!editable || snapshot === latest.current.savedText) return
    setSaving(true)
    setError(null)
    const next = snapshot.trim()
      ? [{
          id: NOTE_ID,
          title: '',
          body: snapshot,
          updatedAt: new Date().toISOString(),
          updatedBy: String(currentUserEmail || '').toLowerCase(),
        }]
      : []
    try {
      await apiClient.updateProject(projectId, { notes: next })
      setSavedText(snapshot)
      latest.current.savedText = snapshot
      await onUpdate?.(false)
    } catch (err) {
      setError(`Couldn't save: ${errorMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }, [editable, projectId, currentUserEmail, onUpdate])

  // Save whatever is pending when leaving the tab.
  useEffect(() => () => { save() }, [save])

  const handleChange = (e) => {
    setText(e.target.value)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(save, SAVE_DELAY_MS)
  }

  const last = notes.reduce((a, n) => (!a || (n.updatedAt || '') > (a.updatedAt || '') ? n : a), null)
  let status = ''
  if (saving) status = 'Saving…'
  else if (text !== savedText) status = 'Edited'
  else if (last) {
    const parts = [shortDate(last.updatedAt), memberName(last.updatedBy, members, currentUserEmail)].filter(Boolean).join(' · ')
    if (parts) status = `Last edited ${parts}`
  }

  return (
    <div className="section-tab note-single">
      <div className="section-tab-header">
        <span className="section-tab-count" aria-live="polite">{status}</span>
      </div>
      {error && <div className="section-error" role="alert">{error}</div>}
      <textarea
        className="note-single-body"
        aria-label="Project notes"
        placeholder={editable ? 'Jot down ideas, measurements and decisions for this project…' : 'No notes yet.'}
        value={text}
        maxLength={20000}
        readOnly={!editable}
        onChange={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); save() }}
      />
    </div>
  )
}

export default ProjectNotes
