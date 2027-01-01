import { render, screen, fireEvent, within } from '@testing-library/react'
import AdminDashboard, { BarChart } from './AdminDashboard'
import apiClient from '../services/api'

jest.mock('../services/api', () => ({ __esModule: true, default: { getAdminStats: jest.fn() } }))

const days = (values, key = 'count') =>
  values.map((v, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, [key]: v }))

function sampleStats(overrides = {}) {
  return {
    generatedAt: new Date().toISOString(),
    users: { total: 29, confirmed: 28, unconfirmed: 1, newThisWeek: 3, newThisMonth: 6, withProjects: 14, byProvider: { email: 29 }, signupsByDay: days([0, 1, 2]) },
    activity: { today: 2, last7Days: 5, last30Days: 9, iosUsers: 4, webUsers: 3, trackingSince: '2027-01-01T00:00:00.000Z' },
    projects: { total: 63, byStatus: { Planning: 34, 'In Progress': 17, Completed: 12 }, newThisWeek: 7, newThisMonth: 19, createdByDay: days([1, 0, 3]), updatedThisWeek: 23, withTasks: 36, avgTasksPerProject: 3.7 },
    content: { tasks: 234, tasksDone: 72, pictures: 275, videos: 0, documents: 1, receipts: 0, withBudget: 1, expenses: 2, withNotes: 2 },
    sharing: { sharedProjects: 29, collaborators: 39, distinctCollaborators: 14, pendingRequests: 3 },
    limits: { freeAtProjectLimit: 4, freeAtFileLimit: 0, freeAtAiLimit: 0, freeAiThisMonth: 0 },
    usage: {
      requestsByDay: days([10, 20, 30]), errorsByDay: days([0, 0, 1]), aiTasksByDay: days([0, 2, 1]),
      requests30Days: 60, errors30Days: 1, aiTaskSuggestions30Days: 3, aiProductSuggestions30Days: 4,
      byFunction: [{ name: 'get-projects', invocations: 40, errors: 0 }]
    },
    pro: {
      production: { active: 3, inTrial: 1, paying: 2, monthly: 2, yearly: 1, cancelling: 0, refunded: 0, expired: 0, everSubscribed: 3, mrrGross: 4.98, mrrNet: 4.23 },
      sandbox: { active: 1, everSubscribed: 1 },
      complimentary: 1,
      appleCommission: 0.15,
      revenueByMonth: [{ month: '2026-12', gross: 1.99, net: 1.69, refunds: 0, trialsStarted: 1, newPaid: 1, renewals: 0, cancellations: 0, expirations: 0 }],
      otherCurrencies: {},
      notificationsLogged: 2
    },
    costs: {
      currency: 'USD', monthToDate: 1, lastMonth: 1.09, forecastThisMonth: 1.17, cachedAt: Date.now(),
      thisMonthByService: [{ service: 'Amazon Route 53', amount: 1 }], lastMonthByService: [], byDay: days([0, 0.5, 0.5], 'amount')
    },
    money: { estimatedMonthlyRevenueNet: 4.23, awsThisMonthForecast: 1.17, fixedMonthlyCosts: [{ name: 'Apple Developer Program', monthly: 8.25 }], fixedMonthly: 8.25, estimatedMonthlyProfit: -5.19 },
    userList: [
      { email: 'b@example.com', name: 'Bea', signedUpAt: '2026-12-01T00:00:00Z', plan: 'pro', proProduct: 'monthly', proEnvironment: 'Production', lastActiveAt: new Date().toISOString(), usesIos: true, usesWeb: false, aiThisMonth: 0, sharedWithThem: 0, projects: 4, activeProjects: 4, tasks: 10, tasksDone: 5, files: 2, pictures: 8, status: 'CONFIRMED' },
      { email: 'a@example.com', name: null, signedUpAt: '2026-11-01T00:00:00Z', plan: 'free', proProduct: null, lastActiveAt: null, usesIos: false, usesWeb: false, aiThisMonth: 3, sharedWithThem: 1, projects: 0, activeProjects: 0, tasks: 0, tasksDone: 0, files: 0, pictures: 0, status: 'UNCONFIRMED' }
    ],
    errors: {},
    ...overrides
  }
}

beforeEach(() => apiClient.getAdminStats.mockReset())

test('shows the headline numbers', async () => {
  apiClient.getAdminStats.mockResolvedValue(sampleStats())
  render(<AdminDashboard />)
  expect(await screen.findByText('Admin dashboard')).toBeInTheDocument()
  expect(screen.getByText('-$5.19')).toBeInTheDocument()
  expect(screen.getByText("2 paying · after Apple's 15%")).toBeInTheDocument()
  expect(screen.getByText('Forecast $1.17')).toBeInTheDocument()
  expect(screen.getAllByText('Amazon Route 53').length).toBeGreaterThan(0)
})

test('tells non-admins the page is not for them', async () => {
  apiClient.getAdminStats.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }))
  render(<AdminDashboard />)
  expect(await screen.findByRole('alert')).toHaveTextContent('only for Draft2Done admins')
})

test('shows cost and metric errors without hiding the rest', async () => {
  apiClient.getAdminStats.mockResolvedValue(sampleStats({ costs: null, money: { ...sampleStats().money, estimatedMonthlyProfit: null }, errors: { costs: 'Could not read AWS costs from Cost Explorer.' } }))
  render(<AdminDashboard />)
  expect(await screen.findByText('Could not read AWS costs from Cost Explorer.')).toBeInTheDocument()
  expect(screen.getByText('Sign-ups per day')).toBeInTheDocument()
})

test('"Check costs now" asks for fresh costs', async () => {
  apiClient.getAdminStats.mockResolvedValue(sampleStats())
  render(<AdminDashboard />)
  fireEvent.click(await screen.findByRole('button', { name: 'Check costs now' }))
  expect(apiClient.getAdminStats).toHaveBeenLastCalledWith({ refreshCosts: true })
})

test('users table searches and sorts', async () => {
  apiClient.getAdminStats.mockResolvedValue(sampleStats())
  render(<AdminDashboard />)
  const table = (await screen.findByLabelText('Search users')).parentElement.querySelector('table')
  const firstUser = () => within(table).getAllByRole('row')[1]
  expect(firstUser()).toHaveTextContent('Bea') // most recently active first
  fireEvent.click(within(table).getByRole('button', { name: /^Projects/ }))
  expect(firstUser()).toHaveTextContent('Bea')
  fireEvent.click(within(table).getByRole('button', { name: /^Projects/ }))
  expect(firstUser()).toHaveTextContent('a@example.com')
  fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'bea' } })
  expect(within(table).getAllByRole('row')).toHaveLength(2)
})

test('bar chart shows the hovered value and a table view', () => {
  render(<BarChart title="Sign-ups" summary="3 in 30 days" points={[{ label: 'Dec 1', value: 1 }, { label: 'Dec 2', value: 2 }]} />)
  expect(screen.getByText('3 in 30 days')).toBeInTheDocument()
  fireEvent.mouseEnter(screen.getByRole('button', { name: 'Dec 2: 2' }))
  expect(screen.getByText('Dec 2: 2')).toBeInTheDocument()
  expect(screen.getByText('View as table')).toBeInTheDocument()
})
