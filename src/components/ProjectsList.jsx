import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import ProjectCard from './ProjectCard'
import CreateProject from './CreateProject'
import apiClient from '../services/api'
import { PROJECTS_CACHE_KEY, PROJECTS_LOCAL_CACHE_KEY } from '../services/projectsCache'
import { SearchIcon, FilterIcon, GridIcon, ListIcon, PlusIcon, XIcon, CheckIcon, PinIcon, ChevronDownIcon } from './Icons'
import './ProjectsList.css'

const DEFAULT_PROJECT_IMAGE = '/draft2done-login-bg.png'
const PROJECTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000

const statusClass = (status) => ({
  Completed: 'is-completed',
  'In Progress': 'is-in-progress',
  Planning: 'is-planning',
}[status] || '')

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
  const [layout, setLayout] = useState(() => {
    try { return localStorage.getItem('projectsLayout') === 'list' ? 'list' : 'grid' } catch { return 'grid' }
  })
  const changeLayout = (next) => {
    setLayout(next)
    try { localStorage.setItem('projectsLayout', next) } catch { /* ignore */ }
  }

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

  // Projects that count toward the heading total (deleted ones never show).
  const visibleTotal = useMemo(() => projects.filter(p => p.status !== 'Deleted').length, [projects])
  const pinnedProjects = filteredAndSortedProjects.filter(p => p.pinned)
  const otherProjects = filteredAndSortedProjects.filter(p => !p.pinned)
  const isFiltered = selectedStatuses.size !== statusOptions.length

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
    <div className="projects-list projects-page">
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

      <header className="pl-header">
        <div className="pl-heading">
          <h1 className="pl-title">Projects</h1>
          {!isLoading && visibleTotal > 0 && (
            <p className="pl-count">
              {filteredAndSortedProjects.length === visibleTotal
                ? `${visibleTotal} ${visibleTotal === 1 ? 'project' : 'projects'}`
                : `${filteredAndSortedProjects.length} of ${visibleTotal} projects`}
            </p>
          )}
        </div>
        <button
          className="pl-new-button"
          onClick={() => setShowCreateModal(true)}
          aria-label="Create new project"
        >
          <PlusIcon size={18} strokeWidth={2.2} />
          <span>New project</span>
        </button>
      </header>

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

      <div className="pl-toolbar">
        <div className="pl-search">
          <SearchIcon size={17} />
          <input
            type="search"
            id="search-input"
            placeholder="Search projects"
            aria-label="Search projects"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="pl-search-clear" onClick={() => setSearchQuery('')} aria-label="Clear search" type="button">
              <XIcon size={14} strokeWidth={2.2} />
            </button>
          )}
        </div>

        <div className="pl-toolbar-right">
          <div className="pl-filter filter-dropdown-container">
            <button
              type="button"
              className={`pl-chip-button ${isFiltered ? 'is-active' : ''}`}
              onClick={() => setShowFilterDropdown(!showFilterDropdown)}
              aria-expanded={showFilterDropdown}
              aria-haspopup="true"
            >
              <FilterIcon size={16} />
              <span>Filter</span>
              {isFiltered && <span className="pl-badge">{selectedStatuses.size}</span>}
            </button>
            {showFilterDropdown && (
              <div className="pl-menu" role="menu">
                <div className="pl-menu-label">Status</div>
                {statusOptions.map(status => (
                  <label key={status} className="pl-menu-item">
                    <input
                      type="checkbox"
                      checked={selectedStatuses.has(status)}
                      onChange={() => handleStatusToggle(status)}
                    />
                    <span className={`pl-status-dot ${statusClass(status)}`} aria-hidden="true" />
                    <span className="pl-menu-text">{status}</span>
                    {selectedStatuses.has(status) && <CheckIcon size={16} strokeWidth={2.2} className="pl-menu-check" />}
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className="pl-sort">
            <span className="pl-visually-hidden">Sort</span>
            <select
              id="sort-select"
              aria-label="Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="alphabetical">A–Z</option>
            </select>
            <ChevronDownIcon size={14} strokeWidth={2.2} />
          </label>

          <div className="pl-segmented" role="group" aria-label="Layout">
            <button type="button" className={layout === 'grid' ? 'is-selected' : ''} onClick={() => changeLayout('grid')} aria-label="Grid view" aria-pressed={layout === 'grid'}>
              <GridIcon size={16} />
            </button>
            <button type="button" className={layout === 'list' ? 'is-selected' : ''} onClick={() => changeLayout('list')} aria-label="List view" aria-pressed={layout === 'list'}>
              <ListIcon size={16} />
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="pl-loading">
          <div className="pl-spinner" />
          <p>Loading projects…</p>
        </div>
      ) : projects.length === 0 ? (
        <div className="pl-empty pl-empty--welcome">
          <div className="pl-empty-icon" aria-hidden="true">🛠️</div>
          <h2 className="pl-empty-title">Welcome to Draft2Done!</h2>
          <p className="pl-empty-text">
            Plan, track, and complete your DIY projects — from a birthday party to a home renovation.
          </p>
          <div className="pl-empty-actions">
            <button className="pl-new-button" onClick={() => setShowCreateModal(true)} disabled={isCreating}>
              <PlusIcon size={18} strokeWidth={2.2} /> Create my first project
            </button>
            <button className="pl-ghost-button" onClick={() => navigate('/demo')}>
              Explore a sample project
            </button>
          </div>
        </div>
      ) : filteredAndSortedProjects.length === 0 ? (
        <div className="pl-empty">
          <div className="pl-empty-icon" aria-hidden="true"><SearchIcon size={36} strokeWidth={1.4} /></div>
          <h3 className="pl-empty-title">No projects found</h3>
          <p className="pl-empty-text">
            {searchQuery.trim() !== ''
              ? `Nothing matches "${searchQuery}".`
              : selectedStatuses.size === 0
              ? 'Pick at least one status in Filter to see projects.'
              : 'No projects with the selected statuses.'}
          </p>
          {(searchQuery || selectedStatuses.size === 0) && (
            <button
              className="pl-ghost-button"
              onClick={() => { setSearchQuery(''); if (selectedStatuses.size === 0) setSelectedStatuses(new Set(['Planning', 'In Progress'])) }}
            >
              Clear search and filters
            </button>
          )}
        </div>
      ) : (
        <>
          {pinnedProjects.length > 0 && (
            <>
              <div className="pl-section-header"><PinIcon size={14} filled /> Pinned</div>
              <div className={layout === 'grid' ? 'pl-grid' : 'pl-list'}>
                {pinnedProjects.map(project => (
                  <ProjectCard key={project.id} project={project} layout={layout} onTogglePin={handleTogglePin} />
                ))}
              </div>
              {otherProjects.length > 0 && <hr className="pl-divider" />}
            </>
          )}
          {otherProjects.length > 0 && (
            <div className={layout === 'grid' ? 'pl-grid' : 'pl-list'}>
              {otherProjects.map(project => (
                <ProjectCard key={project.id} project={project} layout={layout} onTogglePin={handleTogglePin} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ProjectsList