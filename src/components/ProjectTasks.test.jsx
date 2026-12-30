import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProjectTasks from './ProjectTasks'
import apiClient from '../services/api'

const mockTasks = [
  {
    id: '1',
    title: 'Task 1',
    description: 'Description 1',
    completed: false,
    estimatedTime: '2 hours',
    difficulty: 'Beginner',
    order: 1,
    category: 'Planning',
  },
  {
    id: '2',
    title: 'Task 2',
    description: 'Description 2',
    completed: true,
    estimatedTime: '4 hours',
    difficulty: 'Intermediate',
    order: 2,
    category: 'Construction',
  },
]

describe('ProjectTasks Component', () => {
  test('renders empty state when no tasks provided', () => {
    render(<ProjectTasks tasks={[]} />)
    expect(screen.getByText('No Tasks Yet')).toBeInTheDocument()
    expect(
      screen.getByText('Create your first task to start tracking your project progress.')
    ).toBeInTheDocument()
  })

  test('renders task titles and descriptions', () => {
    render(<ProjectTasks tasks={mockTasks} />)
    expect(screen.getByText('Task 1')).toBeInTheDocument()
    expect(screen.getByText('Task 2')).toBeInTheDocument()
    expect(screen.getByText('Description 1')).toBeInTheDocument()
    expect(screen.getByText('Description 2')).toBeInTheDocument()
  })

  describe('Suggest tasks', () => {
    beforeEach(() => {
      apiClient.generateTasks.mockReset()
      apiClient.addTask.mockReset()
    })

    test('is not shown in demo mode', () => {
      render(<ProjectTasks tasks={mockTasks} projectId="p1" projectTitle="Deck" isDemo />)
      expect(screen.queryByText(/Suggest tasks/)).not.toBeInTheDocument()
    })

    test('is disabled when the project has no title', () => {
      render(<ProjectTasks tasks={mockTasks} projectId="p1" projectTitle="" />)
      expect(screen.getByRole('button', { name: /Suggest tasks/ })).toBeDisabled()
    })

    test('shows suggestions, skips existing tasks, and adds the selected ones', async () => {
      apiClient.generateTasks.mockResolvedValue({ tasks: ['Task 1', 'Buy lumber', 'Sand boards', 'buy lumber'] })
      apiClient.addTask.mockImplementation((_pid, t) => Promise.resolve({ task: { id: `srv-${t.title}`, title: t.title, order: t.order } }))
      const onUpdate = jest.fn()
      render(
        <ProjectTasks tasks={mockTasks} projectId="p1" projectTitle="Build a deck" projectDescription="Backyard" onUpdate={onUpdate} />
      )

      fireEvent.click(screen.getByRole('button', { name: /Suggest tasks/ }))
      expect(apiClient.generateTasks).toHaveBeenCalledWith('Build a deck', 'Backyard')

      // Existing "Task 1" and the duplicate "buy lumber" are filtered out
      await screen.findByText('Buy lumber')
      expect(screen.getByText('Sand boards')).toBeInTheDocument()
      expect(screen.getAllByRole('checkbox', { checked: true }).length).toBeGreaterThanOrEqual(2)

      fireEvent.click(screen.getByText('Sand boards')) // uncheck
      fireEvent.click(screen.getByRole('button', { name: 'Add (1)' }))

      await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false))
      expect(apiClient.addTask).toHaveBeenCalledTimes(1)
      expect(apiClient.addTask).toHaveBeenCalledWith('p1', expect.objectContaining({ title: 'Buy lumber', order: 3 }))
      expect(screen.getByText('Buy lumber')).toBeInTheDocument()
      expect(screen.queryByText('Sand boards')).not.toBeInTheDocument()
    })

    test('shows an error with a retry when generation fails', async () => {
      apiClient.generateTasks.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({ tasks: ['Prime walls'] })
      render(<ProjectTasks tasks={[]} projectId="p1" projectTitle="Paint room" />)

      // Empty project: button lives in the empty state (after the initial task fetch)
      fireEvent.click(await screen.findByRole('button', { name: /Suggest tasks/ }))
      await screen.findByText('Could not generate tasks. Please try again.')
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByText('Prime walls')).toBeInTheDocument()
    })
  })
})
