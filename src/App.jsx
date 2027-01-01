import { useState, useCallback, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import './App.css'
import apiClient from './services/api'
import { isCognitoConfigured, auth } from './services/auth'
import Navigation from './components/Navigation'
import Login from './components/Login'
import InviteLanding from './components/InviteLanding'
import Dashboard from './components/Dashboard'
import ProjectsList from './components/ProjectsList'
import ProjectDetails from './components/ProjectDetails'
import Account from './components/Account'
import AdminDashboard from './components/AdminDashboard'
import { BIRTHDAY_PROJECT, PATIO_PROJECT } from './data/demoProject'
import DemoLanding from './components/DemoLanding'
import ErrorBoundary from './components/ErrorBoundary'
import { warmS3MediaCredentials } from './services/s3Media'
import PrivacyPolicy from './components/PrivacyPolicy'
import Support from './components/Support'
import { applyTheme, getAppearance } from './services/theme'

const STORAGE_KEY = 'draft2done_user'

function loadUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const u = raw ? JSON.parse(raw) : null
    apiClient.setUser(u)
    return u
  } catch {
    apiClient.setUser(null)
    return null
  }
}

/** Applies the Settings appearance to signed-in pages; sign-in and demo pages stay light. */
function ThemeController({ enabled }) {
  const { pathname } = useLocation()
  const active = enabled && !pathname.startsWith('/demo')
  useEffect(() => {
    const apply = () => applyTheme(active, getAppearance())
    apply()
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    media?.addEventListener?.('change', apply)
    window.addEventListener('draft2done:appearance', apply)
    return () => {
      media?.removeEventListener?.('change', apply)
      window.removeEventListener('draft2done:appearance', apply)
    }
  }, [active])
  return null
}

function App() {
  const [user, setUser] = useState(loadUser)
  const [authChecked, setAuthChecked] = useState(false)
  const isLoggedIn = !!user

  // Restore Cognito session on load (auth is Cognito-only)
  useEffect(() => {
    if (!isCognitoConfigured) {
      setAuthChecked(true)
      return
    }
    let cancelled = false
    auth.getCurrentUserEmail().then((email) => {
      if (cancelled) return
      setAuthChecked(true)
      if (email) {
        let cached = null
        try { cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') } catch { cached = null }
        const userData = cached && cached.email === email ? { ...cached, email } : { email }
        setUser(userData)
        apiClient.setUser(userData)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(userData))
        warmS3MediaCredentials()
      } else {
        setUser(null)
        apiClient.setUser(null)
        localStorage.removeItem(STORAGE_KEY)
      }
    }).catch(() => {
      if (!cancelled) {
        setAuthChecked(true)
        setUser(null)
        apiClient.setUser(null)
      }
    })
    return () => { cancelled = true }
  }, [])

  const handleLogin = useCallback((userData) => {
    setUser(userData)
    apiClient.setUser(userData)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userData))
    warmS3MediaCredentials()
  }, [])

  const handleLogout = useCallback(async () => {
    await auth.signOut()
    setUser(null)
    apiClient.setUser(null)
    localStorage.removeItem(STORAGE_KEY)
  }, [])

  const handleProfileUpdate = useCallback((updatedUser) => {
    setUser(updatedUser)
    apiClient.setUser(updatedUser)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedUser))
  }, [])

  useEffect(() => {
    apiClient.setUser(user)
  }, [user])

  // Load name + profile photo from the server once per signed-in email (shared with the iPhone app).
  const userEmail = user?.email
  useEffect(() => {
    if (!userEmail) return
    let cancelled = false
    apiClient.getProfile().then((profile) => {
      if (cancelled || !profile) return
      setUser((prev) => {
        if (!prev || prev.email !== userEmail) return prev
        const next = {
          ...prev,
          name: profile.name || prev.name || '',
          country: profile.country || prev.country || undefined,
          avatarKey: profile.avatarKey || null,
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        return next
      })
    }).catch(() => {
      // Non-blocking: the app works without a profile.
    })
    return () => { cancelled = true }
  }, [userEmail])

  useEffect(() => {
    apiClient.setOnUnauthorized(handleLogout)
    return () => apiClient.setOnUnauthorized(null)
  }, [handleLogout])

  if (!authChecked) {
    return (
      <div className="app">
        <main className="app-content" style={{ justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
          <p>Loading…</p>
        </main>
      </div>
    )
  }

  return (
    <Router>
      <ThemeController enabled={isLoggedIn} />
      <div className="app">
        <ErrorBoundary>
          {isLoggedIn && <Navigation user={user} onLogout={handleLogout} />}
          <main className="app-content">
            <Routes>
              <Route
                path="/"
                element={
                  isLoggedIn ? (
                    <ProjectsList />
                  ) : (
                    <Login onLogin={handleLogin} />
                  )
                }
              />
              <Route
                path="/dashboard"
                element={
                  isLoggedIn ? (
                    <Dashboard />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/project/:id"
                element={
                  isLoggedIn ? (
                    <ProjectDetails />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/account"
                element={
                  isLoggedIn ? (
                    <Account user={user} onProfileUpdate={handleProfileUpdate} onLogout={handleLogout} />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route
                path="/admin"
                element={isLoggedIn ? <AdminDashboard /> : <Navigate to="/" replace />}
              />
              <Route path="/demo" element={<DemoLanding />} />
              <Route path="/demo/birthday" element={<ProjectDetails isDemo demoData={BIRTHDAY_PROJECT} />} />
              <Route path="/demo/patio" element={<ProjectDetails isDemo demoData={PATIO_PROJECT} />} />
              <Route path="/invite" element={<InviteLanding user={user} />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/support" element={<Support />} />
            </Routes>
          </main>
        </ErrorBoundary>
      </div>
    </Router>
  )
}

export default App
