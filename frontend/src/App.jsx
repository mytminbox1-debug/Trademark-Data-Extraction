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

  // Polling & state comparison refs (avoids stale closure inside setInterval)
  const pollTimerRef = useRef(null)
  const prevRunningRef = useRef(false)
  const prevCompletedRef = useRef(null)
  const prevPdfCountRef = useRef(null)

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

  // 2. Load data & status when user is authenticated + auto-refresh on tab focus
  useEffect(() => {
    if (!user) return

    loadAllData()

    const interval = setInterval(() => {
      fetchStatus()
    }, 2000)

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchStatus()
        fetchResults()
      }
    }
    window.addEventListener('focus', handleVisibilityOrFocus)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [user])

  // Refresh results when switching views so tables/charts stay up-to-date
  useEffect(() => {
    if (!user) return
    fetchStatus()
    fetchResults()
  }, [currentTab])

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
        const wasRunning = prevRunningRef.current
        const prevCompleted = prevCompletedRef.current
        const prevPdfCount = prevPdfCountRef.current

        prevRunningRef.current = Boolean(data.is_running)
        prevCompletedRef.current = data.completed
        prevPdfCountRef.current = data.pdf_count

        setScraperStatus(data)

        const progressChanged =
          (prevCompleted !== null && data.completed !== prevCompleted) ||
          (prevPdfCount !== null && data.pdf_count !== prevPdfCount)
        const justFinished = wasRunning && !data.is_running

        if (justFinished || progressChanged) {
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
    prevRunningRef.current = false
    prevCompletedRef.current = null
    prevPdfCountRef.current = null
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

// ================= MODERN SPLIT-SCREEN LOGIN PAGE =================
function ModernLoginPage({ onLogin, error }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username.trim() || !password) return
    setSubmitting(true)
    await onLogin(username.trim(), password)
    setSubmitting(false)
  }

  return (
    <div className="login-split">
      {/* Left Ambient Branding Panel */}
      <div className="login-left">
        <div className="login-left-orbs">
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>

        <div className="login-brand">
          <div className="login-brand-icon">
            <svg viewBox="0 0 64 64" fill="none" className="w-16 h-16">
              <circle cx="32" cy="32" r="28" stroke="#818cf8" strokeWidth="2.5" strokeDasharray="6 4" opacity=".4" />
              <circle cx="32" cy="32" r="18" fill="url(#loginG)" />
              <path d="M22 32L29 39L42 26" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <defs>
                <linearGradient id="loginG" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#6366f1" />
                  <stop offset="1" stopColor="#312e81" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <h1 className="login-brand-title">
            IP India<br />
            <span>Trademark Intelligence</span>
          </h1>
          <p className="login-brand-desc">
            Next-generation automated trademark extraction, NICE classification analytics, and official gazette document management platform.
          </p>

          <div className="login-features-list">
            <div className="login-feature-item">
              <span className="feature-check">✓</span>
              <span>Ultra-fast PyMuPDF Gazette Parser &amp; PDF Vault</span>
            </div>
            <div className="login-feature-item">
              <span className="feature-check">✓</span>
              <span>Multi-Account OTP Authentication Pool</span>
            </div>
            <div className="login-feature-item">
              <span className="feature-check">✓</span>
              <span>Comprehensive Excel &amp; PDF ZIP Export Hub</span>
            </div>
          </div>
        </div>

        <div className="login-left-footer">
          <span>Official Trade Marks Registry Data Portal &bull; v2.0</span>
        </div>
      </div>

      {/* Right Login Form Card */}
      <div className="login-right">
        <div className="login-card">
          <div className="login-card-edge-accent" />

          <div className="login-card-header">
            <div className="login-card-icon-badge">
              <LockIcon className="w-5 h-5 text-indigo-600" />
            </div>
            <h2 className="login-card-title">Portal Sign In</h2>
            <p className="login-card-desc">Enter your credentials to access the intelligence dashboard</p>
          </div>

          {error && (
            <div className="login-error-banner animate-shake">
              <span className="mr-2">⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="login-input-group">
              <label className="login-input-label" htmlFor="portal-username">Username</label>
              <div className="login-input-wrapper">
                <div className="login-input-icon">
                  <UserIcon className="w-4 h-4" />
                </div>
                <input
                  id="portal-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or username"
                  required
                  autoComplete="username"
                  className="login-input-field"
                />
              </div>
            </div>

            <div className="login-input-group">
              <div className="flex justify-between items-center mb-1.5">
                <label className="login-input-label !mb-0" htmlFor="portal-password">Password</label>
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="login-pw-toggle-btn"
                  tabIndex={-1}
                >
                  {showPw ? (
                    <>
                      <EyeOffIcon className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <EyeIcon className="w-3.5 h-3.5" />
                      <span>Show</span>
                    </>
                  )}
                </button>
              </div>
              <div className="login-input-wrapper">
                <div className="login-input-icon">
                  <LockIcon className="w-4 h-4" />
                </div>
                <input
                  id="portal-password"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="login-input-field !pr-10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !username.trim() || !password}
              className="login-submit-btn-improved group"
            >
              {submitting ? (
                <>
                  <div className="login-spinner-ring" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>

          {/* Security Assurance Badge */}
          <div className="login-card-security-footer">
            <ShieldCheckIcon className="w-3.5 h-3.5 text-emerald-600" />
            <span>256-Bit TLS Encrypted • Authorized IP India Personnel Only</span>
          </div>
        </div>
      </div>
    </div>
  )
}


