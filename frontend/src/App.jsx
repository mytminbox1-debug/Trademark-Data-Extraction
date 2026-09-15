import { useEffect, useMemo, useRef, useState } from 'react'
import AdminDashboard from './AdminDashboard'

const emptyStatus = { is_running: false, current_app: '', total: 0, completed: 0, pending: 0, pdf_count: 0, logs: [] }

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginError, setLoginError] = useState('')
  const [viewMode, setViewMode] = useState('scraper') // 'scraper' | 'admin'

  // Check if user is already authenticated
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.authenticated) setUser(data.user)
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false))
  }, [])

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
    setViewMode('scraper')
  }

  if (authLoading) {
    return <div className="auth-loading"><div className="spinner" /><p>Loading...</p></div>
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} error={loginError} />
  }

  if (viewMode === 'admin' && user.is_admin) {
    return <AdminDashboard currentUser={user} onBack={() => setViewMode('scraper')} />
  }

  return <Dashboard user={user} onLogout={handleLogout} onOpenAdmin={() => setViewMode('admin')} />
}

// ---- Login Page ----

function LoginPage({ onLogin, error }) {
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
      {/* ---- Left Branding Panel ---- */}
      <div className="login-left">
        <div className="login-left-orbs">
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>
        <div className="login-brand">
          <div className="login-brand-icon">
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="28" stroke="#7c9dff" strokeWidth="3" strokeDasharray="6 4" opacity=".35" />
              <circle cx="32" cy="32" r="18" fill="url(#g1)" />
              <circle cx="26" cy="28" r="4" fill="#fff" opacity=".45" />
              <circle cx="44" cy="22" r="6" fill="#a78bfa" opacity=".7" />
              <defs><radialGradient id="g1" cx="0" cy="0" r="1" gradientTransform="translate(28 26) scale(22)"><stop stopColor="#6c63ff" /><stop offset="1" stopColor="#312e81" /></radialGradient></defs>
            </svg>
          </div>
          <h1 className="login-brand-title">IP India<br /><span>Trademark Intelligence</span></h1>
          <p className="login-brand-desc">Automated trademark data extraction &amp; document management platform</p>
        </div>
        <p className="login-left-footer">© 2026 Trademark Data Extraction System</p>
      </div>

      {/* ---- Right Form Panel ---- */}
      <div className="login-right">
        <form className="login-form" onSubmit={handleSubmit}>
          <h2>Welcome back</h2>
          <p className="login-form-sub">Sign in to your account to continue</p>

          {error && <div className="login-error"><svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="7" stroke="#e22d35" strokeWidth="1.5"/><path d="M8 4.5v4" stroke="#e22d35" strokeWidth="1.5" strokeLinecap="round"/><circle cx="8" cy="11.5" r=".75" fill="#e22d35"/></svg>{error}</div>}

          <div className="login-field">
            <label htmlFor="login-user">Username</label>
            <div className="login-input-wrap">
              <span className="login-input-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg></span>
              <input id="login-user" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" autoFocus autoComplete="username" />
            </div>
          </div>

          <div className="login-field">
            <label htmlFor="login-pw">Password</label>
            <div className="login-input-wrap">
              <span className="login-input-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 118 0v4"/></svg></span>
              <input id="login-pw" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
              <button type="button" className="login-pw-toggle" onClick={() => setShowPw(!showPw)} tabIndex={-1} aria-label="Toggle password visibility">
                {showPw
                  ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>
                }
              </button>
            </div>
          </div>

          <button type="submit" className="login-btn" disabled={submitting || !username.trim() || !password}>
            {submitting ? <><span className="login-btn-spinner" /> Signing in...</> : 'Sign in'}
          </button>

          <p className="login-form-footer">Trademark Data Extraction System</p>
        </form>
      </div>
    </div>
  )
}


