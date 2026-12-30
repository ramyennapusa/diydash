import { markupReducer, simplifyPoints, startMarkup, strokePath } from './markup'

const stroke = (id) => ({ id, type: 'stroke', color: '#111111', width: 6, points: [0, 0, 5, 5] })
const text = (id, value = '') => ({ id, type: 'text', color: '#111111', size: 40, x: 1, y: 2, text: value })
const run = (state, ...actions) => actions.reduce(markupReducer, state)

test('simplifyPoints drops points on a straight line and keeps corners', () => {
  expect(simplifyPoints([0, 0, 10.2, 0.1, 20, 0, 20, 20.4])).toEqual([0, 0, 20, 0, 20, 20])
  expect(simplifyPoints([3.4, 4.6])).toEqual([3, 5])
})

test('strokePath draws a dot for a single point', () => {
  expect(strokePath([3, 5])).toBe('M3 5L3 5')
  expect(strokePath([0, 0, 9, 9, 18, 0])).toBe('M0 0L9 9L18 0')
})

test('typing text is one undo step', () => {
  const s = run(startMarkup([stroke('a')]),
    { type: 'add', item: text('t') },
    { type: 'changeText', patch: { text: 'H' } },
    { type: 'changeText', patch: { text: 'Hi' } })
  expect(s.items[1].text).toBe('Hi')
  expect(run(s, { type: 'undo' }).items).toEqual([stroke('a')])
})

test('text left empty disappears without leaving an undo step', () => {
  const s = run(startMarkup(), { type: 'add', item: text('t') }, { type: 'finishText' })
  expect(s.items).toEqual([])
  expect(s.history).toEqual([])
})

test('editing saved text can be undone, then undo removes saved items', () => {
  let s = run(startMarkup([stroke('a'), text('t', 'Old')]),
    { type: 'select', id: 't' }, { type: 'changeText', patch: { text: 'New' } }, { type: 'undo' })
  expect(s.items[1].text).toBe('Old')
  s = run(s, { type: 'undo' })
  expect(s.items).toEqual([stroke('a')])
})
