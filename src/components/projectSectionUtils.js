// Small helpers shared by the Notes, Documents and Budget tabs.

export function memberName(email, members = {}, currentUserEmail = '') {
  const key = String(email || '').toLowerCase()
  if (!key) return ''
  if (key === String(currentUserEmail || '').toLowerCase()) return 'You'
  const name = members[key]?.name?.trim()
  return name || key
}

export function shortDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function newId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function errorMessage(err) {
  return err?.message || 'Something went wrong. Please try again.'
}
