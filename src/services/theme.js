// Light / dark mode for the signed-in app. The choice is kept per browser.
// 'system' follows the operating system setting.

export const APPEARANCE_KEY = 'draft2done_appearance'
export const APPEARANCES = [
  { id: 'system', label: 'Match system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

export function getAppearance() {
  try {
    const v = localStorage.getItem(APPEARANCE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function setAppearance(value) {
  try {
    if (value === 'system') localStorage.removeItem(APPEARANCE_KEY)
    else localStorage.setItem(APPEARANCE_KEY, value)
  } catch { /* private mode: still applies for this visit */ }
  window.dispatchEvent(new CustomEvent('draft2done:appearance', { detail: value }))
}

const systemPrefersDark = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches

/** 'dark' or 'light' for a choice. */
export function resolveTheme(appearance) {
  if (appearance === 'dark' || appearance === 'light') return appearance
  return systemPrefersDark() ? 'dark' : 'light'
}

/** Sets data-theme on <html>. Sign-in and demo pages pass enabled=false and stay light. */
export function applyTheme(enabled, appearance = getAppearance()) {
  const theme = enabled ? resolveTheme(appearance) : 'light'
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  return theme
}
