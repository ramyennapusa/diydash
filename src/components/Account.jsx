import { useState, useEffect, useRef, useCallback } from 'react'
import apiClient from '../services/api'
import Avatar from './Avatar'
import { fileToSquareJpeg } from '../utils/avatarImage'
import { auth, isCognitoConfigured } from '../services/auth'
import './Account.css'

const COUNTRY_OPTIONS = [
  { value: '', label: 'Select country or region' },
  { value: 'AF', label: 'Afghanistan' },
  { value: 'AL', label: 'Albania' },
  { value: 'DZ', label: 'Algeria' },
  { value: 'AD', label: 'Andorra' },
  { value: 'AO', label: 'Angola' },
  { value: 'AG', label: 'Antigua and Barbuda' },
  { value: 'AR', label: 'Argentina' },
  { value: 'AM', label: 'Armenia' },
  { value: 'AU', label: 'Australia' },
  { value: 'AT', label: 'Austria' },
  { value: 'AZ', label: 'Azerbaijan' },
  { value: 'BS', label: 'Bahamas' },
  { value: 'BH', label: 'Bahrain' },
  { value: 'BD', label: 'Bangladesh' },
  { value: 'BB', label: 'Barbados' },
  { value: 'BY', label: 'Belarus' },
  { value: 'BE', label: 'Belgium' },
  { value: 'BZ', label: 'Belize' },
  { value: 'BJ', label: 'Benin' },
  { value: 'BT', label: 'Bhutan' },
  { value: 'BO', label: 'Bolivia' },
  { value: 'BA', label: 'Bosnia and Herzegovina' },
  { value: 'BW', label: 'Botswana' },
  { value: 'BR', label: 'Brazil' },
  { value: 'BN', label: 'Brunei' },
  { value: 'BG', label: 'Bulgaria' },
  { value: 'BF', label: 'Burkina Faso' },
  { value: 'BI', label: 'Burundi' },
  { value: 'KH', label: 'Cambodia' },
  { value: 'CM', label: 'Cameroon' },
  { value: 'CA', label: 'Canada' },
  { value: 'CV', label: 'Cape Verde' },
  { value: 'CF', label: 'Central African Republic' },
  { value: 'TD', label: 'Chad' },
  { value: 'CL', label: 'Chile' },
  { value: 'CN', label: 'China' },
  { value: 'CO', label: 'Colombia' },
  { value: 'KM', label: 'Comoros' },
  { value: 'CG', label: 'Congo' },
  { value: 'CD', label: 'Congo (Democratic Republic)' },
  { value: 'CR', label: 'Costa Rica' },
  { value: 'HR', label: 'Croatia' },
  { value: 'CU', label: 'Cuba' },
  { value: 'CY', label: 'Cyprus' },
  { value: 'CZ', label: 'Czech Republic' },
  { value: 'DK', label: 'Denmark' },
  { value: 'DJ', label: 'Djibouti' },
  { value: 'DM', label: 'Dominica' },
  { value: 'DO', label: 'Dominican Republic' },
  { value: 'EC', label: 'Ecuador' },
  { value: 'EG', label: 'Egypt' },
  { value: 'SV', label: 'El Salvador' },
  { value: 'GQ', label: 'Equatorial Guinea' },
  { value: 'ER', label: 'Eritrea' },
  { value: 'EE', label: 'Estonia' },
  { value: 'SZ', label: 'Eswatini' },
  { value: 'ET', label: 'Ethiopia' },
  { value: 'FJ', label: 'Fiji' },
  { value: 'FI', label: 'Finland' },
  { value: 'FR', label: 'France' },
  { value: 'GA', label: 'Gabon' },
  { value: 'GM', label: 'Gambia' },
  { value: 'GE', label: 'Georgia' },
  { value: 'DE', label: 'Germany' },
  { value: 'GH', label: 'Ghana' },
  { value: 'GR', label: 'Greece' },
  { value: 'GD', label: 'Grenada' },
  { value: 'GT', label: 'Guatemala' },
  { value: 'GN', label: 'Guinea' },
  { value: 'GW', label: 'Guinea-Bissau' },
  { value: 'GY', label: 'Guyana' },
  { value: 'HT', label: 'Haiti' },
  { value: 'HN', label: 'Honduras' },
  { value: 'HK', label: 'Hong Kong' },
  { value: 'HU', label: 'Hungary' },
  { value: 'IS', label: 'Iceland' },
  { value: 'IN', label: 'India' },
  { value: 'ID', label: 'Indonesia' },
  { value: 'IR', label: 'Iran' },
  { value: 'IQ', label: 'Iraq' },
  { value: 'IE', label: 'Ireland' },
  { value: 'IL', label: 'Israel' },
  { value: 'IT', label: 'Italy' },
  { value: 'CI', label: 'Ivory Coast' },
  { value: 'JM', label: 'Jamaica' },
  { value: 'JP', label: 'Japan' },
  { value: 'JO', label: 'Jordan' },
  { value: 'KZ', label: 'Kazakhstan' },
  { value: 'KE', label: 'Kenya' },
  { value: 'KI', label: 'Kiribati' },
  { value: 'KP', label: 'North Korea' },
  { value: 'KR', label: 'South Korea' },
  { value: 'KW', label: 'Kuwait' },
  { value: 'KG', label: 'Kyrgyzstan' },
  { value: 'LA', label: 'Laos' },
  { value: 'LV', label: 'Latvia' },
  { value: 'LB', label: 'Lebanon' },
  { value: 'LS', label: 'Lesotho' },
  { value: 'LR', label: 'Liberia' },
  { value: 'LY', label: 'Libya' },
  { value: 'LI', label: 'Liechtenstein' },
  { value: 'LT', label: 'Lithuania' },
  { value: 'LU', label: 'Luxembourg' },
  { value: 'MO', label: 'Macau' },
  { value: 'MG', label: 'Madagascar' },
  { value: 'MW', label: 'Malawi' },
  { value: 'MY', label: 'Malaysia' },
  { value: 'MV', label: 'Maldives' },
  { value: 'ML', label: 'Mali' },
  { value: 'MT', label: 'Malta' },
  { value: 'MH', label: 'Marshall Islands' },
  { value: 'MR', label: 'Mauritania' },
  { value: 'MU', label: 'Mauritius' },
  { value: 'MX', label: 'Mexico' },
  { value: 'FM', label: 'Micronesia' },
  { value: 'MD', label: 'Moldova' },
  { value: 'MC', label: 'Monaco' },
  { value: 'MN', label: 'Mongolia' },
  { value: 'ME', label: 'Montenegro' },
  { value: 'MA', label: 'Morocco' },
  { value: 'MZ', label: 'Mozambique' },
  { value: 'MM', label: 'Myanmar' },
  { value: 'NA', label: 'Namibia' },
  { value: 'NR', label: 'Nauru' },
  { value: 'NP', label: 'Nepal' },
  { value: 'NL', label: 'Netherlands' },
  { value: 'NZ', label: 'New Zealand' },
  { value: 'NI', label: 'Nicaragua' },
  { value: 'NE', label: 'Niger' },
  { value: 'NG', label: 'Nigeria' },
  { value: 'MK', label: 'North Macedonia' },
  { value: 'NO', label: 'Norway' },
  { value: 'OM', label: 'Oman' },
  { value: 'PK', label: 'Pakistan' },
  { value: 'PW', label: 'Palau' },
  { value: 'PS', label: 'Palestine' },
  { value: 'PA', label: 'Panama' },
  { value: 'PG', label: 'Papua New Guinea' },
  { value: 'PY', label: 'Paraguay' },
  { value: 'PE', label: 'Peru' },
  { value: 'PH', label: 'Philippines' },
  { value: 'PL', label: 'Poland' },
  { value: 'PT', label: 'Portugal' },
  { value: 'PR', label: 'Puerto Rico' },
  { value: 'QA', label: 'Qatar' },
  { value: 'RO', label: 'Romania' },
  { value: 'RU', label: 'Russia' },
  { value: 'RW', label: 'Rwanda' },
  { value: 'KN', label: 'Saint Kitts and Nevis' },
  { value: 'LC', label: 'Saint Lucia' },
  { value: 'VC', label: 'Saint Vincent and the Grenadines' },
  { value: 'WS', label: 'Samoa' },
  { value: 'SM', label: 'San Marino' },
  { value: 'ST', label: 'Sao Tome and Principe' },
  { value: 'SA', label: 'Saudi Arabia' },
  { value: 'SN', label: 'Senegal' },
  { value: 'RS', label: 'Serbia' },
  { value: 'SC', label: 'Seychelles' },
  { value: 'SL', label: 'Sierra Leone' },
  { value: 'SG', label: 'Singapore' },
  { value: 'SK', label: 'Slovakia' },
  { value: 'SI', label: 'Slovenia' },
  { value: 'SB', label: 'Solomon Islands' },
  { value: 'SO', label: 'Somalia' },
  { value: 'ZA', label: 'South Africa' },
  { value: 'SS', label: 'South Sudan' },
  { value: 'ES', label: 'Spain' },
  { value: 'LK', label: 'Sri Lanka' },
  { value: 'SD', label: 'Sudan' },
  { value: 'SR', label: 'Suriname' },
  { value: 'SE', label: 'Sweden' },
  { value: 'CH', label: 'Switzerland' },
  { value: 'SY', label: 'Syria' },
  { value: 'TW', label: 'Taiwan' },
  { value: 'TJ', label: 'Tajikistan' },
  { value: 'TZ', label: 'Tanzania' },
  { value: 'TH', label: 'Thailand' },
  { value: 'TL', label: 'Timor-Leste' },
  { value: 'TG', label: 'Togo' },
  { value: 'TO', label: 'Tonga' },
  { value: 'TT', label: 'Trinidad and Tobago' },
  { value: 'TN', label: 'Tunisia' },
  { value: 'TR', label: 'Turkey' },
  { value: 'TM', label: 'Turkmenistan' },
  { value: 'TV', label: 'Tuvalu' },
  { value: 'UG', label: 'Uganda' },
  { value: 'UA', label: 'Ukraine' },
  { value: 'AE', label: 'United Arab Emirates' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'US', label: 'United States' },
  { value: 'UY', label: 'Uruguay' },
  { value: 'UZ', label: 'Uzbekistan' },
  { value: 'VU', label: 'Vanuatu' },
  { value: 'VA', label: 'Vatican City' },
  { value: 'VE', label: 'Venezuela' },
  { value: 'VN', label: 'Vietnam' },
  { value: 'YE', label: 'Yemen' },
  { value: 'ZM', label: 'Zambia' },
  { value: 'ZW', label: 'Zimbabwe' },
]

