import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ProjectsList from './ProjectsList'
import apiClient from '../services/api'

jest.mock('../services/api')

const renderWithRouter = (component) =>
  render(<MemoryRouter>{component}</MemoryRouter>)

describe('ProjectsList Component', () => {
  test('renders heading, count and main controls', async () => {
    renderWithRouter(<ProjectsList />)
    expect(
      await screen.findByRole('button', { name: 'Create new project' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Projects' })).toBeInTheDocument()
    expect(await screen.findByText(/of \d+ projects/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Filter/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'List view' })).toBeInTheDocument()
  })

  test('switches to list view and remembers it', async () => {
    localStorage.clear()
    renderWithRouter(<ProjectsList />)
    await screen.findByText('Project B')
    fireEvent.click(screen.getByRole('button', { name: 'List view' }))
    expect(screen.getByText('Project B').closest('.pc-row')).toBeInTheDocument()
    expect(localStorage.getItem('projectsLayout')).toBe('list')
  })

  test('loads projects from API; default status filter shows In Progress and Planning only', async () => {
    renderWithRouter(<ProjectsList />)
    await waitFor(() => {
      expect(screen.getByText('Project B')).toBeInTheDocument()
      expect(screen.getByText('Project C')).toBeInTheDocument()
    })
    expect(screen.queryByText('Project A')).not.toBeInTheDocument()
  })

  test('exposes sort control wired to the projects list', async () => {
    renderWithRouter(<ProjectsList />)
    await screen.findByText('Project B')
    const sortSelect = screen.getByLabelText(/sort/i)
    expect(sortSelect).toHaveValue('newest')
  })

  const titlesInOrder = () =>
    screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

  test('pinned projects come first, and pinning moves a project to the top', async () => {
    sessionStorage.clear()
    localStorage.clear()
    apiClient.getProjects.mockResolvedValueOnce({
      projects: [
        { id: 'p1', title: 'Older pinned', status: 'Planning', createdDate: '2024-01-01', pinned: true },
        { id: 'p2', title: 'Newest', status: 'Planning', createdDate: '2024-03-01' },
        { id: 'p3', title: 'Middle', status: 'Planning', createdDate: '2024-02-01' },
      ],
      pendingCollaborationRequests: [],
    })
    renderWithRouter(<ProjectsList />)
    await screen.findByText('Older pinned')
    expect(titlesInOrder()).toEqual(['Older pinned', 'Newest', 'Middle'])

    const middleCard = screen.getByText('Middle').closest('.project-card')
    fireEvent.click(middleCard.querySelector('.project-pin-button'))
    expect(apiClient.setProjectPin).toHaveBeenCalledWith('p3', true)
    expect(titlesInOrder()).toEqual(['Middle', 'Older pinned', 'Newest'])
  })

  test('a failed pin is undone', async () => {
    sessionStorage.clear()
    localStorage.clear()
    apiClient.getProjects.mockResolvedValueOnce({
      projects: [
        { id: 'p2', title: 'Newest', status: 'Planning', createdDate: '2024-03-01' },
        { id: 'p3', title: 'Middle', status: 'Planning', createdDate: '2024-02-01' },
      ],
      pendingCollaborationRequests: [],
    })
    apiClient.setProjectPin.mockRejectedValueOnce(new Error('offline'))
    renderWithRouter(<ProjectsList />)
    await screen.findByText('Middle')
    const middleCard = screen.getByText('Middle').closest('.project-card')
    fireEvent.click(middleCard.querySelector('.project-pin-button'))
    await screen.findByText(/Couldn't pin the project/)
    expect(titlesInOrder()).toEqual(['Newest', 'Middle'])
  })
})
