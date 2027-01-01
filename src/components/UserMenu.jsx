import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import './UserMenu.css'
import Avatar from './Avatar'
import { currentUserIsAdmin } from '../services/admin'

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)
  const navigate = useNavigate()

  const [isAdmin, setIsAdmin] = useState(false)

  const displayName = user?.name?.trim() || ''

  useEffect(() => {
    let cancelled = false
    currentUserIsAdmin().then((admin) => {
      if (!cancelled) setIsAdmin(admin)
    })
    return () => {
      cancelled = true
    }
  }, [user?.email])

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('click', handleClickOutside)
      return () => document.removeEventListener('click', handleClickOutside)
    }
  }, [open])

  const handleAccountClick = () => {
    setOpen(false)
    navigate('/account')
  }

  const handleAdminClick = () => {
    setOpen(false)
    navigate('/admin')
  }

  const handleSupportClick = () => {
    setOpen(false)
    window.location.href = 'mailto:support.draft2done@gmail.com?subject=Draft2Done%20Support'
  }

  const handleLogout = () => {
    setOpen(false)
    onLogout?.()
  }

  return (
    <div className="user-menu-wrapper" ref={menuRef}>
      <button
        type="button"
        className="user-menu-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="User menu"
      >
        <Avatar name={displayName} email={user?.email} avatarKey={user?.avatarKey} size={36} />
      </button>
      {open && (
        <div className="user-menu-dropdown" role="menu">
          {/* Profile row: click to edit name and photo */}
          <button
            type="button"
            className="user-menu-header"
            role="menuitem"
            onClick={handleAccountClick}
            title={user?.email || ''}
          >
            <Avatar name={displayName} email={user?.email} avatarKey={user?.avatarKey} size={44} />
            <span className="user-menu-identity">
              <span className="user-menu-name">{displayName || user?.email || ''}</span>
              <span className="user-menu-edit">
                <span aria-hidden="true">✎</span> Edit profile
              </span>
            </span>
          </button>
          <div className="user-menu-divider" />
          <button type="button" className="user-menu-item" role="menuitem" onClick={handleAccountClick}>
            Settings
          </button>
          <button type="button" className="user-menu-item" role="menuitem" onClick={handleSupportClick}>
            Support
          </button>
          {isAdmin && (
            <button type="button" className="user-menu-item" role="menuitem" onClick={handleAdminClick}>
              Admin dashboard
            </button>
          )}
          <div className="user-menu-divider" />
          <button type="button" className="user-menu-item user-menu-item--logout" role="menuitem" onClick={handleLogout}>
            Log out
          </button>
        </div>
      )}
    </div>
  )
}

export default UserMenu
