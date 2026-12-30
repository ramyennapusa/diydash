export const PROJECTS_CACHE_KEY = 'draft2done_projects_cache_v1'
export const PROJECTS_LOCAL_CACHE_KEY = 'draft2done_projects_cache_local_v1'

// Emails the user has collaborated with before, from the last cached projects list.
export function readCachedRecentCollaborators() {
  for (const [storage, key] of [[sessionStorage, PROJECTS_CACHE_KEY], [localStorage, PROJECTS_LOCAL_CACHE_KEY]]) {
    try {
      const cached = JSON.parse(storage.getItem(key) || 'null')
      if (Array.isArray(cached?.recentCollaborators)) return cached.recentCollaborators
    } catch {
      // ignore malformed cache
    }
  }
  return []
}
