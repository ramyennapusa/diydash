import { groupsFromIdToken } from './admin'

jest.mock('./auth', () => ({ auth: { getIdToken: jest.fn() } }))

const token = (payload) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.s`

test('reads Cognito groups from an ID token', () => {
  expect(groupsFromIdToken(token({ 'cognito:groups': ['admin'] }))).toEqual(['admin'])
  expect(groupsFromIdToken(token({ email: 'x@example.com' }))).toEqual([])
  expect(groupsFromIdToken('not-a-token')).toEqual([])
  expect(groupsFromIdToken(null)).toEqual([])
})