function Account({ user, onProfileUpdate, onLogout }) {
  const [name, setName] = useState(user?.name ?? '')
  const [country, setCountry] = useState(user?.country ?? '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetCodeSent, setResetCodeSent] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  // Auto-save status for name/country: 'idle' | 'saving' | 'saved' | { error }
  const [saveState, setSaveState] = useState('idle')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [photoSaving, setPhotoSaving] = useState(false)
  const fileInputRef = useRef(null)

  // Only reset the fields when the saved values change (not when just the photo changes).
  useEffect(() => {
    setName(user?.name ?? '')
    setCountry(user?.country ?? '')
  }, [user?.name, user?.country])

  // --- Auto-save (no Save button): name saves on Enter / leaving the field / leaving the page,
  // country saves when picked. Refs hold the latest values so the unmount save sees them.
  const latest = useRef({ name, country, user, onProfileUpdate })
  latest.current = { name, country, user, onProfileUpdate }
  const savingRef = useRef(false)
  const resaveRef = useRef(false)
  const savedTimerRef = useRef(null)

  const saveIfChanged = useCallback(async (overrides = {}) => {
    const { user: u, onProfileUpdate: update } = latest.current
    const nextName = (overrides.name ?? latest.current.name).trim()
    const nextCountry = overrides.country ?? latest.current.country ?? ''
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
          <h1 className="account-title">Account management</h1>
          <p className="account-subtitle">Update your profile and security settings.</p>
        </header>

        {message.text && (
          <div className={`account-message account-message--${message.type}`} role="alert">
            {message.text}
          </div>
        )}

        <form onSubmit={handleProfileSubmit} className="account-section">
          <h2 className="account-section-title">Profile</h2>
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
          <div className="account-field">
            <label htmlFor="account-country">Country / Region</label>
            <select
              id="account-country"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value)
                saveIfChanged({ country: e.target.value })
              }}
              className="account-input account-select"
            >
              {COUNTRY_OPTIONS.map((opt) => (
                <option key={opt.value || 'empty'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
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
