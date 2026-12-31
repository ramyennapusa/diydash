import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import apiClient from '../services/api'
import ProjectNotes from './ProjectNotes'
import ProjectDocuments from './ProjectDocuments'
import ProjectBudget from './ProjectBudget'
import { visibleTabIds } from './projectTabs'

beforeEach(() => {
  jest.clearAllMocks()
  window.confirm = jest.fn(() => true)
})

describe('visibleTabIds', () => {
  test('defaults to every tab', () => {
    expect(visibleTabIds({})).toEqual(['tasks', 'pictures', 'references', 'supplies', 'notes', 'documents', 'budget'])
  })
  test('keeps standard order and drops unknown ids', () => {
    expect(visibleTabIds({ visibleTabs: ['budget', 'tasks', 'bogus'] })).toEqual(['tasks', 'budget'])
  })
})

describe('ProjectNotes', () => {
  test('viewers see the note read-only', () => {
    render(<ProjectNotes notes={[{ id: 'main', title: '', body: 'Sage green' }]} projectId="p1" canEdit={false} />)
    const box = screen.getByLabelText('Project notes')
    expect(box).toHaveValue('Sage green')
    expect(box).toHaveAttribute('readonly')
  })

  test('merges older multiple notes into one, oldest first', () => {
    const notes = [
      { id: 'b', title: '', body: 'Second', updatedAt: '2026-02-01' },
      { id: 'a', title: 'Paint', body: 'Sage', updatedAt: '2026-01-01' },
    ]
    render(<ProjectNotes notes={notes} projectId="p1" canEdit />)
    expect(screen.getByLabelText('Project notes')).toHaveValue('Paint\nSage\n\nSecond')
  })

  test('saves a single note when the field loses focus', async () => {
    const onUpdate = jest.fn()
    render(<ProjectNotes notes={[]} projectId="p1" canEdit currentUserEmail="Me@x.com" onUpdate={onUpdate} />)
    const box = screen.getByLabelText('Project notes')
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'Measure wall' } })
    fireEvent.blur(box)
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalledTimes(1))
    const [id, patch] = apiClient.updateProject.mock.calls[0]
    expect(id).toBe('p1')
    expect(patch.notes).toHaveLength(1)
    expect(patch.notes[0]).toMatchObject({ id: 'main', body: 'Measure wall', updatedBy: 'me@x.com' })
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false))
  })

  test('clearing the note saves an empty list', async () => {
    render(<ProjectNotes notes={[{ id: 'main', title: '', body: 'Old' }]} projectId="p1" canEdit />)
    const box = screen.getByLabelText('Project notes')
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: '' } })
    fireEvent.blur(box)
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalledWith('p1', { notes: [] }))
  })
})

describe('ProjectDocuments', () => {
  const docs = [{ id: 'd1', name: 'Plan.pdf', contentType: 'application/pdf', size: 2048, uploadedBy: 'a@x.com' }]

  test('lists documents with size and uploader', () => {
    render(<ProjectDocuments documents={docs} projectId="p1" members={{ 'a@x.com': { name: 'Ana' } }} />)
    expect(screen.getByText('Plan.pdf')).toBeInTheDocument()
    expect(screen.getByText(/2 KB · Ana/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Delete Plan.pdf')).not.toBeInTheDocument()
  })

  test('rejects unsupported types without uploading', async () => {
    render(<ProjectDocuments documents={[]} projectId="p1" canEdit onUpdate={jest.fn()} />)
    const file = new File(['x'], 'virus.exe', { type: 'application/octet-stream' })
    fireEvent.change(screen.getByTestId('document-input'), { target: { files: [file] } })
    expect(await screen.findByRole('alert')).toHaveTextContent("virus.exe: this file type isn't supported.")
    expect(apiClient.uploadDocument).not.toHaveBeenCalled()
  })

  test('uploads allowed files', async () => {
    const onUpdate = jest.fn()
    render(<ProjectDocuments documents={[]} projectId="p1" canEdit onUpdate={onUpdate} />)
    const file = new File(['%PDF'], 'quote.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('document-input'), { target: { files: [file] } })
    await waitFor(() => expect(apiClient.uploadDocument).toHaveBeenCalledWith('p1', file))
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false))
  })

  test('deletes a document for editors', async () => {
    render(<ProjectDocuments documents={docs} projectId="p1" canEdit onUpdate={jest.fn()} />)
    fireEvent.click(screen.getByLabelText('Delete Plan.pdf'))
    await waitFor(() => expect(apiClient.deleteDocument).toHaveBeenCalledWith('p1', 'd1'))
  })
})

describe('ProjectBudget', () => {
  const budget = {
    total: 500,
    currency: 'USD',
    expenses: [
      { id: 'e1', name: 'Paint', amount: 120, paid: true },
      { id: 'e2', name: 'Brushes', amount: 30, paid: false },
    ],
  }

  test('shows spent and remaining', () => {
    render(<ProjectBudget budget={budget} projectId="p1" />)
    expect(screen.getByTestId('budget-spent')).toHaveTextContent('150')
    expect(screen.getByTestId('budget-remaining')).toHaveTextContent('350')
    expect(screen.getByText('Remaining')).toBeInTheDocument()
  })

  test('flags over budget', () => {
    render(<ProjectBudget budget={{ ...budget, total: 100 }} projectId="p1" />)
    expect(screen.getByText('Over budget')).toBeInTheDocument()
    expect(screen.getByTestId('budget-remaining')).toHaveTextContent('50')
  })

  test('adds an expense on top of the latest budget', async () => {
    apiClient.getProject.mockResolvedValueOnce({ budget })
    render(<ProjectBudget budget={budget} projectId="p1" canEdit onUpdate={jest.fn()} />)
    fireEvent.click(screen.getByLabelText('Add expense'))
    fireEvent.change(screen.getByLabelText('Expense name'), { target: { value: 'Tiles' } })
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '75.50' } })
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalled())
    const [, patch] = apiClient.updateProject.mock.calls[0]
    expect(patch.budget.total).toBe(500)
    expect(patch.budget.expenses).toHaveLength(3)
    expect(patch.budget.expenses[2]).toMatchObject({ name: 'Tiles', amount: 75.5, paid: false })
  })

  test('toggles paid', async () => {
    apiClient.getProject.mockResolvedValueOnce({ budget })
    render(<ProjectBudget budget={budget} projectId="p1" canEdit onUpdate={jest.fn()} />)
    fireEvent.click(screen.getByLabelText('Mark Brushes as paid'))
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalled())
    expect(apiClient.updateProject.mock.calls[0][1].budget.expenses[1].paid).toBe(true)
  })
})
