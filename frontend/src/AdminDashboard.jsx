import React, { useState, useEffect } from 'react'

export default function AdminDashboard({ currentUser, onBack }) {
  const [activeTab, setActiveTab] = useState('users') // 'users' | 'otp' | 'analytics'
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [authConfig, setAuthConfig] = useState(null)
  const [loading, setLoading] = useState(true)
  const [actionMsg, setActionMsg] = useState({ text: '', type: '' })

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

  // OTP Config Form State
  const [otpEmail, setOtpEmail] = useState('')
  const [otpPassword, setOtpPassword] = useState('')
  const [otpMobile, setOtpMobile] = useState('')
  const [testingOtp, setTestingOtp] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [savingOtp, setSavingOtp] = useState(false)

  useEffect(() => {
    loadAllAdminData()
  }, [])

  function showBanner(text, type = 'success') {
    setActionMsg({ text, type })
    setTimeout(() => setActionMsg({ text: '', type: '' }), 5000)
  }

  async function loadAllAdminData() {
    setLoading(true)
    try {
      const [resStats, resUsers, resAuth] = await Promise.all([
        fetch('/api/admin/stats').then((r) => r.json()),
        fetch('/api/admin/users').then((r) => r.json()),
        fetch('/api/admin/auth-config').then((r) => r.json())
      ])

      if (resStats.success) setStats(resStats.stats)
      if (resUsers.success) setUsers(resUsers.users)
      if (resAuth.success) {
        setAuthConfig(resAuth.config)
        setOtpEmail(resAuth.config.email || '')
        setOtpMobile(resAuth.config.mobile || '')
      }
    } catch (err) {
      console.error('Error loading admin data:', err)
      showBanner('Failed to load admin data.', 'error')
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
    if (!window.confirm(`Are you sure you want to permanently delete user '${user.username}' and all their scraped records?`)) {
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

  async function handleTestOtpConnection() {
    if (!otpEmail.trim()) {
      return showBanner('Please enter a Gmail address.', 'error')
    }
    setTestingOtp(true)
    setTestResult(null)

    try {
      const res = await fetch('/api/admin/auth-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: otpEmail.trim(),
          app_password: otpPassword.trim()
        })
      })
      const data = await res.json()
      setTestResult({
        success: data.success,
        message: data.message || (data.success ? 'Connection verified!' : 'Connection failed.')
      })
    } catch (err) {
      setTestResult({ success: false, message: `Test error: ${err.message}` })
    } finally {
      setTestingOtp(false)
    }
  }

  async function handleSaveOtpConfig(e) {
    e.preventDefault()
    if (!otpEmail.trim() || !otpPassword.trim()) {
      return showBanner('Gmail address and App Password are both required.', 'error')
    }
    setSavingOtp(true)

    try {
      const res = await fetch('/api/admin/auth-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: otpEmail.trim(),
          app_password: otpPassword.trim(),
          mobile: otpMobile.trim()
        })
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to save OTP configuration.', 'error')
      }

      showBanner(data.message || 'Gmail OTP configuration saved and activated!', 'success')
      setOtpPassword('')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    } finally {
      setSavingOtp(false)
    }
  }

  return (
    <div className="admin-portal">
      <header className="admin-topbar">
        <div className="admin-brand">
          <span className="admin-shield-icon">🛡️</span>
          <div>
            <h1>Admin Control Panel</h1>
            <p>User Quotas, Request Analytics &amp; Gmail OTP Dynamic Authentication</p>
          </div>
        </div>

        <div className="admin-top-actions">
          <button className="admin-btn-refresh" onClick={loadAllAdminData} title="Refresh Admin Data">
            ↻ Refresh
          </button>
          <button className="admin-btn-back" onClick={onBack}>
            ← Back to Scraper Dashboard
          </button>
        </div>
      </header>

      {actionMsg.text && (
        <div className={`admin-alert ${actionMsg.type === 'error' ? 'error' : 'success'}`}>
          {actionMsg.type === 'error' ? '⚠️' : '✓'} {actionMsg.text}
        </div>
      )}

      {/* Admin KPI Overview Cards */}
      <section className="admin-stats-grid">
        <div className="admin-stat-card card-blue">
          <div className="stat-icon">👥</div>
          <div className="stat-content">
            <span>Registered Users</span>
            <strong>{stats?.total_users ?? users.length}</strong>
            <small>{stats?.active_users ?? users.filter((u) => u.is_active).length} active accounts</small>
          </div>
        </div>

        <div className="admin-stat-card card-green">
          <div className="stat-icon">📈</div>
          <div className="stat-content">
            <span>Total Requests Hit</span>
            <strong>{stats?.total_scraped ?? 0}</strong>
            <small>Trademark records extracted</small>
          </div>
        </div>

        <div className="admin-stat-card card-amber">
          <div className="stat-icon">⏳</div>
          <div className="stat-content">
            <span>Queued Applications</span>
            <strong>{stats?.total_queued ?? 0}</strong>
            <small>Pending across all users</small>
          </div>
        </div>

        <div className="admin-stat-card card-purple">
          <div className="stat-icon">✉️</div>
          <div className="stat-content">
            <span>Active OTP Mailbox</span>
            <strong className="stat-email" title={authConfig?.email || 'Not configured'}>
              {authConfig?.email ? authConfig.email.split('@')[0] + '@...' : 'None'}
            </strong>
            <small className="source-tag">{authConfig?.is_custom ? '✓ Database Active' : '⚙ .env Default'}</small>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <div className="admin-tabs">
        <button
          className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          👥 User Management &amp; Quotas ({users.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'otp' ? 'active' : ''}`}
          onClick={() => setActiveTab('otp')}
        >
          🔐 Gmail OTP Authentication Settings
        </button>
        <button
          className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          📊 Request Hit &amp; Usage Analytics
        </button>
      </div>

      {/* TAB 1: USER MANAGEMENT & LIMITS */}
      {activeTab === 'users' && (
        <div className="admin-tab-content">
          <div className="tab-header">
            <div>
              <h2>User Accounts &amp; Scraping Quota Limits</h2>
              <p>Configure how much data each user can scrape. Set limit to 0 for unlimited access.</p>
            </div>
            <button className="btn-add-user" onClick={() => setShowAddUser(true)}>
              + Add New User
            </button>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Scraping Quota Limit</th>
                  <th>Usage (Hits)</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isUnlimited = user.is_admin || user.scrape_limit === 0
                  const used = user.used_quota !== undefined ? user.used_quota : (user.total_scraped || 0)
                  const totalLifetime = user.total_scraped || 0
                  const limit = user.scrape_limit || 0
                  const pct = isUnlimited ? 0 : Math.min(100, Math.round((used / limit) * 100))

                  return (
                    <tr key={user.id} className={!user.is_active ? 'user-disabled' : ''}>
                      <td>
                        <div className="user-cell">
                          <span className="user-avatar-small">{(user.full_name || user.username)[0].toUpperCase()}</span>
                          <div>
                            <strong>{user.full_name}</strong>
                            <small>@{user.username}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`role-badge ${user.is_admin ? 'admin' : 'user'}`}>
                          {user.is_admin ? '👑 Admin' : '👤 User'}
                        </span>
                      </td>
                      <td>
                        {isUnlimited ? (
                          <span className="quota-unlimited">♾️ Unlimited</span>
                        ) : (
                          <div className="quota-bar-wrap">
                            <div className="quota-text">
                              <b>{used}</b> / {limit} records
                            </div>
                            <div className="quota-track">
                              <div
                                className={`quota-fill ${pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : ''}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="hit-count-wrap">
                          <span className="hit-count"><strong>{used}</strong> / {isUnlimited ? '∞' : limit} active</span>
                          <small className="lifetime-count">({totalLifetime} lifetime records)</small>
                          {user.pending_queue > 0 && <small className="pending-hint">({user.pending_queue} queued)</small>}
                        </div>
                      </td>
                      <td>
                        <span className={`status-badge ${user.is_active ? 'active' : 'disabled'}`}>
                          {user.is_active ? '● Active' : '○ Disabled'}
                        </span>
                      </td>
                      <td>
                        <span className="last-login-text">
                          {user.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="user-actions">
                          <button
                            className="btn-edit-user"
                            onClick={() => openEditModal(user)}
                            title="Edit User & Quota"
                          >
                            ✏️ Edit Limit
                          </button>
                          <button
                            className="btn-reset-user-quota"
                            onClick={() => handleResetUserQuota(user)}
                            title="Reset active usage count to 0"
                          >
                            ↻ Reset Usage
                          </button>
                          {user.id !== currentUser?.id && (
                            <button
                              className="btn-delete-user"
                              onClick={() => handleDeleteUser(user)}
                              title="Delete User"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: GMAIL OTP CONFIGURATION */}
      {activeTab === 'otp' && (
        <div className="admin-tab-content">
          <div className="tab-header">
            <div>
              <h2>Gmail OTP Auto-Authentication Settings</h2>
              <p>
                Configure the Gmail account and App Password used by the background scraper to automatically fetch IP India login OTPs.
              </p>
            </div>
          </div>

          <div className="otp-config-layout">
            {/* Active Config Card */}
            <div className="active-otp-box">
              <h3>Current Active Authentication Profile</h3>
              <div className="profile-row">
                <b>Active Email:</b>
                <span className="profile-val email">{authConfig?.email || 'None configured'}</span>
              </div>
              <div className="profile-row">
                <b>App Password:</b>
                <span className="profile-val pass">{authConfig?.app_password_masked || '••••••••••••'}</span>
              </div>
              {authConfig?.mobile && (
                <div className="profile-row">
                  <b>Fallback Mobile:</b>
                  <span className="profile-val">{authConfig.mobile}</span>
                </div>
              )}
              <div className="profile-row">
                <b>Config Source:</b>
                <span className="profile-badge">{authConfig?.is_custom ? '✓ Database Override' : '⚙ Environment (.env)'}</span>
              </div>
              {authConfig?.updated_at && (
                <div className="profile-row">
                  <b>Last Updated:</b>
                  <span>{new Date(authConfig.updated_at).toLocaleString()} by {authConfig.updated_by || 'Admin'}</span>
                </div>
              )}

              <div className="active-status-banner">
                <span className="status-dot pulse" />
                <span>Auto-OTP background listener ready on this account</span>
              </div>
            </div>

            {/* Edit / Switch Form */}
            <form className="otp-form-box" onSubmit={handleSaveOtpConfig}>
              <h3>Switch / Enter New Gmail Credentials</h3>
              <p className="form-hint">
                Enter your Gmail address and 16-character <strong>Google App Password</strong> (from your Google Account Security settings).
              </p>

              <div className="form-group">
                <label>Gmail Address for IP India OTP:</label>
                <input
                  type="email"
                  placeholder="e.g. yourname@gmail.com"
                  value={otpEmail}
                  onChange={(e) => setOtpEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Gmail 16-Character App Password:</label>
                <input
                  type="password"
                  placeholder="Enter 16-character App Password (e.g. abcd efgh ijkl mnop)"
                  value={otpPassword}
                  onChange={(e) => setOtpPassword(e.target.value)}
                  required
                />
                <small>Generated from: Google Account &gt; Security &gt; 2-Step Verification &gt; App Passwords</small>
              </div>

              <div className="form-group">
                <label>Optional Mobile Fallback (10-digits):</label>
                <input
                  type="text"
                  placeholder="e.g. 9876543210"
                  value={otpMobile}
                  onChange={(e) => setOtpMobile(e.target.value)}
                />
              </div>

              {testResult && (
                <div className={`test-result-box ${testResult.success ? 'success' : 'error'}`}>
                  {testResult.success ? '✓' : '⚠️'} {testResult.message}
                </div>
              )}

              <div className="otp-form-actions">
                <button
                  type="button"
                  className="btn-test-imap"
                  onClick={handleTestOtpConnection}
                  disabled={testingOtp}
                >
                  {testingOtp ? 'Testing Connection...' : '🔌 Test IMAP Connection'}
                </button>
                <button
                  type="submit"
                  className="btn-save-otp"
                  disabled={savingOtp}
                >
                  {savingOtp ? 'Saving...' : '💾 Save & Activate Profile'}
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
              <p>Detailed breakdown of request hits, applications processed, and quota utilization per user.</p>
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
                    <div className="user-avatar-mid">{(u.full_name || u.username)[0].toUpperCase()}</div>
                    <div>
                      <h3>{u.full_name}</h3>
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
                      <span>Lifetime Extracted</span>
                      <b>{totalLifetime}</b>
                    </div>
                    <div className="stat-metric-item">
                      <span>Queue In Flight</span>
                      <b>{u.pending_queue || 0}</b>
                    </div>
                  </div>

                  {!isUnl && (
                    <div className="stat-progress-bar">
                      <div className="stat-progress-labels">
                        <span>Active Quota Utilization</span>
                        <b>{pct}% ({used}/{limit})</b>
                      </div>
                      <div className="stat-track">
                        <div
                          className={`stat-fill ${pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : ''}`}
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

      {/* ADD USER MODAL */}
      {showAddUser && (
        <div className="modal-backdrop" onClick={() => setShowAddUser(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>+ Create New User Account</h2>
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
                  placeholder="Enter secure password (min 4 chars)"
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
                <small>Set to 0 for unlimited scraping access.</small>
              </div>

              <div className="form-group-checkbox">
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
                  Create User Account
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
              <h2>Edit User: @{editUser.username}</h2>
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

              <div className="form-group-checkbox" style={{ backgroundColor: 'rgba(99, 102, 241, 0.08)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                <label>
                  <input
                    type="checkbox"
                    checked={editResetUsage}
                    onChange={(e) => setEditResetUsage(e.target.checked)}
                  />
                  <span><strong>↻ Reset active usage count to 0</strong> (gives fresh quota of {editQuota} records)</span>
                </label>
              </div>

              <div className="form-group">
                <label>Reset Password (Leave blank to keep unchanged):</label>
                <input
                  type="password"
                  placeholder="Enter new password if resetting"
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
