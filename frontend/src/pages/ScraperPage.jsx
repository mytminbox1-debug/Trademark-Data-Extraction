import React, { useState, useEffect, useRef } from 'react'
import {
  ScraperIcon,
  PlayIcon,
  PauseIcon,
  UploadIcon,
  TrashIcon,
  TerminalIcon,
  RefreshIcon,
  CheckIcon,
  SearchIcon,
  CloseIcon,
  DocumentIcon,
} from '../components/Icons'

export default function ScraperPage({
  scraperStatus = {},
  onStartScrape,
  onStopScrape,
  onSingleScrape,
  onFileUpload,
  onClearLogs,
  onDeletePending,
  onRefresh,
  refreshing,
}) {
  const [inputNumbers, setInputNumbers] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [logFilter, setLogFilter] = useState('')
  const [autoScroll, setAutoScroll] = useState(true)
  const terminalBoxRef = useRef(null)

  const isRunning = scraperStatus?.is_running
  const logs = scraperStatus?.logs || []
  const total = scraperStatus?.total || 0
  const completed = scraperStatus?.completed || 0
  const pending = scraperStatus?.pending || 0
  const currentApp = scraperStatus?.current_app || ''
  const currentStep = scraperStatus?.current_step || 'System Idle'
  const stepNumber = scraperStatus?.step_number || 0

  // Filtered logs
  const filteredLogs = logs.filter((l) => {
    if (!logFilter) return true
    return l.toLowerCase().includes(logFilter.toLowerCase())
  })

  // Fixed Auto Scroll: Strictly scrolls ONLY the inner terminal box, NEVER the window/page!
  useEffect(() => {
    if (autoScroll && terminalBoxRef.current) {
      terminalBoxRef.current.scrollTop = terminalBoxRef.current.scrollHeight
    }
  }, [logs, autoScroll])

  async function handleQueueSubmit(e) {
    e.preventDefault()
    if (!inputNumbers.trim()) return
    setSubmitting(true)
    try {
      await onSingleScrape(inputNumbers.trim())
      setInputNumbers('')
    } finally {
      setSubmitting(false)
    }
  }

  function getLogClass(line) {
    if (line.includes('[ERROR]') || line.includes('❌') || line.includes('Failed')) return 'text-rose-400 font-bold'
    if (line.includes('[SUCCESS]') || line.includes('✅') || line.includes('Extracted')) return 'text-emerald-400 font-semibold'
    if (line.includes('[WARNING]') || line.includes('⚠️') || line.includes('Cooling')) return 'text-amber-400'
    if (line.includes('[STEP') || line.includes('Stage')) return 'text-indigo-300 font-bold'
    return 'text-slate-300'
  }

  return (
    <div className="page-container space-y-6">
      {/* Header & Controls */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Scraper Control Center</h1>
            <span
              className={`badge ${
                isRunning ? 'badge-success animate-pulse' : 'badge-info'
              } text-xs font-bold`}
            >
              {isRunning ? '● Scraper Active' : '○ Engine Idle'}
            </span>
          </div>
          <p className="page-subtitle">
            Manage extraction queue, parallel downloads, and live logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => (isRunning ? onStopScrape() : onStartScrape())}
            className={`btn-primary text-xs flex items-center space-x-1.5 shadow-md ${
              isRunning ? '!bg-amber-600 hover:!bg-amber-700' : '!bg-indigo-600 hover:!bg-indigo-700'
            }`}
          >
            {isRunning ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4" />}
            <span>{isRunning ? 'Pause Scraping' : 'Start Scraper'}</span>
          </button>

          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="btn-secondary text-xs flex items-center space-x-1.5"
            title="Refresh status"
          >
            <RefreshIcon className={`w-4 h-4 ${refreshing ? 'spin-anim' : ''}`} />
            <span>Refresh</span>
          </button>

          {pending > 0 && (
            <button
              onClick={onDeletePending}
              className="btn-secondary text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 flex items-center space-x-1"
              title="Clear pending queue"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              <span>Clear Queue ({pending})</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Queue Total</span>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{total.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
            <DocumentIcon className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Completed</span>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{completed.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <CheckIcon className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending in Queue</span>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{pending.toLocaleString()}</p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
            <ScraperIcon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Add to Queue & Pipeline Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form Card */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-sm">Add Application Numbers</h3>
            <p className="card-desc text-[11px]">Paste comma or line separated numbers</p>
          </div>

          <form onSubmit={handleQueueSubmit} className="space-y-3.5">
            <textarea
              value={inputNumbers}
              onChange={(e) => setInputNumbers(e.target.value)}
              placeholder="e.g. 5824901&#10;7846040&#10;5938102"
              rows={4}
              className="input-field w-full text-xs font-mono resize-none"
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting || !inputNumbers.trim()}
                className="btn-primary text-xs flex items-center space-x-1.5"
              >
                <PlayIcon className="w-3.5 h-3.5" />
                <span>{submitting ? 'Adding...' : 'Queue Numbers'}</span>
              </button>

              <label className="btn-secondary text-xs flex items-center space-x-1.5 cursor-pointer">
                <UploadIcon className="w-3.5 h-3.5 text-indigo-600" />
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
          </form>
        </div>

        {/* Current State & Pipeline */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-sm">Execution State</h3>
            <p className="card-desc text-[11px]">
              {isRunning ? 'Scraping in progress' : 'Waiting for tasks'}
            </p>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Current App:</span>
              <span className="font-mono font-extrabold text-indigo-900 text-sm">
                {currentApp ? `#${currentApp}` : 'None (Idle)'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-semibold">Status:</span>
              <span className="font-bold text-indigo-600">{currentStep}</span>
            </div>
          </div>

          <div className="space-y-2">
            {[
              { num: 1, label: 'Captcha & OTP Authentication' },
              { num: 2, label: 'Search Query Execution' },
              { num: 3, label: 'Parse Detailed Trademark Info' },
              { num: 4, label: 'Download Associated PDFs' },
              { num: 5, label: 'Index & Store in Database' },
            ].map((s) => {
              const isPast = stepNumber > s.num
              const isCurrent = stepNumber === s.num
              return (
                <div
                  key={s.num}
                  className={`flex items-center space-x-2.5 p-2 rounded-xl text-xs transition-all ${
                    isCurrent
                      ? 'bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold shadow-xs'
                      : isPast
                      ? 'text-emerald-700 bg-emerald-50/40'
                      : 'text-slate-400'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                      isCurrent
                        ? 'bg-indigo-600 text-white animate-pulse'
                        : isPast
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {isPast ? <CheckIcon className="w-2.5 h-2.5" /> : s.num}
                  </div>
                  <span>{s.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Live Telemetry Terminal */}
      <div className="card !p-0 overflow-hidden bg-slate-950 border border-slate-800 rounded-2xl shadow-xl">
        {/* Terminal Header */}
        <div className="bg-slate-900/90 px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <div className="flex space-x-1.5">
              <div className="w-3 h-3 rounded-full bg-rose-500/80" />
              <div className="w-3 h-3 rounded-full bg-amber-500/80" />
              <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
            </div>
            <span className="font-mono text-xs font-bold text-slate-300 ml-2 flex items-center space-x-1.5">
              <TerminalIcon className="w-3.5 h-3.5 text-indigo-400" />
              <span>Scraper Telemetry Console</span>
              <span className="text-slate-500">({logs.length} events)</span>
            </span>
          </div>

          <div className="flex items-center space-x-2.5 text-xs">
            {/* Filter Logs */}
            <div className="relative w-36 sm:w-44">
              <input
                type="text"
                value={logFilter}
                onChange={(e) => setLogFilter(e.target.value)}
                placeholder="Filter logs..."
                className="w-full bg-slate-800/80 border border-slate-700 text-slate-200 text-[11px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>

            {/* Auto-scroll Toggle */}
            <label className="flex items-center space-x-1.5 text-slate-400 font-mono text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0"
              />
              <span>Auto-scroll</span>
            </label>

            {/* Clear Logs */}
            <button
              onClick={onClearLogs}
              className="text-slate-400 hover:text-slate-200 font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Terminal Body */}
        <div
          ref={terminalBoxRef}
          className="p-4 font-mono text-xs space-y-1 overflow-y-auto max-h-[380px] min-h-[220px] bg-slate-950/95"
        >
          {filteredLogs.map((log, index) => (
            <div key={index} className={`leading-relaxed break-all ${getLogClass(log)}`}>
              {log}
            </div>
          ))}

          {filteredLogs.length === 0 && (
            <div className="text-slate-600 italic py-10 text-center">
              No telemetry events recorded yet.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
