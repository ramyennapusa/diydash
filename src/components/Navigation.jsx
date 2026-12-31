import { Link, useLocation } from 'react-router-dom'
import UserMenu from './UserMenu'
import './Navigation.css'

function Navigation({ user, onLogout }) {
  const location = useLocation()
  const renderBreadcrumb = () => {
    // Project pages have their own back link.
    if (location.pathname === '/account') {
      return (
        <div className="breadcrumb">
          <Link to="/" className="breadcrumb-link">Projects</Link>
          <span className="breadcrumb-separator">›</span>
          <span className="breadcrumb-current">Settings</span>
        </div>
      )
    }
    return null
  }

  return (
    <nav className="navigation">
      <div className="nav-brand">
        <Link to="/" className="nav-brand-link" aria-label="Draft2Done home">
          <img src="/icon-192.png" alt="" className="nav-brand-icon" width="30" height="30" />
          <h1>Draft2Done</h1>
        </Link>
      </div>
      
      <div className="nav-content">
        {renderBreadcrumb()}
        {user && onLogout && <UserMenu user={user} onLogout={onLogout} />}
      </div>
    </nav>
  )
}

export default Navigation