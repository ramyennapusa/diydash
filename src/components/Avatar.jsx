import { useState, useEffect } from 'react'
import ResolvedImage from './ResolvedImage'
import './Avatar.css'

// Same palette as the iPhone app so a person looks the same on both.
const TINTS = ['#cc785c', '#6b8f78', '#7385ad', '#b38f59', '#99739e', '#61949e']

function tintFor(key) {
  let sum = 0
  for (const ch of String(key || '').toLowerCase()) {
    sum = (sum * 31 + ch.codePointAt(0)) & 0x7fffffff
  }
  return TINTS[sum % TINTS.length]
}

/** Round profile photo with an initial fallback (from name, else email). */
export default function Avatar({ name, email, avatarKey, size = 32, className = '', title }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [avatarKey])

  const label = (name && name.trim()) || email || ''
  const initial = (label.trim().charAt(0) || '?').toUpperCase()
  const style = { width: size, height: size, fontSize: Math.round(size * 0.44) }

  return (
    <span
      className={`d2d-avatar ${className}`}
      style={{ ...style, background: tintFor(email || name) }}
      title={title}
      aria-hidden="true"
    >
      {initial}
      {avatarKey && !failed && (
        // Sits on top of the initial, so the initial still shows if the photo can't load.
        <ResolvedImage s3Key={avatarKey} alt="" className="d2d-avatar-img" onError={() => setFailed(true)} />
      )}
    </span>
  )
}

/** Avatar + name with the email underneath (just the email when no name is set). */
export function PersonLabel({ name, email, avatarKey, isMe = false, size = 32 }) {
  const display = name && name.trim()
  return (
    <span className="d2d-person">
      <Avatar name={display} email={email} avatarKey={avatarKey} size={size} />
      <span className="d2d-person-text">
        {display ? (
          <>
            <span className="d2d-person-name">{display}{isMe ? ' (you)' : ''}</span>
            <span className="d2d-person-email">{email}</span>
          </>
        ) : (
          <span className="d2d-person-name">{email}{isMe ? ' (you)' : ''}</span>
        )}
      </span>
    </span>
  )
}
