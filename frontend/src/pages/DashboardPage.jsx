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
  OfficeIcon,
  CheckIcon,
} from '../components/Icons'

const JURISDICTION_OFFICES = ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Ahmedabad']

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

  // Calculate statistics
  const classCounts = {}
  const officeCounts = {}
  results.forEach((r) => {
    // Class
    const cls = r['Class'] || r['class_number'] || 'Unknown'
    classCounts[cls] = (classCounts[cls] || 0) + 1
    // Office
    const off = r['State/Jurisdiction'] || r['Jurisdiction'] || r['office_location'] || 'Mumbai'
    const matchedOffice = JURISDICTION_OFFICES.find((o) => off.toLowerCase().includes(o.toLowerCase())) || 'Other'
    officeCounts[matchedOffice] = (officeCounts[matchedOffice] || 0) + 1
  })

  const topClasses = Object.entries(classCounts)
    .filter(([c]) => c !== 'Unknown')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)

  const maxClassCount = Math.max(...topClasses.map(([, v]) => v), 1)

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
    <div className="page-container">
      {/* ================= HERO CONTROL BANNER ================= */}
      <div className="hero-banner">
        <div className="hero-backdrop-glow" />
        <div className="hero-content">
          <div className="hero-left">
            <div className="hero-badge-row">
              <span className="hero-title">IP India Trademark Intelligence</span>
              <span className="hero-engine-pill">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                PyMuPDF Scraper Engine Active
              </span>
            </div>
            <p className="hero-subtitle">
              Automated high-speed extraction of official Trade Marks Registry data, legal metadata, goods descriptions, and PDF gazettes.
            </p>
          </div>

          <div className="hero-actions">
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
              <span className="stat-label">Applications Queue</span>
              <h3 className="stat-value">{completedCount.toLocaleString()}</h3>
              <div className="stat-subtext text-slate-500">
                {pendingCount > 0 ? (
                  <span className="text-amber-600 font-bold">{pendingCount} pending in queue</span>
                ) : (
                  <span className="text-emerald-600 font-bold">Queue 100% Completed</span>
                )}
              </div>
            </div>
            <div className="stat-icon-box bg-violet-50 text-violet-600">
              <DashboardIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Manage scrape queue</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Downloaded PDFs */}
        <div className="stat-card stat-card-sky" onClick={() => onNavigate('exports')}>
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">PDF Documents Ready</span>
              <h3 className="stat-value">{pdfCount.toLocaleString()}</h3>
              <div className="stat-subtext text-sky-600">
                <span>Direct PDF &amp; ZIP Archives</span>
              </div>
            </div>
            <div className="stat-icon-box bg-sky-50 text-sky-600">
              <PdfIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Download document vault</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Engine Performance */}
        <div className="stat-card stat-card-emerald">
          <div className="stat-card-inner">
            <div className="stat-meta">
              <span className="stat-label">Extraction Engine</span>
              <div className="flex items-center space-x-2 mt-1">
                <span className={`w-2.5 h-2.5 rounded-full ${isRunning ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
                <h3 className="stat-value text-lg">{isRunning ? 'Scraping Live' : 'Ready & Idle'}</h3>
              </div>
              <div className="stat-subtext text-slate-500 font-mono text-[11px]">
                PyMuPDF • Multi-Account OTP
              </div>
            </div>
            <div className="stat-icon-box bg-emerald-50 text-emerald-600">
              <ScraperIcon className="w-6 h-6" />
            </div>
          </div>
          <div className="stat-card-footer">
            <span>Anti-bot stealth active</span>
            <span className="text-xs font-mono font-bold text-emerald-600">OK</span>
          </div>
        </div>
      </div>

      {/* ================= ACTIVE PIPELINE & QUICK WORKSPACE ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Scraper Pipeline & Progress */}
        <div className="lg:col-span-2 card">
          <div className="card-header">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                <ScraperIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="card-title">Live Scraper Pipeline</h3>
                <p className="card-desc">Real-time status of the automated trademark extraction worker</p>
              </div>
            </div>
            {isRunning && (
              <span className="badge badge-success animate-pulse">
                Processing Active
              </span>
            )}
          </div>

          <div className="card-body">
            {isRunning || scraperStatus?.current_app ? (
              <div className="space-y-4">
                <div className="pipeline-current-box">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs uppercase font-bold text-slate-400">Current Application</span>
                      <p className="text-xl font-mono font-extrabold text-indigo-950">
                        #{scraperStatus?.current_app || 'Initializing...'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs uppercase font-bold text-slate-400">Stage</span>
                      <p className="text-sm font-bold text-indigo-600">
                        {scraperStatus?.current_step || 'Processing...'}
                      </p>
                    </div>
                  </div>

                  {/* 5-Step Progress Pipeline */}
                  <div className="pipeline-steps-grid mt-4">
                    {[
                      { num: 1, label: 'Auth & OTP' },
                      { num: 2, label: 'Search Query' },
                      { num: 3, label: 'Parse Details' },
                      { num: 4, label: 'Download PDFs' },
                      { num: 5, label: 'Save Record' },
                    ].map((step) => {
                      const curStep = scraperStatus?.step_number || 1
                      const isPast = curStep > step.num
                      const isCurrent = curStep === step.num
                      return (
                        <div
                          key={step.num}
                          className={`pipeline-step-item ${isPast ? 'step-completed' : isCurrent ? 'step-active' : 'step-pending'}`}
                        >
                          <div className="step-number-circle">
                            {isPast ? <CheckIcon className="w-3.5 h-3.5" /> : step.num}
                          </div>
                          <span className="step-label">{step.label}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {scraperStatus?.latest_action && (
                  <div className="p-3 bg-slate-900 text-slate-200 rounded-xl text-xs font-mono flex items-center space-x-2">
                    <span className="text-indigo-400">⚡</span>
                    <span className="truncate">{scraperStatus.latest_action}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="pipeline-idle-box">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto mb-3">
                  <PlayIcon className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">Scraper Engine is Idle</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  Enter application numbers below or upload an Excel list to extract fresh trademark records and PDF documents.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button onClick={() => onNavigate('scraper')} className="btn-primary text-xs">
                    Open Scraper Console
                  </button>
                  <button onClick={onExportExcel} disabled={totalRecords === 0} className="btn-secondary text-xs">
                    Export Database ({totalRecords})
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Col: Quick Application Queue & Upload */}
        <div className="card flex flex-col justify-between">
          <div>
            <div className="card-header pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                  <UploadIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="card-title text-sm">Quick Add to Queue</h3>
                  <p className="card-desc text-[11px]">Instant extraction trigger</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleQuickSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Application Number(s)
                </label>
                <textarea
                  value={quickNumbers}
                  onChange={(e) => setQuickNumbers(e.target.value)}
                  placeholder="e.g. 5824901, 7846040 or comma / line separated"
                  rows={3}
                  className="input-field w-full text-xs font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={quickSubmitting || !quickNumbers.trim()}
                className="btn-primary w-full text-xs flex items-center justify-center space-x-1.5"
              >
                <PlayIcon className="w-3.5 h-3.5" />
                <span>{quickSubmitting ? 'Queueing...' : 'Queue & Start Scraping'}</span>
              </button>
            </form>

            <div className="divider-or my-3">
              <span>OR</span>
            </div>

            {/* Bulk Upload Button */}
            <label className="w-full flex items-center justify-center space-x-2 p-3 rounded-xl border border-dashed border-indigo-300 hover:border-indigo-500 bg-indigo-50/50 hover:bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer transition-colors">
              <UploadIcon className="w-4 h-4" />
              <span>Upload Excel Sheet (.xlsx)</span>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    onFileUpload(e.target.files[0])
                    e.target.value = ''
                  }
                }}
              />
            </label>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Supports bulk multi-line</span>
            <span className="font-mono text-indigo-600 font-bold">Auto-Parse</span>
          </div>
        </div>
      </div>

      {/* ================= CHARTS & JURISDICTION SECTION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Class Distribution Chart (2 Cols) */}
        <div className="lg:col-span-2 card">
          <div className="card-header pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                <DashboardIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="card-title text-sm">Trademark Class Distribution</h3>
                <p className="card-desc text-[11px]">Top trademark classes registered in the system</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center space-x-1"
            >
              <span>Full Analytics</span>
              <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="card-body mt-2">
            {topClasses.length > 0 ? (
              <div className="space-y-3.5">
                {topClasses.map(([clsName, count]) => {
                  const percent = Math.round((count / (totalRecords || 1)) * 100)
                  const barWidth = Math.max(8, Math.round((count / maxClassCount) * 100))
                  return (
                    <div key={clsName} className="class-bar-row">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                        <span className="flex items-center space-x-2">
                          <span className="badge badge-info text-[11px]">Class {clsName}</span>
                          <span className="text-slate-500 font-normal">({count} filings)</span>
                        </span>
                        <span className="font-mono text-indigo-600">{percent}%</span>
                      </div>
                      <div className="class-bar-track">
                        <div
                          className="class-bar-fill"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No class distribution data available yet. Start scraping to see insights.
              </div>
            )}
          </div>
        </div>

        {/* Regional Office Jurisdictions (1 Col) */}
        <div className="card">
          <div className="card-header pb-3 border-b border-slate-100 mb-3">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <OfficeIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="card-title text-sm">Registry Jurisdiction</h3>
                <p className="card-desc text-[11px]">Filing distribution by regional office</p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {JURISDICTION_OFFICES.map((office) => {
              const count = officeCounts[office] || 0
              const percent = totalRecords > 0 ? Math.round((count / totalRecords) * 100) : 0
              return (
                <div
                  key={office}
                  onClick={() => onNavigate('trademarks', { office_location: office })}
                  className="jurisdiction-item group"
                >
                  <div className="flex items-center space-x-2.5">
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
                  <span className="badge badge-warning text-xs font-bold">
                    {percent}%
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ================= RECENT TRADEMARKS GRID ================= */}
      <div className="card">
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
                const appNo = item['Application Number'] || item['application_number'] || `Record #${idx + 1}`
                const wordMark = item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
                const cls = item['Class'] || item['class_number']
                const applicant = item['Proprietor Name'] || item['Applicant Name'] || item['applicant_name'] || 'Proprietor'
                const status = item['Status'] || item['status'] || 'Indexed'
                const office = item['State/Jurisdiction'] || item['Jurisdiction'] || item['office_location']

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
                        <span className="badge badge-success text-[10px]">{status}</span>
                      </div>
                    </div>

                    <h4 className="trademark-card-title group-hover:text-indigo-600" title={wordMark}>
                      {wordMark}
                    </h4>

                    <div className="trademark-card-meta">
                      <p className="truncate" title={applicant}>
                        <span className="font-bold text-slate-700">Applicant:</span> {applicant}
                      </p>
                      {office && (
                        <p className="text-slate-500 flex items-center space-x-1 text-[11px] mt-0.5">
                          <OfficeIcon className="w-3 h-3 text-slate-400" />
                          <span>{office}</span>
                        </p>
                      )}
                    </div>

                    <div className="card-bottom-row">
                      <span className="text-[11px] text-slate-400 font-medium">Click to view full record</span>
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