// ---- Dashboard ----
function Dashboard({ user, onLogout, onOpenAdmin }) {
  const [status, setStatus] = useState(emptyStatus)
  const [results, setResults] = useState([])
  const [quotaInfo, setQuotaInfo] = useState({
    used: user.used_quota ?? 0,
    limit: user.scrape_limit ?? 100,
    is_unlimited: user.is_admin || user.scrape_limit === 0
  })
  const [mode, setMode] = useState('single')
  const [numbers, setNumbers] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [selectedApps, setSelectedApps] = useState(new Set())
  const [terminalOpen, setTerminalOpen] = useState(false)
  const fileInput = useRef(null)

  async function refreshStatus() {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)
    try {
      const response = await fetch('/api/status', { cache: 'no-store', signal: controller.signal })
      if (response.ok) {
        const data = await response.json()
        setStatus((prev) => {
          const isRunning = typeof data.is_running === 'boolean' ? data.is_running : prev.is_running
          const currentApp = data.current_app || (isRunning ? prev.current_app : '')
          const currentStep = (data.current_step && data.current_step !== 'System Idle')
            ? data.current_step
            : (isRunning ? (prev.current_step || 'Processing queue...') : 'System Idle')
          const stepNumber = data.step_number || (isRunning ? (prev.step_number || 1) : 0)

          return {
            ...prev,
            ...data,
            is_running: isRunning,
            current_app: currentApp,
            current_step: currentStep,
            step_number: stepNumber,
            logs: data.logs?.length ? data.logs : (prev.logs?.length ? prev.logs : ['[INFO] Dashboard System Ready...'])
          }
        })
      }
    } catch {
      // Preserve current status on temporary network aborts/errors to prevent UI flicker
    } finally {
      clearTimeout(timeout)
    }
  }

  async function refreshResults() {
    try {
      const response = await fetch('/api/results', { cache: 'no-store' })
      if (response.ok) setResults((await response.json()).results || [])
    } catch {}
  }

  async function refreshQuota() {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (data?.quota) {
          setQuotaInfo({
            used: data.quota.used ?? 0,
            limit: data.quota.limit ?? 100,
            is_unlimited: data.quota.is_unlimited ?? false
          })
        }
      }
    } catch {}
  }

  useEffect(() => {
    let active = true
    let inFlight = false

    async function syncData() {
      if (inFlight || !active) return
      inFlight = true
      try {
        await Promise.all([refreshStatus(), refreshResults(), refreshQuota()])
      } catch (err) {
        console.error('Polling error:', err)
      } finally {
        inFlight = false
      }
    }

    syncData()
    const timer = setInterval(syncData, 1800)
    return () => { active = false; clearInterval(timer) }
  }, [])

  async function submitNumbers() {
    if (!numbers.trim()) return startScraping()
    setStatus((prev) => ({ ...prev, is_running: true, stop_requested: false, current_step: 'Initializing queue...', step_number: 1 }))
    const res = await fetch('/api/scrape/single', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numbers }) })
    const data = await res.json()
    if (!res.ok) {
      window.alert(data.message || 'Scrape request failed.')
      return
    }
    setNumbers('')
    await refreshStatus()
    await refreshResults()
  }

  async function uploadFile(event) {
    const file = event.target.files[0]
    if (!file) return
    setStatus((prev) => ({ ...prev, is_running: true, stop_requested: false, current_step: 'Uploading file & queueing...', step_number: 1 }))
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch('/api/scrape/upload', { method: 'POST', body: formData })
    const data = await res.json()
    if (!res.ok) {
      window.alert(data.message || 'File upload failed.')
      return
    }
    event.target.value = ''
    await refreshStatus()
    await refreshResults()
  }

  async function startScraping() {
    setStatus((prev) => ({ ...prev, is_running: true, stop_requested: false, current_step: 'Starting worker...', step_number: 1 }))
    const res = await fetch('/api/scrape/start', { method: 'POST' })
    const data = await res.json()
    if (!res.ok && data.message) {
      window.alert(data.message)
    }
    await refreshStatus()
  }

  async function stopScraping() {
    setStatus((prev) => ({ ...prev, is_running: false, stop_requested: true, current_app: '', current_step: 'Worker Paused', step_number: 0 }))
    await fetch('/api/scrape/stop', { method: 'POST' })
    await refreshStatus()
  }
  async function clearData() {
    if (!window.confirm('Are you sure you want to clear all data?')) return
    await fetch('/api/scrape/clear', { method: 'POST' })
    setResults([])
    setSelectedApps(new Set())
    await refreshStatus()
    await refreshResults()
  }
  async function clearLogs() {
    setStatus((current) => ({ ...current, logs: [] }))
  }

  const filtered = useMemo(() => results.filter((item) => !query.trim() || Object.values(item).some((value) => String(value).toLowerCase().includes(query.toLowerCase()))), [results, query])

  function toggleSelectAll() {
    const visibleNos = filtered.map((i) => String(i['Application Number'] || '')).filter(Boolean)
    const allSelected = visibleNos.length > 0 && visibleNos.every((n) => selectedApps.has(n))
    if (allSelected) {
      setSelectedApps(new Set())
    } else {
      setSelectedApps(new Set(visibleNos))
    }
  }

  function toggleSelectRow(appNo) {
    setSelectedApps((prev) => {
      const next = new Set(prev)
      if (next.has(appNo)) next.delete(appNo)
      else next.add(appNo)
      return next
    })
  }

  function clearSelection() {
    setSelectedApps(new Set())
  }

  async function exportData(format, onlySelected = false) {
    const targetApps = onlySelected ? Array.from(selectedApps) : []
    if (onlySelected && !targetApps.length) {
      return window.alert('Please select at least one record using the checkboxes.')
    }
    if (!onlySelected && !results.length && format !== 'pdf-zip') {
      return window.alert('Warning: No trademark data is available to export.')
    }

    let endpoint = format === 'excel' ? '/api/export/excel' : format === 'json' ? '/api/export/json' : '/api/export/pdf-zip'
    let defaultName = format === 'excel'
      ? (onlySelected ? `Trade_Mark_Details_Selected_${targetApps.length}.xlsx` : 'Trade_Mark_Details.xlsx')
      : format === 'json'
      ? (onlySelected ? `Trade_Mark_Details_Selected_${targetApps.length}.json` : 'Trade_Mark_Details.json')
      : (onlySelected ? `Trade_Mark_PDFs_Selected_${targetApps.length}.zip` : 'Trade_Mark_All_PDFs.zip')

    let confirmMsg = onlySelected
      ? `Export ${targetApps.length} selected record(s) to ${format.toUpperCase()}?`
      : `Export all ${results.length} record(s) to ${format.toUpperCase()}?`

    if (format === 'pdf-zip') {
      confirmMsg = onlySelected
        ? `Download all PDFs for ${targetApps.length} selected application(s) inside application folders as a ZIP?`
        : `Download all available application PDFs inside per-application folders as a ZIP?`
    }

    if (!window.confirm(confirmMsg)) return

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ application_numbers: targetApps })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || 'Export failed from server.')
      }

      const disposition = response.headers.get('content-disposition')
      let filename = defaultName
      if (disposition && disposition.indexOf('filename=') !== -1) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition)
        if (matches != null && matches[1]) {
          filename = matches[1].replace(/['"]/g, '')
        }
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      window.alert(error.message || 'Unable to export data. Please try again.')
    }
  }

  const columns = ['Application Number', 'Applicant Name', 'status', 'Filing Date', 'TM Applied For', 'Class', 'Requested By', 'Document Info']
  const fallbackPdfCount = results.reduce((total, item) => total + (Array.isArray(item['Document Info']) ? item['Document Info'].length : 0), 0)
  const displayTotal = status.total || results.length
  const displayCompleted = status.completed || results.length
  const displayPending = status.total ? status.pending : 0
  const displayPdfCount = status.pdf_count || fallbackPdfCount
  const allFilteredSelected = filtered.length > 0 && filtered.every((i) => selectedApps.has(String(i['Application Number'] || '')))

  const isQuotaReached = !quotaInfo.is_unlimited && quotaInfo.limit > 0 && quotaInfo.used >= quotaInfo.limit
  const hasPendingItems = Boolean((status.pending > 0 || displayPending > 0) && displayTotal > 0)
  const isScrapingActive = Boolean(
    status.is_running ||
    (hasPendingItems && !status.stop_requested && !isQuotaReached)
  )
  const isUserPaused = Boolean(status.stop_requested && hasPendingItems && !status.is_running)
  const isAllCompleted = Boolean(displayTotal > 0 && displayPending === 0 && !status.is_running && !status.stop_requested)
  const isIdle = !isScrapingActive && !isUserPaused && !isAllCompleted

  let currentStepPct = 0
  if (isScrapingActive) {
    const stepNum = status.step_number || 1
    const lastAction = (status.latest_action || (status.logs && status.logs[status.logs.length - 1]) || '').toLowerCase()
    
    if (stepNum === 1) {
      currentStepPct = lastAction.includes('verifying') ? 18 : lastAction.includes('otp') ? 14 : 10
    } else if (stepNum === 2) {
      currentStepPct = (lastAction.includes('solved') || lastAction.includes('answer')) ? 38 : lastAction.includes('captcha') ? 30 : 25
    } else if (stepNum === 3) {
      currentStepPct = 55
    } else if (stepNum === 4) {
      currentStepPct = (lastAction.includes('modal') || lastAction.includes('popup')) ? 78 : 70
    } else if (stepNum === 5) {
      currentStepPct = lastAction.includes('cooling') ? 98 : (lastAction.includes('completed') || lastAction.includes('scraped')) ? 96 : 88
    } else {
      currentStepPct = Math.min(96, Math.max(12, stepNum * 20))
    }
  } else if (isAllCompleted) {
    currentStepPct = 100
  } else if (isUserPaused) {
    currentStepPct = Math.min(100, Math.max(15, (status.step_number || 1) * 20))
  }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand-mark">▥</div>
      <div className="brand-copy"><h1>IP India Trademark Intelligence</h1><p>Trademark data and document extraction</p></div>
      <div className={`run-status ${isScrapingActive ? 'running' : ''}`}>
        <span className="status-indicator-dot" />
        <span>
          {status.is_running
            ? `Scraping #${status.current_app || 'Active'}`
            : (hasPendingItems && !status.stop_requested && !isQuotaReached)
            ? `Processing Queue (${displayPending} pending)...`
            : (status.stop_requested && hasPendingItems)
            ? `Worker Paused (${displayPending} pending)`
            : isAllCompleted
            ? 'All Records Completed'
            : isQuotaReached
            ? 'Quota Limit Reached'
            : 'System Idle'}
        </span>
      </div>

      <div className="user-badge" title={`Logged in as ${user.username}`}>
        <span className="user-avatar">{(user.full_name || user.username)[0].toUpperCase()}</span>
        <div className="user-info-text">
          <span className="user-name">{user.full_name || user.username}</span>
          <span className="user-quota-pill">
            {quotaInfo.is_unlimited ? '👑 Admin (Unlimited)' : `Quota: ${quotaInfo.used}/${quotaInfo.limit}`}
          </span>
        </div>
        <button className="logout-btn" onClick={onLogout} title="Sign Out">⏻</button>
      </div>

      <div className="top-actions">
        {user.is_admin && (
          <button className="admin-portal-main-btn" onClick={onOpenAdmin} title="Open Admin Control Panel">
            ⚙ Admin Dashboard
          </button>
        )}
        <button className="warning" onClick={clearData}>▣ Clear All Data</button>
        <button disabled={!results.length} onClick={() => exportData('excel')}>▤ Export Excel</button>
        <button className="outline" disabled={!results.length} onClick={() => exportData('json')}>{'{ }'} Export JSON</button>
        <button className="pdf-zip-btn" onClick={() => exportData('pdf-zip')} title="Download all PDFs organized in application folders as a ZIP">▣ Download PDFs (ZIP)</button>
      </div>
    </header>

    <section className="metrics">
      <Metric label="Total Applications" value={displayTotal} tone="blue" icon="☷" />
      <Metric label="Extracted Records" value={displayCompleted} tone="green" icon="✓" />
      <Metric label="Pending Queue" value={displayPending} tone="amber" icon="↻" />
      <Metric label="Downloaded PDFs" value={displayPdfCount} tone="red" icon="▣" />
    </section>

    <div className="dashboard-grid">
      <aside className="left-column">
        <section className="panel input-panel">
          <div className="mode-switch">
            <button className={mode === 'single' ? 'active' : ''} onClick={() => setMode('single')}>▦ Manual Input</button>
            <button className={mode === 'upload' ? 'active' : ''} onClick={() => setMode('upload')}>▤ Excel Upload</button>
          </div>
          <button className="pause" disabled={!isScrapingActive} onClick={stopScraping}>Ⅱ Pause Worker</button>
          {mode === 'single' ? (
            <div className="input-stack">
              <input value={numbers} onChange={(event) => setNumbers(event.target.value)} placeholder="Application Numbers" />
              <button className="success" disabled={isScrapingActive} onClick={submitNumbers}>▶ Start Scraper</button>
            </div>
          ) : (
            <div className="upload-stack">
              <button className="dropzone" onClick={() => fileInput.current?.click()}>☁ <span>Upload Excel (.xlsx)<small>Use the "trademark Numbers" column</small></span></button>
              <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={uploadFile} />
              <button className="success" disabled={isScrapingActive} onClick={startScraping}>▶ Start Scraper</button>
            </div>
          )}
        </section>

        <section className="panel log-panel">
          <div className="panel-heading">
            <h2>〉_ Activity Terminal</h2>
            <button className="full-view-button" onClick={() => setTerminalOpen(true)}>Full View</button>
          </div>
          <div className="logs">
            {(status.logs || []).map((log, index) => (
              <div key={`${log}-${index}`} className={log.includes('ERROR') ? 'error' : log.includes('SUCCESS') ? 'success-text' : ''}>{log}</div>
            ))}
          </div>
        </section>
      </aside>

      <main className="panel results-panel">
        {/* Permanent Seamless Live Extraction Pipeline Card - NEVER unmounts, zero flicker */}
        <div className={`scraper-pipeline-card ${isScrapingActive ? 'state-active' : isUserPaused ? 'state-paused' : isAllCompleted ? 'state-completed' : 'state-idle'}`}>
          <div className="pipeline-top-row">
            <div className="pipeline-status-group">
              <div className="pipeline-indicator-beacon">
                <span className={`beacon-dot ${isScrapingActive ? 'pulse-green' : isUserPaused ? 'amber' : isAllCompleted ? 'emerald' : 'slate'}`} />
                <span className="beacon-ring" />
              </div>
              <div className="pipeline-title-wrap">
                <div className="pipeline-main-title">
                  {isScrapingActive ? (
                    <>
                      <span className="live-tag">LIVE</span>
                      <span>Target Application:</span>
                      <strong className="app-badge-highlight">#{status.current_app || 'Initializing...'}</strong>
                    </>
                  ) : isUserPaused ? (
                    <>
                      <span className="paused-tag">PAUSED</span>
                      <span>Scraper Suspended:</span>
                      <strong>{displayPending} pending items</strong>
                    </>
                  ) : isAllCompleted ? (
                    <>
                      <span className="completed-tag">COMPLETED</span>
                      <span>Queue Finished:</span>
                      <strong>All {displayTotal} applications extracted</strong>
                    </>
                  ) : (
                    <>
                      <span className="idle-tag">STANDBY</span>
                      <span>Pipeline Engine Ready:</span>
                      <strong>Awaiting next task</strong>
                    </>
                  )}
                </div>
                <div className="pipeline-sub-info">
                  {isScrapingActive
                    ? `Queue Progress: ${displayCompleted} of ${displayTotal} processed (${displayPending} remaining)`
                    : isUserPaused
                    ? `Execution halted by user • Click Start Scraper to continue`
                    : isAllCompleted
                    ? `Extraction finished • Data saved & exported ready`
                    : `Upload Excel file or enter Application numbers to begin`}
                </div>
              </div>
            </div>

            <div className="pipeline-right-meta">
              <div className="pipeline-step-badge">
                <span className="micro-step-dot" />
                <span className="step-badge-text">
                  {isScrapingActive
                    ? (status.current_step && status.current_step !== 'System Idle' ? status.current_step : 'Processing Pipeline...')
                    : isUserPaused
                    ? 'Worker Paused'
                    : isAllCompleted
                    ? 'All Steps Finished'
                    : 'System Idle'}
                </span>
              </div>
              <span className="pipeline-pct-badge">{currentStepPct}%</span>
            </div>
          </div>

          {/* Precision Gradient Progress Line */}
          <div className="pipeline-progress-container">
            <div className="pipeline-progress-track">
              <div
                className={`pipeline-progress-fill ${isScrapingActive ? 'animating' : ''}`}
                style={{ width: `${currentStepPct}%` }}
              >
                {isScrapingActive && <div className="pipeline-laser-beam" />}
                {isScrapingActive && <div className="pipeline-leading-spark" />}
              </div>
            </div>
          </div>

          {/* 5-Step Connected Cyber Stepper Nodes */}
          <div className="pipeline-steps-grid">
            <div className={`pipeline-step-item ${(status.step_number > 1 || isAllCompleted) ? 'step-done' : (status.step_number === 1 && isScrapingActive) ? 'step-current' : 'step-waiting'}`}>
              <div className="step-num-pill">{(status.step_number > 1 || isAllCompleted) ? '✓' : '1'}</div>
              <div className="step-text-col">
                <span className="step-name">Session & Auth</span>
                <span className="step-desc">IP India Handshake</span>
              </div>
            </div>

            <div className={`pipeline-step-item ${(status.step_number > 2 || isAllCompleted) ? 'step-done' : (status.step_number === 2 && isScrapingActive) ? 'step-current' : 'step-waiting'}`}>
              <div className="step-num-pill">{(status.step_number > 2 || isAllCompleted) ? '✓' : '2'}</div>
              <div className="step-text-col">
                <span className="step-name">Arithmetic CAPTCHA</span>
                <span className="step-desc">Math Solver</span>
              </div>
            </div>

            <div className={`pipeline-step-item ${(status.step_number > 3 || isAllCompleted) ? 'step-done' : (status.step_number === 3 && isScrapingActive) ? 'step-current' : 'step-waiting'}`}>
              <div className="step-num-pill">{(status.step_number > 3 || isAllCompleted) ? '✓' : '3'}</div>
              <div className="step-text-col">
                <span className="step-name">Registry Search</span>
                <span className="step-desc">National Mode Query</span>
              </div>
            </div>

            <div className={`pipeline-step-item ${(status.step_number > 4 || isAllCompleted) ? 'step-done' : (status.step_number === 4 && isScrapingActive) ? 'step-current' : 'step-waiting'}`}>
              <div className="step-num-pill">{(status.step_number > 4 || isAllCompleted) ? '✓' : '4'}</div>
              <div className="step-text-col">
                <span className="step-name">Modal Details</span>
                <span className="step-desc">Table Data Parsing</span>
              </div>
            </div>

            <div className={`pipeline-step-item ${(status.step_number >= 5 || isAllCompleted) ? 'step-done' : (status.step_number === 5 && isScrapingActive) ? 'step-current' : 'step-waiting'}`}>
              <div className="step-num-pill">{(status.step_number >= 5 || isAllCompleted) ? '✓' : '5'}</div>
              <div className="step-text-col">
                <span className="step-name">Documents</span>
                <span className="step-desc">PDF Extraction Vault</span>
              </div>
            </div>
          </div>

          {/* Real-time Activity Telemetry Stream */}
          <div className="pipeline-telemetry-bar">
            <div className="telemetry-header">
              <span className="telemetry-live-dot" />
              <span className="telemetry-label">Live Activity Stream:</span>
            </div>
            <div className="telemetry-stream">
              <span className="telemetry-code-prefix">〉</span>
              <span className="telemetry-content" title={status.latest_action || ''}>
                {isScrapingActive
                  ? (status.latest_action || (status.logs && status.logs.length ? status.logs[status.logs.length - 1].replace(/^\[\d{2}:\d{2}:\d{2}\]\s*/, '') : 'Processing application queue in real-time...'))
                  : isUserPaused
                  ? 'Worker paused. Queue execution suspended by user.'
                  : isAllCompleted
                  ? 'All records and documents extracted and synchronized successfully.'
                  : 'Scraper engine idle. Upload Excel file or enter application numbers to begin.'}
              </span>
              {isScrapingActive && <span className="telemetry-cursor">▋</span>}
            </div>
          </div>
        </div>

        <div className="results-toolbar">
          <div>
            <h2>▦ Extracted Trademark Records</h2>
            <p>Showing {filtered.length} of {results.length} records</p>
          </div>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by App #, Applicant, Status, User..." />
        </div>

        {selectedApps.size > 0 && (
          <div className="selection-bar">
            <div className="selection-info">
              ✓ <span>{selectedApps.size} item(s) selected</span>
            </div>
            <div className="selection-actions">
              <button className="btn-sel-excel" onClick={() => exportData('excel', true)}>▤ Export Excel (Selected)</button>
              <button className="btn-sel-json" onClick={() => exportData('json', true)}>{'{ }'} Export JSON (Selected)</button>
              <button className="btn-sel-pdf" onClick={() => exportData('pdf-zip', true)}>▣ Download PDFs (Selected)</button>
              <button className="btn-sel-clear" onClick={clearSelection}>✕ Clear</button>
            </div>
          </div>
        )}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="th-checkbox">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    title="Select / Deselect All"
                  />
                </th>
                <th style={{ width: '115px' }}>App No. &amp; Date</th>
                <th style={{ width: '150px' }}>Trademark (Word Mark)</th>
                <th style={{ width: '75px', textAlign: 'center' }}>Class</th>
                <th style={{ width: '200px' }}>Applicant / Proprietor</th>
                <th style={{ width: '190px' }}>User Detail &amp; Filing</th>
                <th style={{ width: '110px' }}>Status</th>
                <th style={{ width: '160px' }}>PDF Documents</th>
                <th style={{ width: '65px', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {!filtered.length ? (
                <tr><td colSpan={9} className="empty">No matching trademark records found.</td></tr>
              ) : (
                filtered.map((item) => {
                  const appNo = String(item['Application Number'] || '')
                  return (
                    <ResultRow
                      key={appNo}
                      item={item}
                      isSelected={selectedApps.has(appNo)}
                      onToggleSelect={() => toggleSelectRow(appNo)}
                      onOpen={() => setSelected(item)}
                    />
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>

    {selected && (
      <div className="modal-backdrop" onClick={() => setSelected(null)}>
        <section className="modal" onClick={(event) => event.stopPropagation()}>
          <div className="panel-heading">
            <h2>Application #{selected['Application Number']} Full Details</h2>
            <button onClick={() => setSelected(null)}>×</button>
          </div>
          {Object.entries(selected).map(([key, value]) => (
            <div className="detail" key={key}>
              <b>{key}</b>
              <span>{key === 'Document Info' ? <DocumentLinks documents={value} appNo={String(selected['Application Number'] || '')} /> : typeof value === 'object' ? JSON.stringify(value) : String(value || '-')}</span>
            </div>
          ))}
        </section>
      </div>
    )}

    {terminalOpen && (
      <div className="modal-backdrop" onClick={() => setTerminalOpen(false)}>
        <section className="modal terminal-modal" onClick={(event) => event.stopPropagation()}>
          <div className="panel-heading">
            <h2>Activity Terminal — Full View</h2>
            <div className="terminal-actions">
              <button onClick={clearLogs}>Clear Logs</button>
              <button onClick={() => setTerminalOpen(false)}>×</button>
            </div>
          </div>
          <div className="logs terminal-full-logs">
            {(status.logs || []).map((log, index) => (
              <div key={`${log}-${index}`} className={log.includes('ERROR') ? 'error' : log.includes('SUCCESS') ? 'success-text' : ''}>{log}</div>
            ))}
          </div>
        </section>
      </div>
    )}
  </div>
}

function Metric({ label, value, tone, icon }) {
  return <div className={`metric ${tone}`}><strong>{icon}</strong><div><span>{label}</span><b>{value || 0}</b></div></div>
}

function ResultRow({ item, onOpen, isSelected, onToggleSelect }) {
  const appNo = String(item['Application Number'] || '')
  const applicant = item['Applicant Name'] || item['Proprietor Name'] || '-'
  const status = item['status'] || item['Status'] || '-'
  const cls = item['Class'] || '-'
  const tm = item['TM Applied For'] || item['Word Mark'] || item['Trade Mark'] || '-'
  const filingDate = item['Filing Date'] || item['Date of Application'] || ''
  const tmType = item['TM Type'] || ''
  const userDetail = item['User Detail'] || item['Modal User Detail'] || ''
  const filingMode = item['Filing Mode'] || item['Modal Filing Mode'] || ''
  const validUpto = item['Valid Upto'] || item['Modal Valid Upto'] || ''

  return (
    <tr style={{ background: isSelected ? '#eef5ff' : 'transparent' }}>
      <td className="td-checkbox">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
        />
      </td>
      <td>
        <div className="app-no-col">
          <span className="app-number" onClick={onOpen} title="Click to view full modal details">
            #{appNo}
          </span>
          {filingDate && <span className="app-date">📅 {filingDate}</span>}
        </div>
      </td>
      <td>
        <div className="tm-col">
          <strong className="tm-name" title={tm}>{tm}</strong>
          {tmType && <span className="tm-type-badge">{tmType}</span>}
        </div>
      </td>
      <td style={{ textAlign: 'center' }}>
        <span className="class-badge">Class {cls}</span>
      </td>
      <td>
        <div className="applicant-col">
          <span className="applicant-name" title={applicant}>{applicant}</span>
        </div>
      </td>
      <td>
        <div className="user-detail-col" title={`User Detail: ${userDetail || '-'}\nFiling Mode: ${filingMode || '-'}\nValid Upto: ${validUpto || '-'}`}>
          {userDetail ? (
            <span className="user-detail-text">{userDetail}</span>
          ) : (
            <span className="goods-placeholder">-</span>
          )}
          <div className="user-meta-badges">
            {filingMode && <span className="badge-filing-mode">{filingMode}</span>}
            {validUpto && validUpto !== '-' && <span className="badge-valid-upto" title={`Valid Upto: ${validUpto}`}>⏱ {validUpto}</span>}
          </div>
        </div>
      </td>
      <td>
        <span className="status-pill">{status}</span>
      </td>
      <td>
        <DocumentLinks documents={item['Document Info']} appNo={appNo} preview />
      </td>
      <td style={{ textAlign: 'center' }}>
        <div className="action-cell">
          <button className="view-button" onClick={onOpen} aria-label="View full details" title="View Full Details">&#128065;</button>
        </div>
      </td>
    </tr>
  )
}

function DocumentLinks({ documents, appNo, preview = false }) {
  if (!Array.isArray(documents) || !documents.length) return '-'
  const visible = preview ? documents.slice(0, 2) : documents
  return (
    <div className="pdf-docs-wrap">
      {visible.map((document) => {
        const filename = document.FileName?.endsWith('.pdf') ? document.FileName : `${document.FileName}.pdf`
        return (
          <a className="pdf-link" key={filename} href={`/api/download/pdf/${encodeURIComponent(appNo)}/${encodeURIComponent(filename)}`} target="_blank" rel="noreferrer" title={document.FileName || 'Document'}>
            ▣ {document.FileName || 'Document'}
          </a>
        )
      })}
      {preview && documents.length > visible.length && <span className="pdf-more">+{documents.length - visible.length} more in details</span>}
    </div>
  )
}

export default App
