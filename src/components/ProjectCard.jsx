import { useNavigate } from 'react-router-dom'
import ResolvedImage from './ResolvedImage'
import { PinIcon, ShareIcon, UsersIcon, ChevronRightIcon, ImageIcon } from './Icons'
import './ProjectCard.css'

const DEFAULT_PROJECT_IMAGE = '/draft2done-login-bg.png'

const STATUS_CLASS = {
  Completed: 'is-completed',
  'In Progress': 'is-in-progress',
  Planning: 'is-planning',
  Deleted: 'is-deleted',
}

/** "3 of 8 tasks done" from the full task list or the summary counts. */
function taskSummary(project) {
  let total = project.taskCount
  let done = project.completedTaskCount
  if (Array.isArray(project.tasks) && project.tasks.length > 0) {
    total = project.tasks.length
    done = project.tasks.filter(t => t.completed === true).length
  }
  if (typeof total !== 'number' || total === 0) return { text: 'No tasks yet' }
  const d = typeof done === 'number' ? done : 0
  return { text: `${d} of ${total} ${total === 1 ? 'task' : 'tasks'} done` }
}

function ProjectCard({ project, onTogglePin, layout = 'grid' }) {
  const navigate = useNavigate()
  const open = () => navigate(`/project/${project.id}`)

  const handleShare = (e) => {
    e.stopPropagation()
    navigate(`/project/${project.id}`, { state: { openShare: true } })
  }

  const handlePin = (e) => {
    e.stopPropagation()
    onTogglePin?.(project)
  }

  const onKeyDown = (e) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() }
  }

  const hasImage = String(project.image || project.imageKey || '').trim() !== ''
  const tasks = taskSummary(project)
  const statusClass = STATUS_CLASS[project.status] || ''

  const image = hasImage ? (
    <ResolvedImage
      s3Key={project.imageKey}
      fallbackUrl={project.image}
      alt={project.title}
      onError={(e) => { e.target.src = DEFAULT_PROJECT_IMAGE }}
    />
  ) : layout === 'list' ? (
    <span className="pc-placeholder" aria-hidden="true"><ImageIcon size={20} /></span>
  ) : (
    <img src={DEFAULT_PROJECT_IMAGE} alt={project.title} />
  )

  const pinButton = onTogglePin && (
    <button
      type="button"
      className={`pc-icon-button project-pin-button${project.pinned ? ' is-pinned' : ''}`}
      title={project.pinned ? 'Unpin' : 'Pin to top'}
      aria-label={project.pinned ? 'Unpin project' : 'Pin project to top'}
      aria-pressed={!!project.pinned}
      onClick={handlePin}
    >
      <PinIcon size={15} filled={project.pinned} />
    </button>
  )

  const shareButton = (
    <button
      type="button"
      className="pc-icon-button pc-share"
      title={project.hasCollaborators ? 'Shared · manage' : 'Share project'}
      aria-label={project.hasCollaborators ? 'Open share project' : 'Share project'}
      onClick={handleShare}
    >
      {project.hasCollaborators ? <UsersIcon size={15} /> : <ShareIcon size={15} />}
    </button>
  )

  const status = (
    <span className={`pc-status ${statusClass}`}>
      <span className="pc-status-dot" aria-hidden="true" />
      {project.status}
    </span>
  )

  if (layout === 'list') {
    return (
      <div className="project-card pc-row" role="link" tabIndex={0} onClick={open} onKeyDown={onKeyDown}>
        <div className="pc-thumb">{image}</div>
        <div className="pc-row-main">
          <h3 className="project-title pc-title">{project.title}</h3>
          <div className="pc-meta">
            {status}
            <span className="pc-sep" aria-hidden="true">·</span>
            <span>{tasks.text}</span>
            {project.hasCollaborators && (
              <>
                <span className="pc-sep" aria-hidden="true">·</span>
                <span className="pc-shared"><UsersIcon size={14} /> Shared</span>
              </>
            )}
          </div>
        </div>
        <div className="pc-row-actions">
          {pinButton}
          {shareButton}
          <ChevronRightIcon size={18} className="pc-chevron" />
        </div>
      </div>
    )
  }

  return (
    <div className="project-card pc-card" role="link" tabIndex={0} onClick={open} onKeyDown={onKeyDown}>
      <div className="pc-image">
        {image}
        <div className="pc-image-actions">
          {pinButton}
          {shareButton}
        </div>
        {project.hasCollaborators && (
          <span className="pc-shared-badge" title="Shared with others"><UsersIcon size={13} /></span>
        )}
      </div>
      <div className="pc-body">
        <h3 className="project-title pc-title">{project.title}</h3>
        <div className="pc-meta">
          {status}
          <span className="pc-sep" aria-hidden="true">·</span>
          <span>{tasks.text}</span>
        </div>
      </div>
    </div>
  )
}

export default ProjectCard
