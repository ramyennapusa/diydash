import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import ProjectReferences from './ProjectReferences'
import apiClient from '../services/api'
import { detectSource, displayDomain, fallbackTitle, normalizeURL, sourceCaption } from './linkSources'

const links = [
  { id: 'a', title: 'Deck build', url: 'https://www.youtube.com/watch?v=1', description: 'Footings', sourceType: 'youtube' },
  { id: 'b', title: '', url: 'https://www.pinterest.com/pin/2', sourceType: 'website' },
  { id: 'c', title: 'Boards', url: 'https://www.homedepot.com/p/3', sourceType: 'website' },
  { id: 'd', title: 'Old tweet', url: 'https://twitter.com/x/status/4', sourceType: 'twitter' },
]

describe('linkSources', () => {
  test('detects the source from the URL, not the saved type', () => {
    expect(detectSource('https://youtu.be/abc')).toBe('youtube')
    expect(detectSource('m.youtube.com/watch?v=1')).toBe('youtube')
    expect(detectSource('https://www.instagram.com/reel/x', 'website')).toBe('instagram')
    expect(detectSource('https://pin.it/abc')).toBe('pinterest')
    expect(detectSource('https://www.pinterest.co.uk/pin/1')).toBe('pinterest')
    expect(detectSource('https://twitter.com/a')).toBe('x')
    expect(detectSource('https://old.reddit.com/r/diy')).toBe('reddit')
    expect(detectSource('https://www.tiktok.com/@a/video/1')).toBe('tiktok')
    expect(detectSource('https://fb.watch/xyz')).toBe('facebook')
    expect(detectSource('https://notyoutube.com/')).toBe('website')
    expect(detectSource('', 'twitter')).toBe('x')
    expect(detectSource('', 'nonsense')).toBe('website')
  })

  test('domains, captions and fallback titles', () => {
    expect(displayDomain('https://www.homedepot.com/p/1')).toBe('homedepot.com')
    expect(sourceCaption('youtube', 'https://www.youtube.com/watch?v=1')).toBe('YouTube · youtube.com')
    expect(sourceCaption('website', 'https://www.homedepot.com/p/1')).toBe('homedepot.com')
    expect(fallbackTitle('pinterest', 'https://pin.it/1')).toBe('Pinterest pin')
    expect(fallbackTitle('website', 'https://www.homedepot.com/p/1')).toBe('homedepot.com')
  })

  test('normalizeURL adds https and rejects non-links', () => {
    expect(normalizeURL('example.com/a')).toBe('https://example.com/a')
    expect(normalizeURL('http://example.com')).toBe('http://example.com')
    expect(normalizeURL('javascript:alert(1)')).toBe('')
    expect(normalizeURL('not a link')).toBe('')
    expect(normalizeURL('')).toBe('')
  })
})

