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
  test('shows empty state and hides add for viewers', () => {
    render(<ProjectNotes notes={[]} projectId="p1" canEdit={false} />)
    expect(screen.getByText('No notes yet')).toBeInTheDocument()
    expect(screen.queryByLabelText('New note')).not.toBeInTheDocument()
  })

  test('adds a note on top of the latest saved notes', async () => {
    const existing = { id: 'n0', title: 'From a collaborator', body: '' }
    apiClient.getProject.mockResolvedValueOnce({ notes: [existing] })
    const onUpdate = jest.fn()
    render(<ProjectNotes notes={[]} projectId="p1" canEdit currentUserEmail="Me@x.com" onUpdate={onUpdate} />)
    fireEvent.click(screen.getByLabelText('New note'))
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'Paint colours' } })
    fireEvent.change(screen.getByPlaceholderText('Start writing…'), { target: { value: 'Sage green' } })
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalled())
    const [, patch] = apiClient.updateProject.mock.calls[0]
    expect(patch.notes).toHaveLength(2)
    expect(patch.notes[0]).toEqual(existing)
    expect(patch.notes[1]).toMatchObject({ title: 'Paint colours', body: 'Sage green', updatedBy: 'me@x.com' })
    expect(onUpdate).toHaveBeenCalledWith(false)
  })

  test('uses first line as title when untitled', () => {
    render(<ProjectNotes notes={[{ id: 'a', title: '', body: 'Measure wall\nIt is 3m' }]} projectId="p1" />)
    expect(screen.getByText('Measure wall')).toBeInTheDocument()
    expect(screen.getByText('It is 3m')).toBeInTheDocument()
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
