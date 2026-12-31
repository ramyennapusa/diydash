import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import apiClient from '../services/api'
import ResolvedImage from './ResolvedImage'
import './ProjectCard.css'

const DEFAULT_PROJECT_IMAGE = '/draft2done-login-bg.png'

function ProjectCard({ project, onUpdate, onTogglePin }) {
  const navigate = useNavigate()
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleValue, setTitleValue] = useState(project.title || '')
  const [updatingTitle, setUpdatingTitle] = useState(false)

  const handleCardClick = () => {
    if (!editingTitle) {
      navigate(`/project/${project.id}`)
    }
  }

  const handleCollabIconClick = (e) => {
    e.stopPropagation()
    if (editingTitle) return
    navigate(`/project/${project.id}`, { state: { openShare: true } })
  }

  const handlePinClick = (e) => {
    e.stopPropagation()
    if (onTogglePin) onTogglePin(project)
  }

  const handleTitleEdit = (e) => {
    e.stopPropagation()
    setTitleValue(project.title || '')
    setEditingTitle(true)
  }

  const handleTitleCancel = (e) => {
    e.stopPropagation()
    setTitleValue(project.title || '')
    setEditingTitle(false)
  }

  const handleTitleSave = async (e) => {
    e.stopPropagation()
    if (!titleValue.trim()) {
      return
    }

    if (titleValue.trim() === project.title) {
      setEditingTitle(false)
      return
    }

    try {
      setUpdatingTitle(true)
      await apiClient.updateProject(project.id, { title: titleValue.trim() })
      setEditingTitle(false)
      // Refresh the project list if callback provided
      if (onUpdate) {
        onUpdate()
      }
    } catch (err) {
      console.error('Failed to update project title:', err)
      alert(err.message || 'Failed to update project title')
    } finally {
      setUpdatingTitle(false)
    }
  }

  const handleTitleKeyDown = (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') {
      handleTitleSave(e)
    } else if (e.key === 'Escape') {
      handleTitleCancel(e)
    }
  }

  // Update title value when project changes
  useEffect(() => {
    if (!editingTitle) {
      setTitleValue(project.title || '')
    }
  }, [project.title, editingTitle])

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  // Calculate task progress percentage (summary list may send taskCount instead of tasks[])
  const calculateTaskProgress = () => {
    if (project.tasks && Array.isArray(project.tasks) && project.tasks.length > 0) {
      const completedTasks = project.tasks.filter(task => task.completed === true).length
      return Math.round((completedTasks / project.tasks.length) * 100)
    }
    const total = project.taskCount
    const completed = project.completedTaskCount
    if (typeof total === 'number' && total > 0 && typeof completed === 'number') {
      return Math.round((completed / total) * 100)
    }
    return 0
  }

  const taskProgress = calculateTaskProgress()

  const getStatusColor = (status) => {
    switch (status) {
      case 'Completed':
        return 'status-completed'
      case 'In Progress':
        return 'status-in-progress'
      case 'Planning':
        return 'status-planning'
      case 'Deleted':
        return 'status-deleted'
      default:
        return 'status-default'
    }
  }

  const hasImage = (project.imageKey || project.image) && String(project.image || project.imageKey || '').trim() !== ''
  const imageUrl = hasImage ? (project.image || project.imageKey || '') : DEFAULT_PROJECT_IMAGE

  return (
    <div className="project-card" onClick={handleCardClick}>
      <div className="project-card-image">
        {hasImage ? (
          <ResolvedImage
            s3Key={project.imageKey}
            fallbackUrl={project.image}
            alt={project.title}
            onError={(e) => {
              e.target.src = DEFAULT_PROJECT_IMAGE
            }}
          />
        ) : (
          <img src={DEFAULT_PROJECT_IMAGE} alt={project.title} />
        )}
        {onTogglePin && (
          <button
            type="button"
            className={`project-pin-button${project.pinned ? ' is-pinned' : ''}`}
            title={project.pinned ? 'Unpin project' : 'Pin to top'}
            aria-label={project.pinned ? 'Unpin project' : 'Pin project to top'}
            aria-pressed={!!project.pinned}
            onClick={handlePinClick}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path
                d="M16 3l5 5-2.5 1-3.5 3.5.5 4.5-1.5 1.5-4-4L5 19.5 4.5 19 9 14.5l-4-4L6.5 9l4.5.5L14.5 6 15.5 3.5z"
                fill={project.pinned ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        <div className="project-card-status-row">
          <div 
            className={`project-status ${getStatusColor(project.status)}`}
            style={
              project.status === 'In Progress' && taskProgress > 0
                ? {
                    background: `linear-gradient(90deg, #7ea68f 0%, #7ea68f ${taskProgress}%, #e8dccb ${taskProgress}%, #e8dccb 100%)`,
                    color: taskProgress > 50 ? '#ffffff' : '#7b6145',
                    fontWeight: taskProgress > 50 ? '600' : '500'
                  }
                : {}
            }
            title={
              project.status === 'In Progress' && taskProgress > 0
                ? `${taskProgress}% of tasks completed`
                : project.status
            }
          >
            {project.status}
          </div>
          {project.hasCollaborators ? (
            <button
              type="button"
              className="project-collab-icon project-collab-icon-button"
              title="Shared with others – open share"
              aria-label="Open share project"
              onClick={handleCollabIconClick}
            >
              👥
            </button>
          ) : (
            <button
              type="button"
              className="project-collab-icon project-collab-icon-button project-share-icon"
              title="Share project"
              aria-label="Share project"
              onClick={handleCollabIconClick}
            >
              <span className="project-share-icon-inner">
                <span className="project-share-person">👤</span>
                <span className="project-share-plus">+</span>
              </span>
            </button>
          )}
        </div>
      </div>
      
      <div className="project-card-content">
        <div className="project-title-container">
          {editingTitle ? (
            <div className="project-title-edit">
              <input
                type="text"
                className="project-title-input"
                value={titleValue}
                onChange={(e) => setTitleValue(e.target.value)}
                onKeyDown={handleTitleKeyDown}
                onClick={(e) => e.stopPropagation()}
                disabled={updatingTitle}
                autoFocus
              />
              <div className="project-title-actions">
                <button
                  className="title-save-button"
                  onClick={handleTitleSave}
                  disabled={updatingTitle || !titleValue.trim()}
                  title="Save"
                >
                  ✓
                </button>
                <button
                  className="title-cancel-button"
                  onClick={handleTitleCancel}
                  disabled={updatingTitle}
                  title="Cancel"
                >
                  ✕
                </button>
              </div>
            </div>
          ) : (
            <div className="project-title-display">
              <h3 className="project-title">{project.title}</h3>
              <button
                className="card-edit-button"
                onClick={handleTitleEdit}
                title="Edit title"
                aria-label="Edit project title"
              >
                <span className="edit-icon">✏️</span>
              </button>
            </div>
          )}
        </div>
        <div className="project-meta">
          <span className="project-date">
            Started: {formatDate(project.createdDate)}
          </span>
        </div>
      </div>
    </div>
  )
}

export default ProjectCard