import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import ProjectCard from './ProjectCard'
import CreateProject from './CreateProject'
import apiClient from '../services/api'
import { PROJECTS_CACHE_KEY, PROJECTS_LOCAL_CACHE_KEY } from '../services/projectsCache'
import './ProjectsList.css'

const DEFAULT_PROJECT_IMAGE = '/draft2done-login-bg.png'
const PROJECTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000

function ProjectsList() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState([])
  const [pendingCollaborationRequests, setPendingCollaborationRequests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [respondingToRequest, setRespondingToRequest] = useState(null)
  // By default, exclude "Completed" and "Deleted" - only show Planning and In Progress
  const [selectedStatuses, setSelectedStatuses] = useState(new Set(['Planning', 'In Progress']))
  const [sortBy, setSortBy] = useState('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [showFilterDropdown, setShowFilterDropdown] = useState(false)

  // Available status options shown in the homepage filter dropdown
  const statusOptions = ['Planning', 'In Progress', 'Completed']

  // Filter and sort projects
  const filteredAndSortedProjects = useMemo(() => {
    let filtered = projects

    // Apply status filter - show projects matching any selected status
    if (selectedStatuses.size > 0) {
      filtered = filtered.filter(project => selectedStatuses.has(project.status))
    }

    // Apply search filter
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase().trim()
      filtered = filtered.filter(project => {
        const title = (project.title || '').toLowerCase()
        const description = (project.description || '').toLowerCase()
        return title.includes(query) || description.includes(query)
      })
    }

    // Apply sorting
    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.createdDate) - new Date(a.createdDate)
        case 'oldest':
          return new Date(a.createdDate) - new Date(b.createdDate)
        case 'alphabetical':
          return a.title.localeCompare(b.title)
        default:
          return 0
      }
    })

    // Pinned projects first; each group keeps the chosen sort.
    return [...sorted.filter(p => p.pinned), ...sorted.filter(p => !p.pinned)]
  }, [projects, selectedStatuses, sortBy, searchQuery])

  const setPinnedLocally = (projectId, pinned) => {
    setProjects(prev => prev.map(p => (p.id === projectId ? { ...p, pinned } : p)))
  }

  // Optimistic pin toggle; reverts if the server call fails.
  const handleTogglePin = async (project) => {
    const pinned = !project.pinned
    setPinnedLocally(project.id, pinned)
    try {
      await apiClient.setProjectPin(project.id, pinned)
    } catch (err) {
      console.error('Failed to update pin:', err)
      setPinnedLocally(project.id, !pinned)
      setError(pinned ? "Couldn't pin the project. Please try again." : "Couldn't unpin the project. Please try again.")
    }
  }

  // Handle status checkbox toggle
  const handleStatusToggle = (status) => {
    setSelectedStatuses(prev => {
      const newSet = new Set(prev)
      if (newSet.has(status)) {
        newSet.delete(status)
      } else {
        newSet.add(status)
      }
      return newSet
    })
  }

  // Get filter button text
  const getFilterButtonText = () => {
    if (selectedStatuses.size === 0) {
      return 'No status selected'
    }
    if (selectedStatuses.size === statusOptions.length) {
      return 'All statuses'
    }
    if (selectedStatuses.size === 1) {
      return Array.from(selectedStatuses)[0]
    }
    return `${selectedStatuses.size} selected`
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showFilterDropdown && !event.target.closest('.filter-dropdown-container')) {
        setShowFilterDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showFilterDropdown])

  // Get project statistics
  const projectStats = useMemo(() => {
    const completed = projects.filter(p => p.status === 'Completed').length
    const inProgress = projects.filter(p => p.status === 'In Progress').length
    const planning = projects.filter(p => p.status === 'Planning').length
    const deleted = projects.filter(p => p.status === 'Deleted').length
    const total = projects.filter(p => p.status !== 'Deleted').length
    return { completed, inProgress, planning, deleted, total }
  }, [projects])

  // Handle stat card click to filter projects
  const handleStatClick = (statusType) => {
    switch (statusType) {
      case 'total':
        // Show all projects (excluding Deleted)
        setSelectedStatuses(new Set(['Planning', 'In Progress', 'Completed']))
        break
      case 'completed':
        setSelectedStatuses(new Set(['Completed']))
        break
      case 'inProgress':
        setSelectedStatuses(new Set(['In Progress']))
        break
      case 'planning':
        setSelectedStatuses(new Set(['Planning']))
        break
      default:
        break
    }
    // Close filter dropdown if open
    setShowFilterDropdown(false)
  }

  // Check if a stat card is active (matches current filter)
  const isStatActive = (statusType) => {
    switch (statusType) {
      case 'total':
        // Active if showing all three statuses (Planning, In Progress, Completed)
        return selectedStatuses.size === 3 && 
               selectedStatuses.has('Planning') && 
               selectedStatuses.has('In Progress') &&
               selectedStatuses.has('Completed')
      case 'completed':
        return selectedStatuses.size === 1 && selectedStatuses.has('Completed')
      case 'inProgress':
        return selectedStatuses.size === 1 && selectedStatuses.has('In Progress')
      case 'planning':
        return selectedStatuses.size === 1 && selectedStatuses.has('Planning')
      default:
        return false
    }
  }

  // Fetch projects from API
  const fetchProjects = async ({ showLoading = true } = {}) => {
    try {
      if (showLoading) {
        setIsLoading(true)
      }
      setError(null)
      // Load all projects, filtering will be done client-side
      const response = await apiClient.getProjects(null)
      const nextProjects = response.projects || []
      const nextPending = response.pendingCollaborationRequests || []
      const nextRecent = response.recentCollaborators || []
      setProjects(nextProjects)
      setPendingCollaborationRequests(nextPending)
      try {
        sessionStorage.setItem(
          PROJECTS_CACHE_KEY,
          JSON.stringify({
            projects: nextProjects,
            pendingCollaborationRequests: nextPending,
            recentCollaborators: nextRecent,
            cachedAt: Date.now()
          })
        )
        localStorage.setItem(
          PROJECTS_LOCAL_CACHE_KEY,
          JSON.stringify({
            projects: nextProjects,
            pendingCollaborationRequests: nextPending,
            recentCollaborators: nextRecent,
            cachedAt: Date.now()
          })
        )
      } catch (_) {
        // Ignore cache write errors (private mode/quota/etc.)
      }
    } catch (err) {
      console.error('Failed to load projects:', err)
      setError(err.message || 'Failed to load projects')
    } finally {
      if (showLoading) {
        setIsLoading(false)
      }
    }
  }

  // Load projects from API - load all projects, filter client-side
  useEffect(() => {
    let hasCache = false
    const applyCache = (cached) => {
      if (Array.isArray(cached.projects)) {
        setProjects(cached.projects)
        setPendingCollaborationRequests(cached.pendingCollaborationRequests || [])
        setIsLoading(false)
        hasCache = true
      }
    }
    try {
      const cachedRaw = sessionStorage.getItem(PROJECTS_CACHE_KEY)
      if (cachedRaw) {
        applyCache(JSON.parse(cachedRaw))
      } else {
        const localRaw = localStorage.getItem(PROJECTS_LOCAL_CACHE_KEY)
        if (localRaw) {
          const localCached = JSON.parse(localRaw)
          const age = Date.now() - (localCached.cachedAt || 0)
          if (age < PROJECTS_CACHE_TTL_MS) {
            applyCache(localCached)
          }
        }
      }
    } catch (_) {
      // Ignore cache read errors and proceed with normal fetch
    }

    // Always refresh in background; only show spinner if no cache was available.
    fetchProjects({ showLoading: !hasCache })
  }, [])

  const handleAcceptCollaboration = async (projectId) => {
    try {
      setRespondingToRequest(projectId)
      await apiClient.acceptCollaborationRequest(projectId)
      await fetchProjects()
    } catch (err) {
      console.error('Failed to accept collaboration:', err)
      // The invite may have been handled elsewhere or withdrawn: refresh so a stale card disappears.
      await fetchProjects({ showLoading: false })
    } finally {
      setRespondingToRequest(null)
    }
  }

  const handleDeclineCollaboration = async (projectId) => {
    try {
      setRespondingToRequest(projectId)
      await apiClient.declineCollaborationRequest(projectId)
      setPendingCollaborationRequests(prev => prev.filter(r => r.projectId !== projectId))
    } catch (err) {
      console.error('Failed to decline collaboration:', err)
      await fetchProjects({ showLoading: false })
    } finally {
      setRespondingToRequest(null)
    }
  }

  const handleCreateProject = async (projectData) => {
    try {
      setIsCreating(true)
      setError(null)

      const { suggestedTaskTitles, ...createPayload } = projectData

      // Call API to create project (API will handle S3 upload if imageData is provided)
      const newProject = await apiClient.createProject(createPayload)

      // Add AI-suggested tasks in parallel if any were selected
      if (suggestedTaskTitles && suggestedTaskTitles.length > 0) {
        await Promise.all(
          suggestedTaskTitles.map((title, index) =>
            apiClient.addTask(newProject.id, {
              title,
              description: '',
              completed: false,
              order: index,
            })
          )
        )
      }

      // Add the new project to the list
      setProjects(prev => [newProject, ...prev])
      // Close modal and take user into the new project to add tasks or pictures
      setShowCreateModal(false)
      navigate(`/project/${newProject.id}`)
    } catch (err) {
      console.error('Failed to create project:', err)
      setError(err.message || 'Failed to create project')
      throw err // Re-throw so CreateProject can handle it
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="projects-list">
      {showCreateModal && (
        <CreateProject
          onClose={() => setShowCreateModal(false)}
          onCreateProject={handleCreateProject}
          isCreating={isCreating}
        />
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

      {/* Stats Container */}
      <div className="stats-container">
        <div className="stats-grid">
          <div 
            className={`stat-card clickable ${isStatActive('total') ? 'active' : ''}`}
            onClick={() => handleStatClick('total')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleStatClick('total')
              }
            }}
            aria-label="Show all projects"
          >
            <div className="stat-number">{projectStats.total}</div>
            <div className="stat-label">Total Projects</div>
          </div>
          <div 
            className={`stat-card clickable ${isStatActive('completed') ? 'active' : ''}`}
            onClick={() => handleStatClick('completed')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleStatClick('completed')
              }
            }}
            aria-label="Show completed projects"
          >
            <div className="stat-number">{projectStats.completed}</div>
            <div className="stat-label">Completed</div>
          </div>
          <div 
            className={`stat-card clickable ${isStatActive('inProgress') ? 'active' : ''}`}
            onClick={() => handleStatClick('inProgress')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleStatClick('inProgress')
              }
            }}
            aria-label="Show in progress projects"
          >
            <div className="stat-number">{projectStats.inProgress}</div>
            <div className="stat-label">In Progress</div>
          </div>
          <div 
            className={`stat-card clickable ${isStatActive('planning') ? 'active' : ''}`}
            onClick={() => handleStatClick('planning')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleStatClick('planning')
              }
            }}
            aria-label="Show planning projects"
          >
            <div className="stat-number">{projectStats.planning}</div>
            <div className="stat-label">Planning</div>
          </div>
        </div>
      </div>

      {/* Collaboration requests – accept before project appears on homepage */}
      {pendingCollaborationRequests.length > 0 && (
        <div className="collaboration-requests-banner">
          <h3 className="collaboration-requests-title">Collaboration requests</h3>
          <p className="collaboration-requests-intro">Someone wants to share a project with you. Accept to add it to your homepage, or decline.</p>
          <ul className="collaboration-requests-list">
            {pendingCollaborationRequests.map((req) => (
              <li key={req.projectId} className="collaboration-request-item">
                <span className="collaboration-request-text">
                  <strong>{req.invitedBy || 'Someone'}</strong> invited you to collaborate on <strong>{req.projectTitle}</strong>
                  {req.permission === 'edit' ? ' (full access)' : ' (view only)'}.
                </span>
                <span className="collaboration-request-actions">
                  <button
                    type="button"
                    className="btn-accept-request"
                    onClick={() => handleAcceptCollaboration(req.projectId)}
                    disabled={respondingToRequest === req.projectId}
                  >
                    {respondingToRequest === req.projectId ? '…' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    className="btn-decline-request"
                    onClick={() => handleDeclineCollaboration(req.projectId)}
                    disabled={respondingToRequest === req.projectId}
                  >
                    Decline
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Projects Container */}
      <div className="projects-container">
        <div className="controls-group">
          <div className="controls-left">
            <button
              className="btn-create-project"
              onClick={() => setShowCreateModal(true)}
              aria-label="Create new project"
            >
              <span className="btn-create-icon">+</span>
              Create Project
            </button>
            
            <div className="control-item filter-dropdown-container">
              <label className="control-label">Filter:</label>
              <div className="filter-dropdown-wrapper">
                <button
                  type="button"
                  className="filter-dropdown-button"
                  onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                  aria-expanded={showFilterDropdown}
                  aria-haspopup="true"
                >
                  <span className="filter-button-text">{getFilterButtonText()}</span>
                  <span className={`filter-dropdown-arrow ${showFilterDropdown ? 'open' : ''}`}>▼</span>
                </button>
                {showFilterDropdown && (
                  <div className="filter-dropdown-menu">
                    {statusOptions.map(status => (
                      <label key={status} className="status-checkbox-label">
                        <input
                          type="checkbox"
                          checked={selectedStatuses.has(status)}
                          onChange={() => handleStatusToggle(status)}
                          className="status-checkbox"
                        />
                        <span className="status-checkbox-text">{status}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            
            <div className="control-item">
              <label htmlFor="sort-select" className="control-label">Sort:</label>
              <select 
                id="sort-select"
                value={sortBy} 
                onChange={(e) => setSortBy(e.target.value)}
                className="modern-select"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="alphabetical">Alphabetical</option>
              </select>
            </div>
          </div>

          <div className="controls-right">
            <div className="search-wrapper">
              <input
                type="text"
                id="search-input"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-input"
              />
              {searchQuery && (
                <button
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  type="button"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="loading-state">
            <div className="loading-spinner"></div>
            <p>Loading projects...</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="onboarding-welcome">
            <div className="onboarding-icon">🛠️</div>
            <h2 className="onboarding-title">Welcome to Draft2Done!</h2>
            <p className="onboarding-text">
              Plan, track, and complete your DIY projects — from a birthday party to a home renovation.
            </p>
            <div className="onboarding-actions">
              <button
                className="btn btn-primary"
                onClick={() => setShowCreateModal(true)}
                disabled={isCreating}
              >
                + Create my first project
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => navigate('/demo')}
              >
                Explore a sample project
              </button>
            </div>
          </div>
        ) : filteredAndSortedProjects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🔍</div>
            <h3 className="empty-state-title">No projects found</h3>
            <p className="empty-state-text">
              {searchQuery.trim() !== ''
                ? `No projects found matching "${searchQuery}". Try a different search term.`
                : selectedStatuses.size === 0
                ? 'No status filters selected. Please select at least one status to view projects.'
                : `No projects found with the selected status filters. Try adjusting your filters.`
              }
            </p>
            {selectedStatuses.size === 0 && (
              <button
                className="btn btn-primary"
                onClick={() => setSelectedStatuses(new Set(['Planning', 'In Progress']))}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="projects-grid">
            {filteredAndSortedProjects.map((project, index) => (
              <div 
                key={project.id} 
                className="project-item"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <ProjectCard project={project} onUpdate={fetchProjects} onTogglePin={handleTogglePin} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectsList