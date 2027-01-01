// Admin access on the website. The server decides (GET /admin/stats answers 403 to anyone else);
// this only hides the menu link from people who are not in the Cognito "admin" group.
import { auth } from './auth'

export const ADMIN_GROUP = 'admin'

/** Reads cognito:groups from a Cognito ID token without verifying it (display only). */
export function groupsFromIdToken(token) {
  if (!token || typeof token !== 'string') return []
  const part = token.split('.')[1]
  if (!part) return []
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))
    const groups = JSON.parse(json)['cognito:groups']
    return Array.isArray(groups) ? groups.map(String) : []
  } catch {
    return []
  }
}

export async function currentUserIsAdmin() {
  try {
    return groupsFromIdToken(await auth.getIdToken()).includes(ADMIN_GROUP)
  } catch {
    return false
  }
}
