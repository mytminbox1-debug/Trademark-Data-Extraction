import React from 'react'
import {
  AnalyticsIcon,
  TrademarksIcon,
  OfficeIcon,
  CheckIcon,
  ChevronRightIcon,
} from '../components/Icons'

const JURISDICTION_OFFICES = ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Ahmedabad']

export default function AnalyticsPage({ results = [], onNavigate }) {
  const total = results.length

  // Aggregations
  const classMap = {}
  const officeMap = {}
  const statusMap = {}
  const applicantMap = {}

  results.forEach((r) => {
    // Class
    const cls = r['Class'] || r['class_number'] || 'Unknown'
    classMap[cls] = (classMap[cls] || 0) + 1

    // Office
    const off = r['State/Jurisdiction'] || r['Jurisdiction'] || r['office_location'] || 'Mumbai'
    const matchedOffice = JURISDICTION_OFFICES.find((o) => off.toLowerCase().includes(o.toLowerCase())) || 'Other'
    officeMap[matchedOffice] = (officeMap[matchedOffice] || 0) + 1

    // Status
    const st = r['Status'] || r['status'] || 'Unknown'
    statusMap[st] = (statusMap[st] || 0) + 1

    // Applicant
    const app = r['Proprietor Name'] || r['Applicant Name'] || r['applicant_name'] || 'Unknown'
    if (app && app !== 'Unknown') {
      applicantMap[app] = (applicantMap[app] || 0) + 1
    }
  })

  // Top classes
  const sortedClasses = Object.entries(classMap)
    .filter(([k]) => k !== 'Unknown')
    .sort((a, b) => b[1] - a[1])

  const topClass = sortedClasses[0] ? `Class ${sortedClasses[0][0]}` : 'N/A'
  const maxClassCount = Math.max(...sortedClasses.map(([, v]) => v), 1)

  // Dominant Office
  const sortedOffices = Object.entries(officeMap).sort((a, b) => b[1] - a[1])
  const topOffice = sortedOffices[0] ? sortedOffices[0][0] : 'N/A'

  // Top Applicants
  const topApplicants = Object.entries(applicantMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  // Statuses
  const statusEntries = Object.entries(statusMap).sort((a, b) => b[1] - a[1])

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
            Visual insights into NICE classifications, regional registry distribution, and top applicants.
          </p>
        </div>
      </div>

      {/* ================= TOP METRIC CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Total Applications</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{total.toLocaleString()}</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Top Trademark Class</span>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">{topClass}</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Dominant Jurisdiction</span>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{topOffice} Office</p>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Unique Applicants</span>
          <p className="text-2xl font-extrabold text-violet-600 mt-1">
            {Object.keys(applicantMap).length.toLocaleString()}
          </p>
        </div>
      </div>

      {/* ================= CHARTS SECTION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Class Distribution Chart */}
        <div className="card space-y-4">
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
                const widthPercent = Math.max(5, Math.round((count / maxClassCount) * 100))

                return (
                  <div
                    key={cls}
                    onClick={() => onNavigate('trademarks', { class_number: cls })}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span className="group-hover:text-indigo-600 flex items-center space-x-1.5">
                        <span className="badge badge-info text-[11px] font-bold">Class {cls}</span>
                        <span className="text-slate-500">({count} filings)</span>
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

        {/* Regional Office Jurisdictions */}
        <div className="card space-y-4">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Regional Registry Jurisdiction</h3>
              <p className="card-desc text-xs">Applications filing volume across Indian registry branches</p>
            </div>
          </div>

          <div className="space-y-3">
            {JURISDICTION_OFFICES.map((office) => {
              const count = officeMap[office] || 0
              const percent = total > 0 ? Math.round((count / total) * 100) : 0

              return (
                <div
                  key={office}
                  onClick={() => onNavigate('trademarks', { office_location: office })}
                  className="jurisdiction-item group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="jurisdiction-tag group-hover:bg-indigo-600 group-hover:text-white">
                      {office.substring(0, 3).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 group-hover:text-indigo-600">
                        {office} Registry
                      </h4>
                      <p className="text-[11px] text-slate-400">{count.toLocaleString()} filings</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="badge badge-warning text-xs font-bold">{percent}%</span>
                    <ChevronRightIcon className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ================= STATUS & TOP APPLICANTS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Breakdown */}
        <div className="card space-y-4">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Registration Status Breakdown</h3>
              <p className="card-desc text-xs">Current legal status of scraped trademark filings</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {statusEntries.map(([st, count]) => {
              const percent = total > 0 ? Math.round((count / total) * 100) : 0
              const isReg = st.toLowerCase().includes('reg')
              const isOpp = st.toLowerCase().includes('opp') || st.toLowerCase().includes('obj')

              return (
                <div
                  key={st}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                >
                  <div className="flex items-center space-x-2">
                    <span
                      className={`badge ${
                        isReg ? 'badge-success' : isOpp ? 'badge-error' : 'badge-info'
                      } font-bold`}
                    >
                      {st}
                    </span>
                    <span className="text-slate-500">({count} filings)</span>
                  </div>
                  <span className="font-bold text-slate-700">{percent}%</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Top Applicants */}
        <div className="card space-y-4">
          <div className="card-header pb-3 border-b border-slate-100">
            <div>
              <h3 className="card-title text-base">Top Trademark Applicants</h3>
              <p className="card-desc text-xs">Proprietors with highest filing volume in database</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {topApplicants.length > 0 ? (
              topApplicants.map(([applicant, count], idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs hover:border-indigo-300 transition-colors"
                >
                  <div className="flex items-center space-x-2.5 overflow-hidden">
                    <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-slate-800 truncate" title={applicant}>
                      {applicant}
                    </span>
                  </div>
                  <span className="badge badge-info text-xs font-bold shrink-0 ml-2">
                    {count} {count === 1 ? 'mark' : 'marks'}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No applicant data available yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