describe('ProjectReferences', () => {
  test('shows small cards with source icons, fallback titles and captions', () => {
    render(<ProjectReferences references={links} projectId="p1" />)
    expect(screen.getByText('4 links')).toBeInTheDocument()
    expect(screen.getByText('Deck build')).toBeInTheDocument()
    expect(screen.getByText('Footings')).toBeInTheDocument()
    expect(screen.getByText('YouTube · youtube.com')).toBeInTheDocument()
    // No title saved: uses the source's name. Saved type "website" is corrected from the URL.
    expect(screen.getByText('Pinterest pin')).toBeInTheDocument()
    expect(screen.getByText('Pinterest · pinterest.com')).toBeInTheDocument()
    expect(screen.getByText('homedepot.com')).toBeInTheDocument()
    expect(screen.getByText('X · twitter.com')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'YouTube' })).toBeInTheDocument()
    // No source filter or source picker any more.
    expect(screen.queryByLabelText('Filter by source')).not.toBeInTheDocument()
    // Cards open the link in a new tab.
    const card = screen.getByText('Boards').closest('a')
    expect(card).toHaveAttribute('href', 'https://www.homedepot.com/p/3')
    expect(card).toHaveAttribute('target', '_blank')
    expect(card).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  test('the ⋯ menu edits and deletes', async () => {
    const onUpdate = jest.fn()
    jest.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ProjectReferences references={links} projectId="p1" onUpdate={onUpdate} />)

    fireEvent.click(screen.getByRole('button', { name: 'More options for Boards' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete/ }))
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalledWith('p1', {
      references: links.filter((l) => l.id !== 'c'),
    }))
    expect(onUpdate).toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'More options for Deck build' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Edit/ }))
    expect(screen.getByRole('heading', { name: 'Edit link' })).toBeInTheDocument()
    expect(screen.getByLabelText('Link')).toHaveValue('https://www.youtube.com/watch?v=1')
    expect(screen.getByLabelText(/^Title/)).toHaveValue('Deck build')
    window.confirm.mockRestore()
  })

  test('Escape closes the menu', () => {
    render(<ProjectReferences references={links} projectId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: 'More options for Boards' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  describe('adding a link', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('fills in the title from the page and saves the detected source', async () => {
      apiClient.getLinkPreview.mockResolvedValue('How to build a deck')
      render(<ProjectReferences references={[]} projectId="p1" />)
      fireEvent.click(screen.getByRole('button', { name: /Add a link/ }))

      const add = screen.getByRole('button', { name: 'Add' })
      expect(add).toBeDisabled()

      fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'youtu.be/abc' } })
      expect(screen.getByText('YouTube · youtu.be')).toBeInTheDocument()
      expect(add).toBeEnabled()
      expect(apiClient.getLinkPreview).not.toHaveBeenCalled()

      await act(async () => { jest.advanceTimersByTime(700) })
      expect(apiClient.getLinkPreview).toHaveBeenCalledWith('https://youtu.be/abc')
      await waitFor(() => expect(screen.getByLabelText(/^Title/)).toHaveValue('How to build a deck'))

      fireEvent.click(add)
      await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalled())
      const saved = apiClient.updateProject.mock.calls[0][1].references[0]
      expect(saved).toMatchObject({ title: 'How to build a deck', url: 'https://youtu.be/abc', sourceType: 'youtube', description: '' })
    })

    test('keeps a title the person typed', async () => {
      apiClient.getLinkPreview.mockResolvedValue('Page title')
      render(<ProjectReferences references={[]} projectId="p1" />)
      fireEvent.click(screen.getByRole('button', { name: /Add a link/ }))
      fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'My title' } })
      fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://example.com/a' } })
      await act(async () => { jest.advanceTimersByTime(700) })
      expect(apiClient.getLinkPreview).not.toHaveBeenCalled()
      expect(screen.getByLabelText(/^Title/)).toHaveValue('My title')
    })

    test('uses the fallback title when none is found', async () => {
      apiClient.getLinkPreview.mockResolvedValue('')
      render(<ProjectReferences references={[]} projectId="p1" />)
      fireEvent.click(screen.getByRole('button', { name: /Add a link/ }))
      fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://www.homedepot.com/p/9' } })
      expect(screen.getByLabelText(/^Title/)).toHaveAttribute('placeholder', 'homedepot.com')
      await act(async () => { jest.advanceTimersByTime(700) })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalled())
      expect(apiClient.updateProject.mock.calls[0][1].references[0]).toMatchObject({ title: 'homedepot.com', sourceType: 'website' })
    })
  })

  test('select mode deletes several links', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ProjectReferences references={links} projectId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByText('Deck build').closest('button'))
    fireEvent.click(screen.getByText('Boards').closest('button'))
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2' }))
    await waitFor(() => expect(apiClient.updateProject).toHaveBeenCalledWith('p1', {
      references: links.filter((l) => l.id === 'b' || l.id === 'd'),
    }))
    window.confirm.mockRestore()
  })

  test('demo projects have no edit controls', () => {
    render(<ProjectReferences references={links} projectId="demo" isDemo />)
    expect(screen.queryByRole('button', { name: /More options/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add link' })).not.toBeInTheDocument()
  })
})
