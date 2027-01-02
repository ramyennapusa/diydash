// Where a link comes from, worked out from its URL. Matches the iPhone app (LinkSources.swift).

export const SOURCE_NAMES = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  pinterest: 'Pinterest',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  x: 'X',
  reddit: 'Reddit',
  website: 'Website',
}

const FALLBACK_TITLES = {
  youtube: 'YouTube video',
  instagram: 'Instagram post',
  pinterest: 'Pinterest pin',
  tiktok: 'TikTok video',
  facebook: 'Facebook post',
  x: 'Post on X',
  reddit: 'Reddit post',
}

// Adds https:// when the scheme is missing. Returns '' for text that is not a usable link.
export function normalizeURL(raw) {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    if (!url.hostname.includes('.')) return ''
    return withScheme
  } catch {
    return ''
  }
}

export function hostOf(raw) {
  const url = normalizeURL(raw)
  if (!url) return null
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

// "youtube.com" for "https://www.youtube.com/watch?v=…"
export function displayDomain(raw) {
  const host = hostOf(raw)
  if (!host) return null
  return host.replace(/^(www|m|mobile)\./, '')
}

// From the URL first (it can't be wrong), then the source saved with older links.
export function detectSource(url, saved) {
  const host = hostOf(url)
  if (host) {
    const matches = (...domains) => domains.some((d) => host === d || host.endsWith(`.${d}`))
    if (matches('youtube.com', 'youtu.be', 'youtube-nocookie.com')) return 'youtube'
    if (matches('instagram.com', 'instagr.am')) return 'instagram'
    if (matches('pinterest.com', 'pin.it') || host.includes('pinterest.')) return 'pinterest'
    if (matches('tiktok.com')) return 'tiktok'
    if (matches('facebook.com', 'fb.com', 'fb.watch')) return 'facebook'
    if (matches('x.com', 'twitter.com', 't.co')) return 'x'
    if (matches('reddit.com', 'redd.it')) return 'reddit'
    return 'website'
  }
  const s = (saved || '').toLowerCase()
  if (s === 'twitter') return 'x'
  return SOURCE_NAMES[s] ? s : 'website'
}

// "YouTube · youtube.com", or just the domain for other websites.
export function sourceCaption(source, url) {
  const domain = displayDomain(url)
  if (source === 'website') return domain || 'Link'
  return domain ? `${SOURCE_NAMES[source]} · ${domain}` : SOURCE_NAMES[source]
}

// A title for a link saved without one.
export function fallbackTitle(source, url) {
  return FALLBACK_TITLES[source] || displayDomain(url) || 'Link'
}

export function faviconURL(url) {
  const domain = displayDomain(url)
  return domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64` : null
}
