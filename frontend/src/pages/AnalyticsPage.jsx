import React from 'react'
import {
  AnalyticsIcon,
  TrademarksIcon,
  CheckIcon,
  ChevronRightIcon,
  DocumentIcon,
} from '../components/Icons'

export default function AnalyticsPage({ results = [], onNavigate }) {
  const total = results.length

  // Aggregations from real data
  const classMap = {}
  const statusMap = {}
  const applicantMap = {}
  const filingModeMap = {}

  results.forEach((r) => {
    // Class
    const cls = r['Class'] || r['Modal Class'] || r['class_number']
    if (cls && String(cls).trim()) {
      const c = String(cls).trim()
      classMap[c] = (classMap[c] || 0) + 1
    }

    // Status
    const st = r['status'] || r['Status'] || r['Modal Status'] || 'Under Examination'
    statusMap[st] = (statusMap[st] || 0) + 1

    // Applicant
    const app = r['Applicant Name'] || r['Proprietor Name'] || r['Modal Proprietor Name'] || r['applicant_name']
    if (app && app.trim() && app !== 'N/A') {
      applicantMap[app.trim()] = (applicantMap[app.trim()] || 0) + 1
    }

    // Filing Mode
    const mode = r['Filing Mode'] || r['Modal Filing Mode'] || 'e-Filing'
    filingModeMap[mode] = (filingModeMap[mode] || 0) + 1
  })

  // Top classes
  const sortedClasses = Object.entries(classMap)
    .sort((a, b) => b[1] - a[1])

  const topClass = sortedClasses[0] ? `Class ${sortedClasses[0][0]}` : 'N/A'
  const maxClassCount = Math.max(...sortedClasses.map(([, v]) => v), 1)

  // Statuses
  const sortedStatuses = Object.entries(statusMap).sort((a, b) => b[1] - a[1])
  const topStatus = sortedStatuses[0] ? sortedStatuses[0][0] : 'N/A'
  const maxStatusCount = Math.max(...sortedStatuses.map(([, v]) => v), 1)

  // Top Applicants
  const topApplicants = Object.entries(applicantMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  return (
    <div className="page-container space-y-6">
      {/* ================= PAGE HEADER ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Trademark Analytics &amp; Market Intelligence</h1>
            <span className="badge badge-info text-xs font-bold">{total} Total Records</span>
          </div>
          <p className="page-subtitle">
            Real-time analytics across NICE classifications, registration statuses, and applicant volumes.
          </p>
        </div>
      </div>

      {/* ================= TOP METRIC CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Indexed Trademarks</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{total.toLocaleString()}</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Dominant Class</span>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">{topClass}</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Primary Status</span>
          <p className="text-xl font-extrabold text-emerald-600 mt-1 truncate" title={topStatus}>{topStatus}</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Unique Applicants</span>
          <p className="text-2xl font-extrabold text-violet-600 mt-1">
            {Object.keys(applicantMap).length.toLocaleString()}
          </p>
        </div>
      </div>

      {/* ================= CHARTS SECTION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Class Distribution Chart */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Class Breakdown (NICE Classification)</h3>
              <p className="card-desc text-xs">Distribution of trademark goods and services categories</p>
            </div>
          </div>

          {sortedClasses.length > 0 ? (
            <div className="space-y-3">
              {sortedClasses.slice(0, 10).map(([cls, count]) => {
                const percent = Math.round((count / (total || 1)) * 100)
                const widthPercent = Math.max(8, Math.round((count / maxClassCount) * 100))

                return (
                  <div
                    key={cls}
                    onClick={() => onNavigate('trademarks', { class_number: cls })}
                    className="cursor-pointer group p-1.5 rounded-lg hover:bg-indigo-50/50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span className="group-hover:text-indigo-600 flex items-center space-x-1.5">
                        <span className="badge badge-info text-[11px] font-bold">Class {cls}</span>
                        <span className="text-slate-500">({count} record{count > 1 ? 's' : ''})</span>
                      </span>
                      <span className="font-mono text-indigo-600 font-bold">{percent}%</span>
                    </div>
                    <div className="class-bar-track">
                      <div
                        className="class-bar-fill"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              No class distribution records yet.
            </div>
          )}
        </div>

        {/* Application Status Distribution */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Application Status Distribution</h3>
              <p className="card-desc text-xs">Breakdown of legal statuses in IP India registry</p>
            </div>
          </div>

          {sortedStatuses.length > 0 ? (
            <div className="space-y-3">
              {sortedStatuses.map(([status, count]) => {
                const percent = Math.round((count / (total || 1)) * 100)
                const widthPercent = Math.max(8, Math.round((count / maxStatusCount) * 100))

                return (
                  <div
                    key={status}
                    onClick={() => onNavigate('trademarks', { status })}
                    className="cursor-pointer group p-1.5 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span className="group-hover:text-indigo-600 flex items-center space-x-2">
                        <span
                          className={`badge ${
                            status.toLowerCase().includes('reg')
                              ? 'badge-success'
                              : status.toLowerCase().includes('opp') || status.toLowerCase().includes('obj')
                              ? 'badge-error'
                              : 'badge-info'
                          } text-[10px] font-bold`}
                        >
                          {status}
                        </span>
                        <span className="text-slate-500">({count} filings)</span>
                      </span>
                      <span className="font-mono text-slate-700 font-bold">{percent}%</span>
                    </div>
                    <div className="class-bar-track">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              No status records yet.
            </div>
          )}
        </div>
      </div>

      {/* ================= TOP APPLICANTS TABLE ================= */}
      {topApplicants.length > 0 && (
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Top Trademark Applicants &amp; Owners</h3>
              <p className="card-desc text-xs">Proprietors with highest filing volume in current dataset</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {topApplicants.map(([applicant, count], idx) => (
              <div
                key={applicant}
                onClick={() => onNavigate('trademarks')}
                className="p-3 bg-slate-50/70 hover:bg-indigo-50/50 rounded-xl border border-slate-200/80 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-400 font-mono">#{idx + 1}</span>
                  <span className="badge badge-info text-[10px] font-bold">{count} Mark{count > 1 ? 's' : ''}</span>
                </div>
                <h4 className="font-bold text-slate-900 text-xs truncate group-hover:text-indigo-600" title={applicant}>
                  {applicant}
                </h4>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
