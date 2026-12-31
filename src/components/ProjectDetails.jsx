import React, { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import apiClient from '../services/api'
import { readCachedRecentCollaborators } from '../services/projectsCache'
import ResolvedImage from './ResolvedImage'
import ProjectPictures from './ProjectPictures'
import ProjectTasks from './ProjectTasks'
import { PersonLabel } from './Avatar'
import ProjectMaterials from './ProjectMaterials'
import ProjectReferences from './ProjectReferences'
import ProjectNotes from './ProjectNotes'
import ProjectDocuments from './ProjectDocuments'
import ProjectBudget from './ProjectBudget'
import { PROJECT_TABS, visibleTabIds } from './projectTabs'
import {
  ChevronLeftIcon, ChevronDownIcon, MoreIcon, PencilIcon, ImageIcon, ShareIcon, UsersIcon, TrashIcon,
  TasksIcon, PhotosIcon, LinkIcon, BagIcon, NoteIcon, DocIcon, BudgetIcon,
} from './Icons'
import '../styles/ProjectSections.css'
import '../styles/ProjectTabsCommon.css'
import '../styles/ProjectDetails.css'
import '../styles/DemoHints.css'

const DEFAULT_PROJECT_IMAGE = '/draft2done-login-bg.png'

const TAB_ICONS = {
  tasks: TasksIcon,
  pictures: PhotosIcon,
  references: LinkIcon,
  supplies: BagIcon,
  notes: NoteIcon,
  documents: DocIcon,
  budget: BudgetIcon,
}

const statusClass = (status) => ({
  Completed: 'is-completed',
  'In Progress': 'is-in-progress',
  Planning: 'is-planning',
}[status] || '')

const ProjectDetails = ({ isDemo = false, demoData = null }) => {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [project, setProject] = useState(isDemo ? demoData : null)
  const [loading, setLoading] = useState(!isDemo)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('tasks')
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [updatingImage, setUpdatingImage] = useState(false)
  const [previewImage, setPreviewImage] = useState(null)
  const [showEditModal, setShowEditModal] = useState(false)
  const [titleValue, setTitleValue] = useState('')
  const [descriptionValue, setDescriptionValue] = useState('')
  const [savingDetails, setSavingDetails] = useState(false)
  const [detailsError, setDetailsError] = useState(null)
  const [descExpanded, setDescExpanded] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [showCollaboratorsModal, setShowCollaboratorsModal] = useState(false)
  const [collaboratorsList, setCollaboratorsList] = useState(isDemo ? (demoData?.collaborators || []) : [])
  const [pendingShareRequests, setPendingShareRequests] = useState([])
  const [shareEmailFields, setShareEmailFields] = useState([{ email: '', permission: 'view' }])
  const [shareAdding, setShareAdding] = useState(false)
  const [shareRemoveLoading, setShareRemoveLoading] = useState(false)
  const [shareError, setShareError] = useState(null)
  const [recentCollaborators, setRecentCollaborators] = useState([])
  const [tabChoice, setTabChoice] = useState([])
  const menuRef = useRef(null)

  const fetchProject = async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true)
      } else {
        setRefreshing(true)
      }
      setError(null)
      
      const projectData = await apiClient.getProject(id)
      if (!projectData) {
        setError('Project not found')
      } else {
        setProject(projectData)
      }
    } catch (err) {
      console.error('Failed to load project details:', err)
      setError(err.message || 'Failed to load project details')
    } finally {
      if (showLoading) {
        setLoading(false)
      } else {
        setRefreshing(false)
      }
    }
  }

  useEffect(() => {
    if (!isDemo && id) {
      fetchProject()
    }
  }, [id])

  useEffect(() => {
    if (project && location.state?.openShare) {
      setShowCollaboratorsModal(true)
      setShareError(null)
      setShareEmailFields([{ email: '', permission: 'view' }])
      fetchCollaborators()
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, [project, location.state?.openShare])

  // Load collaborators for this project (for share modal + task assignment)
  useEffect(() => {
    if (isDemo || !id) return
    if (id) {
      const load = async () => {
        try {
          const res = await apiClient.getCollaborators(id)
          setCollaboratorsList(res.collaborators || [])
          setPendingShareRequests(res.pending || [])
        } catch {
          // Non-blocking; share modal can still refetch explicitly
        }
      }
      load()
    }
  }, [id])


  const shownTabIds = visibleTabIds(project)
  const shownTabsKey = shownTabIds.join(',')
  const hasProject = !!project
  useEffect(() => {
    const ids = shownTabsKey.split(',')
    if (hasProject && !ids.includes(activeTab)) setActiveTab(ids[0])
  }, [shownTabsKey, activeTab, hasProject])

  const handleOpenEdit = () => {
    setShowMenu(false)
    setTitleValue(project?.title || '')
    setDescriptionValue(project?.description || '')
    setTabChoice(visibleTabIds(project))
    setDetailsError(null)
    setShowEditModal(true)
  }

  const toggleTabChoice = (tabId) => {
    setTabChoice(prev => {
      if (prev.includes(tabId)) return prev.length > 1 ? prev.filter(t => t !== tabId) : prev
      return PROJECT_TABS.map(t => t.id).filter(t => prev.includes(t) || t === tabId)
    })
  }

  const handleSaveDetails = async (e) => {
    e?.preventDefault()
    const title = titleValue.trim()
    if (!title) { setDetailsError('Give the project a title.'); return }
    const patch = {}
    if (title !== project.title) patch.title = title
    if (descriptionValue !== (project.description || '')) patch.description = descriptionValue
    if (tabChoice.join(',') !== visibleTabIds(project).join(',')) patch.visibleTabs = tabChoice
    if (Object.keys(patch).length === 0) { setShowEditModal(false); return }
    setSavingDetails(true)
    setDetailsError(null)
    try {
      await apiClient.updateProject(id, patch)
      setProject(prev => ({ ...prev, ...patch }))
      setShowEditModal(false)
      fetchProject(false)
    } catch (err) {
      setDetailsError(err.message || 'Could not save changes')
    } finally {
      setSavingDetails(false)
    }
  }


  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false)
      }
    }

    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showMenu])

  const handleMenuToggle = (e) => {
    e.stopPropagation()
    setShowMenu(!showMenu)
  }

  const handleBackToProjects = () => {
    if (isDemo) {
      navigate(currentUserEmail ? '/' : '/demo')
    } else {
      navigate('/')
    }
  }

  const handleDeleteProject = async () => {
    if (!project) {
      return
    }

    const confirmMessage = `Are you sure you want to delete "${project.title}"?\n\nThis action cannot be undone.`
    if (!window.confirm(confirmMessage)) {
      return
    }

    try {
      setDeleting(true)
      setError(null)
      
      await apiClient.deleteProject(id)
      
      // Navigate back to projects list after successful deletion
      navigate('/')
    } catch (err) {
      console.error('Failed to delete project:', err)
      setError(err.message || 'Failed to delete project')
      setDeleting(false)
    }
  }

  const handleStatusChange = async (newStatus) => {
    if (!project || project.status === newStatus) {
      return
    }

    try {
      setUpdatingStatus(true)
      setError(null)
      
      // Update status via API
      const updatedProject = await apiClient.updateProjectStatus(id, newStatus)
      
      // Update local state with the updated project
      setProject(updatedProject)
    } catch (err) {
      console.error('Failed to update project status:', err)
      setError(err.message || 'Failed to update project status')
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleImageChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      // Create a local preview URL
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreviewImage(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleImageUpload = async () => {
    if (!previewImage || !project) {
      return
    }

    try {
      setUpdatingImage(true)
      setError(null)

      // Prepare image data for upload
      const projectData = {}
      
      // Extract base64 from data URL
      if (previewImage.startsWith('data:')) {
        const base64Match = previewImage.match(/^data:([^;]+);base64,(.+)$/)
        if (base64Match && base64Match[2]) {
          projectData.imageData = base64Match[2] // Base64 string without prefix
          projectData.imageContentType = base64Match[1] || 'image/jpeg'
        } else {
          throw new Error('Failed to extract image data from preview')
        }
      } else {
        // If it's not a data URL, treat it as a regular URL
        projectData.image = previewImage
      }

      // Verify we have image data to upload
      if (!projectData.imageData && !projectData.image) {
        throw new Error('No image data to upload')
      }

      console.log('Uploading image with contentType:', projectData.imageContentType || 'image/jpeg')
      console.log('Image data length:', projectData.imageData ? projectData.imageData.length : 0)
      console.log('Project data being sent:', { 
        hasImageData: !!projectData.imageData, 
        imageContentType: projectData.imageContentType 
      })

      // Update project with new image
      const result = await apiClient.updateProject(id, projectData)
      console.log('Image upload successful, result:', result)
      
      // Refresh project so the new image is reflected (without showing loading spinner)
      await fetchProject(false)
      
      // Clear preview
      setPreviewImage(null)
      
      // Clear file input
      const fileInput = document.getElementById('project-image-upload')
      if (fileInput) {
        fileInput.value = ''
      }
    } catch (err) {
      console.error('Failed to update project image:', err)
      console.error('Error details:', {
        message: err.message,
        status: err.status,
        data: err.data
      })
      // Show more detailed error message
      const errorMessage = err.data?.error 
        ? `${err.message}: ${err.data.error}`
        : err.message || 'Failed to update project image'
      setError(errorMessage)
    } finally {
      setUpdatingImage(false)
    }
  }

  const canManageCollaborators = project && (project.role === 'owner' || (project.role === 'collaborator' && project.collaboratorPermission === 'edit'))
  const currentUserEmail = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('draft2done_user') || 'null')
      return (u?.email || '').trim().toLowerCase()
    } catch {
      return ''
    }
  })()

  const fetchCollaborators = async () => {
    if (!id) return
    try {
      const res = await apiClient.getCollaborators(id)
      setCollaboratorsList(res.collaborators || [])
      setPendingShareRequests(res.pending || [])
    } catch (err) {
      setCollaboratorsList([])
      setPendingShareRequests([])
      setShareError(err.message || 'Failed to load collaborators')
    }
  }

  const handleOpenCollaborators = () => {
    setShowMenu(false)
    setShowCollaboratorsModal(true)
    setShareError(null)
    setShareEmailFields([{ email: '', permission: 'view' }])
    fetchCollaborators()
    if (!isDemo) loadRecentCollaborators()
  }

  // Show cached suggestions immediately, then refresh from the server.
  const loadRecentCollaborators = async () => {
    setRecentCollaborators(readCachedRecentCollaborators())
    try {
      const res = await apiClient.getProjects(null)
      if (Array.isArray(res.recentCollaborators)) setRecentCollaborators(res.recentCollaborators)
    } catch {
      // suggestions are optional; keep cached ones
    }
  }

  // Exclude anyone already on (or invited to) this project, and the user themself.
  const collaboratorSuggestions = (() => {
    const exclude = new Set(
      [
        currentUserEmail,
        project?.ownerEmail,
        ...collaboratorsList.map(c => c.email),
        ...pendingShareRequests.map(p => p.email)
      ].filter(Boolean).map(e => e.toLowerCase())
    )
    return recentCollaborators.filter(e => !exclude.has(e.toLowerCase()))
  })()

  const handleShareEmailChange = (index, value) => {
    setShareEmailFields(prev => prev.map((row, i) => (i === index ? { ...row, email: value } : row)))
  }

  const handleSharePermissionChange = (index, value) => {
    setShareEmailFields(prev => prev.map((row, i) => (i === index ? { ...row, permission: value } : row)))
  }

  const handleAddMoreField = () => {
    setShareEmailFields(prev => [...prev, { email: '', permission: 'view' }])
    setShareError(null)
  }

  const handleRemoveShareField = (index) => {
    if (shareEmailFields.length <= 1) return
    setShareEmailFields(prev => prev.filter((_, i) => i !== index))
  }

  const handleAddCollaborator = async (e) => {
    e.preventDefault()
    const entries = shareEmailFields
      .map(row => ({ email: row.email.trim().toLowerCase(), permission: row.permission || 'view' }))
      .filter(row => row.email.length > 0)
    const seen = new Set()
    const deduped = entries.filter(row => {
      if (seen.has(row.email)) return false
      seen.add(row.email)
      return true
    })
    if (deduped.length === 0) return
    try {
      setShareAdding(true)
      setShareError(null)
      const failed = []
      for (const { email, permission } of deduped) {
        try {
          await apiClient.addCollaborator(id, { email, permission })
        } catch (err) {
          failed.push({ email, message: err.message })
        }
      }
      await fetchCollaborators()
      await fetchProject(false)
      if (failed.length > 0) {
        const msg = failed.length === deduped.length
          ? (failed[0]?.message || 'Failed to add')
          : `Added ${deduped.length - failed.length}. Failed: ${failed.map(f => f.email).join(', ')}`
        setShareError(msg)
      } else {
        setShareEmailFields([{ email: '', permission: 'view' }])
      }
    } catch (err) {
      setShareError(err.message || 'Failed to add collaborators')
    } finally {
      setShareAdding(false)
    }
  }

  const hasAnyShareEmail = shareEmailFields.some(row => (row.email || '').trim().length > 0)

  const handleRemoveCollaborator = async (email) => {
    const isRemovingSelf = email && email.toLowerCase() === currentUserEmail
    try {
      setShareRemoveLoading(true)
      setShareError(null)
      await apiClient.removeCollaborator(id, email)
      if (isRemovingSelf) {
        setShowCollaboratorsModal(false)
        navigate('/')
        return
      }
      await fetchCollaborators()
      await fetchProject(false)
    } catch (err) {
      setShareError(err.message || 'Failed to remove collaborator')
    } finally {
      setShareRemoveLoading(false)
    }
  }

  const taskList = Array.isArray(project?.tasks) ? project.tasks : []
  const taskTotal = taskList.length
  const taskDone = taskList.filter(t => t.completed === true).length
  const hasProjectImage = project?.imageKey || (project?.image && String(project.image).trim() !== '')


  if (loading) {
    return (
      <div className="project-details">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Loading project details...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="project-details">
        <div className="error-container">
          <h2>Oops! Something went wrong</h2>
          <p>{error}</p>
          <button onClick={handleBackToProjects} className="back-button">
            ← Back to Projects
          </button>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="project-details">
        <div className="error-container">
          <h2>Project not found</h2>
          <p>The project you're looking for doesn't exist.</p>
          <button onClick={handleBackToProjects} className="back-button">
            ← Back to Projects
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`project-details${isDemo ? ' is-demo' : ''}`}>
      {isDemo && (
        <div className="demo-banner">
          <span>You're exploring a sample project.</span>
          {currentUserEmail ? (
            <button className="demo-banner-cta" onClick={() => navigate('/')}>
              ← Back to my projects
            </button>
          ) : (
            <>
              <button className="demo-banner-cta" onClick={() => navigate('/demo')}>
                ← Browse demos
              </button>
              <button className="demo-banner-cta" onClick={() => navigate('/')}>
                Sign up free →
              </button>
            </>
          )}
        </div>
      )}
      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠️</span>
          <span className="error-message">{error}</span>
          <button 
            className="error-close"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}
      <div className="pd-header">
        <div className="pd-topbar">
          <button onClick={handleBackToProjects} className="pd-back">
            <ChevronLeftIcon size={18} strokeWidth={2.2} />
            <span>{isDemo && !currentUserEmail ? 'Demos' : 'Projects'}</span>
          </button>
          {isDemo ? (
            <div className="project-details-menu">
              <button className="pd-icon-button" disabled aria-hidden="true"><MoreIcon size={20} /></button>
              <div className="demo-hint demo-hint--share">Share project<br/>with your team</div>
            </div>
          ) : (
            <div className="project-details-menu" ref={menuRef}>
              {(project.role === 'owner' || project.role === 'collaborator') && (
                <button type="button" className="pd-pill-button" onClick={handleOpenCollaborators}>
                  {collaboratorsList.length > 0 ? <UsersIcon size={16} /> : <ShareIcon size={16} />}
                  <span>{collaboratorsList.length > 0 ? `Shared · ${collaboratorsList.length + 1}` : 'Share'}</span>
                </button>
              )}
              <button
                className="pd-icon-button"
                onClick={handleMenuToggle}
                title="More options"
                aria-label="More options"
                aria-expanded={showMenu}
              >
                <MoreIcon size={20} />
              </button>
              {showMenu && (
                <div className="pd-menu" role="menu">
                  {canManageCollaborators && (
                    <button className="pd-menu-item" role="menuitem" onClick={handleOpenEdit}>
                      <PencilIcon size={16} /> Edit details
                    </button>
                  )}
                  {canManageCollaborators && (
                    <label htmlFor="project-image-upload" className="pd-menu-item" role="menuitem" onClick={() => setShowMenu(false)}>
                      <ImageIcon size={16} /> Change cover photo
                    </label>
                  )}
                  {(project.role === 'owner' || project.role === 'collaborator') && (
                    <button className="pd-menu-item" role="menuitem" onClick={handleOpenCollaborators}>
                      <ShareIcon size={16} /> {collaboratorsList.length > 0 ? 'Shared with…' : 'Share project'}
                    </button>
                  )}
                  {project.role === 'owner' && (
                    <>
                      <div className="pd-menu-divider" />
                      <button className="pd-menu-item is-danger" role="menuitem" onClick={handleDeleteProject} disabled={deleting}>
                        <TrashIcon size={16} /> {deleting ? 'Deleting…' : 'Delete project'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pd-cover">
          {previewImage ? (
            <img src={previewImage} alt={project.title} />
          ) : hasProjectImage ? (
            <ResolvedImage
              s3Key={project.imageKey}
              fallbackUrl={project.image}
              alt={project.title}
              onError={(e) => { e.target.src = DEFAULT_PROJECT_IMAGE }}
            />
          ) : (
            <img src={DEFAULT_PROJECT_IMAGE} alt={project.title} />
          )}
          {!isDemo && (
            <input
              type="file"
              id="project-image-upload"
              accept="image/*"
              onChange={handleImageChange}
              style={{ display: 'none' }}
            />
          )}
          {previewImage && (
            <div className="pd-cover-actions">
              <button
                type="button"
                className="pd-cover-button"
                onClick={() => {
                  setPreviewImage(null)
                  const fileInput = document.getElementById('project-image-upload')
                  if (fileInput) fileInput.value = ''
                }}
                disabled={updatingImage}
              >
                Cancel
              </button>
              <button type="button" className="pd-cover-button is-primary" onClick={handleImageUpload} disabled={updatingImage}>
                {updatingImage ? 'Saving…' : 'Save cover'}
              </button>
            </div>
          )}
        </div>

        <div className="pd-heading">
          <h1 className="pd-title">{project.title}</h1>
          <div className="pd-meta">
            <label className={`pd-status ${statusClass(project.status)}`}>
              <span className="pd-status-dot" aria-hidden="true" />
              <select
                value={project.status}
                onChange={(e) => !isDemo && handleStatusChange(e.target.value)}
                disabled={updatingStatus || isDemo || !canManageCollaborators}
                aria-label="Project status"
              >
                <option value="Planning">Planning</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
              {!isDemo && canManageCollaborators && <ChevronDownIcon size={14} strokeWidth={2.2} />}
            </label>
            {taskTotal > 0 && (
              <span className="pd-meta-text">{taskDone} of {taskTotal} tasks done</span>
            )}
            {updatingStatus && <span className="pd-meta-text">Updating…</span>}
          </div>
          {project.description ? (
            <div className="pd-description">
              <p className={descExpanded ? '' : 'is-clamped'}>{project.description}</p>
              {project.description.length > 160 && (
                <button type="button" className="pd-link-button" onClick={() => setDescExpanded(v => !v)}>
                  {descExpanded ? 'Show less' : 'More'}
                </button>
              )}
            </div>
          ) : canManageCollaborators && !isDemo ? (
            <button type="button" className="pd-link-button pd-add-description" onClick={handleOpenEdit}>
              + Add a description
            </button>
          ) : null}
        </div>
      </div>

      {showEditModal && (
        <div className="section-modal-overlay" onClick={() => setShowEditModal(false)}>
          <form className="section-modal pd-edit-modal" onClick={e => e.stopPropagation()} onSubmit={handleSaveDetails} role="dialog" aria-label="Edit details">
            <div className="section-modal-header">
              <h3>Edit details</h3>
              <button type="button" className="section-modal-close" onClick={() => setShowEditModal(false)} aria-label="Close">×</button>
            </div>
            {detailsError && <div className="section-error" role="alert">{detailsError}</div>}
            <label className="pd-field">
              <span>Title</span>
              <input value={titleValue} onChange={e => setTitleValue(e.target.value)} maxLength={200} autoFocus />
            </label>
            <label className="pd-field">
              <span>Description</span>
              <textarea
                value={descriptionValue}
                onChange={e => setDescriptionValue(e.target.value)}
                rows={4}
                placeholder="What is this project about? (optional)"
              />
            </label>
            <div className="pd-field">
              <span>Tabs</span>
              <p className="tabs-choice-hint">Choose which tabs this project shows. Applies to everyone on the project.</p>
              <ul className="tabs-choice-list">
                {PROJECT_TABS.map(t => {
                  const checked = tabChoice.includes(t.id)
                  const isLast = checked && tabChoice.length === 1
                  const Icon = TAB_ICONS[t.id]
                  return (
                    <li key={t.id}>
                      <label title={isLast ? 'Keep at least one tab' : undefined}>
                        <span className="tabs-choice-name"><Icon size={18} /> {t.name}</span>
                        <span className={`pd-switch ${checked ? 'is-on' : ''}`}>
                          <input type="checkbox" checked={checked} disabled={isLast} onChange={() => toggleTabChoice(t.id)} aria-label={t.name} />
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div className="section-modal-actions">
              <span className="section-spacer" />
              <button type="button" className="section-secondary-button" onClick={() => setShowEditModal(false)}>Cancel</button>
              <button type="submit" className="section-primary-button" disabled={savingDetails || !titleValue.trim()}>
                {savingDetails ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showCollaboratorsModal && (
        <div className="collaborators-modal-overlay" onClick={() => setShowCollaboratorsModal(false)}>
          <div className="collaborators-modal" onClick={e => e.stopPropagation()}>
            <div className="collaborators-modal-header">
              <h3>Share project</h3>
              <button type="button" className="collaborators-modal-close" onClick={() => setShowCollaboratorsModal(false)} aria-label="Close">×</button>
            </div>
            {shareError && (
              <div className="collaborators-error">
                <span>{shareError}</span>
                <button type="button" onClick={() => setShareError(null)}>×</button>
              </div>
            )}
            {canManageCollaborators && (
              <form className="collaborators-add-form" onSubmit={handleAddCollaborator}>
                <datalist id="recent-collaborators">
                  {collaboratorSuggestions.map(email => (
                    <option key={email} value={email} />
                  ))}
                </datalist>
                <div className="collaborators-email-fields">
                  {shareEmailFields.map((row, index) => (
                    <div key={index} className="collaborators-email-row">
                      <input
                        type="text"
                        inputMode="email"
                        placeholder="Collaborator email"
                        list="recent-collaborators"
                        autoComplete="off"
                        value={row.email}
                        onChange={e => handleShareEmailChange(index, e.target.value)}
                        className="collaborators-email-input"
                      />
                      <select
                        value={row.permission || 'view'}
                        onChange={e => handleSharePermissionChange(index, e.target.value)}
                        className="collaborators-permission-select"
                        title="Access"
                      >
                        <option value="view">View only</option>
                        <option value="edit">Full access</option>
                      </select>
                      {shareEmailFields.length > 1 && (
                        <button
                          type="button"
                          className="collaborators-remove-field-btn"
                          onClick={() => handleRemoveShareField(index)}
                          aria-label="Remove field"
                          title="Remove"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="collaborators-add-row">
                  <button type="submit" disabled={shareAdding || shareRemoveLoading || !hasAnyShareEmail} className="collaborators-add-btn">
                    {shareAdding ? 'Adding...' : 'Add'}
                  </button>
                  <button type="button" className="collaborators-add-more-btn" onClick={handleAddMoreField} disabled={shareAdding || shareRemoveLoading}>
                    Add more
                  </button>
                </div>
              </form>
            )}
            <div className="collaborators-list">
              <h4>Everyone with access</h4>
              <ul>
                {project.ownerEmail && (
                  <li key="owner" className="collaborators-list-item collaborators-list-item-owner">
                    <span className="collaborators-email">
                      <PersonLabel
                        name={project.members?.[project.ownerEmail.toLowerCase()]?.name}
                        email={project.ownerEmail}
                        avatarKey={project.members?.[project.ownerEmail.toLowerCase()]?.avatarKey}
                        isMe={project.ownerEmail.toLowerCase() === currentUserEmail}
                      />
                    </span>
                    <span className="collaborators-permission collaborators-permission-owner">Owner</span>
                  </li>
                )}
                {collaboratorsList.map(c => (
                  <li key={c.email} className="collaborators-list-item">
                    <span className="collaborators-email">
                      <PersonLabel
                        name={c.name}
                        email={c.email}
                        avatarKey={c.avatarKey}
                        isMe={!!c.email && c.email.toLowerCase() === currentUserEmail}
                      />
                    </span>
                    <span className="collaborators-permission">{c.permission === 'edit' ? 'Full access' : 'View only'}</span>
                      {(project.role === 'owner' || (c.email && c.email.toLowerCase() === currentUserEmail)) && (
                        <button
                          type="button"
                          className="collaborators-remove-btn"
                          onClick={() => handleRemoveCollaborator(c.email)}
                          disabled={shareAdding || shareRemoveLoading}
                          title={c.email && c.email.toLowerCase() === currentUserEmail ? 'Leave project' : 'Remove'}
                        >
                          {c.email && c.email.toLowerCase() === currentUserEmail ? 'Leave project' : 'Remove'}
                        </button>
                      )}
                  </li>
                ))}
              </ul>
              {!project.ownerEmail && collaboratorsList.length === 0 && pendingShareRequests.length === 0 && (
                <p className="collaborators-empty">No one has access yet.</p>
              )}
              {pendingShareRequests.length > 0 && (
                <>
                  <h4 className="collaborators-pending-title">Pending</h4>
                  <ul>
                    {pendingShareRequests.map((p) => (
                      <li key={p.email} className="collaborators-list-item collaborators-list-item-pending">
                        <span className="collaborators-email">
                          <PersonLabel name={p.name} email={p.email} avatarKey={p.avatarKey} />
                        </span>
                        <span className="collaborators-permission">{p.permission === 'edit' ? 'Full access' : 'View only'}</span>
                        {project.role === 'owner' && (
                          <button
                            type="button"
                            className="collaborators-remove-btn"
                            onClick={() => handleRemoveCollaborator(p.email)}
                            disabled={shareAdding || shareRemoveLoading}
                            title="Cancel request"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="project-content pd-content">
        <div className="tabs-hint-wrapper">
          <nav className="pd-tabs" role="tablist">
            {PROJECT_TABS.filter(t => shownTabIds.includes(t.id)).map(t => {
              const Icon = TAB_ICONS[t.id]
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={activeTab === t.id}
                  className={`pd-tab ${activeTab === t.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  <Icon size={18} />
                  <span>{t.name}</span>
                </button>
              )
            })}
          </nav>
          {isDemo && (
            <div className={`demo-tab-description demo-tab-description--${activeTab}`}>
              {{
                tasks:      'List all your tasks, assign them to team members and track progress as you go.',
                pictures:   'Capture your inspiration — mood boards, progress shots and design ideas all in one place.',
                references: 'Save links to tutorials, social media posts and anything that fuels your project.',
                supplies:   'Track everything you need — quantities, shopping links and a purchased checklist.',
              }[activeTab]}
            </div>
          )}
        </div>

        <div className="tab-content">
          {activeTab === 'tasks' && (
            <ProjectTasks
              tasks={project.tasks || []}
              projectId={project.id}
              onUpdate={fetchProject}
              onStatusUpdate={handleStatusChange}
              currentStatus={project.status}
              isShared={collaboratorsList.length > 0}
              isDemo={isDemo}
              projectTitle={project.title || ''}
              projectDescription={project.description || ''}
              collaborators={[
                ...(project.ownerEmail ? [project.ownerEmail] : []),
                ...(collaboratorsList || [])
                  .map(c => c.email)
                  .filter(email => email && email.toLowerCase() !== (project.ownerEmail || '').toLowerCase())
              ].map(email => {
                // Name + photo come from the project's members map (or the collaborators list as a fallback).
                const key = email.toLowerCase()
                const fromList = (collaboratorsList || []).find(c => (c.email || '').toLowerCase() === key)
                const name = project.members?.[key]?.name || fromList?.name || ''
                const avatarKey = project.members?.[key]?.avatarKey || fromList?.avatarKey || null
                const isMe = key === currentUserEmail
                return { email, name, avatarKey, label: isMe ? 'Me' : (name ? `${name} (${email})` : email) }
              })}
            />
          )}
          {activeTab === 'pictures' && (
            <ProjectPictures
              pictures={project.pictures || []}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
              canEdit={!!canManageCollaborators}
              isParentLoading={refreshing}
              currentUserEmail={currentUserEmail}
              memberEmails={[project.ownerEmail, ...(project.collaborators || []).map(c => c.email)]}
              members={project.members || {}}
            />
          )}
          {activeTab === 'references' && (
            <ProjectReferences
              references={project.references || []}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
            />
          )}
          {activeTab === 'supplies' && (
            <ProjectMaterials
              materials={project.materials || []}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
            />
          )}
          {activeTab === 'notes' && (
            <ProjectNotes
              notes={project.notes || []}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
              canEdit={!!canManageCollaborators}
              currentUserEmail={currentUserEmail}
              members={project.members || {}}
            />
          )}
          {activeTab === 'documents' && (
            <ProjectDocuments
              documents={(project.documents || []).filter(d => d.kind !== 'receipt')}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
              canEdit={!!canManageCollaborators}
              currentUserEmail={currentUserEmail}
              members={project.members || {}}
            />
          )}
          {activeTab === 'budget' && (
            <ProjectBudget
              budget={project.budget || null}
              documents={project.documents || []}
              projectId={project.id}
              onUpdate={fetchProject}
              isDemo={isDemo}
              canEdit={!!canManageCollaborators}
            />
          )}
        </div>
      </div>

    </div>
  )
}

export default ProjectDetails