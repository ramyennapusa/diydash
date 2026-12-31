import { useState, useEffect, useRef, useCallback } from 'react'
import apiClient from '../services/api'
import Avatar from './Avatar'
import { fileToSquareJpeg } from '../utils/avatarImage'
import { auth, isCognitoConfigured } from '../services/auth'
import { APPEARANCES, getAppearance, setAppearance } from '../services/theme'
import './Account.css'


const APP_STORE_URL = 'https://apps.apple.com/app/id6763844085'

/** "Mar 4, 2027" from an ISO date, or '' */
function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Plan and usage. Upgrading and managing the subscription happen in the iPhone app for now. */
export function ProPlanSection({ subscription, error }) {
  if (error && !subscription) {
    return (
      <section className="account-section" aria-labelledby="settings-plan">
        <h2 id="settings-plan" className="account-section-title">Draft2Done Pro</h2>
        <p className="account-hint">Couldn't load your plan. Refresh the page to try again.</p>
      </section>
    )
  }
  if (!subscription) return null
  const { isPro, complimentary, autoRenew, proExpiresAt, limits, usage } = subscription
  const until = formatDate(proExpiresAt)
  const rows = [
    ['Active projects', usage?.activeProjects, limits?.activeProjects],
    ['Task suggestions this month', usage?.aiSuggestionsThisMonth, limits?.aiSuggestionsPerMonth],
    ['Files and receipts', usage?.files, limits?.files]
  ]
  return (
    <section className="account-section" aria-labelledby="settings-plan">
      <h2 id="settings-plan" className="account-section-title">Draft2Done Pro</h2>
      <div className="settings-plan-row">
        <span>Plan</span>
        <span className={`settings-plan-badge ${isPro ? 'settings-plan-badge--pro' : ''}`}>{isPro ? 'Pro' : 'Free'}</span>
      </div>
      {isPro ? (
        <>
          <p className="account-hint">
            {complimentary ? 'Complimentary Pro.' : until ? (autoRenew ? `Renews ${until}.` : `Pro until ${until}.`) : 'Pro is active.'}
          </p>
          {!complimentary && (
            <p className="account-hint">To change or cancel your subscription, use the Draft2Done iPhone app (Settings → Manage subscription) or your Apple ID settings.</p>
          )}
        </>
      ) : (
        <>
          <ul className="settings-usage">
            {rows.map(([label, used, limit]) => (
              <li key={label}>
                <span>{label}</span>
                <span className={used >= limit ? 'settings-usage--full' : ''}>{Math.min(used ?? 0, limit ?? 0)} of {limit}</span>
              </li>
            ))}
            <li>
              <span>People per project</span>
              <span>Up to {limits?.peoplePerProject}</span>
            </li>
          </ul>
          <p className="account-hint">
            Pro gives you unlimited projects, task suggestions, files and sharing, plus budget export.
            You can upgrade in the Draft2Done iPhone app (Settings → Upgrade to Pro), and Pro then works here too.
          </p>
          <a className="settings-plan-link" href={APP_STORE_URL} target="_blank" rel="noreferrer">
            Get Draft2Done for iPhone <span aria-hidden="true">↗</span>
          </a>
        </>
      )}
    </section>
  )
}

