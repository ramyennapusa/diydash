import React, { useRef, useState } from 'react'
import apiClient from '../services/api'
import { documentContentType, DOCUMENT_MAX_BYTES, DOCUMENT_ACCEPT } from '../services/documentTypes'
import { memberName, shortDate, errorMessage } from './projectSectionUtils'
import { PlusIcon, DocIcon, DownloadIcon, TrashIcon, ImageIcon } from './Icons'
import '../styles/ProjectSections.css'

const formatSize = (bytes) => {
  if (!Number.isFinite(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const docKind = (type = '') => {
  if (type === 'application/pdf') return { label: 'PDF', tone: 'pdf' }
  if (type.startsWith('image/')) return { label: 'IMG', tone: 'image' }
  if (type.includes('sheet') || type.includes('excel') || type === 'text/csv') return { label: 'XLS', tone: 'sheet' }
  if (type.includes('presentation') || type.includes('powerpoint')) return { label: 'PPT', tone: 'slides' }
  if (type.includes('word')) return { label: 'DOC', tone: 'doc' }
  return { label: 'TXT', tone: 'doc' }
}

const ProjectDocuments = ({ documents = [], projectId, onUpdate, canEdit = false, currentUserEmail = '', members = {}, isDemo = false }) => {
  const fileInput = useRef(null)
  const [uploading, setUploading] = useState(0)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const editable = canEdit && !isDemo

  const list = documents.slice().sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''))

  const uploadFiles = async (files) => {
    setError(null)
    const problems = []
    for (const file of Array.from(files || [])) {
      if (!documentContentType(file.name)) { problems.push(`${file.name}: this file type isn't supported.`); continue }
      if (file.size > DOCUMENT_MAX_BYTES) { problems.push(`${file.name} is larger than 25 MB.`); continue }
      setUploading(n => n + 1)
      try {
        await apiClient.uploadDocument(projectId, file)
      } catch (err) {
        problems.push(`${file.name}: ${errorMessage(err)}`)
      } finally {
        setUploading(n => n - 1)
      }
    }
    if (problems.length) setError(problems.join(' '))
    await onUpdate?.(false)
  }

  const openDocument = async (doc, download = false) => {
    setError(null)
    // Open the tab right away (inside the click) so pop-up blockers allow it, then point it at the link.
    const win = download ? null : window.open('', '_blank')
    setBusyId(doc.id)
    try {
      const url = await apiClient.getDocumentUrl(projectId, doc.id, { download })
      if (win) { win.opener = null; win.location.href = url } else { window.location.href = url }
    } catch (err) {
      win?.close()
      setError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const deleteDocument = async (doc) => {
    if (!window.confirm(`Delete "${doc.name}"?`)) return
    setError(null)
    setBusyId(doc.id)
    try {
      await apiClient.deleteDocument(projectId, doc.id)
      await onUpdate?.(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    if (editable) uploadFiles(e.dataTransfer.files)
  }

  return (
    <div
      className={`section-tab ${dragOver ? 'section-tab--drop' : ''}`}
      onDragOver={e => { if (editable) { e.preventDefault(); setDragOver(true) } }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <div className="section-tab-header">
        <span className="section-tab-count">
          {uploading > 0
            ? `Uploading ${uploading}…`
            : `${list.length} ${list.length === 1 ? 'document' : 'documents'}`}
        </span>
        {editable && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={DOCUMENT_ACCEPT}
              hidden
              data-testid="document-input"
              onChange={e => { uploadFiles(e.target.files); e.target.value = '' }}
            />
            <button type="button" className="tab-add-button" onClick={() => fileInput.current?.click()} aria-label="Add document" title="Add document">
              <PlusIcon size={18} strokeWidth={2.2} />
            </button>
          </>
        )}
      </div>

      {error && <div className="section-error" role="alert">{error}</div>}

      {list.length === 0 && uploading === 0 ? (
        <div className="tab-empty">
          <DocIcon size={40} strokeWidth={1.3} />
          <h3>No documents yet</h3>
          <p>
            Keep plans, receipts, manuals and quotes with the project. Only people on the project can open them.
            {editable && ' Drop files here or click Add (up to 25 MB each).'}
          </p>
          {editable && (
            <button type="button" className="tab-primary-button" onClick={() => fileInput.current?.click()}>
              <PlusIcon size={16} strokeWidth={2.2} /> Add documents
            </button>
          )}
        </div>
      ) : (
        <ul className="documents-list">
          {list.map(doc => (
            <li key={doc.id} className="document-row">
              <span className={`document-icon document-icon--${docKind(doc.contentType).tone}`} aria-hidden="true">
                {doc.contentType?.startsWith('image/') ? <ImageIcon size={18} /> : <DocIcon size={18} />}
                <em>{docKind(doc.contentType).label}</em>
              </span>
              <button type="button" className="document-main" onClick={() => openDocument(doc)} disabled={busyId === doc.id}>
                <span className="document-name">{doc.name}</span>
                <span className="document-meta">
                  {[formatSize(doc.size), shortDate(doc.uploadedAt), memberName(doc.uploadedBy, members, currentUserEmail)]
                    .filter(Boolean).join(' · ')}
                </span>
              </button>
              <div className="document-actions">
                <button type="button" className="section-icon-button" onClick={() => openDocument(doc, true)} title="Download" aria-label={`Download ${doc.name}`} disabled={busyId === doc.id}>
                  <DownloadIcon size={16} />
                </button>
                {editable && (
                  <button type="button" className="section-icon-button section-icon-button--danger" onClick={() => deleteDocument(doc)} title="Delete" aria-label={`Delete ${doc.name}`} disabled={busyId === doc.id}>
                    <TrashIcon size={16} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ProjectDocuments
