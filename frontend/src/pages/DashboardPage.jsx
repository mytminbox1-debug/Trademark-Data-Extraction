import React, { useState } from 'react'
import {
  DashboardIcon,
  TrademarksIcon,
  ScraperIcon,
  DocumentIcon,
  PdfIcon,
  PlayIcon,
  PauseIcon,
  RefreshIcon,
  UploadIcon,
  ChevronRightIcon,
  CheckIcon,
  JournalIcon,
} from '../components/Icons'

export default function DashboardPage({
  results = [],
  scraperStatus = {},
  onNavigate,
  onStartScrape,
  onStopScrape,
  onSingleScrape,
  onFileUpload,
  onRefresh,
  refreshing,
  onSelectTrademark,
  onExportExcel,
  onExportPdfZip,
}) {
  const [quickNumbers, setQuickNumbers] = useState('')
  const [quickSubmitting, setQuickSubmitting] = useState(false)
  const isRunning = scraperStatus?.is_running
  const totalRecords = results.length
  const pdfCount = scraperStatus?.pdf_count || 0
  const pendingCount = scraperStatus?.pending || 0
  const completedCount = scraperStatus?.completed || totalRecords

  // Dynamic calculations from real database records
  const classCounts = {}
  const statusCounts = {}

  results.forEach((r) => {
    // Class
    const cls = r['Class'] || r['Modal Class'] || r['class_number']
    if (cls && String(cls).trim()) {
      const c = String(cls).trim()
      classCounts[c] = (classCounts[c] || 0) + 1
    }

    // Status
    const st = r['status'] || r['Status'] || r['Modal Status'] || 'Under Examination'
    statusCounts[st] = (statusCounts[st] || 0) + 1
  })

  const topClasses = Object.entries(classCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)

  const maxClassCount = Math.max(...topClasses.map(([, v]) => v), 1)

  const topStatuses = Object.entries(statusCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  // Recent 6 trademarks
  const recentRecords = [...results].reverse().slice(0, 6)

  async function handleQuickSubmit(e) {
    e.preventDefault()
    if (!quickNumbers.trim()) return
    setQuickSubmitting(true)
    try {
      await onSingleScrape(quickNumbers.trim())
      setQuickNumbers('')
    } finally {
      setQuickSubmitting(false)
    }
  }

  return (
    <div className="page-container space-y-6">
      {/* ================= HERO CONTROL BANNER ================= */}
      <div className="hero-banner">
        <div className="hero-backdrop-glow" />
        <div className="hero-content">
          <div className="hero-left">
            <div className="hero-badge-row">
              <span className="hero-title">IP India Trademark Intelligence</span>
              <span className="hero-engine-pill">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Scraper Engine Active
              </span>
            </div>
            <p className="hero-subtitle">
              Automated high-speed extraction of official Trade Marks Registry data, legal metadata, goods descriptions, and PDF gazettes.
            </p>
          </div>

          <div className="hero-actions">
            <a
              href="https://trademark-journal-app-production.up.railway.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-hero-secondary !bg-indigo-600/30 hover:!bg-indigo-600/50 !border-indigo-400/40 text-white shadow-lg flex items-center space-x-2"
              title="Open Official Trademark Journal Portal"
            >
              <JournalIcon className="w-4 h-4 text-sky-300" />
              <span>Trademark Journal</span>
              <svg className="w-3.5 h-3.5 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>

            <button
              onClick={() => (isRunning ? onStopScrape() : onStartScrape())}
              className={`btn-hero-primary ${isRunning ? 'btn-pause' : 'btn-play'}`}
            >
              {isRunning ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4" />}
              <span>{isRunning ? 'Pause Scraper' : 'Start Scraper'}</span>
            </button>

            <button
              onClick={() => onNavigate('scraper')}
              className="btn-hero-secondary"
            >
              <ScraperIcon className="w-4 h-4" />
              <span>Queue Center</span>
            </button>

            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="btn-hero-glass"
              title="Refresh Data"
            >
              <RefreshIcon className={`w-4 h-4 ${refreshing ? 'spin-anim' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= METRIC KPI STATS ================= */}
      <div className="stats-grid">
        {/* Total Trademarks */}
        <div className="stat-card stat-card-indigo" onClick={() => onNavigate('trademarks')}>
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">Total Trademarks Indexed</span>
              <h3 className="stat-value">{totalRecords.toLocaleString()}</h3>
              <div className="stat-subtext text-emerald-600">
                <CheckIcon className="w-3.5 h-3.5" />
                <span>Fully Stored in Database</span>
              </div>
            </div>
            <div className="stat-icon-box bg-indigo-50 text-indigo-600">
              <TrademarksIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Browse registry catalog</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Processed Applications */}
        <div className="stat-card stat-card-violet" onClick={() => onNavigate('scraper')}>
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">Completed Scrapes</span>
              <h3 className="stat-value">{completedCount.toLocaleString()}</h3>
              <div className="stat-subtext text-indigo-600">
                <span>Real-time processed</span>
              </div>
            </div>
            <div className="stat-icon-box bg-violet-50 text-violet-600">
              <ScraperIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Inspect worker logs</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* In-Flight Queue */}
        <div className="stat-card stat-card-amber" onClick={() => onNavigate('scraper')}>
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">Queue In-Flight</span>
              <h3 className="stat-value">{pendingCount.toLocaleString()}</h3>
              <div className="stat-subtext text-amber-600">
                <span>Pending applications</span>
              </div>
            </div>
            <div className="stat-icon-box bg-amber-50 text-amber-600">
              <DocumentIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Manage scrape queue</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* PDF Documents Vault */}
        <div className="stat-card stat-card-emerald" onClick={() => onNavigate('vault')}>
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">PDF Documents Vault</span>
              <h3 className="stat-value">{pdfCount.toLocaleString()}</h3>
              <div className="stat-subtext text-emerald-600">
                <span>Official PDF gazettes</span>
              </div>
            </div>
            <div className="stat-icon-box bg-emerald-50 text-emerald-600">
              <PdfIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Download PDF archives</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>

      {/* ================= QUICK QUEUE & INSIGHTS ROW ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Add Scrape Box */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                <ScraperIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="card-title text-sm">Quick Add to Scraper</h3>
                <p className="card-desc text-[11px]">Enqueue application numbers or range</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleQuickSubmit} className="space-y-3">
            <div>
              <label className="input-label">Application Number(s) or Range</label>
              <textarea
                value={quickNumbers}
                onChange={(e) => setQuickNumbers(e.target.value)}
                placeholder="e.g. 7044335, 7044336 or 7044330-7044340"
                rows={3}
                className="input-field w-full text-xs font-mono resize-none"
              />
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="submit"
                disabled={quickSubmitting || !quickNumbers.trim()}
                className="btn-primary text-xs flex-1 text-center"
              >
                {quickSubmitting ? 'Queueing...' : 'Add to Scrape Queue'}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('scraper')}
                className="btn-secondary text-xs"
              >
                Advanced →
              </button>
            </div>
          </form>
        </div>

        {/* Top Trademark Classes */}
        <div className="card space-y-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-violet-50 text-violet-600">
                <TrademarksIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="card-title text-sm">Top NICE Classes</h3>
                <p className="card-desc text-[11px]">Most frequent goods &amp; services categories</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
            >
              All →
            </button>
          </div>

          <div className="space-y-2.5 pt-1">
            {topClasses.length > 0 ? (
              topClasses.map(([cls, count]) => {
                const percent = Math.round((count / (totalRecords || 1)) * 100)
                const widthPercent = Math.max(8, Math.round((count / maxClassCount) * 100))
                return (
                  <div
                    key={cls}
                    onClick={() => onNavigate('trademarks', { class_number: cls })}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span className="group-hover:text-indigo-600">Class {cls}</span>
                      <span className="text-slate-400 font-mono text-[11px]">
                        {count} ({percent}%)
                      </span>
                    </div>
                    <div className="class-bar-track">
                      <div
                        className="class-bar-fill"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="py-8 text-center text-slate-400 text-xs">
                No class distribution data available yet.
              </div>
            )}
          </div>
        </div>

        {/* Status Distribution */}
        <div className="card space-y-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <CheckIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="card-title text-sm">Registry Statuses</h3>
                <p className="card-desc text-[11px]">Live distribution of application statuses</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
            >
              Details →
            </button>
          </div>

          <div className="space-y-2.5 pt-1">
            {topStatuses.length > 0 ? (
              topStatuses.map(([status, count]) => {
                const percent = totalRecords > 0 ? Math.round((count / totalRecords) * 100) : 0
                return (
                  <div
                    key={status}
                    onClick={() => onNavigate('trademarks', { status })}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span className="group-hover:text-indigo-600 flex items-center space-x-1.5">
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
                        <span className="text-slate-400 font-mono text-[11px]">({count})</span>
                      </span>
                      <span className="text-slate-600 font-mono text-[11px] font-bold">
                        {percent}%
                      </span>
                    </div>
                    <div className="class-bar-track">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="py-8 text-center text-slate-400 text-xs">
                No status data available yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= RECENT TRADEMARKS GRID ================= */}
      <div className="card bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <TrademarksIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="card-title text-base">Recently Scraped Trademarks</h3>
              <p className="card-desc text-xs">Latest indexed intellectual property filings</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('trademarks')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center space-x-1"
          >
            <span>Browse All ({totalRecords})</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="card-body mt-4">
          {recentRecords.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentRecords.map((item, idx) => {
                const appNo = String(item['Application Number'] || item['application_number'] || idx + 1)
                const wordMark = item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
                const cls = item['Class'] || item['Modal Class'] || item['class_number']
                const applicant = item['Applicant Name'] || item['Proprietor Name'] || item['Modal Proprietor Name'] || item['applicant_name'] || 'Proprietor'
                const status = item['status'] || item['Status'] || item['Modal Status'] || 'Under Examination'
                const docs = Array.isArray(item['Document Info']) ? item['Document Info'] : []

                return (
                  <div
                    key={idx}
                    className="trademark-grid-card group"
                    onClick={() => onSelectTrademark(item)}
                  >
                    <div className="card-top-row">
                      <span className="font-mono text-xs font-bold text-slate-500">#{appNo}</span>
                      <div className="flex items-center space-x-1">
                        {cls && <span className="badge badge-info text-[10px]">Class {cls}</span>}
                        {docs.length > 0 && (
                          <span className="badge badge-success text-[10px]">{docs.length} PDFs</span>
                        )}
                      </div>
                    </div>

                    <h4 className="trademark-card-title group-hover:text-indigo-600" title={wordMark}>
                      {wordMark}
                    </h4>

                    <div className="trademark-card-meta">
                      <p className="truncate" title={applicant}>
                        <span className="font-bold text-slate-700">Applicant:</span> {applicant}
                      </p>
                    </div>

                    <div className="card-bottom-row">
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
                      <span className="text-xs font-bold text-indigo-600 group-hover:translate-x-1 transition-transform flex items-center">
                        Details <ChevronRightIcon className="w-3 h-3 ml-0.5" />
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 text-xs">
              No trademarks in database. Use the Quick Add box above or Scraper Console to begin.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
