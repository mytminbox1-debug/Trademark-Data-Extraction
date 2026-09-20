import React, { useState } from 'react'
import {
  DashboardIcon,
  TrademarksIcon,
  ScraperIcon,
  AnalyticsIcon,
  ExportIcon,
  AdminIcon,
  RefreshIcon,
  UserIcon,
  LogOutIcon,
  ShieldCheckIcon,
  JournalIcon,
} from './Icons'

export default function Navbar({
  currentTab,
  onSelectTab,
  user,
  scraperStatus,
  onLogout,
  onRefresh,
  refreshing,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const isRunning = scraperStatus?.is_running

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: DashboardIcon },
    { id: 'trademarks', label: 'Trademarks Registry', icon: TrademarksIcon, badge: scraperStatus?.total ? scraperStatus.completed : null },
    { id: 'scraper', label: 'Scraper Control', icon: ScraperIcon, pulse: isRunning },
    { id: 'analytics', label: 'Analytics & Trends', icon: AnalyticsIcon },
    { id: 'exports', label: 'Document Vault', icon: ExportIcon },
    { id: 'journal', label: 'Trademark Journal', icon: JournalIcon, externalUrl: 'https://trademark-data-journal-frontend.onrender.com/' },
  ]

  if (user?.is_admin) {
    navItems.push({ id: 'admin', label: 'Admin Console', icon: AdminIcon, isAdmin: true })
  }

  return (
    <header className="navbar-wrapper">
      <div className="navbar-container">
        {/* Brand Logo & Title */}
        <div className="navbar-brand" onClick={() => onSelectTab('dashboard')}>
          <div className="brand-logo-icon">
            <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6">
              <rect width="32" height="32" rx="8" fill="url(#brandG)" />
              <path d="M9 16L14 21L23 11" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <defs>
                <linearGradient id="brandG" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#6366f1" />
                  <stop offset="1" stopColor="#4338ca" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-title-row">
              <span className="brand-name">IP India</span>
              <span className="brand-tag">PORTAL</span>
            </div>
            <span className="brand-sub">Trademark Intelligence</span>
          </div>
        </div>

        {/* Desktop Nav Items */}
        <nav className="navbar-nav">
          {navItems.map((item) => {
            const Icon = item.icon
            if (item.externalUrl) {
              return (
                <a
                  key={item.id}
                  href={item.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nav-link group hover:text-indigo-400"
                  title="Open Trademark Journal Portal"
                >
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-indigo-400" />
                  <span>{item.label}</span>
                  <svg className="w-3 h-3 text-slate-500 group-hover:text-indigo-400 ml-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                </a>
              )
            }
            const isActive = currentTab === item.id || (currentTab === 'trademark-detail' && item.id === 'trademarks')
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id)
                  setMobileMenuOpen(false)
                }}
                className={`nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
                {item.pulse && (
                  <span className="nav-pulse-dot" title="Scraper is running" />
                )}
                {item.badge !== undefined && item.badge !== null && item.badge > 0 && (
                  <span className="nav-badge">{item.badge}</span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Right Section / Controls */}
        <div className="navbar-right">
          {/* Live Scraper Engine Status */}
          <div
            className={`engine-status-pill ${isRunning ? 'engine-running' : 'engine-idle'}`}
            onClick={() => onSelectTab('scraper')}
            title={isRunning ? 'Scraper Engine Active' : 'Scraper Engine Idle'}
          >
            <span className={`status-indicator-dot ${isRunning ? 'pulse' : ''}`} />
            <span className="status-label">{isRunning ? 'Running' : 'Engine Idle'}</span>
          </div>

          {/* Quick Refresh */}
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="navbar-icon-btn"
            title="Refresh application data"
          >
            <RefreshIcon className={`w-4 h-4 ${refreshing ? 'spin-anim' : ''}`} />
          </button>

          {/* User Profile Pill */}
          <div className="user-profile-pill">
            <div className="user-avatar">
              {user?.is_admin ? <ShieldCheckIcon className="w-3.5 h-3.5 text-amber-300" /> : <UserIcon className="w-3.5 h-3.5 text-slate-300" />}
            </div>
            <div className="user-info-text">
              <span className="user-name">{user?.username || 'User'}</span>
              {user?.is_admin && <span className="user-role-badge">ADMIN</span>}
            </div>
            <button
              onClick={onLogout}
              className="user-logout-btn"
              title="Sign out of account"
            >
              <LogOutIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Hamburger Toggle */}
          <button
            className="mobile-toggle-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="mobile-nav-drawer">
          <div className="mobile-nav-list">
            {navItems.map((item) => {
              const Icon = item.icon
              if (item.externalUrl) {
                return (
                  <a
                    key={item.id}
                    href={item.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="mobile-nav-link text-slate-300 hover:text-white"
                  >
                    <Icon className="w-5 h-5 text-slate-400" />
                    <span>{item.label}</span>
                    <svg className="w-3.5 h-3.5 text-slate-400 ml-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                )
              }
              const isActive = currentTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id)
                    setMobileMenuOpen(false)
                  }}
                  className={`mobile-nav-link ${isActive ? 'mobile-nav-active' : ''}`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                  {item.pulse && <span className="nav-pulse-dot ml-auto" />}
                </button>
              )
            })}
          </div>
          <div className="mobile-drawer-footer">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Logged in as <strong>{user?.username}</strong></span>
              <button onClick={onLogout} className="text-rose-400 font-bold hover:underline">Sign Out</button>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
