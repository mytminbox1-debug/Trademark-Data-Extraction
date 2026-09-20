import React, { useEffect, useState, useRef } from 'react'
import Navbar from './components/Navbar'
import DashboardPage from './pages/DashboardPage'
import TrademarksPage from './pages/TrademarksPage'
import TrademarkDetailPage from './pages/TrademarkDetailPage'
import ScraperPage from './pages/ScraperPage'
import AnalyticsPage from './pages/AnalyticsPage'
import ExportsPage from './pages/ExportsPage'
import AdminDashboard from './AdminDashboard'
import {
  ShieldCheckIcon,
  TrademarksIcon,
  ScraperIcon,
  PdfIcon,
  CheckIcon,
  CloseIcon,
  UserIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  ArrowRightIcon,
  SparklesIcon,
  ActivityIcon,
} from './components/Icons'

const emptyStatus = {
  is_running: false,
  current_app: '',
  current_step: 'System Idle',
  step_number: 0,
  total: 0,
  completed: 0,
  pending: 0,
  pdf_count: 0,
  logs: [],
}

export default function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginError, setLoginError] = useState('')
  const [currentTab, setCurrentTab] = useState('dashboard') // 'dashboard' | 'trademarks' | 'trademark-detail' | 'scraper' | 'analytics' | 'exports' | 'admin'
  const [results, setResults] = useState([])
  const [scraperStatus, setScraperStatus] = useState(emptyStatus)
  const [selectedTrademark, setSelectedTrademark] = useState(null)
  const [trademarkFilters, setTrademarkFilters] = useState({})
  const [refreshing, setRefreshing] = useState(false)
  const [toast, setToast] = useState(null)

  // Polling ref
  const pollTimerRef = useRef(null)

  function showToast(message, type = 'info') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // 1. Check initial authentication
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.authenticated) setUser(data.user)
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false))
  }, [])

  // 2. Load data & status when user is authenticated
  useEffect(() => {
    if (!user) return

    loadAllData()

    // Poll status periodically (faster when running)
    const interval = setInterval(() => {
      fetchStatus()
    }, 2000)

    return () => clearInterval(interval)
  }, [user])

  async function loadAllData() {
    setRefreshing(true)
    await Promise.all([fetchResults(), fetchStatus()])
    setRefreshing(false)
  }

  async function fetchResults() {
    try {
      const res = await fetch('/api/results', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setResults(data.results || [])
      }
    } catch (err) {
      console.error('Error loading results:', err)
    }
  }

  async function fetchStatus() {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setScraperStatus(data)
        // If scraper was running and just finished, reload results
        if (scraperStatus.is_running && !data.is_running) {
          fetchResults()
        }
      }
    } catch (err) {
      console.error('Error fetching status:', err)
    }
  }

  // ---- Auth Handlers ----
  async function handleLogin(username, password) {
    setLoginError('')
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (data.success) {
        setUser(data.user)
        setCurrentTab('dashboard')
        showToast(`Welcome back, ${data.user.username}!`, 'success')
      } else {
        setLoginError(data.message || 'Login failed.')
      }
    } catch {
      setLoginError('Network error. Please try again.')
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setUser(null)
    setCurrentTab('dashboard')
    setResults([])
    setScraperStatus(emptyStatus)
    showToast('Logged out successfully.', 'info')
  }

  // ---- Scraper & Queue Handlers ----
  async function handleSingleScrape(numbers) {
    try {
      const res = await fetch('/api/scrape/single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers }),
      })
      const data = await res.json()
      if (data.success) {
        showToast(data.message || 'Applications queued successfully!', 'success')
        fetchStatus()
      } else {
        showToast(data.message || 'Failed to queue applications.', 'error')
      }
    } catch (err) {
      showToast('Error sending application numbers.', 'error')
    }
  }

  async function handleFileUpload(file) {
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await fetch('/api/scrape/upload', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (data.success) {
        showToast(data.message || 'Excel list uploaded and queued!', 'success')
        fetchStatus()
      } else {
        showToast(data.message || 'Failed to parse Excel file.', 'error')
      }
    } catch (err) {
      showToast('Error uploading file.', 'error')
    }
  }

  async function handleStartScrape() {
    try {
      const res = await fetch('/api/scrape/start', { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        showToast('Scraper worker initiated!', 'success')
        fetchStatus()
      } else {
        showToast(data.message || 'Failed to start scraper.', 'error')
      }
    } catch {
      showToast('Error triggering scraper worker.', 'error')
    }
  }

  async function handleStopScrape() {
    try {
      const res = await fetch('/api/scrape/stop', { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        showToast('Pause signal sent to scraper worker.', 'warning')
        fetchStatus()
      }
    } catch {
      showToast('Error pausing scraper.', 'error')
    }
  }

  async function handleClearLogs() {
    try {
      await fetch('/api/activity-logs/clear', { method: 'POST' })
      setScraperStatus((prev) => ({ ...prev, logs: [] }))
      showToast('Activity logs cleared.', 'info')
    } catch {
      showToast('Failed to clear logs.', 'error')
    }
  }

  async function handleDeletePending() {
    if (!window.confirm('Delete all pending applications from the queue?')) return
    try {
      const res = await fetch('/api/scrape/delete-pending', { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        showToast('Pending queue cleared.', 'success')
        fetchStatus()
      }
    } catch {
      showToast('Error clearing queue.', 'error')
    }
  }

  // ---- Export Handlers ----
  function triggerDownload(url, filename = '') {
    const link = document.createElement('a')
    link.href = url
    if (filename) link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  async function handleExportExcel(selectedIds = []) {
    if (selectedIds && selectedIds.length > 0) {
      const res = await fetch('/api/export/excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ application_numbers: selectedIds }),
      })
      if (res.ok) {
        const blob = await res.blob()
        const url = window.URL.createObjectURL(blob)
        triggerDownload(url, `Trade_Mark_Selected_${selectedIds.length}.xlsx`)
        showToast(`Exported ${selectedIds.length} selected records to Excel!`, 'success')
      } else {
        showToast('Failed to export selected items.', 'error')
      }
    } else {
      triggerDownload('/api/export/excel', 'Trade_Mark_Details.xlsx')
      showToast('Downloading full Excel database...', 'info')
    }
  }

  async function handleExportJson(selectedIds = []) {
    if (selectedIds && selectedIds.length > 0) {
      const res = await fetch('/api/export/json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ application_numbers: selectedIds }),
      })
      if (res.ok) {
        const blob = await res.blob()
        const url = window.URL.createObjectURL(blob)
        triggerDownload(url, `Trade_Mark_Selected_${selectedIds.length}.json`)
        showToast(`Exported ${selectedIds.length} selected records to JSON!`, 'success')
      } else {
        showToast('Failed to export selected items.', 'error')
      }
    } else {
      triggerDownload('/api/export/json', 'Trade_Mark_Details.json')
      showToast('Downloading full JSON dataset...', 'info')
    }
  }

  async function handleExportPdfZip(selectedIds = []) {
    if (selectedIds && selectedIds.length > 0) {
      const res = await fetch('/api/export/pdf-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ application_numbers: selectedIds }),
      })
      if (res.ok) {
        const blob = await res.blob()
        const url = window.URL.createObjectURL(blob)
        triggerDownload(url, `Trademark_PDFs_Selected_${selectedIds.length}_apps.zip`)
        showToast(`Exported ${selectedIds.length} application PDF folders!`, 'success')
      } else {
        showToast('No PDF documents found for selected applications.', 'warning')
      }
    } else {
      triggerDownload('/api/export/pdf-zip', 'Trademark_PDFs_All.zip')
      showToast('Creating structured PDF document archive ZIP...', 'info')
    }
  }

  function handleExportSingleZip(appNo) {
    triggerDownload(`/api/download/pdf-zip/${appNo}`, `Trademark_Docs_${appNo}.zip`)
    showToast(`Downloading document vault for #${appNo}...`, 'info')
  }

  // ---- Navigation Router ----
  function handleNavigate(tabId, filters = {}) {
    setTrademarkFilters(filters)
    setCurrentTab(tabId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleSelectTrademark(item) {
    setSelectedTrademark(item)
    setCurrentTab('trademark-detail')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Render Auth Loading State
  if (authLoading) {
    return (
      <div className="auth-loading-screen">
        <div className="auth-loading-spinner" />
        <p className="auth-loading-text">Authenticating IP India Session...</p>
      </div>
    )
  }

  // Render Login / Registration Split Screen if not logged in
  if (!user) {
    return <ModernLoginPage onLogin={handleLogin} error={loginError} />
  }

  return (
    <div className="app-layout">
      {/* Top Multi-page Navigation Bar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        user={user}
        scraperStatus={scraperStatus}
        onLogout={handleLogout}
        onRefresh={loadAllData}
        refreshing={refreshing}
      />

      {/* Main Page Routing Switcher */}
      <main className="main-content">
        {currentTab === 'dashboard' && (
          <DashboardPage
            results={results}
            scraperStatus={scraperStatus}
            onNavigate={handleNavigate}
            onStartScrape={handleStartScrape}
            onStopScrape={handleStopScrape}
            onSingleScrape={handleSingleScrape}
            onFileUpload={handleFileUpload}
            onRefresh={loadAllData}
            refreshing={refreshing}
            onSelectTrademark={handleSelectTrademark}
            onExportExcel={() => handleExportExcel()}
            onExportPdfZip={() => handleExportPdfZip()}
          />
        )}

        {currentTab === 'trademarks' && (
          <TrademarksPage
            results={results}
            initialFilters={trademarkFilters}
            onSelectTrademark={handleSelectTrademark}
            onExportExcel={handleExportExcel}
            onExportPdfZip={handleExportPdfZip}
          />
        )}

        {currentTab === 'trademark-detail' && (
          <TrademarkDetailPage
            trademark={selectedTrademark}
            onBack={() => setCurrentTab('trademarks')}
            onExportSingleZip={handleExportSingleZip}
          />
        )}

        {currentTab === 'scraper' && (
          <ScraperPage
            scraperStatus={scraperStatus}
            onStartScrape={handleStartScrape}
            onStopScrape={handleStopScrape}
            onSingleScrape={handleSingleScrape}
            onFileUpload={handleFileUpload}
            onClearLogs={handleClearLogs}
            onDeletePending={handleDeletePending}
            onRefresh={loadAllData}
            refreshing={refreshing}
          />
        )}

        {currentTab === 'analytics' && (
          <AnalyticsPage
            results={results}
            onNavigate={handleNavigate}
          />
        )}

        {currentTab === 'exports' && (
          <ExportsPage
            results={results}
            scraperStatus={scraperStatus}
            onExportExcel={handleExportExcel}
            onExportJson={handleExportJson}
            onExportPdfZip={handleExportPdfZip}
          />
        )}

        {currentTab === 'admin' && user?.is_admin && (
          <AdminDashboard
            currentUser={user}
            onBack={() => setCurrentTab('dashboard')}
          />
        )}
      </main>

      {/* Floating Toast Alert */}
      {toast && (
        <div className={`toast-notification toast-${toast.type} animate-slide-up`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="toast-close-btn">
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}

// ================= MODERN HIGH-TECH ENTERPRISE LOGIN PAGE =================
function ModernLoginPage({ onLogin, error }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [demoFeedback, setDemoFeedback] = useState('')

  async function handleSubmit(e) {
    if (e) e.preventDefault()
    if (!username.trim() || !password) return
    setSubmitting(true)
    await onLogin(username.trim(), password)
    setSubmitting(false)
  }

  function fillDemo(u, p, label) {
    setUsername(u)
    setPassword(p)
    setDemoFeedback(label)
    setTimeout(() => setDemoFeedback(''), 2500)
  }

  return (
    <div className="login-root-container">
      {/* Background Atmosphere & Cyber Grids */}
      <div className="login-bg-glow-layer">
        <div className="login-ambient-orb orb-primary" />
        <div className="login-ambient-orb orb-secondary" />
        <div className="login-ambient-orb orb-cyan" />
        <div className="login-cyber-grid" />
      </div>

      <div className="login-content-wrapper">
        {/* Left Column: Platform Branding & Capabilities */}
        <div className="login-hero-section">
          {/* Status Badge */}
          <div className="login-status-pill">
            <span className="login-status-dot-pulse">
              <span className="dot-ping" />
              <span className="dot-solid" />
            </span>
            <span className="login-status-text">OFFICIAL GATEWAY ONLINE</span>
            <span className="login-status-divider">•</span>
            <span className="login-status-version">PORTAL v2.4 ENTERPRISE</span>
          </div>

          {/* Brand Header */}
          <div className="login-brand-header">
            <div className="login-brand-crest">
              <div className="crest-ring-outer" />
              <div className="crest-ring-inner" />
              <div className="crest-icon-box">
                <svg viewBox="0 0 44 44" fill="none" className="w-10 h-10">
                  <path
                    d="M22 4L8 10V20C8 29.5 14 37.5 22 40C30 37.5 36 29.5 36 20V10L22 4Z"
                    fill="url(#crestGrad)"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M15 21L19.5 25.5L28.5 16.5"
                    stroke="#ffffff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <defs>
                    <linearGradient id="crestGrad" x1="8" y1="4" x2="36" y2="40" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#6366f1" />
                      <stop offset="0.5" stopColor="#4f46e5" />
                      <stop offset="1" stopColor="#312e81" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>

            <div className="login-brand-headings">
              <span className="login-brand-authority">
                GOVERNMENT OF INDIA • TRADE MARKS REGISTRY GATEWAY
              </span>
              <h1 className="login-brand-main-title">
                IP India
                <span className="login-title-gradient">Trademark Intelligence</span>
              </h1>
            </div>
          </div>

          <p className="login-platform-summary">
            Next-generation automated trademark extraction and analytics intelligence suite. High-throughput PyMuPDF official gazette parsing, multi-account OTP session pooling, and full-fidelity legal document vault.
          </p>

          {/* Feature Showcase Cards */}
          <div className="login-feature-cards">
            <div className="login-feature-card">
              <div className="feature-card-icon-wrap icon-indigo">
                <ScraperIcon className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="feature-card-body">
                <div className="feature-card-title-row">
                  <h3 className="feature-card-title">PyMuPDF Gazette Parser</h3>
                  <span className="feature-card-pill pill-indigo">PyMuPDF v1.23</span>
                </div>
                <p className="feature-card-desc">
                  Vector-accelerated extraction across official weekly trademark journals with instant image and class extraction.
                </p>
              </div>
            </div>

            <div className="login-feature-card">
              <div className="feature-card-icon-wrap icon-cyan">
                <ShieldCheckIcon className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="feature-card-body">
                <div className="feature-card-title-row">
                  <h3 className="feature-card-title">Automated Session Pool</h3>
                  <span className="feature-card-pill pill-cyan">Zero-Delay</span>
                </div>
                <p className="feature-card-desc">
                  Distributed credential rotation with automated OTP persistence and resilient anti-blocking safeguards.
                </p>
              </div>
            </div>

            <div className="login-feature-card">
              <div className="feature-card-icon-wrap icon-emerald">
                <PdfIcon className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="feature-card-body">
                <div className="feature-card-title-row">
                  <h3 className="feature-card-title">Legal Vault &amp; Batch Export</h3>
                  <span className="feature-card-pill pill-emerald">ZIP &amp; Excel Hub</span>
                </div>
                <p className="feature-card-desc">
                  Structured legal case dossiers, bulk multi-sheet Excel generation, and comprehensive ZIP archive downloads.
                </p>
              </div>
            </div>
          </div>

          {/* Metric Badges */}
          <div className="login-metrics-strip">
            <div className="login-metric-item">
              <span className="metric-value">100K+</span>
              <span className="metric-label">Applications Indexed</span>
            </div>
            <div className="login-metric-divider" />
            <div className="login-metric-item">
              <span className="metric-value">&lt; 1.2s</span>
              <span className="metric-label">Extract Latency</span>
            </div>
            <div className="login-metric-divider" />
            <div className="login-metric-item">
              <span className="metric-value">256-Bit</span>
              <span className="metric-label">TLS Encrypted Session</span>
            </div>
          </div>

          {/* Left Footer Citation */}
          <div className="login-hero-footer">
            <span>© 2026 IP India Trademark Intelligence Platform • Controller General of Patents, Designs &amp; Trade Marks</span>
          </div>
        </div>

        {/* Right Column: Glassmorphic Auth Terminal */}
        <div className="login-terminal-section">
          <div className="login-glass-card">
            <div className="glass-card-edge-glow" />

            <div className="glass-card-header">
              <div className="header-lock-badge">
                <LockIcon className="w-5 h-5 text-indigo-300" />
              </div>
              <div className="header-text-group">
                <h2 className="glass-card-title">Portal Sign In</h2>
                <p className="glass-card-subtitle">
                  Enter authorized credentials to access the intelligence console
                </p>
              </div>
            </div>

            {error && (
              <div className="login-error-alert animate-shake">
                <div className="error-alert-icon">⚠️</div>
                <div className="error-alert-text">{error}</div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="login-form-body">
              {/* Username Input */}
              <div className="form-group">
                <label className="form-label" htmlFor="login-username">
                  <span>USERNAME / IDENTIFIER</span>
                </label>
                <div className="input-with-icon">
                  <div className="input-icon-slot">
                    <UserIcon className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter admin or authorized user ID"
                    required
                    autoComplete="username"
                    className="glass-input-field"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="form-group">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="form-label !mb-0" htmlFor="login-password">
                    <span>SECURITY PASSPHRASE</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="password-toggle-link"
                    tabIndex={-1}
                  >
                    {showPw ? (
                      <span className="flex items-center gap-1">
                        <EyeOffIcon className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Hide</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <EyeIcon className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Show</span>
                      </span>
                    )}
                  </button>
                </div>
                <div className="input-with-icon">
                  <div className="input-icon-slot">
                    <LockIcon className="w-4 h-4 text-slate-400" />
                  </div>
                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    autoComplete="current-password"
                    className="glass-input-field !pr-10"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting || !username.trim() || !password}
                className="login-submit-button"
              >
                <div className="submit-button-glow" />
                <div className="submit-button-content">
                  {submitting ? (
                    <>
                      <div className="login-spinner-ring" />
                      <span>Authenticating Session...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Dashboard</span>
                      <ArrowRightIcon className="w-4 h-4 submit-arrow" />
                    </>
                  )}
                </div>
              </button>
            </form>

            {/* Quick Demo Access Badges */}
            <div className="login-demo-section">
              <div className="demo-section-header">
                <span className="demo-header-label">⚡ INSTANT DEMO PROFILES</span>
                {demoFeedback && (
                  <span className="demo-feedback-pill animate-fade-in">
                    ✓ {demoFeedback} Loaded
                  </span>
                )}
              </div>

              <div className="demo-presets-grid">
                <button
                  type="button"
                  onClick={() => fillDemo('admin', 'admin123', 'Super Admin')}
                  className={`demo-preset-card ${demoFeedback === 'Super Admin' ? 'active-demo' : ''}`}
                >
                  <div className="demo-preset-top">
                    <span className="demo-badge-role role-admin">SUPER ADMIN</span>
                    <span className="demo-preset-arrow">→</span>
                  </div>
                  <div className="demo-preset-creds">
                    <span className="demo-user">admin</span>
                    <span className="demo-cred-dot">•</span>
                    <span className="demo-pass">admin123</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fillDemo('demo', 'demo123', 'Auditor')}
                  className={`demo-preset-card ${demoFeedback === 'Auditor' ? 'active-demo' : ''}`}
                >
                  <div className="demo-preset-top">
                    <span className="demo-badge-role role-analyst">AUDITOR DEMO</span>
                    <span className="demo-preset-arrow">→</span>
                  </div>
                  <div className="demo-preset-creds">
                    <span className="demo-user">demo</span>
                    <span className="demo-cred-dot">•</span>
                    <span className="demo-pass">demo123</span>
                  </div>
                </button>
              </div>

              <div className="login-security-notice">
                <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>Protected by TLS session encryption &amp; audit logging</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

