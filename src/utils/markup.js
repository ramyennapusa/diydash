/**
 * Picture markup: strokes and text drawn on a canvas that is always 1000 units wide
 * (height follows the picture's proportions), so it lines up at any display size.
 *   { id, type: 'stroke', color, width, points: [x, y, x, y, ...] }
 *   { id, type: 'text', color, size, x, y, text }     (x, y = left end of the baseline)
 */
export const CANVAS_WIDTH = 1000
// Sizes on screen while drawing; stored in canvas units so they then scale with the picture.
export const STROKE_SCREEN_PX = 4
export const TEXT_SCREEN_PX = 24
export const MAX_TEXT_LENGTH = 200
export const MARKUP_COLORS = [
  { name: 'Red', value: '#e5262b' },
  { name: 'Yellow', value: '#ffd400' },
  { name: 'Blue', value: '#1f6feb' },
  { name: 'Black', value: '#111111' },
  { name: 'White', value: '#ffffff' },
]

/** Outline that keeps text readable on any picture: dark around light colours, white around the rest. */
export const outlineFor = (color) => (['#ffd400', '#ffffff'].includes(color) ? '#111111' : '#ffffff')

export const newMarkupId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Drops points that barely change the line (Ramer–Douglas–Peucker) and rounds the rest. */
export function simplifyPoints(points, tolerance = 1) {
  const count = points.length / 2
  const keep = new Set([0, count - 1])
  const pending = [[0, count - 1]]
  while (pending.length) {
    const [first, last] = pending.pop()
    const ax = points[first * 2], ay = points[first * 2 + 1]
    const dx = points[last * 2] - ax, dy = points[last * 2 + 1] - ay
    const lengthSq = dx * dx + dy * dy
    let farthest = -1
    let max = tolerance
    for (let i = first + 1; i < last; i++) {
      const px = points[i * 2] - ax, py = points[i * 2 + 1] - ay
      const t = lengthSq ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSq)) : 0
      const distance = Math.hypot(px - t * dx, py - t * dy)
      if (distance > max) { max = distance; farthest = i }
    }
    if (farthest !== -1) {
      keep.add(farthest)
      pending.push([first, farthest], [farthest, last])
    }
  }
  return [...keep].sort((a, b) => a - b)
    .flatMap(i => [Math.round(points[i * 2]), Math.round(points[i * 2 + 1])])
}

/** SVG path through the points. A single point becomes a dot. */
export function strokePath(points) {
  let d = `M${points[0]} ${points[1]}`
  for (let i = points.length > 2 ? 2 : 0; i < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`
  return d
}

export const withoutEmptyText = (items) => items.filter(i => i.type !== 'text' || i.text.trim())

export const sameMarkup = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Editing state. `history` holds earlier versions of `items` for undo; `textChanged` says the
 * selected text already has an undo step, so typing a sentence undoes in one go.
 */
export const startMarkup = (items = []) => ({ items, history: [], selectedId: null, textChanged: false })

/** Finishes the current text: removes it if left empty, along with an undo step that would do nothing. */
function settle(state) {
  const items = withoutEmptyText(state.items)
  const { history } = state
  const noChange = history.length > 0 && sameMarkup(items, history[history.length - 1])
  return { items, history: noChange ? history.slice(0, -1) : history, selectedId: null, textChanged: false }
}

export function markupReducer(state, action) {
  switch (action.type) {
    case 'start':
      return startMarkup(action.items)
    case 'add': {
      const s = settle(state)
      const isText = action.item.type === 'text'
      return {
        items: [...s.items, action.item],
        history: [...s.history, s.items],
        selectedId: isText ? action.item.id : null,
        textChanged: isText,
      }
    }
    case 'select':
      return action.id === state.selectedId ? state : { ...settle(state), selectedId: action.id }
    case 'changeText': // changes the selected text: { text }, { color } or { x, y }
      if (!state.selectedId) return state
      return {
        ...state,
        items: state.items.map(i => (i.id === state.selectedId ? { ...i, ...action.patch } : i)),
        history: state.textChanged ? state.history : [...state.history, state.items],
        textChanged: true,
      }
    case 'finishText':
      return settle(state)
    case 'undo':
      return {
        items: state.history.length ? state.history[state.history.length - 1] : state.items.slice(0, -1),
        history: state.history.slice(0, -1),
        selectedId: null,
        textChanged: false,
      }
    default:
      return state
  }
}
