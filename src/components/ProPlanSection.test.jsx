import { render, screen } from '@testing-library/react'

jest.mock('../services/api', () => ({ __esModule: true, default: {} }))
jest.mock('../services/auth', () => ({ auth: {}, isCognitoConfigured: () => false }))

import { ProPlanSection } from './Account'

const limits = { activeProjects: 3, aiSuggestionsPerMonth: 5, files: 20, peoplePerProject: 2 }

describe('ProPlanSection', () => {
  it('shows the free plan, usage and where to upgrade', () => {
    render(<ProPlanSection subscription={{
      plan: 'free', isPro: false, limits,
      usage: { activeProjects: 3, aiSuggestionsThisMonth: 1, files: 4 }
    }} />)
    expect(screen.getByText('Free')).toBeInTheDocument()
    expect(screen.getByText('3 of 3')).toBeInTheDocument()
    expect(screen.getByText('1 of 5')).toBeInTheDocument()
    expect(screen.getByText('4 of 20')).toBeInTheDocument()
    expect(screen.getByText(/upgrade in the Draft2Done iPhone app/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Get Draft2Done for iPhone/ })).toHaveAttribute('href', 'https://apps.apple.com/app/id6763844085')
  })

  it('shows Pro with the renewal date and no upgrade link', () => {
    render(<ProPlanSection subscription={{
      plan: 'pro', isPro: true, autoRenew: true, proExpiresAt: '2027-02-01T12:00:00.000Z', limits,
      usage: { activeProjects: 7, aiSuggestionsThisMonth: 0, files: 40 }
    }} />)
    expect(screen.getByText('Pro')).toBeInTheDocument()
    expect(screen.getByText(/Renews/)).toBeInTheDocument()
    expect(screen.getByText(/Manage subscription/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Get Draft2Done for iPhone/ })).toBeNull()
  })

  it('shows complimentary Pro', () => {
    render(<ProPlanSection subscription={{ plan: 'pro', isPro: true, complimentary: true, limits, usage: { activeProjects: 0, aiSuggestionsThisMonth: 0, files: 0 } }} />)
    expect(screen.getByText('Complimentary Pro.')).toBeInTheDocument()
  })

  it('says when the plan could not load', () => {
    render(<ProPlanSection subscription={null} error />)
    expect(screen.getByText(/Couldn't load your plan/)).toBeInTheDocument()
  })
})
