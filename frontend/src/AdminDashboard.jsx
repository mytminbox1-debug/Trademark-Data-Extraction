import React, { useState, useEffect } from 'react'

export default function AdminDashboard({ currentUser, onBack }) {
  const [activeTab, setActiveTab] = useState('users') // 'users' | 'otp' | 'analytics'
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [authConfigs, setAuthConfigs] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionMsg, setActionMsg] = useState({ text: '', type: '' })
  const [userSearchQuery, setUserSearchQuery] = useState('')

  // Modal States
  const [showAddUser, setShowAddUser] = useState(false)
  const [editUser, setEditUser] = useState(null)

  // Add User Form State
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newFullName, setNewFullName] = useState('')
  const [newQuota, setNewQuota] = useState(100)
  const [newIsAdmin, setNewIsAdmin] = useState(false)

  // Edit User Form State
  const [editFullName, setEditFullName] = useState('')
  const [editQuota, setEditQuota] = useState(100)
  const [editResetUsage, setEditResetUsage] = useState(true)
  const [editIsActive, setEditIsActive] = useState(true)
  const [editIsAdmin, setEditIsAdmin] = useState(false)
  const [editPassword, setEditPassword] = useState('')

  // Multi-Account OTP Pool Form State
  const [newOtpEmail, setNewOtpEmail] = useState('')
  const [newOtpPassword, setNewOtpPassword] = useState('')
  const [newOtpMobile, setNewOtpMobile] = useState('')
  const [testingNewOtp, setTestingNewOtp] = useState(false)
  const [newTestResult, setNewTestResult] = useState(null)
  const [addingOtp, setAddingOtp] = useState(false)
  const [testingAccountId, setTestingAccountId] = useState(null)
  const [accountTestResults, setAccountTestResults] = useState({})

  useEffect(() => {
    loadAllAdminData()
  }, [])

  // Realtime countdown ticker for live cooldown seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setAuthConfigs((prevConfigs) =>
        prevConfigs.map((cfg) => {
          if (cfg.cooldown_remaining_sec > 0) {
            return { ...cfg, cooldown_remaining_sec: cfg.cooldown_remaining_sec - 1 }
          }
          return cfg
        })
      )
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  function showBanner(text, type = 'success') {
    setActionMsg({ text, type })
    setTimeout(() => setActionMsg({ text: '', type: '' }), 5000)
  }

  async function loadAllAdminData() {
    setLoading(true)
    try {
      const [resStats, resUsers, resAuthList] = await Promise.all([
        fetch('/api/admin/stats').then((r) => r.json()),
        fetch('/api/admin/users').then((r) => r.json()),
        fetch('/api/admin/auth-configs').then((r) => r.json())
      ])

      if (resStats.success) setStats(resStats.stats)
      if (resUsers.success) setUsers(resUsers.users)
      if (resAuthList.success) {
        setAuthConfigs(resAuthList.configs || [])
      }
    } catch (err) {
      console.error('Error loading admin data:', err)
      showBanner('Failed to load admin dashboard data.', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault()
    if (!newUsername.trim() || !newPassword.trim()) {
      return showBanner('Username and Password are required.', 'error')
    }

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newPassword,
          full_name: newFullName.trim(),
          scrape_limit: parseInt(newQuota, 10) || 0,
          is_admin: newIsAdmin
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to create user.', 'error')
      }

      showBanner(`User '${newUsername}' created successfully!`, 'success')
      setShowAddUser(false)
      setNewUsername('')
      setNewPassword('')
      setNewFullName('')
      setNewQuota(100)
      setNewIsAdmin(false)
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  function openEditModal(user) {
    setEditUser(user)
    setEditFullName(user.full_name || '')
    setEditQuota(user.scrape_limit ?? 100)
    setEditResetUsage(true)
    setEditIsActive(user.is_active ?? true)
    setEditIsAdmin(user.is_admin ?? false)
    setEditPassword('')
  }

  async function handleUpdateUser(e) {
    e.preventDefault()
    if (!editUser) return

    try {
      const res = await fetch(`/api/admin/users/${editUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: editFullName.trim(),
          scrape_limit: parseInt(editQuota, 10) || 0,
          reset_usage: editResetUsage,
          is_active: editIsActive,
          is_admin: editIsAdmin,
          password: editPassword.trim() ? editPassword : undefined
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to update user.', 'error')
      }

      showBanner(`User '${editUser.username}' updated successfully!`, 'success')
      setEditUser(null)
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  async function handleResetUserQuota(user) {
    if (!window.confirm(`Reset active scraping usage count to 0 for user '${user.username}'?`)) {
      return
    }
    try {
      const res = await fetch(`/api/admin/users/${user.id}/reset-quota`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to reset quota.', 'error')
      }
      showBanner(`Active quota usage successfully reset to 0 for '@${user.username}'!`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  async function handleDeleteUser(user) {
    if (!window.confirm(`Are you sure you want to permanently delete user '${user.username}' and all their records?`)) {
      return
    }

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to delete user.', 'error')
      }

      showBanner(`User '${user.username}' deleted successfully.`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  async function handleTestNewAccount() {
    if (!newOtpEmail.trim() || !newOtpPassword.trim()) {
      return showBanner('Please enter Gmail address and 16-character App Password to test.', 'error')
    }
    setTestingNewOtp(true)
    setNewTestResult(null)

    try {
      const res = await fetch('/api/admin/auth-configs/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newOtpEmail.trim(),
          app_password: newOtpPassword.trim()
        })
      })
      const data = await res.json()
      setNewTestResult({
        success: data.success,
        message: data.message || (data.success ? 'Connection verified successfully!' : 'Connection test failed.')
      })
    } catch (err) {
      setNewTestResult({ success: false, message: `Test error: ${err.message}` })
    } finally {
      setTestingNewOtp(false)
    }
  }

  async function handleAddAccountToPool(e) {
    e.preventDefault()
    if (!newOtpEmail.trim() || !newOtpPassword.trim()) {
      return showBanner('Gmail address and App Password are both required.', 'error')
    }
    setAddingOtp(true)

    try {
      const res = await fetch('/api/admin/auth-configs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newOtpEmail.trim(),
          app_password: newOtpPassword.trim(),
          mobile: newOtpMobile.trim()
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to add account to pool.', 'error')
      }

      showBanner(data.message || `Account '${newOtpEmail}' added to pool!`, 'success')
      setNewOtpEmail('')
      setNewOtpPassword('')
      setNewOtpMobile('')
      setNewTestResult(null)
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    } finally {
      setAddingOtp(false)
    }
  }

  async function handleToggleAccount(config) {
    if (!config.id) return
    try {
      const res = await fetch(`/api/admin/auth-configs/${config.id}/toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !config.is_active })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to toggle account.', 'error')
      }
      showBanner(`Account '${config.email}' ${!config.is_active ? 'activated' : 'disabled'}.`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  async function handleDeleteAccount(config) {
    if (!config.id) return
    if (!window.confirm(`Are you sure you want to remove account '${config.email}' from the OTP pool?`)) {
      return
    }
    try {
      const res = await fetch(`/api/admin/auth-configs/${config.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to delete account.', 'error')
      }
      showBanner(`Account '${config.email}' removed from pool.`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  async function handleTestAccount(config) {
    setTestingAccountId(config.id)
    try {
      const res = await fetch('/api/admin/auth-configs/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: config.email })
      })
      const data = await res.json()
      setAccountTestResults((prev) => ({
        ...prev,
        [config.id]: { success: data.success, message: data.message }
      }))
      showBanner(data.success ? `IMAP Connection verified for '${config.email}'!` : `Connection failed: ${data.message}`, data.success ? 'success' : 'error')
    } catch (err) {
      setAccountTestResults((prev) => ({
        ...prev,
        [config.id]: { success: false, message: err.message }
      }))
      showBanner(`Test error for ${config.email}: ${err.message}`, 'error')
    } finally {
      setTestingAccountId(null)
    }
  }

  const filteredUsers = users.filter((u) => {
    if (!userSearchQuery.trim()) return true
    const q = userSearchQuery.toLowerCase()
    return u.username.toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q)
  })

  const readyPoolCount = authConfigs.filter((c) => c.is_active && (!c.cooldown_remaining_sec || c.cooldown_remaining_sec === 0)).length
  const coolingPoolCount = authConfigs.filter((c) => c.is_active && c.cooldown_remaining_sec > 0).length

  return (
    <div className="admin-portal">
      {/* Top Header Navigation */}
      <header className="admin-topbar">
        <div className="admin-brand">
          <div className="admin-shield-icon-wrap">
            <span className="admin-shield-icon">🛡️</span>
            <span className="shield-glow" />
          </div>
          <div>
            <div className="brand-title-wrap">
              <h1>Admin Mission Control</h1>
              <span className="admin-role-badge">Super Admin</span>
            </div>
            <p>User Quotas, Multi-Account OTP Rotation &amp; Extraction Analytics</p>
          </div>
        </div>

        <div className="admin-top-actions">
          <button className="admin-btn-refresh" onClick={loadAllAdminData} title="Sync database states">
            <span className="btn-icon">↻</span>
            <span>Sync DB</span>
          </button>
          <button className="admin-btn-back" onClick={onBack}>
            <span>← Exit to Scraper</span>
          </button>
        </div>
      </header>

      {/* Global Alert Notification */}
      {actionMsg.text && (
        <div className={`admin-alert ${actionMsg.type === 'error' ? 'error' : 'success'}`}>
          <span className="alert-icon">{actionMsg.type === 'error' ? '⚠️' : '✓'}</span>
          <span>{actionMsg.text}</span>
        </div>
      )}

      {/* Modern High-Impact KPI Overview Cards */}
      <section className="admin-stats-grid">
        <div className="admin-stat-card card-indigo">
          <div className="stat-card-inner">
            <div className="stat-content">
              <span className="stat-label">Registered Users</span>
              <strong className="stat-val">{stats?.total_users ?? users.length}</strong>
              <div className="stat-sub-info">
                <span className="badge-sub positive">● {stats?.active_users ?? users.filter((u) => u.is_active).length} Active</span>
                <span className="sub-text">Total accounts</span>
              </div>
            </div>
            <div className="stat-icon-wrap">
              <span className="stat-icon">👥</span>
            </div>
          </div>
          <div className="card-bottom-bar indigo" />
        </div>

        <div className="admin-stat-card card-emerald">
          <div className="stat-card-inner">
            <div className="stat-content">
              <span className="stat-label">Total Extractions</span>
              <strong className="stat-val">{stats?.total_scraped ?? 0}</strong>
              <div className="stat-sub-info">
                <span className="badge-sub positive">✓ Live Database</span>
                <span className="sub-text">Processed records</span>
              </div>
            </div>
            <div className="stat-icon-wrap">
              <span className="stat-icon">📈</span>
            </div>
          </div>
          <div className="card-bottom-bar emerald" />
        </div>

        <div className="admin-stat-card card-amber">
          <div className="stat-card-inner">
            <div className="stat-content">
              <span className="stat-label">Queue In-Flight</span>
              <strong className="stat-val">{stats?.total_queued ?? 0}</strong>
              <div className="stat-sub-info">
                <span className="badge-sub warning">⏳ Pending</span>
                <span className="sub-text">Across all users</span>
              </div>
            </div>
            <div className="stat-icon-wrap">
              <span className="stat-icon">⚡</span>
            </div>
          </div>
          <div className="card-bottom-bar amber" />
        </div>

        <div className="admin-stat-card card-cyan">
          <div className="stat-card-inner">
            <div className="stat-content">
              <span className="stat-label">Gmail OTP Pool</span>
              <strong className="stat-val">{readyPoolCount} / {authConfigs.length} Ready</strong>
              <div className="stat-sub-info">
                <span className="badge-sub cyan">⚡ 0s Auto-Failover</span>
                <span className="sub-text">{coolingPoolCount > 0 ? `${coolingPoolCount} cooling` : 'All ready'}</span>
              </div>
            </div>
            <div className="stat-icon-wrap">
              <span className="stat-icon">📬</span>
            </div>
          </div>
          <div className="card-bottom-bar cyan" />
        </div>
      </section>

      {/* Segmented Tab Navigation Switcher */}
      <div className="admin-tabs-nav-wrap">
        <div className="admin-tabs">
          <button
            className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <span className="tab-icon">👥</span>
            <span>User Management &amp; Quotas</span>
            <span className="tab-count-pill">{users.length}</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'otp' ? 'active' : ''}`}
            onClick={() => setActiveTab('otp')}
          >
            <span className="tab-icon">🔐</span>
            <span>Gmail OTP Multi-Account Pool</span>
            <span className="tab-count-pill pulse-ready">{readyPoolCount} Ready</span>
          </button>
          <button
            className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            <span className="tab-icon">📊</span>
            <span>Request Analytics</span>
          </button>
        </div>
      </div>

      {/* TAB 1: USER MANAGEMENT & LIMITS */}
      {activeTab === 'users' && (
        <div className="admin-tab-content">
          <div className="tab-header">
            <div>
              <h2>User Quotas &amp; Access Controls</h2>
              <p>Allocate custom scraping allowances for each team member. Unlimited users have zero quotas.</p>
            </div>
            <div className="header-actions">
              <div className="table-search-box">
                <span className="search-icon">🔍</span>
                <input
                  type="text"
                  placeholder="Search users..."
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                />
                {userSearchQuery && (
                  <button className="search-clear-btn" onClick={() => setUserSearchQuery('')}>✕</button>
                )}
              </div>
              <button className="btn-add-user" onClick={() => setShowAddUser(true)}>
                <span>+ Create User</span>
              </button>
            </div>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User Profile</th>
                  <th>Role</th>
                  <th>Scraping Quota Limit</th>
                  <th>Current Utilization</th>
                  <th>Status</th>
                  <th>Last Activity</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty-row">
                      No users found matching "{userSearchQuery}".
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isUnlimited = user.is_admin || user.scrape_limit === 0
                    const used = user.used_quota !== undefined ? user.used_quota : (user.total_scraped || 0)
                    const totalLifetime = user.total_scraped || 0
                    const limit = user.scrape_limit || 0
                    const pct = isUnlimited ? 0 : Math.min(100, Math.round((used / limit) * 100))

                    return (
                      <tr key={user.id} className={!user.is_active ? 'user-disabled' : ''}>
                        <td>
                          <div className="user-cell">
                            <span className={`user-avatar-small avatar-color-${(user.username.charCodeAt(0) % 5) + 1}`}>
                              {(user.full_name || user.username)[0].toUpperCase()}
                            </span>
                            <div className="user-cell-meta">
                              <strong>{user.full_name || user.username}</strong>
                              <small>@{user.username}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`role-badge ${user.is_admin ? 'admin' : 'user'}`}>
                            {user.is_admin ? '👑 Administrator' : '👤 Standard User'}
                          </span>
                        </td>
                        <td>
                          {isUnlimited ? (
                            <span className="quota-unlimited">♾️ Unlimited</span>
                          ) : (
                            <div className="quota-bar-wrap">
                              <div className="quota-text">
                                <b>{used}</b> / {limit} records
                                <span className="quota-pct-badge">{pct}%</span>
                              </div>
                              <div className="quota-track">
                                <div
                                  className={`quota-fill ${pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'good'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="hit-count-wrap">
                            <span className="hit-count">
                              <strong>{used}</strong> / {isUnlimited ? '∞' : limit} active
                            </span>
                            <small className="lifetime-count">{totalLifetime} lifetime records</small>
                            {user.pending_queue > 0 && <span className="pending-pill">{user.pending_queue} queued</span>}
                          </div>
                        </td>
                        <td>
                          <span className={`status-badge ${user.is_active ? 'active' : 'disabled'}`}>
                            <span className="dot-led" />
                            {user.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <span className="last-login-text">
                            {user.last_login ? new Date(user.last_login).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Never'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="user-actions">
                            <button
                              className="btn-edit-user"
                              onClick={() => openEditModal(user)}
                              title="Edit User & Quota Limit"
                            >
                              ✏️ Edit
                            </button>
                            <button
                              className="btn-reset-user-quota"
                              onClick={() => handleResetUserQuota(user)}
                              title="Reset active usage count to 0"
                            >
                              ↻ Reset
                            </button>
                            {user.id !== currentUser?.id && (
                              <button
                                className="btn-delete-user"
                                onClick={() => handleDeleteUser(user)}
                                title="Delete User Permanently"
                              >
                                🗑️
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-ACCOUNT GMAIL OTP POOL */}
      {activeTab === 'otp' && (
        <div className="admin-tab-content">
          <div className="tab-header">
            <div>
              <h2>Multi-Account Gmail OTP Pool &amp; Zero-Delay Rotation</h2>
              <p>
                Add multiple Gmail accounts with Google App Passwords. If IP India triggers a 90s rate limit on account A, the scraper instantly swaps to account B with <b>0-second delay</b>.
              </p>
            </div>
            <button className="btn-refresh-pool" onClick={loadAllAdminData} title="Sync Pool Status">
              ↻ Sync Pool
            </button>
          </div>

          {/* Realtime Failover Banner */}
          <div className="failover-explainer-banner">
            <div className="explainer-icon-wrap">
              <span className="explainer-icon">⚡</span>
            </div>
            <div className="explainer-content">
              <h4>Zero-Cooldown Multi-Account Rotation Engine Active</h4>
              <p>
                IP India blocks an email for 90 seconds if a previous session terminated abruptly. With <b>2 or more accounts in this pool</b>, the background scraper automatically rotates to the next active Gmail inbox in seconds, achieving continuous 24/7 scraping without pausing.
              </p>
            </div>
            <div className="pool-badge-summary">
              <span className="pool-health-badge">🟢 {readyPoolCount} Active Inboxes Ready</span>
            </div>
          </div>

          <div className="otp-config-layout">
            {/* Left Box: Active Pool Accounts Table */}
            <div className="otp-pool-table-box">
              <div className="pool-box-header">
                <div className="pool-title-group">
                  <h3>Configured Gmail Inboxes</h3>
                  <span className="pool-count-tag">{authConfigs.length} Accounts in Pool</span>
                </div>
              </div>

              {authConfigs.length === 0 ? (
                <div className="empty-pool-state">
                  <span className="empty-icon">📭</span>
                  <p>No Gmail accounts configured yet. Add your first Gmail account using the form on the right.</p>
                </div>
              ) : (
                <div className="pool-table-wrap">
                  <table className="pool-table">
                    <thead>
                      <tr>
                        <th>Gmail Account</th>
                        <th>App Password</th>
                        <th>Live Status / Cooldown</th>
                        <th>Last Used</th>
                        <th>Active</th>
                        <th style={{ textAlign: 'center' }}>Test &amp; Manage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {authConfigs.map((cfg, idx) => {
                        const isCooling = cfg.is_active && cfg.cooldown_remaining_sec > 0
                        const testStatus = accountTestResults[cfg.id]

                        return (
                          <tr key={cfg.id || idx} className={!cfg.is_active ? 'row-disabled' : isCooling ? 'row-cooling' : 'row-ready'}>
                            <td>
                              <div className="account-email-cell">
                                <span className="account-avatar">
                                  {(cfg.email[0] || 'G').toUpperCase()}
                                </span>
                                <div>
                                  <b className="account-email-text">{cfg.email}</b>
                                  {cfg.mobile && <small className="account-mobile-text">📱 {cfg.mobile}</small>}
                                  {cfg.updated_by === 'env' && <span className="badge-env">.env source</span>}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="masked-pass-text">{cfg.app_password_masked || '••••••••••••'}</span>
                            </td>
                            <td>
                              {!cfg.is_active ? (
                                <span className="pool-status-badge disabled">⚪ Disabled</span>
                              ) : isCooling ? (
                                <span className="pool-status-badge cooldown pulse">
                                  ⏳ Cooldown ({cfg.cooldown_remaining_sec}s)
                                </span>
                              ) : (
                                <span className="pool-status-badge ready">
                                  🟢 Ready (0s)
                                </span>
                              )}
                            </td>
                            <td>
                              <span className="last-used-time">
                                {cfg.last_used ? new Date(cfg.last_used).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                              </span>
                            </td>
                            <td>
                              <label className="pool-switch">
                                <input
                                  type="checkbox"
                                  checked={cfg.is_active}
                                  onChange={() => handleToggleAccount(cfg)}
                                />
                                <span className="switch-slider" />
                              </label>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div className="pool-action-btns">
                                <button
                                  className="btn-pool-test"
                                  onClick={() => handleTestAccount(cfg)}
                                  disabled={testingAccountId === cfg.id}
                                  title="Test IMAP inbox connectivity"
                                >
                                  {testingAccountId === cfg.id ? 'Testing...' : '🔌 Test IMAP'}
                                </button>
                                {cfg.id > 0 && (
                                  <button
                                    className="btn-pool-delete"
                                    onClick={() => handleDeleteAccount(cfg)}
                                    title="Remove Account from Pool"
                                  >
                                    🗑️
                                  </button>
                                )}
                              </div>
                              {testStatus && (
                                <div className={`mini-test-msg ${testStatus.success ? 'success' : 'error'}`}>
                                  {testStatus.success ? '✓ Verified' : '✕ Failed'}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Right Box: Add New Account to Pool Form */}
            <form className="otp-form-box" onSubmit={handleAddAccountToPool}>
              <div className="form-box-title">
                <span className="form-box-icon">➕</span>
                <div>
                  <h3>Add Gmail to Pool</h3>
                  <small>Expands rotation pool for instant failover</small>
                </div>
              </div>

              <div className="form-group">
                <label>Gmail Address: *</label>
                <input
                  type="email"
                  placeholder="e.g. secondary_email@gmail.com"
                  value={newOtpEmail}
                  onChange={(e) => setNewOtpEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>16-Character App Password: *</label>
                <input
                  type="password"
                  placeholder="e.g. abcd efgh ijkl mnop"
                  value={newOtpPassword}
                  onChange={(e) => setNewOtpPassword(e.target.value)}
                  required
                />
                <small>Generated in: Google Account &gt; Security &gt; 2-Step Verification &gt; App Passwords</small>
              </div>

              <div className="form-group">
                <label>Optional Mobile Fallback (10 digits):</label>
                <input
                  type="text"
                  placeholder="e.g. 9876543210"
                  value={newOtpMobile}
                  onChange={(e) => setNewOtpMobile(e.target.value)}
                />
              </div>

              {newTestResult && (
                <div className={`test-result-box ${newTestResult.success ? 'success' : 'error'}`}>
                  {newTestResult.success ? '✓' : '⚠️'} {newTestResult.message}
                </div>
              )}

              <div className="otp-form-actions">
                <button
                  type="button"
                  className="btn-test-imap"
                  onClick={handleTestNewAccount}
                  disabled={testingNewOtp}
                >
                  {testingNewOtp ? 'Testing...' : '🔌 Test Connection First'}
                </button>
                <button
                  type="submit"
                  className="btn-save-otp"
                  disabled={addingOtp}
                >
                  {addingOtp ? 'Adding...' : '➕ Add to Pool'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: ANALYTICS & REQUEST HITS */}
      {activeTab === 'analytics' && (
        <div className="admin-tab-content">
          <div className="tab-header">
            <div>
              <h2>Scraping Hits &amp; User Activity Analytics</h2>
              <p>Realtime quota consumption, requests processed, and queue loads per user account.</p>
            </div>
          </div>

          <div className="analytics-grid">
            {users.map((u) => {
              const used = u.used_quota !== undefined ? u.used_quota : (u.total_scraped || 0)
              const totalLifetime = u.total_scraped || 0
              const limit = u.scrape_limit || 0
              const isUnl = u.is_admin || limit === 0
              const pct = isUnl ? 0 : Math.min(100, Math.round((used / limit) * 100))

              return (
                <div key={u.id} className="user-stat-box">
                  <div className="user-stat-header">
                    <div className={`user-avatar-mid avatar-color-${(u.username.charCodeAt(0) % 5) + 1}`}>
                      {(u.full_name || u.username)[0].toUpperCase()}
                    </div>
                    <div className="user-stat-titles">
                      <h3>{u.full_name || u.username}</h3>
                      <span>@{u.username} • {u.is_admin ? '👑 Admin' : '👤 User'}</span>
                    </div>
                    <span className={`status-pill ${u.is_active ? 'active' : 'disabled'}`}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="user-stat-metrics">
                    <div className="stat-metric-item">
                      <span>Active Quota Used</span>
                      <b>{used} / {isUnl ? '∞' : limit}</b>
                    </div>
                    <div className="stat-metric-item">
                      <span>Lifetime Records</span>
                      <b>{totalLifetime}</b>
                    </div>
                    <div className="stat-metric-item">
                      <span>Queue In Flight</span>
                      <b style={{ color: u.pending_queue > 0 ? '#fbbf24' : '#94a3b8' }}>{u.pending_queue || 0}</b>
                    </div>
                  </div>

                  {!isUnl && (
                    <div className="stat-progress-bar">
                      <div className="stat-progress-labels">
                        <span>Quota Utilization</span>
                        <b>{pct}% ({used}/{limit})</b>
                      </div>
                      <div className="stat-track">
                        <div
                          className={`stat-fill ${pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'good'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* CREATE USER MODAL */}
      {showAddUser && (
        <div className="modal-backdrop" onClick={() => setShowAddUser(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <span className="modal-icon">👤</span>
                <h2>Create User Account</h2>
              </div>
              <button className="close-btn" onClick={() => setShowAddUser(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label>Username (Login ID): *</label>
                <input
                  type="text"
                  placeholder="e.g. rahul_tm"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Password: *</label>
                <input
                  type="password"
                  placeholder="Enter password (min 4 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Full Name:</label>
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Scraping Quota Limit (Records):</label>
                <input
                  type="number"
                  min="0"
                  placeholder="100 (Enter 0 for Unlimited)"
                  value={newQuota}
                  onChange={(e) => setNewQuota(e.target.value)}
                />
                <small>Set to 0 for unlimited scraping capacity.</small>
              </div>

              <div className="form-group-checkbox custom-chk">
                <label>
                  <input
                    type="checkbox"
                    checked={newIsAdmin}
                    onChange={(e) => setNewIsAdmin(e.target.checked)}
                  />
                  <span>Grant Administrator Privileges</span>
                </label>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setShowAddUser(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-submit">
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editUser && (
        <div className="modal-backdrop" onClick={() => setEditUser(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <span className="modal-icon">✏️</span>
                <h2>Edit User: @{editUser.username}</h2>
              </div>
              <button className="close-btn" onClick={() => setEditUser(null)}>✕</button>
            </div>

            <form onSubmit={handleUpdateUser}>
              <div className="form-group">
                <label>Full Name:</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Scraping Quota Limit (Records):</label>
                <input
                  type="number"
                  min="0"
                  value={editQuota}
                  onChange={(e) => setEditQuota(e.target.value)}
                />
                <small>Set to 0 for unlimited scraping capacity.</small>
              </div>

              <div className="form-group-checkbox highlight-box">
                <label>
                  <input
                    type="checkbox"
                    checked={editResetUsage}
                    onChange={(e) => setEditResetUsage(e.target.checked)}
                  />
                  <span><strong>↻ Reset active usage to 0</strong> (gives fresh quota of {editQuota} records)</span>
                </label>
              </div>

              <div className="form-group">
                <label>Reset Password (Leave blank to keep unchanged):</label>
                <input
                  type="password"
                  placeholder="Enter new password if changing"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                />
              </div>

              <div className="form-group-checkbox">
                <label>
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                  />
                  <span>Account Active (Allow Login &amp; Scraping)</span>
                </label>
              </div>

              <div className="form-group-checkbox">
                <label>
                  <input
                    type="checkbox"
                    checked={editIsAdmin}
                    onChange={(e) => setEditIsAdmin(e.target.checked)}
                  />
                  <span>Administrator Account</span>
                </label>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setEditUser(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-submit">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
