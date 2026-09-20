import React, { useState, useEffect } from 'react'
import {
  AdminIcon,
  UserIcon,
  ShieldCheckIcon,
  RefreshIcon,
  SearchIcon,
  CheckIcon,
  CloseIcon,
  TrashIcon,
} from './components/Icons'

export default function AdminDashboard({ currentUser, onBack }) {
  const [activeTab, setActiveTab] = useState('users') // 'users' | 'otp'
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [authConfigs, setAuthConfigs] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionMsg, setActionMsg] = useState({ text: '', type: '' })
  const [userSearchQuery, setUserSearchQuery] = useState('')

  // Modals
  const [showAddUser, setShowAddUser] = useState(false)
  const [editUser, setEditUser] = useState(null)

  // Add User Form
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newFullName, setNewFullName] = useState('')
  const [newQuota, setNewQuota] = useState(100)
  const [newIsAdmin, setNewIsAdmin] = useState(false)

  // Edit User Form
  const [editFullName, setEditFullName] = useState('')
  const [editQuota, setEditQuota] = useState(100)
  const [editResetUsage, setEditResetUsage] = useState(false)
  const [editIsActive, setEditIsActive] = useState(true)
  const [editIsAdmin, setEditIsAdmin] = useState(false)
  const [editPassword, setEditPassword] = useState('')

  // OTP Pool Form
  const [newOtpEmail, setNewOtpEmail] = useState('')
  const [newOtpPassword, setNewOtpPassword] = useState('')
  const [newOtpMobile, setNewOtpMobile] = useState('')
  const [testingNewOtp, setTestingNewOtp] = useState(false)
  const [newTestResult, setNewTestResult] = useState(null)
  const [addingOtp, setAddingOtp] = useState(false)
  const [testingAccountId, setTestingAccountId] = useState(null)

  useEffect(() => {
    loadAllAdminData()
  }, [])

  // Cooldown timer tick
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
    setTimeout(() => setActionMsg({ text: '', type: '' }), 4000)
  }

  async function loadAllAdminData() {
    setLoading(true)
    try {
      const [resStats, resUsers, resAuthList] = await Promise.all([
        fetch('/api/admin/stats').then((r) => r.json()).catch(() => ({})),
        fetch('/api/admin/users').then((r) => r.json()).catch(() => ({})),
        fetch('/api/admin/auth-configs').then((r) => r.json()).catch(() => ({}))
      ])

      if (resStats.success) setStats(resStats.stats)
      if (resUsers.success) setUsers(resUsers.users || [])
      if (resAuthList.success) setAuthConfigs(resAuthList.configs || [])
    } catch (err) {
      showBanner('Failed to load admin data.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Create User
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

  // Open Edit User
  function openEditModal(user) {
    setEditUser(user)
    setEditFullName(user.full_name || '')
    setEditQuota(user.scrape_limit ?? 100)
    setEditResetUsage(false)
    setEditIsActive(user.is_active ?? true)
    setEditIsAdmin(user.is_admin ?? false)
    setEditPassword('')
  }

  // Update User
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

      showBanner(`User '${editUser.username}' updated!`, 'success')
      setEditUser(null)
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  // Delete User
  async function handleDeleteUser(user) {
    if (!window.confirm(`Delete user '${user.username}'? All their data will be permanently removed.`)) return

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok || !data.success) {
        return showBanner(data.message || 'Failed to delete user.', 'error')
      }
      showBanner(`User '${user.username}' deleted.`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  // Test New OTP Account
  async function handleTestNewOtp() {
    if (!newOtpEmail.trim() || !newOtpPassword.trim()) {
      return showBanner('Please enter Gmail address and App Password to test.', 'error')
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
        message: data.message || (data.success ? 'IMAP Connection verified!' : 'Connection test failed.')
      })
    } catch (err) {
      setNewTestResult({ success: false, message: `Error: ${err.message}` })
    } finally {
      setTestingNewOtp(false)
    }
  }

  // Add Account to Pool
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
        return showBanner(data.message || 'Failed to add account.', 'error')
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

  // Toggle Account Active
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
      showBanner(`Account '${config.email}' updated.`, 'success')
      loadAllAdminData()
    } catch (err) {
      showBanner(`Error: ${err.message}`, 'error')
    }
  }

  // Delete Account
  async function handleDeleteAccount(config) {
    if (!config.id) return
    if (!window.confirm(`Remove '${config.email}' from OTP pool?`)) return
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

  // Test Account in Pool
  async function handleTestAccount(config) {
    setTestingAccountId(config.id)
    try {
      const res = await fetch('/api/admin/auth-configs/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: config.email })
      })
      const data = await res.json()
      showBanner(data.success ? `IMAP Connection verified for '${config.email}'!` : `Connection failed: ${data.message}`, data.success ? 'success' : 'error')
    } catch (err) {
      showBanner(`Test error: ${err.message}`, 'error')
    } finally {
      setTestingAccountId(null)
    }
  }

  // Filter users by search
  const filteredUsers = users.filter((u) => {
    if (!userSearchQuery) return true
    const q = userSearchQuery.toLowerCase()
    return (
      (u.username || '').toLowerCase().includes(q) ||
      (u.full_name || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="page-container space-y-6">
      {/* Header */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Admin Console</h1>
            <span className="badge badge-warning text-xs font-bold">Admin Privileges</span>
          </div>
          <p className="page-subtitle">
            Manage user accounts, quota allocations, Gmail OTP authentication pool, and system telemetry.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={loadAllAdminData}
            disabled={loading}
            className="btn-secondary text-xs flex items-center space-x-1.5"
            title="Refresh database data"
          >
            <RefreshIcon className={`w-4 h-4 ${loading ? 'spin-anim' : ''}`} />
            <span>Sync Data</span>
          </button>

          <button
            onClick={onBack}
            className="btn-secondary text-xs"
            title="Return to main dashboard"
          >
            ← Exit to Dashboard
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {actionMsg.text && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center space-x-2 animate-slide-down ${
            actionMsg.type === 'error'
              ? 'bg-rose-50 text-rose-700 border border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          }`}
        >
          <span>{actionMsg.type === 'error' ? '⚠️' : '✓'}</span>
          <span>{actionMsg.text}</span>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Users Card */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Registered Users</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <UserIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{stats?.total_users ?? users.length}</p>
          <span className="text-xs font-bold text-emerald-600 mt-1 block">
            ● {stats?.active_users ?? users.filter((u) => u.is_active).length} Active Accounts
          </span>
        </div>

        {/* Total Extractions */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Extractions</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">{stats?.total_scraped ?? 0}</p>
          <span className="text-xs text-slate-500 mt-1 block">Processed records in DB</span>
        </div>

        {/* Queue In-Flight */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Queue In-Flight</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <ShieldCheckIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{stats?.total_queued ?? 0}</p>
          <span className="text-xs text-slate-500 mt-1 block">Pending across all users</span>
        </div>

        {/* Gmail OTP Pool */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Gmail OTP Pool</span>
            <div className="p-2 rounded-xl bg-violet-50 text-violet-600">
              <AdminIcon className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {authConfigs.filter((c) => c.is_active && (c.cooldown_remaining_sec || 0) === 0).length} / {authConfigs.length} Ready
          </p>
          <span className="text-xs text-slate-500 mt-1 block">Auto-rotating accounts</span>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center space-x-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'users'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          User Accounts &amp; Quotas ({users.length})
        </button>

        <button
          onClick={() => setActiveTab('otp')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'otp'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Gmail OTP Pool ({authConfigs.length})
        </button>
      </div>

      {/* ================= TAB 1: USER MANAGEMENT ================= */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <SearchIcon className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder="Search users by name or username..."
                className="input-field !pl-10 w-full text-xs"
              />
            </div>

            <button onClick={() => setShowAddUser(true)} className="btn-primary text-xs flex items-center space-x-1.5">
              <span>+ Create User Account</span>
            </button>
          </div>

          <div className="card !p-0 overflow-hidden border border-slate-200 shadow-xs bg-white rounded-2xl">
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User Profile</th>
                    <th>Role</th>
                    <th>Scrape Quota Limit</th>
                    <th>Current Utilization</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const initials = (u.full_name || u.username || 'U')
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2)

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                        <td>
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                              {initials}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 text-xs">{u.full_name || u.username}</div>
                              <div className="text-[11px] text-slate-400 font-mono">@{u.username}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              u.is_admin
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            } text-[10px] font-bold`}
                          >
                            {u.is_admin ? '👑 Administrator' : '👤 Member'}
                          </span>
                        </td>
                        <td>
                          {u.scrape_limit === 0 ? (
                            <span className="badge badge-success text-[11px] font-bold">
                              ∞ Unlimited
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-700 text-xs">
                              {u.scrape_limit.toLocaleString()} records
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-mono font-bold text-indigo-600 text-xs">
                              {(u.scraped_count || 0).toLocaleString()}
                            </span>
                            <span className="text-slate-400 text-[11px]">scraped</span>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              u.is_active ? 'badge-success' : 'badge-error'
                            } text-[10px] font-bold`}
                          >
                            {u.is_active ? '● Active' : '✕ Disabled'}
                          </span>
                        </td>
                        <td className="text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => openEditModal(u)}
                            className="btn-secondary !text-xs !py-1 !px-2.5 text-indigo-600 font-bold hover:bg-indigo-50"
                          >
                            Edit
                          </button>
                          {u.id !== currentUser?.id && (
                            <button
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors inline-flex items-center"
                              title="Delete user"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-10 text-slate-400 text-xs">
                        No users match your search query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: GMAIL OTP POOL ================= */}
      {activeTab === 'otp' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Add Account Form */}
          <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="card-header pb-3 border-b border-slate-100">
              <h3 className="card-title text-sm">Add Gmail to OTP Pool</h3>
              <p className="card-desc text-[11px]">Enables auto-reading of IP India login OTPs via IMAP</p>
            </div>

            <form onSubmit={handleAddAccountToPool} className="space-y-3.5">
              <div>
                <label className="input-label">Gmail Address</label>
                <input
                  type="email"
                  value={newOtpEmail}
                  onChange={(e) => setNewOtpEmail(e.target.value)}
                  placeholder="e.g. otp.receiver@gmail.com"
                  required
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">Gmail App Password (16-char)</label>
                <input
                  type="password"
                  value={newOtpPassword}
                  onChange={(e) => setNewOtpPassword(e.target.value)}
                  placeholder="abcd efgh ijkl mnop"
                  required
                  className="input-field w-full text-xs font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">Generated in Google Account &gt; Security &gt; 2FA &gt; App Passwords</p>
              </div>

              <div>
                <label className="input-label">Mobile Number (Optional)</label>
                <input
                  type="text"
                  value={newOtpMobile}
                  onChange={(e) => setNewOtpMobile(e.target.value)}
                  placeholder="9876543210"
                  className="input-field w-full text-xs"
                />
              </div>

              {newTestResult && (
                <div
                  className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-center space-x-1.5 ${
                    newTestResult.success
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  <span>{newTestResult.success ? '✓' : '⚠️'}</span>
                  <span>{newTestResult.message}</span>
                </div>
              )}

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={handleTestNewOtp}
                  disabled={testingNewOtp || !newOtpEmail.trim() || !newOtpPassword.trim()}
                  className="btn-secondary text-xs flex-1 text-center"
                >
                  {testingNewOtp ? 'Testing IMAP...' : 'Test Connection'}
                </button>

                <button
                  type="submit"
                  disabled={addingOtp || !newOtpEmail.trim() || !newOtpPassword.trim()}
                  className="btn-primary text-xs flex-1 text-center"
                >
                  {addingOtp ? 'Saving...' : 'Add Account'}
                </button>
              </div>
            </form>
          </div>

          {/* Active Accounts List */}
          <div className="lg:col-span-2 card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="card-header pb-3 border-b border-slate-100">
              <h3 className="card-title text-sm">Active OTP Accounts in Rotation</h3>
              <p className="card-desc text-[11px]">Accounts used to receive IP India login OTPs during scraper execution</p>
            </div>

            <div className="space-y-3">
              {authConfigs.map((cfg) => {
                const isCooling = (cfg.cooldown_remaining_sec || 0) > 0
                return (
                  <div
                    key={cfg.id || cfg.email}
                    className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-900">{cfg.email}</span>
                        <span
                          className={`badge ${
                            !cfg.is_active
                              ? 'badge-error'
                              : isCooling
                              ? 'badge-warning'
                              : 'badge-success'
                          } text-[10px] font-bold`}
                        >
                          {!cfg.is_active ? '✕ Disabled' : isCooling ? `⏳ Cooldown (${cfg.cooldown_remaining_sec}s)` : '● Ready'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">
                        {cfg.mobile ? `Mobile: ${cfg.mobile} • ` : ''}
                        Password: ••••••••
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleTestAccount(cfg)}
                        disabled={testingAccountId === cfg.id}
                        className="btn-secondary !py-1 !px-2.5 text-xs text-indigo-600 font-bold"
                      >
                        {testingAccountId === cfg.id ? 'Testing...' : 'Test IMAP'}
                      </button>

                      <button
                        onClick={() => handleToggleAccount(cfg)}
                        className={`btn-secondary !py-1 !px-2.5 text-xs font-bold ${
                          cfg.is_active ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {cfg.is_active ? 'Disable' : 'Enable'}
                      </button>

                      <button
                        onClick={() => handleDeleteAccount(cfg)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Remove account"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              })}

              {authConfigs.length === 0 && (
                <div className="py-10 text-center text-slate-400 text-xs">
                  No Gmail accounts added. Scraper will fallback to system default credentials.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CREATE USER ================= */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-scale-up">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Create New User Account</h3>
              <button onClick={() => setShowAddUser(false)} className="text-slate-400 hover:text-slate-600">
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="input-label">Username</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. john.doe"
                  required
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">Full Name</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Create secure password"
                  required
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">Scrape Quota Limit (0 = Unlimited)</label>
                <input
                  type="number"
                  value={newQuota}
                  onChange={(e) => setNewQuota(e.target.value)}
                  min="0"
                  className="input-field w-full text-xs"
                />
              </div>

              <label className="flex items-center space-x-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newIsAdmin}
                  onChange={(e) => setNewIsAdmin(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                />
                <span className="font-bold text-slate-700">Grant Administrator Privileges</span>
              </label>

              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="btn-secondary !text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary !text-xs">
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT USER ================= */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-scale-up">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit User Profile</h3>
                <p className="text-xs text-slate-400">@{editUser.username}</p>
              </div>
              <button onClick={() => setEditUser(null)} className="text-slate-400 hover:text-slate-600">
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="input-label">Full Name</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">New Password (Leave blank to keep unchanged)</label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="input-label">Scrape Quota Limit (0 = Unlimited)</label>
                <input
                  type="number"
                  value={editQuota}
                  onChange={(e) => setNewQuota(e.target.value)}
                  min="0"
                  className="input-field w-full text-xs"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editResetUsage}
                    onChange={(e) => setEditResetUsage(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700">Reset Scraped Count to 0</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700">Account Active</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsAdmin}
                    onChange={(e) => setEditIsAdmin(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700">Administrator Role</span>
                </label>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="btn-secondary !text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary !text-xs">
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