function Account({ user, onProfileUpdate, onLogout }) {
  const [name, setName] = useState(user?.name ?? '')
  const [appearance, setAppearanceState] = useState(getAppearance)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetCodeSent, setResetCodeSent] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  // Auto-save status for the name: 'idle' | 'saving' | 'saved' | { error }
  const [saveState, setSaveState] = useState('idle')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [photoSaving, setPhotoSaving] = useState(false)
  const fileInputRef = useRef(null)
  const [subscription, setSubscription] = useState(null)
  const [subscriptionError, setSubscriptionError] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient.getSubscription()
      .then((s) => { if (!cancelled) setSubscription(s) })
      .catch(() => { if (!cancelled) setSubscriptionError(true) })
    return () => { cancelled = true }
  }, [])

  // Only reset the fields when the saved values change (not when just the photo changes).
  useEffect(() => {
    setName(user?.name ?? '')
  }, [user?.name])

  // --- Auto-save (no Save button): name saves on Enter / leaving the field / leaving the page.
  // Country is no longer shown; the saved value is sent back unchanged.
  // Refs hold the latest values so the unmount save sees them.
  const latest = useRef({ name, user, onProfileUpdate })
  latest.current = { name, user, onProfileUpdate }
  const savingRef = useRef(false)
  const resaveRef = useRef(false)
  const savedTimerRef = useRef(null)

  const saveIfChanged = useCallback(async (overrides = {}) => {
    const { user: u, onProfileUpdate: update } = latest.current
    const nextName = (overrides.name ?? latest.current.name).trim()
    const nextCountry = u?.country ?? ''
    if (!u?.email) return
    if (nextName === (u.name ?? '') && nextCountry === (u.country ?? '')) return
    if (savingRef.current) {
      resaveRef.current = true
      return
    }
    savingRef.current = true
    clearTimeout(savedTimerRef.current)
    setSaveState('saving')
    try {
      const profile = await apiClient.updateProfile({ name: nextName, country: nextCountry })
      const current = latest.current.user || u
      update?.({
        ...current,
        name: profile?.name ?? nextName,
        country: profile?.country || undefined,
        avatarKey: profile?.avatarKey ?? current?.avatarKey ?? null,
      })
      setSaveState('saved')
      savedTimerRef.current = setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 2000)
    } catch (err) {
      // Keep what the user typed; they can try again.
      resaveRef.current = false
      setSaveState({ error: err.message || 'Failed to save.' })
    } finally {
      savingRef.current = false
    }
    if (resaveRef.current) {
      resaveRef.current = false
      saveIfChanged()
    }
  }, [])

  // Leaving the page saves anything not yet saved.
  useEffect(() => () => {
    clearTimeout(savedTimerRef.current)
    saveIfChanged()
  }, [saveIfChanged])

  const handleProfileSubmit = (e) => {
    e.preventDefault()
    saveIfChanged()
  }

  const handlePhotoChosen = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMessage({ type: '', text: '' })
    setPhotoSaving(true)
    try {
      const dataUrl = await fileToSquareJpeg(file)
      const profile = await apiClient.updateProfile({ avatarData: dataUrl, avatarContentType: 'image/jpeg' })
      onProfileUpdate?.({ ...user, avatarKey: profile?.avatarKey ?? null })
      setMessage({ type: 'success', text: 'Profile photo updated.' })
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to upload photo.' })
    } finally {
      setPhotoSaving(false)
    }
  }

  const handleRemovePhoto = async () => {
    setMessage({ type: '', text: '' })
    setPhotoSaving(true)
    try {
      await apiClient.updateProfile({ removeAvatar: true })
      onProfileUpdate?.({ ...user, avatarKey: null })
      setMessage({ type: 'success', text: 'Profile photo removed.' })
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to remove photo.' })
    } finally {
      setPhotoSaving(false)
    }
  }

  const handleChangePassword = async (e) => {
    if (e) e.preventDefault()
    setMessage({ type: '', text: '' })
    if (!isCognitoConfigured) {
      setMessage({ type: 'error', text: 'Password change is unavailable because Cognito is not configured.' })
      return
    }
    if (!resetCodeSent) {
      setMessage({ type: 'error', text: 'Please request a reset code first.' })
      return
    }
    if (resetCode.replace(/\D/g, '').length !== 6) {
      setMessage({ type: 'error', text: 'Please enter the 6-digit reset code.' })
      return
    }
    if (newPassword.length < 8) {
      setMessage({ type: 'error', text: 'New password must be at least 8 characters.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    setPasswordSaving(true)
    try {
      await auth.confirmPasswordReset(user?.email, resetCode.replace(/\D/g, '').slice(0, 6), newPassword)
      setMessage({ type: 'success', text: 'Password updated successfully.' })
      setResetCode('')
      setResetCodeSent(false)
      setNewPassword('')
      setConfirmPassword('')
      setShowPasswordForm(false)
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to change password.' })
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleCancelPassword = () => {
    setShowPasswordForm(false)
    setResetCode('')
    setResetCodeSent(false)
    setNewPassword('')
    setConfirmPassword('')
    setMessage({ type: '', text: '' })
  }

  const handleSendResetCode = async () => {
    setMessage({ type: '', text: '' })
    if (!isCognitoConfigured) {
      setMessage({ type: 'error', text: 'Password change is unavailable because Cognito is not configured.' })
      return
    }
    setPasswordSaving(true)
    try {
      await auth.requestPasswordReset(user?.email)
      setResetCodeSent(true)
      setMessage({ type: 'info', text: `Reset code sent to ${user?.email}.` })
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to send reset code.' })
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleDeleteAccount = async () => {
    setShowDeleteConfirm(false)
    setDeleting(true)
    setMessage({ type: '', text: '' })
    try {
      await apiClient.deleteAccount()
      onLogout?.()
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to delete account.' })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="account-page">
      <div className="account-card">
        <header className="account-header">
          <h1 className="account-title">Settings</h1>
        </header>

        {message.text && (
          <div className={`account-message account-message--${message.type}`} role="alert">
            {message.text}
          </div>
        )}

        <form onSubmit={handleProfileSubmit} className="account-section">
          <h2 className="account-section-title">Account</h2>
          <div className="account-photo">
            <button
              type="button"
              className="account-photo-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoSaving}
              aria-label={user?.avatarKey ? 'Change profile photo' : 'Add profile photo'}
            >
              <Avatar name={name || user?.name} email={user?.email} avatarKey={user?.avatarKey} size={88} />
              {photoSaving && <span className="account-photo-busy" aria-hidden="true" />}
            </button>
            <div className="account-photo-actions">
              <button
                type="button"
                className="account-photo-link"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoSaving}
              >
                {photoSaving ? 'Saving…' : user?.avatarKey ? 'Change photo' : 'Add photo'}
              </button>
              {user?.avatarKey && !photoSaving && (
                <button type="button" className="account-photo-link account-photo-link--remove" onClick={handleRemovePhoto}>
                  Remove
                </button>
              )}
              <span className="account-photo-hint">JPEG, PNG or WebP. Shown to people you share projects with.</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChosen}
              hidden
            />
          </div>
          <div className="account-field">
            <label htmlFor="account-name">Name</label>
            <input
              id="account-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => saveIfChanged()}
              placeholder="Your name"
              className="account-input"
              autoComplete="name"
            />
          </div>
          <div className="account-field">
            <label htmlFor="account-email">Email</label>
            <input
              id="account-email"
              type="email"
              value={user?.email ?? ''}
              readOnly
              className="account-input account-input--readonly"
              aria-readonly="true"
            />
            <span className="account-hint">Email cannot be changed.</span>
          </div>
          <div className="account-field account-field--row">
            <label className="account-field-label-inline">Password</label>
            <button
              type="button"
              className="account-button-secondary"
              onClick={() => setShowPasswordForm(true)}
            >
              Change password
            </button>
          </div>
          {showPasswordForm && (
            <div className="account-password-expanded">
              <div className="account-field">
                {!resetCodeSent ? (
                  <>
                    <label>Reset code</label>
                    <p className="account-hint">Send a 6-digit code to {user?.email} before updating your password.</p>
                    <button
                      type="button"
                      className="account-button-secondary"
                      onClick={handleSendResetCode}
                      disabled={passwordSaving}
                    >
                      {passwordSaving ? 'Sending…' : 'Send reset code'}
                    </button>
                  </>
                ) : (
                  <>
                    <label htmlFor="account-reset-code">6-digit reset code</label>
                    <input
                      id="account-reset-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="account-input"
                      autoComplete="one-time-code"
                      placeholder="000000"
                    />
                  </>
                )}
              </div>
              <div className="account-field">
                <label htmlFor="account-new-password">New password</label>
                <input
                  id="account-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="account-input"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  minLength={8}
                />
              </div>
              <div className="account-field">
                <label htmlFor="account-confirm-password">Confirm new password</label>
                <input
                  id="account-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="account-input"
                  autoComplete="new-password"
                  placeholder="••••••••"
                />
              </div>
              <div className="account-password-actions">
                <button
                  type="button"
                  className="account-button-secondary"
                  onClick={handleCancelPassword}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="account-submit"
                  disabled={passwordSaving || !resetCodeSent}
                  onClick={handleChangePassword}
                >
                  {passwordSaving ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </div>
          )}
          <p className="account-autosave" aria-live="polite">
            {saveState === 'saving' && 'Saving…'}
            {saveState === 'saved' && <span className="account-autosave--saved">✓ Saved</span>}
            {saveState === 'idle' && 'Changes save automatically.'}
            {typeof saveState === 'object' && (
              <span className="account-autosave--error">
                Couldn&apos;t save: {saveState.error}{' '}
                <button type="button" className="account-photo-link" onClick={() => saveIfChanged()}>
                  Try again
                </button>
              </span>
            )}
          </p>
        </form>

        <ProPlanSection subscription={subscription} error={subscriptionError} />

        <section className="account-section" aria-labelledby="settings-appearance">
          <h2 id="settings-appearance" className="account-section-title">Appearance</h2>
          <div className="settings-segmented" role="radiogroup" aria-label="Appearance">
            {APPEARANCES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={appearance === opt.id}
                className={`settings-segment ${appearance === opt.id ? 'settings-segment--active' : ''}`}
                onClick={() => { setAppearanceState(opt.id); setAppearance(opt.id) }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="account-section" aria-labelledby="settings-about">
          <h2 id="settings-about" className="account-section-title">About</h2>
          <ul className="settings-links">
            <li><a href="https://apps.apple.com/app/id6763844085" target="_blank" rel="noreferrer">Draft2Done for iPhone <span aria-hidden="true">↗</span></a></li>
            <li><a href="/support">Support</a></li>
            <li><a href="/privacy">Privacy policy</a></li>
          </ul>
        </section>

        <section className="account-section">
          <button type="button" className="account-button-secondary settings-logout" onClick={() => onLogout?.()}>
            Log out
          </button>
        </section>

        <section className="account-section account-section--danger" aria-label="Delete account">
          <h2 className="account-section-title">Delete account</h2>
          <p className="account-hint">
            Permanently delete your account and all associated data. This cannot be undone.
          </p>
          <button
            type="button"
            className="account-button-danger"
            disabled={deleting}
            onClick={() => setShowDeleteConfirm(true)}
          >
            {deleting ? 'Deleting…' : 'Delete account'}
          </button>
        </section>

        {showDeleteConfirm && (
          <div className="account-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
            <div className="account-modal">
              <h2 id="delete-account-title" className="account-section-title">Delete account?</h2>
              <p>Your account and data will be permanently removed. You will need to create a new account to use the app again.</p>
              {subscription?.isPro && !subscription?.complimentary && (
                <p>Deleting your account doesn't cancel your Draft2Done Pro subscription. Cancel it first in the iPhone app or your Apple ID settings.</p>
              )}
              <div className="account-password-actions">
                <button type="button" className="account-button-secondary" onClick={() => setShowDeleteConfirm(false)}>
                  Cancel
                </button>
                <button type="button" className="account-button-danger" disabled={deleting} onClick={handleDeleteAccount}>
                  {deleting ? 'Deleting…' : 'Delete my account'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Account
