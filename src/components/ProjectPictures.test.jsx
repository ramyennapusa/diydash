import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProjectPictures from './ProjectPictures'
import apiClient from '../services/api'

const mockPictures = [
  {
    id: '1',
    url: 'test-image-1.jpg',
    caption: 'Test Image 1',
    type: 'progress',
    order: 1,
  },
  {
    id: '2',
    url: 'test-image-2.jpg',
    caption: 'Test Image 2',
    type: 'final',
    order: 2,
  },
]

describe('ProjectPictures Component', () => {
  test('renders empty state when no pictures provided', () => {
    render(<ProjectPictures pictures={[]} />)
    expect(screen.getByText('No Pictures Yet')).toBeInTheDocument()
    expect(
      screen.getByText('Upload pictures to track your project progress.')
    ).toBeInTheDocument()
  })

  test('renders picture captions in the grid', () => {
    render(<ProjectPictures pictures={mockPictures} />)
    expect(screen.getByText('Test Image 1')).toBeInTheDocument()
    expect(screen.getByText('Test Image 2')).toBeInTheDocument()
  })

  test('opens lightbox when an image is clicked', () => {
    render(<ProjectPictures pictures={mockPictures} />)
    fireEvent.click(screen.getByAltText('Test Image 1'))
    expect(screen.getByRole('button', { name: '✕' })).toBeInTheDocument()
  })
})

describe('Picture markup', () => {
  const saved = [{ id: 't1', type: 'text', color: '#111111', size: 40, x: 10, y: 50, text: 'Old' }]

  beforeEach(() => {
    apiClient.savePictureMarkup.mockReset().mockResolvedValue({})
    // jsdom has no SVG geometry or pointer capture: use screen coordinates as canvas coordinates.
    SVGElement.prototype.getScreenCTM = () => ({ inverse: () => null })
    SVGElement.prototype.setPointerCapture = () => {}
    globalThis.DOMPoint = class {
      constructor(x, y) { this.x = x; this.y = y }
      matrixTransform() { return this }
    }
  })

  const open = (props = {}) => {
    render(<ProjectPictures pictures={mockPictures} projectId="p1" canEdit {...props} />)
    fireEvent.click(screen.getByAltText('Test Image 1'))
    const img = screen.getAllByAltText('Test Image 1').find(el => el.className === 'lightbox-image')
    Object.defineProperty(img, 'naturalWidth', { value: 800 })
    Object.defineProperty(img, 'naturalHeight', { value: 600 })
    fireEvent.load(img)
    return img
  }
  const pointer = (type, target, x, y) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
    Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true } })
    fireEvent(target, e)
  }
  const layer = () => screen.getByLabelText('Picture markup')
  const click = (name) => fireEvent.click(screen.getByRole('button', { name }))
  const tap = (target, x, y) => { pointer('pointerdown', target, x, y); pointer('pointerup', target, x, y) }

  test('is hidden for viewers', () => {
    open({ canEdit: false })
    expect(screen.queryByLabelText('Mark up picture')).toBeNull()
  })

  test('is hidden in the demo', () => {
    open({ isDemo: true })
    expect(screen.queryByLabelText('Mark up picture')).toBeNull()
  })

  test('draws, writes and saves', async () => {
    const onUpdate = jest.fn()
    open({ onUpdate })
    click('Mark up picture')
    pointer('pointerdown', layer(), 10, 10)
    pointer('pointermove', layer(), 100, 10)
    pointer('pointerup', layer(), 100, 10)
    click('T Text')
    tap(layer(), 200, 300)
    const input = screen.getByLabelText('Markup text')
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: 'Paint 10' } })
    click('Save')
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false))
    expect(apiClient.savePictureMarkup).toHaveBeenCalledWith('p1', '1', [
      expect.objectContaining({ type: 'stroke', points: [10, 10, 100, 10] }),
      expect.objectContaining({ type: 'text', x: 200, y: 300, text: 'Paint 10' }),
    ])
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(screen.getByText('Paint 10')).toBeInTheDocument()
    expect(screen.getByLabelText('Has markup')).toBeInTheDocument()
  })

  test('edits saved text, and clearing it removes it', async () => {
    open({ pictures: [{ ...mockPictures[0], markup: saved }, mockPictures[1]] })
    click('Mark up picture')
    click('T Text')
    tap(screen.getByText('Old'), 12, 45)
    const input = screen.getByLabelText('Markup text')
    expect(input).toHaveValue('Old')
    fireEvent.change(input, { target: { value: '' } })
    click('Save')
    await waitFor(() => expect(apiClient.savePictureMarkup).toHaveBeenCalledWith('p1', '1', []))
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())
  })

  test('drags text to move it', async () => {
    open({ pictures: [{ ...mockPictures[0], markup: saved }] })
    click('Mark up picture')
    click('T Text')
    pointer('pointerdown', screen.getByText('Old'), 12, 45)
    pointer('pointermove', layer(), 112, 95)
    pointer('pointerup', layer(), 112, 95)
    click('Save')
    await waitFor(() => expect(apiClient.savePictureMarkup).toHaveBeenCalledWith('p1', '1', [
      { ...saved[0], x: 110, y: 100 },
    ]))
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())
  })

  test('keeps the drawing when saving fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    apiClient.savePictureMarkup.mockRejectedValue(new Error('Too much markup'))
    open()
    click('Mark up picture')
    tap(layer(), 10, 10)
    click('Save')
    expect(await screen.findByRole('alert')).toHaveTextContent('Too much markup')
    expect(layer().querySelectorAll('path')).toHaveLength(1)
    console.error.mockRestore()
  })

  test('typing does not zoom or change picture, and cancel asks before discarding', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false)
    open()
    click('Mark up picture')
    click('T Text')
    tap(layer(), 10, 10)
    const input = screen.getByLabelText('Markup text')
    expect(fireEvent.keyDown(input, { key: '+' })).toBe(true)
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true)
    fireEvent.change(input, { target: { value: 'x' } })
    click('Cancel')
    expect(screen.getByRole('toolbar')).toBeInTheDocument()
    confirm.mockReturnValue(true)
    click('Cancel')
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(apiClient.savePictureMarkup).not.toHaveBeenCalled()
    confirm.mockRestore()
  })
})
