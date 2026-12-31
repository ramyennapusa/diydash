import React, { useState, useEffect, useRef } from 'react'
import '../styles/ProjectTasks.css'
import '../styles/DemoHints.css'
import apiClient from '../services/api'
import Avatar from './Avatar'

const normalizeTaskTitle = (title) => (title || '').trim().toLowerCase().replace(/\s+/g, ' ')

/** A task's assignee emails: the `assignees` list, else the legacy single `assignee`. */
const getTaskAssignees = (task) => {
  const raw = Array.isArray(task?.assignees) ? task.assignees : (task?.assignee ? [task.assignee] : [])
  const seen = new Set()
  const out = []
  for (const e of raw) {
    const email = String(e || '').trim()
    const key = email.toLowerCase()
    if (email && !seen.has(key)) { seen.add(key); out.push(email) }
  }
  return out
}

const ProjectTasks = ({ tasks: initialTasks = [], projectId, onUpdate, onStatusUpdate, currentStatus, isShared = false, collaborators = [], isDemo = false, projectTitle = '', projectDescription = '' }) => {
  const [tasks, setTasks] = useState(initialTasks)
  const [loading, setLoading] = useState(() => !isDemo && !!projectId && initialTasks.length === 0)
  const [error, setError] = useState(null)
  const [taskStates, setTaskStates] = useState({})
  const [creating, setCreating] = useState(false)
  const [draggedTaskId, setDraggedTaskId] = useState(null)
  const [draggedOverIndex, setDraggedOverIndex] = useState(null)
  const [showCompletionModal, setShowCompletionModal] = useState(false)
  const [hasShownCompletionPrompt, setHasShownCompletionPrompt] = useState(false)
  const [showUncompleteModal, setShowUncompleteModal] = useState(false)
  const [hasShownUncompletePrompt, setHasShownUncompletePrompt] = useState(false)
  const [showInProgressModal, setShowInProgressModal] = useState(false)
  const [hasShownInProgressPrompt, setHasShownInProgressPrompt] = useState(false)
  const [assignDropdownTaskId, setAssignDropdownTaskId] = useState(null)
  const [assigningTaskId, setAssigningTaskId] = useState(null)
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [editTaskText, setEditTaskText] = useState('')
  const [savingEditTaskId, setSavingEditTaskId] = useState(null)
  const [isSelectionMode, setIsSelectionMode] = useState(false)
  const [selectedTaskIds, setSelectedTaskIds] = useState(new Set())
  const [deletingSelected, setDeletingSelected] = useState(false)
  const [showSuggestModal, setShowSuggestModal] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [selectedSuggestions, setSelectedSuggestions] = useState(new Set())
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [suggestError, setSuggestError] = useState(null)
  const [addingSuggestions, setAddingSuggestions] = useState(false)
  const suggestRequestRef = useRef(0)
  // Optional extra context typed before suggesting; used only while the modal is open.
  const [suggestDetail, setSuggestDetail] = useState('')
  const [suggestStep, setSuggestStep] = useState('details')
  const editorRef = useRef(null)

  // Return focus to the task input after each task is saved
  useEffect(() => {
    if (!creating && editorRef.current) {
      editorRef.current.focus()
    }
  }, [creating])

  const taskToPayload = (task) => ({
    id: task.id,
    title: task.title,
    description: task.description || '',
    completed: task.completed || false,
    order: task.order ?? 0,
    estimatedTime: task.estimatedTime || '',
    difficulty: task.difficulty || 'Beginner',
    category: task.category || 'Planning',
    assignees: getTaskAssignees(task),
    assignee: getTaskAssignees(task)[0] || ''
  })

  // Fetch tasks from API
  const fetchTasks = async (showLoading = true) => {
    if (!projectId) return

    try {
      if (showLoading) setLoading(true)
      setError(null)
      const response = await apiClient.getTasks(projectId)
      setTasks(response.tasks || [])
    } catch (err) {
      console.error('Failed to load tasks:', err)
      setError(err.message || 'Failed to load tasks')
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  // Fetch tasks on mount when parent did not supply them (get-project now includes tasks).
  useEffect(() => {
    if (isDemo) return
    if (!projectId) {
      if (initialTasks.length > 0) setTasks(initialTasks)
      return
    }
    if (initialTasks.length > 0) {
      setTasks(initialTasks)
      setLoading(false)
      return
    }
    fetchTasks(true)
  }, [projectId])

  // Keep in sync when parent refreshes project (e.g. after mutations).
  useEffect(() => {
    if (isDemo || initialTasks.length === 0) return
    setTasks(initialTasks)
    setLoading(false)
  }, [initialTasks, isDemo])

  // Initialize task states from tasks
  useEffect(() => {
    const initialStates = {}
    tasks.forEach(task => {
      initialStates[task.id] = task.completed
    })
    setTaskStates(initialStates)
  }, [tasks])

  // Reset completion prompt when project status changes or when tasks are added/removed
  useEffect(() => {
    if (currentStatus === 'Completed') {
      setHasShownCompletionPrompt(true) // Don't show prompt if already completed
      setHasShownUncompletePrompt(false) // Reset uncomplete prompt when status changes to Completed
      setHasShownInProgressPrompt(true) // Do not ask to move to In Progress when already completed
    } else {
      // Reset prompt flag when project is not completed (allows showing again if tasks are uncompleted then re-completed)
      const allCompleted = tasks.length > 0 && tasks.every(task => task.completed)
      if (!allCompleted) {
        setHasShownCompletionPrompt(false)
      }
      // Reset uncomplete prompt when status is not Completed
      setHasShownUncompletePrompt(false)
      // If project leaves "In Progress", allow asking again when the next task is checked
      if (currentStatus !== 'In Progress') {
        setHasShownInProgressPrompt(false)
      } else {
        setHasShownInProgressPrompt(true)
      }
    }
  }, [currentStatus, tasks])

  const handleNewTaskKeyDown = async (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const text = editorRef.current?.textContent?.trim() || ''

      if (!text || !projectId || creating) {
        return
      }

      // Optimistic update: show task immediately, no waiting for API
      const tempId = `temp-${Date.now()}`
      const maxOrder = tasks.reduce((max, t) => Math.max(max, t.order || 0), 0)
      const optimisticTask = {
        id: tempId,
        title: text,
        description: '',
        completed: false,
        order: maxOrder + 1
      }
      setTasks(prev => [...prev, optimisticTask].sort((a, b) => (a.order || 0) - (b.order || 0)))
      if (editorRef.current) editorRef.current.textContent = ''
      setCreating(true)

      try {
        const response = await apiClient.addTask(projectId, {
          title: text,
          description: '',
          completed: false
        })
        const created = response?.task
        if (created) {
          // Replace temp task with real server task
          setTasks(prev =>
            prev.map(t =>
              t.id === tempId
                ? {
                    id: created.id,
                    title: created.title || text,
                    description: created.description || '',
                    completed: created.completed || false,
                    order: created.order != null ? created.order : optimisticTask.order
                  }
                : t
            ).sort((a, b) => (a.order || 0) - (b.order || 0))
          )
          // Silently refresh parent so project.tasks stays current (tab switch remounts this component)
          if (onUpdate) onUpdate(false)
        } else {
          await fetchTasks()
          if (onUpdate) onUpdate(false)
        }
      } catch (err) {
        console.error('Failed to create task:', err)
        // Rollback: remove the optimistic task and restore editor text
        setTasks(prev => prev.filter(t => t.id !== tempId))
        if (editorRef.current) editorRef.current.textContent = text
        alert(err.message || 'Failed to create task')
      } finally {
        setCreating(false)
      }
    }
  }

  // --- AI task suggestions (mirrors the iPhone app's "Suggest tasks" sheet) ---
  // Project description plus the optional extra detail, sent as one description.
  const combinedSuggestDescription = () => {
    const description = (projectDescription || '').trim()
    const detail = suggestDetail.trim()
    if (!description) return detail
    if (!detail) return description
    return `${description}\nMore detail: ${detail}`
  }

  const loadSuggestions = async () => {
    const requestId = ++suggestRequestRef.current
    setSuggestStep('results')
    setLoadingSuggestions(true)
    setSuggestError(null)
    try {
      const result = await apiClient.generateTasks(projectTitle.trim(), combinedSuggestDescription())
      if (requestId !== suggestRequestRef.current) return
      // Drop blanks, duplicates, and anything already in the task list
      const existing = new Set(tasks.map(t => normalizeTaskTitle(t.title)))
      const seen = new Set()
      const fresh = (result?.tasks || [])
        .map(t => (typeof t === 'string' ? t : t?.title || '').trim())
        .filter(t => {
          const key = normalizeTaskTitle(t)
          if (!key || existing.has(key) || seen.has(key)) return false
          seen.add(key)
          return true
        })
      setSuggestions(fresh)
      setSelectedSuggestions(new Set(fresh))
    } catch (err) {
      if (requestId !== suggestRequestRef.current) return
      console.error('generateTasks error:', err)
      setSuggestions([])
      setSelectedSuggestions(new Set())
      setSuggestError('Could not generate tasks. Please try again.')
    } finally {
      if (requestId === suggestRequestRef.current) setLoadingSuggestions(false)
    }
  }

  const handleOpenSuggestModal = () => {
    if (!projectTitle.trim() || isDemo) return
    setSuggestions([])
    setSelectedSuggestions(new Set())
    setSuggestDetail('')
    setSuggestStep('details')
    setSuggestError(null)
    setShowSuggestModal(true)
  }

  const handleCloseSuggestModal = () => {
    if (addingSuggestions) return
    suggestRequestRef.current++ // ignore any in-flight response
    setShowSuggestModal(false)
    setLoadingSuggestions(false)
    setSuggestError(null)
  }

  const handleToggleSuggestion = (title) => {
    setSelectedSuggestions(prev => {
      const next = new Set(prev)
      if (next.has(title)) next.delete(title)
      else next.add(title)
      return next
    })
  }

  const handleAddSuggestedTasks = async () => {
    const titles = suggestions.filter(t => selectedSuggestions.has(t))
    if (!projectId || titles.length === 0 || addingSuggestions) return

    // Optimistic: show all selected tasks right away, in order, at the end of the list
    const stamp = Date.now()
    let nextOrder = tasks.reduce((max, t) => Math.max(max, t.order || 0), 0) + 1
    const optimistic = titles.map((title, i) => ({
      id: `temp-suggest-${stamp}-${i}`,
      title,
      description: '',
      completed: false,
      order: nextOrder++
    }))
    setTasks(prev => [...prev, ...optimistic].sort((a, b) => (a.order || 0) - (b.order || 0)))
    setAddingSuggestions(true)
    setShowSuggestModal(false)

    // Create sequentially so the server keeps the same order
    let failed = 0
    for (const temp of optimistic) {
      try {
        const response = await apiClient.addTask(projectId, {
          title: temp.title,
          description: '',
          completed: false,
          order: temp.order
        })
        const created = response?.task
        setTasks(prev => prev.map(t =>
          t.id === temp.id
            ? {
                ...temp,
                ...(created || {}),
                id: created?.id || temp.id,
                title: created?.title || temp.title,
                order: created?.order != null ? created.order : temp.order
              }
            : t
        ))
      } catch (err) {
        console.error('Failed to add suggested task:', err)
        failed++
        setTasks(prev => prev.filter(t => t.id !== temp.id))
      }
    }

    setAddingSuggestions(false)
    if (onUpdate) onUpdate(false)
    if (failed > 0) {
      alert(`${failed} of ${titles.length} suggested task${titles.length === 1 ? '' : 's'} could not be added. Please try again.`)
    }
  }

  const canSuggest = !isDemo && !!projectId && !!projectTitle.trim()

  const suggestButton = !isDemo && projectId ? (
    <button
      type="button"
      className="tasks-suggest-btn"
      onClick={handleOpenSuggestModal}
      disabled={!canSuggest || addingSuggestions}
      title={projectTitle.trim() ? 'Get AI task ideas for this project' : 'Add a project title to get suggestions'}
    >
      {addingSuggestions ? 'Adding tasks…' : '✨ Suggest tasks'}
    </button>
  ) : null

  const suggestModal = showSuggestModal ? (
    <div className="completion-modal-overlay" onClick={handleCloseSuggestModal}>
      <div
        className="completion-modal suggest-tasks-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="suggest-tasks-title"
      >
        <h2 id="suggest-tasks-title" className="suggest-tasks-title">Suggest Tasks</h2>
        {suggestStep === 'details' ? (
          <div className="suggest-tasks-details">
            <label htmlFor="suggest-tasks-detail" className="suggest-tasks-detail-label">
              Add more detail <span className="suggest-tasks-optional">(optional)</span>
            </label>
            <textarea
              id="suggest-tasks-detail"
              className="suggest-tasks-detail-input"
              value={suggestDetail}
              onChange={(e) => setSuggestDetail(e.target.value)}
              placeholder="e.g. budget, style, room size, materials you already have"
              maxLength={500}
              rows={4}
              autoFocus
            />
            <p className="suggest-tasks-hint">
              Helps tailor ideas for “{projectTitle.trim()}”. It isn't saved to the project.
            </p>
            {(projectDescription || '').trim() && (
              <div className="suggest-tasks-existing">
                <span className="suggest-tasks-existing-label">Already included from the description</span>
                <p>{projectDescription.trim()}</p>
              </div>
            )}
            <div className="suggest-tasks-detail-actions">
              <button type="button" className="tasks-suggest-btn" onClick={loadSuggestions}>
                ✨ Suggest tasks
              </button>
              {!suggestDetail.trim() && (
                <button type="button" className="suggest-tasks-regenerate" onClick={loadSuggestions}>
                  Skip
                </button>
              )}
            </div>
          </div>
        ) : loadingSuggestions ? (
          <div className="suggest-tasks-status">
            <div className="loading-spinner"></div>
            <p>Generating task ideas…</p>
          </div>
        ) : suggestError ? (
          <div className="suggest-tasks-status">
            <p className="suggest-tasks-error">{suggestError}</p>
            <button type="button" className="tasks-suggest-btn" onClick={loadSuggestions}>
              Try again
            </button>
          </div>
        ) : suggestions.length === 0 ? (
          <div className="suggest-tasks-status">
            <p>No new task ideas — your list already covers the suggestions.</p>
            <button type="button" className="tasks-suggest-btn" onClick={loadSuggestions}>
              ↻ Regenerate
            </button>
          </div>
        ) : (
          <>
            <p className="suggest-tasks-subtitle">Suggested for “{projectTitle.trim()}”</p>
            <div className="suggest-tasks-list">
              {suggestions.map((title) => (
                <label key={title} className="suggest-tasks-item">
                  <input
                    type="checkbox"
                    checked={selectedSuggestions.has(title)}
                    onChange={() => handleToggleSuggestion(title)}
                  />
                  <span>{title}</span>
                </label>
              ))}
            </div>
            <p className="suggest-tasks-hint">Uncheck any you don't want.</p>
            <div className="suggest-tasks-result-actions">
              <button type="button" className="suggest-tasks-regenerate" onClick={loadSuggestions}>
                ↻ Regenerate
              </button>
              <button type="button" className="suggest-tasks-regenerate" onClick={() => setSuggestStep('details')}>
                ✎ {suggestDetail.trim() ? 'Edit details' : 'Add details'}
              </button>
            </div>
          </>
        )}
        <div className="completion-modal-actions">
          <button
            type="button"
            className="completion-button completion-button-primary"
            onClick={handleAddSuggestedTasks}
            disabled={suggestStep === 'details' || loadingSuggestions || selectedSuggestions.size === 0}
          >
            {selectedSuggestions.size > 0 ? `Add (${selectedSuggestions.size})` : 'Add'}
          </button>
          <button
            type="button"
            className="completion-button completion-button-secondary"
            onClick={handleCloseSuggestModal}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  ) : null

  const handleTaskToggle = async (taskId) => {
    if (!projectId) return

    const newCompletedState = !taskStates[taskId]
    
    // Update local state immediately for better UX
    setTaskStates(prev => ({
      ...prev,
      [taskId]: newCompletedState
    }))

    // Update the task in the tasks array
    const updatedTasks = tasks.map(task => 
      task.id === taskId 
        ? { ...task, completed: newCompletedState }
        : task
    )
    setTasks(updatedTasks)

    try {
      // Update backend with the new completion status
      const taskToUpdate = updatedTasks.find(t => t.id === taskId)
      if (taskToUpdate) {
        const updatedProjectTasks = updatedTasks.map(taskToPayload)

        await apiClient.updateProject(projectId, { tasks: updatedProjectTasks })
        
        // Check if all tasks are now completed (use updatedTasks array which has the latest completion state)
        const allCompleted = updatedTasks.length > 0 && updatedTasks.every(task => task.completed === true)
        
        // Show completion prompt if all tasks are completed and project is not already completed
        if (allCompleted && updatedTasks.length > 0 && currentStatus !== 'Completed' && !hasShownCompletionPrompt) {
          // Small delay to let the UI update first
          setTimeout(() => {
            setShowCompletionModal(true)
            setHasShownCompletionPrompt(true)
          }, 300)
        }

        // When user checks a task, offer to move project to "In Progress"
        if (
          newCompletedState &&
          currentStatus !== 'In Progress' &&
          currentStatus !== 'Completed' &&
          !hasShownInProgressPrompt
        ) {
          setTimeout(() => {
            setShowInProgressModal(true)
            setHasShownInProgressPrompt(true)
          }, 300)
        }
        
        // Show uncomplete prompt if a task is unchecked and project status is "Completed"
        if (!newCompletedState && currentStatus === 'Completed' && !hasShownUncompletePrompt) {
          // Small delay to let the UI update first
          setTimeout(() => {
            setShowUncompleteModal(true)
            setHasShownUncompletePrompt(true)
          }, 300)
        }
      }
    } catch (err) {
      console.error('Failed to update task completion:', err)
      // Revert on error
      setTaskStates(prev => ({
        ...prev,
        [taskId]: !newCompletedState
      }))
      const revertedTasks = tasks.map(task => 
        task.id === taskId 
          ? { ...task, completed: !newCompletedState }
          : task
      )
      setTasks(revertedTasks)
      alert(err.message || 'Failed to update task. Please try again.')
    }
  }

  const handleMarkProjectComplete = async () => {
    if (onStatusUpdate) {
      try {
        await onStatusUpdate('Completed')
        setShowCompletionModal(false)
      } catch (err) {
        console.error('Failed to mark project as complete:', err)
        alert(err.message || 'Failed to mark project as complete')
      }
    }
  }

  const handleDismissCompletionModal = () => {
    setShowCompletionModal(false)
  }

  const handleMarkProjectInProgress = async () => {
    if (onStatusUpdate) {
      try {
        await onStatusUpdate('In Progress')
        setShowUncompleteModal(false)
      } catch (err) {
        console.error('Failed to mark project as in progress:', err)
        alert(err.message || 'Failed to mark project as in progress')
      }
    }
  }

  const handleDismissUncompleteModal = () => {
    setShowUncompleteModal(false)
  }

  const handleMarkProjectInProgressFromCheck = async () => {
    if (onStatusUpdate) {
      try {
        await onStatusUpdate('In Progress')
        setShowInProgressModal(false)
      } catch (err) {
        console.error('Failed to mark project as in progress:', err)
        alert(err.message || 'Failed to mark project as in progress')
      }
    }
  }

  const handleDismissInProgressModal = () => {
    setShowInProgressModal(false)
  }

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) {
      return
    }

    if (!projectId) return

    try {
      // Remove task from local state immediately for better UX
      const updatedTasks = tasks.filter(task => task.id !== taskId)
      
      // Reorder remaining tasks
      const reorderedTasks = updatedTasks.map((task, index) => ({
        ...task,
        order: index + 1
      }))

      setTasks(reorderedTasks)

      // Update backend - remove task and reorder remaining tasks
      const updatedProjectTasks = reorderedTasks.map(taskToPayload)

      await apiClient.updateProject(projectId, { tasks: updatedProjectTasks })
      if (onUpdate) onUpdate(false)
    } catch (err) {
      console.error('Failed to delete task:', err)
      await fetchTasks()
      alert(err.message || 'Failed to delete task. Please try again.')
    }
  }

  const handleEnterSelectionMode = () => {
    setIsSelectionMode(true)
    setSelectedTaskIds(new Set())
  }

  const handleExitSelectionMode = () => {
    setIsSelectionMode(false)
    setSelectedTaskIds(new Set())
  }

  const handleToggleSelectTask = (taskId) => {
    setSelectedTaskIds(prev => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      return next
    })
  }

  const handleSelectAll = () => {
    if (selectedTaskIds.size === sortedTasks.length) {
      setSelectedTaskIds(new Set())
    } else {
      setSelectedTaskIds(new Set(sortedTasks.map(t => t.id)))
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedTaskIds.size === 0 || !projectId) return
    if (!window.confirm(`Delete ${selectedTaskIds.size} task${selectedTaskIds.size !== 1 ? 's' : ''}?`)) return

    setDeletingSelected(true)
    try {
      const remaining = tasks.filter(t => !selectedTaskIds.has(t.id))
      const reordered = remaining.map((t, i) => ({ ...t, order: i + 1 }))
      setTasks(reordered)
      setIsSelectionMode(false)
      setSelectedTaskIds(new Set())
      await apiClient.updateProject(projectId, { tasks: reordered.map(taskToPayload) })
      if (onUpdate) onUpdate(false)
    } catch (err) {
      console.error('Failed to delete selected tasks:', err)
      await fetchTasks()
      alert(err.message || 'Failed to delete tasks. Please try again.')
    } finally {
      setDeletingSelected(false)
    }
  }

  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/html', e.target)
    e.target.style.opacity = '0.5'
  }

  const handleDragEnd = (e) => {
    e.target.style.opacity = '1'
    setDraggedTaskId(null)
    setDraggedOverIndex(null)
  }

  const handleDragOver = (e, index) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDraggedOverIndex(index)
  }

  const handleDragLeave = () => {
    setDraggedOverIndex(null)
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    setDraggedOverIndex(null)

    if (!draggedTaskId || !projectId) return

    const sortedTasks = [...tasks].sort((a, b) => (a.order || 0) - (b.order || 0))
    const draggedTask = sortedTasks.find(t => t.id === draggedTaskId)
    if (!draggedTask) return

    const draggedIndex = sortedTasks.findIndex(t => t.id === draggedTaskId)
    if (draggedIndex === dropIndex) return

    // Reorder tasks
    const newTasks = [...sortedTasks]
    newTasks.splice(draggedIndex, 1)
    newTasks.splice(dropIndex, 0, draggedTask)

    // Update order values
    const updatedTasks = newTasks.map((task, index) => ({
      ...task,
      order: index + 1
    }))

    // Update local state immediately for better UX
    setTasks(updatedTasks)

    // Update in backend - tasks are stored in separate table
    // We need to update each task's order individually
    try {
      // Update each task's order via the project update endpoint
      // The backend should handle syncing to the tasks table
      const updatedProjectTasks = updatedTasks.map(taskToPayload)
      await apiClient.updateProject(projectId, { tasks: updatedProjectTasks })
    } catch (err) {
      console.error('Failed to update task order:', err)
      await fetchTasks()
      alert(`Failed to update task order: ${err.message || 'Unknown error'}. Please try again.`)
    }
  }

  // Toggle one collaborator on/off the task; an empty email clears every assignee.
  // The menu stays open so several people can be picked in a row.
  const handleAssignTask = async (taskId, email) => {
    if (!projectId) return
    const task = tasks.find(t => t.id === taskId)
    if (!task) return
    const current = getTaskAssignees(task)
    let next
    if (!email) {
      next = []
      setAssignDropdownTaskId(null)
    } else if (current.some(e => e.toLowerCase() === email.toLowerCase())) {
      next = current.filter(e => e.toLowerCase() !== email.toLowerCase())
    } else {
      next = [...current, email]
    }
    const previousTasks = tasks
    const updatedTasks = tasks.map(t => t.id === taskId ? { ...t, assignees: next, assignee: next[0] || '' } : t)
    setTasks(updatedTasks)
    try {
      setAssigningTaskId(taskId)
      const updatedProjectTasks = updatedTasks.map(taskToPayload)
      await apiClient.updateProject(projectId, { tasks: updatedProjectTasks })
    } catch (err) {
      setTasks(previousTasks)
      alert(err.message || 'Failed to assign task.')
    } finally {
      setAssigningTaskId(null)
    }
  }

  const handleStartEditTask = (task) => {
    setEditingTaskId(task.id)
    setEditTaskText(task.title || '')
  }

  const handleCancelEditTask = () => {
    setEditingTaskId(null)
    setEditTaskText('')
  }

  const handleSaveEditTask = async (taskId) => {
    if (!projectId || savingEditTaskId) return
    const nextTitle = editTaskText.trim()
    if (!nextTitle) {
      handleCancelEditTask()
      return
    }

    const previousTasks = tasks
    const updatedTasks = tasks.map(task =>
      task.id === taskId ? { ...task, title: nextTitle } : task
    )
    setTasks(updatedTasks)
    setEditingTaskId(null)
    setEditTaskText('')

    try {
      setSavingEditTaskId(taskId)
      const updatedProjectTasks = updatedTasks.map(taskToPayload)
      await apiClient.updateProject(projectId, { tasks: updatedProjectTasks })
    } catch (err) {
      setTasks(previousTasks)
      alert(err.message || 'Failed to update task title.')
    } finally {
      setSavingEditTaskId(null)
    }
  }

  if (loading) {
    return (
      <div className="tasks-empty">
        <div className="empty-state">
          <div className="loading-spinner"></div>
          <p>Loading tasks...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="tasks-empty">
        <div className="empty-state">
          <span className="empty-icon">⚠️</span>
          <h3>Error Loading Tasks</h3>
          <p>{error}</p>
          <button onClick={fetchTasks} className="upload-button" style={{ marginTop: '1rem' }}>
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!tasks || tasks.length === 0) {
    return (
      <div className="project-tasks">
        <div className="tasks-empty">
          <div className="empty-state">
            <span className="empty-icon">✅</span>
            <h3>No Tasks Yet</h3>
            <p>Create your first task to start tracking your project progress.</p>
            {suggestButton && <div className="tasks-empty-suggest">{suggestButton}</div>}
          </div>
        </div>
        {suggestModal}

        {/* Canvas Task Editor */}
        <div
          className="task-notepad-container"
          onClick={() => editorRef.current?.focus()}
        >
          <div
            ref={editorRef}
            contentEditable={!creating}
            suppressContentEditableWarning
            className="task-rich-editor"
            data-placeholder="Type a task and press Enter..."
            onKeyDown={handleNewTaskKeyDown}
            onPaste={(e) => {
              e.preventDefault()
              const text = e.clipboardData.getData('text/plain')
              document.execCommand('insertText', false, text)
            }}
            role="textbox"
            aria-label="New task input"
            aria-multiline="false"
          />
        </div>
      </div>
    )
  }

  // Sort tasks by order
  const sortedTasks = [...tasks].sort((a, b) => (a.order || 0) - (b.order || 0))

  // Calculate progress based on completed tasks
  // Use taskStates for real-time updates, but fall back to task.completed if taskStates doesn't have it
  const completedTasks = sortedTasks.filter(task => {
    return taskStates[task.id] !== undefined ? taskStates[task.id] : (task.completed || false)
  }).length
  const totalTasks = sortedTasks.length
  const progressPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

  return (
    <div className="project-tasks">
      {/* Progress Bar */}
      {totalTasks > 0 && (
        <div className="progress-hint-wrapper">
          {isDemo && (
            <div className="demo-hint demo-hint--progress">Track your progress at a glance</div>
          )}
          <div className="progress-overview">
            <div className="progress-bar-container">
              <span className="progress-percentage">{progressPercentage}%</span>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tasks List */}
      <div className="tasks-list">
        {!isDemo && sortedTasks.length > 0 && (
          <div className="tasks-selection-bar">
            {isSelectionMode ? (
              <>
                <label className="tasks-select-all">
                  <input
                    type="checkbox"
                    checked={selectedTaskIds.size === sortedTasks.length && sortedTasks.length > 0}
                    onChange={handleSelectAll}
                  />
                  {selectedTaskIds.size === sortedTasks.length ? 'Deselect All' : 'Select All'}
                </label>
                <span className="tasks-selected-count">
                  {selectedTaskIds.size > 0 ? `${selectedTaskIds.size} selected` : ''}
                </span>
                <button
                  className="tasks-delete-selected-btn"
                  onClick={handleDeleteSelected}
                  disabled={selectedTaskIds.size === 0 || deletingSelected}
                >
                  {deletingSelected ? 'Deleting…' : `Delete${selectedTaskIds.size > 0 ? ` (${selectedTaskIds.size})` : ''}`}
                </button>
                <button className="tasks-cancel-select-btn" onClick={handleExitSelectionMode}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                {suggestButton}
                <button className="tasks-select-btn" onClick={handleEnterSelectionMode}>
                  Select
                </button>
              </>
            )}
          </div>
        )}
        <div className="category-tasks">
          {sortedTasks.length === 0 ? (
            <div className="tasks-empty">
              <div className="empty-state">
                <span className="empty-icon">📝</span>
                <p>No tasks yet. Start typing below to add one.</p>
              </div>
            </div>
          ) : (
            sortedTasks.map((task, index) => (
              <div
                key={task.id}
                draggable={!isSelectionMode}
                onDragStart={!isSelectionMode ? (e) => handleDragStart(e, task.id) : undefined}
                onDragEnd={!isSelectionMode ? handleDragEnd : undefined}
                onDragOver={!isSelectionMode ? (e) => handleDragOver(e, index) : undefined}
                onDragLeave={!isSelectionMode ? handleDragLeave : undefined}
                onDrop={!isSelectionMode ? (e) => handleDrop(e, index) : undefined}
                className={`task-drag-wrapper ${draggedTaskId === task.id ? 'dragging' : ''} ${draggedOverIndex === index ? 'drag-over' : ''} ${isSelectionMode && selectedTaskIds.has(task.id) ? 'task-selected' : ''}`}
                style={isDemo && index === 0 ? { position: 'relative' } : undefined}
              >
                {isDemo && index === 0 && (
                  <div className="demo-hint demo-hint--assign">Assign tasks to team members</div>
                )}
                <TaskItem
                  task={task}
                  isCompleted={taskStates[task.id] !== undefined ? taskStates[task.id] : (task.completed || false)}
                  onToggle={() => handleTaskToggle(task.id)}
                  onDelete={() => handleDeleteTask(task.id)}
                  onEditStart={() => handleStartEditTask(task)}
                  onEditSave={() => handleSaveEditTask(task.id)}
                  onEditCancel={handleCancelEditTask}
                  isEditing={editingTaskId === task.id}
                  editTaskText={editTaskText}
                  onEditTaskTextChange={setEditTaskText}
                  isSavingEdit={savingEditTaskId === task.id}
                  isShared={isShared}
                  collaborators={collaborators}
                  onAssign={handleAssignTask}
                  assignDropdownOpen={assignDropdownTaskId === task.id}
                  onAssignDropdownToggle={() => setAssignDropdownTaskId(prev => prev === task.id ? null : task.id)}
                  onAssignDropdownClose={() => setAssignDropdownTaskId(null)}
                  isAssigning={assigningTaskId === task.id}
                  isDemo={isDemo}
                  isSelectionMode={isSelectionMode}
                  isSelected={selectedTaskIds.has(task.id)}
                  onSelect={() => handleToggleSelectTask(task.id)}
                />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Canvas Task Editor */}
      {!isDemo && (
        <div
          className="task-notepad-container"
          onClick={() => editorRef.current?.focus()}
        >
          <div
            ref={editorRef}
            contentEditable={!creating}
            suppressContentEditableWarning
            className="task-rich-editor"
            data-placeholder="Type a task and press Enter..."
            onKeyDown={handleNewTaskKeyDown}
            onPaste={(e) => {
              e.preventDefault()
              const text = e.clipboardData.getData('text/plain')
              document.execCommand('insertText', false, text)
            }}
            role="textbox"
            aria-label="New task input"
            aria-multiline="false"
          />
        </div>
      )}

      {suggestModal}

      {/* Completion Celebration Modal */}
      {showCompletionModal && (
        <div className="completion-modal-overlay" onClick={handleDismissCompletionModal}>
          <div className="completion-modal" onClick={(e) => e.stopPropagation()}>
            <div className="completion-modal-content">
              <div className="completion-icon">🎉</div>
              <h2 className="completion-title">Congratulations!</h2>
              <p className="completion-message">
                You've completed all tasks for this project! 🎊
              </p>
              <p className="completion-question">
                Would you like to mark this project as "Completed"?
              </p>
              <div className="completion-modal-actions">
                <button
                  className="completion-button completion-button-primary"
                  onClick={handleMarkProjectComplete}
                >
                  Yes, Mark as Complete
                </button>
                <button
                  className="completion-button completion-button-secondary"
                  onClick={handleDismissCompletionModal}
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Uncomplete Project Modal */}
      {showUncompleteModal && (
        <div className="completion-modal-overlay" onClick={handleDismissUncompleteModal}>
          <div className="completion-modal" onClick={(e) => e.stopPropagation()}>
            <div className="completion-modal-content">
              <div className="completion-icon">📝</div>
              <h2 className="completion-title">Task Unchecked</h2>
              <p className="completion-message">
                You've unchecked a task in this completed project.
              </p>
              <p className="completion-question">
                Would you like to change the project status back to "In Progress"?
              </p>
              <div className="completion-modal-actions">
                <button
                  className="completion-button completion-button-primary"
                  onClick={handleMarkProjectInProgress}
                >
                  Yes, Mark as In Progress
                </button>
                <button
                  className="completion-button completion-button-secondary"
                  onClick={handleDismissUncompleteModal}
                >
                  Keep as Completed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showInProgressModal && (
        <div className="completion-modal-overlay" onClick={handleDismissInProgressModal}>
          <div className="completion-modal" onClick={(e) => e.stopPropagation()}>
            <div className="completion-modal-content">
              <div className="completion-icon">🚀</div>
              <h2 className="completion-title">Task Started</h2>
              <p className="completion-message">
                You checked a task for this project.
              </p>
              <p className="completion-question">
                Would you like to change the project status to "In Progress"?
              </p>
              <div className="completion-modal-actions">
                <button
                  className="completion-button completion-button-primary"
                  onClick={handleMarkProjectInProgressFromCheck}
                >
                  Yes, Mark as In Progress
                </button>
                <button
                  className="completion-button completion-button-secondary"
                  onClick={handleDismissInProgressModal}
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Separate TaskItem component for better organization
const TaskItem = ({
  task,
  isCompleted,
  onToggle,
  onDelete,
  onEditStart,
  onEditSave,
  onEditCancel,
  isEditing,
  editTaskText,
  onEditTaskTextChange,
  isSavingEdit,
  isShared,
  collaborators = [],
  onAssign,
  assignDropdownOpen,
  onAssignDropdownToggle,
  onAssignDropdownClose,
  isAssigning,
  isDemo = false,
  isSelectionMode = false,
  isSelected = false,
  onSelect
}) => {
  const assignWrapperRef = useRef(null)
  const skipBlurSaveRef = useRef(false)
  // Name + photo of each assignee (when they are on the project and have set them).
  const assignees = getTaskAssignees(task).map(email => {
    const collaborator = collaborators.find(c => (c.email || '').toLowerCase() === email.toLowerCase())
    const name = (collaborator?.name || '').trim()
    return { email, name, avatarKey: collaborator?.avatarKey, title: name ? `${name} (${email})` : email }
  })
  const hasAssignee = assignees.length > 0
  const isAssigned = (email) => assignees.some(a => a.email.toLowerCase() === (email || '').toLowerCase())
  const assigneeTitle = assignees.map(a => a.title).join(', ')
  // Keep people who were assigned but are no longer collaborators, so they can still be removed.
  const assignOptions = [
    ...collaborators.map(c => ({ email: c.email, label: c.label || c.email })),
    ...assignees.filter(a => !collaborators.some(c => (c.email || '').toLowerCase() === a.email.toLowerCase()))
      .map(a => ({ email: a.email, label: a.email }))
  ]

  useEffect(() => {
    if (!assignDropdownOpen || !onAssignDropdownClose) return
    const close = (e) => {
      if (assignWrapperRef.current && !assignWrapperRef.current.contains(e.target)) onAssignDropdownClose()
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [assignDropdownOpen, onAssignDropdownClose])

  return (
    <div className={`task-item ${isCompleted ? 'completed' : ''}`} onClick={isSelectionMode ? onSelect : undefined} style={isSelectionMode ? { cursor: 'pointer' } : undefined}>
      {isSelectionMode ? (
        <div className="task-select-checkbox-container">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onSelect}
            onClick={e => e.stopPropagation()}
            className="task-select-checkbox"
          />
        </div>
      ) : (
        <>
          <div className="task-drag-handle">⋮⋮</div>
          <div className="task-checkbox-container">
            <input
              type="checkbox"
              id={`task-${task.id}`}
              checked={isCompleted}
              onChange={isDemo ? undefined : onToggle}
              readOnly={isDemo}
              className="task-checkbox"
            />
            <label htmlFor={`task-${task.id}`} className="checkbox-label">
              <span className="checkmark">✓</span>
            </label>
          </div>
        </>
      )}

      <div
        className="task-content"
        onClick={() => !isSelectionMode && !isDemo && !isCompleted && !isEditing && onEditStart()}
      >
        <div className="task-header">
          {isEditing ? (
            <input
              type="text"
              className="task-title-edit-input"
              value={editTaskText}
              onChange={(e) => onEditTaskTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onEditSave()
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  skipBlurSaveRef.current = true
                  onEditCancel()
                }
              }}
              onBlur={() => {
                if (skipBlurSaveRef.current) {
                  skipBlurSaveRef.current = false
                  return
                }
                onEditSave()
              }}
              autoFocus
              disabled={isSavingEdit}
              aria-label="Edit task title"
            />
          ) : (
            <h5 className="task-title">{task.title}</h5>
          )}
          {task.estimatedTime && (
            <div className="task-badges">
              <span className="time-badge">
                ⏱️ {task.estimatedTime}
              </span>
            </div>
          )}
        </div>

        <p className="task-description">{task.description}</p>
      </div>

      {isShared && !isEditing && !isSelectionMode && (
        <div className="task-assign-wrapper" ref={assignWrapperRef}>
          {assignDropdownOpen && (
            <div className="task-assign-dropdown" role="listbox" aria-multiselectable="true">
              <button
                type="button"
                className="task-assign-option"
                onClick={() => onAssign(task.id, '')}
                role="option"
                aria-selected={!hasAssignee}
                disabled={isAssigning}
              >
                <span className="task-assign-check" aria-hidden="true">{hasAssignee ? '' : '✓'}</span>
                Unassigned
              </button>
              {assignOptions.map(o => (
                <button
                  key={o.email}
                  type="button"
                  className={`task-assign-option${isAssigned(o.email) ? ' task-assign-option--selected' : ''}`}
                  onClick={() => onAssign(task.id, o.email)}
                  role="option"
                  aria-selected={isAssigned(o.email)}
                  disabled={isAssigning}
                >
                  <span className="task-assign-check" aria-hidden="true">{isAssigned(o.email) ? '✓' : ''}</span>
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={`task-assign-button${hasAssignee ? ' task-assign-button--assigned' : ''}`}
            onClick={isDemo ? undefined : (e) => { e.stopPropagation(); onAssignDropdownToggle(); }}
            title={hasAssignee ? assigneeTitle : 'Assign to collaborator'}
            aria-label={hasAssignee ? `Assigned to ${assigneeTitle}` : 'Assign to collaborator'}
            aria-expanded={assignDropdownOpen}
            style={isDemo ? { cursor: 'default' } : undefined}
          >
            {hasAssignee ? (
              // Photos (or initials) only, up to three; names show in the dropdown and on hover.
              <span className="task-assign-avatars">
                {assignees.slice(0, 3).map(a => (
                  <Avatar key={a.email} name={a.name} email={a.email} avatarKey={a.avatarKey} size={24} />
                ))}
                {assignees.length > 3 && (
                  <span className="task-assign-more">+{assignees.length - 3}</span>
                )}
              </span>
            ) : '👤'}
          </button>
        </div>
      )}


      {!isDemo && !isSelectionMode && (
        <button
          className="task-delete-button"
          onClick={onDelete}
          title="Delete task"
          aria-label="Delete task"
        >
          ×
        </button>
      )}
    </div>
  )
}

export default ProjectTasks