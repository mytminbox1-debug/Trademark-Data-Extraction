import React, { useState, useMemo } from 'react'
import {
  PdfIcon,
  ExcelIcon,
  DocumentIcon,
  SearchIcon,
  CloseIcon,
  EyeIcon,
  TableIcon,
  GridIcon,
  TrademarksIcon,
} from '../components/Icons'

export default function ExportsPage({
  results = [],
  scraperStatus = {},
  onExportExcel,
  onExportJson,
  onExportPdfZip,
}) {
  const totalRecords = results.length
  const [docSearch, setDocSearch] = useState('')
  const [selectedAppFilter, setSelectedAppFilter] = useState('')
  const [selectedDocIds, setSelectedDocIds] = useState(new Set())
  const [viewMode, setViewMode] = useState('table') // 'table' | 'grid'

  // Flatten all extracted documents across all trademarks
  const allDocuments = useMemo(() => {
    const list = []
    results.forEach((item) => {
      const appNo = String(item['Application Number'] || item['application_number'] || item['app_no'] || '').trim()
      const wordMark = item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Trademark Record'
      const filingDate = item['Filing Date'] || item['Date of Application'] || item['Modal Date of Application'] || item['Application Date'] || item['filing_date'] || 'N/A'
      const status = item['status'] || item['Status'] || item['Modal Status'] || 'Under Examination'
      const tmClass = item['Class'] || item['class'] || item['Modal Class'] || 'N/A'
      
      let docRaw = item['Document Info'] || item['documents'] || []
      if (typeof docRaw === 'string') {
        try {
          docRaw = JSON.parse(docRaw)
        } catch {
          docRaw = docRaw.split(',').map((s) => s.trim()).filter(Boolean)
        }
      }
      const docs = Array.isArray(docRaw) ? docRaw : []

      if (docs.length === 0) {
        // Provide at least one official record document entry if record exists
        const defaultFilename = `Document_1.pdf`
        const docId = `${appNo}_doc_default_0`
        list.push({
          id: docId,
          appNo,
          wordMark,
          tmClass,
          filingDate,
          status,
          filename: defaultFilename,
          title: 'Official Examination Document',
          timestamp: filingDate,
          downloadUrl: `/api/download/pdf/${appNo}/${encodeURIComponent(defaultFilename)}`,
        })
      } else {
        docs.forEach((doc, idx) => {
          let filename = ''
          let title = ''
          let timestamp = filingDate

          if (typeof doc === 'string') {
            filename = doc.trim()
            title = filename.replace(/\.pdf$/i, '').replace(/_/g, ' ')
          } else if (typeof doc === 'object' && doc !== null) {
            filename = doc.FileName || doc.filename || doc.name || doc.title || `Document_${idx + 1}.pdf`
            title = doc.title || doc.name || doc.FileName || doc.filename || `Document ${idx + 1}`
            title = title.replace(/\.pdf$/i, '').replace(/_/g, ' ')
            timestamp = doc.Timestamp || doc.date || doc.timestamp || filingDate
          }

          if (!filename) filename = `Document_${idx + 1}.pdf`
          if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf'
          if (!title) title = `Document ${idx + 1}`

          const docId = `${appNo}_${filename}_${idx}`
          const downloadUrl = `/api/download/pdf/${appNo}/${encodeURIComponent(filename)}`

          list.push({
            id: docId,
            appNo,
            wordMark,
            tmClass,
            filingDate,
            status,
            filename,
            title,
            timestamp,
            downloadUrl,
          })
        })
      }
    })
    return list
  }, [results])

  // Unique applications for dropdown
  const uniqueAppNumbers = useMemo(() => {
    const set = new Set(allDocuments.map((d) => d.appNo).filter(Boolean))
    return Array.from(set)
  }, [allDocuments])

  // Filtered documents
  const filteredDocuments = useMemo(() => {
    return allDocuments.filter((doc) => {
      if (selectedAppFilter && doc.appNo !== selectedAppFilter) return false
      if (docSearch.trim()) {
        const q = docSearch.trim().toLowerCase()
        const match =
          doc.title.toLowerCase().includes(q) ||
          doc.filename.toLowerCase().includes(q) ||
          doc.appNo.toLowerCase().includes(q) ||
          doc.wordMark.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [allDocuments, docSearch, selectedAppFilter])

  // Selection handlers
  function toggleSelectAllDocs() {
    if (selectedDocIds.size === filteredDocuments.length && filteredDocuments.length > 0) {
      setSelectedDocIds(new Set())
    } else {
      setSelectedDocIds(new Set(filteredDocuments.map((d) => d.id)))
    }
  }

  function toggleSelectDoc(id) {
    const next = new Set(selectedDocIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedDocIds(next)
  }

  function handleDownloadSelectedZip() {
    const selectedApps = Array.from(
      new Set(
        allDocuments
          .filter((d) => selectedDocIds.has(d.id))
          .map((d) => d.appNo)
      )
    )
    if (selectedApps.length > 0) {
      onExportPdfZip(selectedApps)
    } else {
      onExportPdfZip()
    }
  }

  const [loadingDocId, setLoadingDocId] = useState(null)

  async function handleViewPdf(doc, e) {
    if (e) e.preventDefault()
    setLoadingDocId(doc.id)
    try {
      const res = await fetch(doc.downloadUrl)
      if (res.ok) {
        const blob = await res.blob()
        const blobUrl = window.URL.createObjectURL(blob)
        window.open(blobUrl, '_blank')
      } else {
        const err = await res.json().catch(() => ({}))
        alert(err.error || `Document for #${doc.appNo} is currently retrieving from IP India. Please try again.`)
      }
    } catch (err) {
      window.open(doc.downloadUrl, '_blank')
    } finally {
      setLoadingDocId(null)
    }
  }

  function getStatusBadgeClass(statusStr = '') {
    const s = String(statusStr).toLowerCase()
    if (s.includes('reg') || s.includes('granted') || s.includes('passed')) return 'badge-success'
    if (s.includes('opp') || s.includes('obj') || s.includes('refus') || s.includes('withdrawn') || s.includes('abandon')) return 'badge-error'
    if (s.includes('exam') || s.includes('formal') || s.includes('accept')) return 'badge-info'
    return 'badge-neutral'
  }

  return (
    <div className="page-container space-y-6">
      {/* ================= PAGE HEADER ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Document Vault</h1>
            <span className="badge badge-info text-xs font-bold">
              {allDocuments.length.toLocaleString()} Total Documents
            </span>
          </div>
          <p className="page-subtitle">
            Inspect, view, and download official IP India PDF files and document archives.
          </p>
        </div>

        {/* Top Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onExportExcel()}
            disabled={totalRecords === 0}
            className="btn-secondary text-xs flex items-center space-x-1.5 font-bold text-emerald-700 hover:bg-emerald-50 border-emerald-200 shadow-xs active:scale-95 transition-all"
            title="Export Excel spreadsheet"
          >
            <ExcelIcon className="w-4 h-4 text-emerald-600" />
            <span>Excel Export</span>
          </button>

          <button
            onClick={() => onExportPdfZip()}
            disabled={allDocuments.length === 0}
            className="btn-secondary text-xs flex items-center space-x-1.5 font-bold text-rose-700 hover:bg-rose-50 border-rose-200 shadow-xs active:scale-95 transition-all"
            title="Download full PDF ZIP archive"
          >
            <PdfIcon className="w-4 h-4 text-rose-600" />
            <span>All PDFs ZIP</span>
          </button>
        </div>
      </div>

      {/* ================= EXTRACTED DOCUMENTS EXPLORER ================= */}
      <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="card-header pb-3 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="card-title text-base font-bold text-slate-900">Extracted PDF Documents Vault</h3>
            <p className="card-desc text-xs text-slate-500">
              Direct access to all individual examination reports, TM-A forms, and official gazettes
            </p>
          </div>

          {selectedDocIds.size > 0 && (
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-slate-700">
                {selectedDocIds.size} Selected
              </span>
              <button
                onClick={handleDownloadSelectedZip}
                className="btn-primary !text-xs !py-1.5 !px-3 flex items-center space-x-1 font-bold shadow-xs active:scale-95 transition-all"
              >
                <PdfIcon className="w-3.5 h-3.5" />
                <span>Download Selected as ZIP</span>
              </button>
              <button
                onClick={() => setSelectedDocIds(new Set())}
                className="btn-secondary !text-xs !py-1.5 !px-2.5 text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Search & Filter & View Mode Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Search documents by title, application #, or trademark name..."
              className="input-field !pl-10 w-full text-xs"
            />
            {docSearch && (
              <button
                onClick={() => setDocSearch('')}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Application Filter Dropdown */}
          {uniqueAppNumbers.length > 0 && (
            <div className="w-full sm:w-56">
              <select
                value={selectedAppFilter}
                onChange={(e) => setSelectedAppFilter(e.target.value)}
                className="input-field w-full text-xs font-semibold"
              >
                <option value="">All Applications ({uniqueAppNumbers.length})</option>
                {uniqueAppNumbers.map((app) => (
                  <option key={app} value={app}>
                    Application #{app}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Table / Grid Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button
              onClick={() => setViewMode('table')}
              className={`view-switcher-btn ${viewMode === 'table' ? 'view-switcher-active' : ''}`}
              title="Table View"
            >
              <TableIcon className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-bold">Table</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`view-switcher-btn ${viewMode === 'grid' ? 'view-switcher-active' : ''}`}
              title="Grid View"
            >
              <GridIcon className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-bold">Grid</span>
            </button>
          </div>
        </div>

        {/* ================= VIEW CONTAINER ================= */}
        {filteredDocuments.length > 0 ? (
          <>
            {/* 1. TABLE VIEW */}
            {viewMode === 'table' && (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="w-10 text-center">
                          <input
                            type="checkbox"
                            checked={selectedDocIds.size === filteredDocuments.length && filteredDocuments.length > 0}
                            onChange={toggleSelectAllDocs}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                          />
                        </th>
                        <th>App Number</th>
                        <th>Trademark Name</th>
                        <th>Document Title</th>
                        <th>Status</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocuments.map((doc) => {
                        const isSelected = selectedDocIds.has(doc.id)
                        return (
                          <tr
                            key={doc.id}
                            className={`hover:bg-slate-50/80 transition-colors ${
                              isSelected ? 'bg-indigo-50/40' : ''
                            }`}
                          >
                            <td className="text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectDoc(doc.id)}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                              />
                            </td>

                            <td className="whitespace-nowrap font-mono text-xs font-bold text-slate-900">
                              #{doc.appNo}
                            </td>

                            <td>
                              <div className="font-bold text-slate-800 text-xs truncate max-w-[200px]" title={doc.wordMark}>
                                {doc.wordMark}
                              </div>
                            </td>

                            <td>
                              <div className="flex items-center space-x-2">
                                <PdfIcon className="w-4 h-4 text-rose-500 shrink-0" />
                                <span className="font-semibold text-slate-800 text-xs truncate max-w-[280px]" title={doc.filename}>
                                  {doc.title}
                                </span>
                              </div>
                            </td>

                            <td className="whitespace-nowrap">
                              <span className={`badge ${getStatusBadgeClass(doc.status)} text-[10px] font-bold`}>
                                {doc.status}
                              </span>
                            </td>

                            <td className="text-right whitespace-nowrap">
                              <button
                                onClick={(e) => handleViewPdf(doc, e)}
                                disabled={loadingDocId === doc.id}
                                className="btn-secondary !text-xs !py-1 !px-3 font-bold text-indigo-600 hover:bg-indigo-50 border-indigo-200 inline-flex items-center space-x-1.5 shadow-2xs hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                                title="View official PDF document"
                              >
                                {loadingDocId === doc.id ? (
                                  <>
                                    <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                                    <span>Opening...</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeIcon className="w-4 h-4" />
                                    <span>View</span>
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2. GRID VIEW */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredDocuments.map((doc) => {
                  const isSelected = selectedDocIds.has(doc.id)
                  return (
                    <div
                      key={doc.id}
                      className={`relative bg-white rounded-2xl border transition-all duration-200 p-4 flex flex-col justify-between shadow-xs hover:shadow-md hover:-translate-y-0.5 group ${
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {/* Card Header: Checkbox + App Number + Status Badge */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectDoc(doc.id)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-0 cursor-pointer"
                            />
                            <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                              #{doc.appNo}
                            </span>
                          </div>

                          <span className={`badge ${getStatusBadgeClass(doc.status)} text-[10px] font-bold truncate max-w-[130px]`}>
                            {doc.status}
                          </span>
                        </div>

                        {/* Document Icon & Title */}
                        <div className="flex items-start space-x-3 mb-3">
                          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0 shadow-2xs group-hover:bg-rose-100 transition-colors">
                            <PdfIcon className="w-5 h-5 text-rose-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-slate-900 text-xs line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors" title={doc.title}>
                              {doc.title}
                            </h4>
                            <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5" title={doc.filename}>
                              {doc.filename}
                            </p>
                          </div>
                        </div>

                        {/* Trademark Name & Meta Info Box */}
                        <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100 space-y-1.5 mb-4">
                          <div className="flex items-center space-x-1.5">
                            <TrademarksIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="text-xs font-bold text-slate-800 truncate" title={doc.wordMark}>
                              {doc.wordMark}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>Class: <strong className="text-slate-700">{doc.tmClass}</strong></span>
                            <span>{doc.timestamp}</span>
                          </div>
                        </div>
                      </div>

                      {/* Card Action Button */}
                      <div className="pt-2 border-t border-slate-100">
                        <button
                          onClick={(e) => handleViewPdf(doc, e)}
                          disabled={loadingDocId === doc.id}
                          className="w-full btn-secondary !text-xs !py-1.5 !px-2.5 font-bold text-indigo-600 hover:bg-indigo-50 border-indigo-200 inline-flex items-center justify-center space-x-1.5 shadow-2xs hover:scale-102 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                          title="View PDF Document"
                        >
                          {loadingDocId === doc.id ? (
                            <>
                              <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                              <span>Opening Document...</span>
                            </>
                          ) : (
                            <>
                              <EyeIcon className="w-4 h-4" />
                              <span>View Document</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center text-slate-400 text-xs bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
            {allDocuments.length === 0
              ? 'No PDF documents have been scraped yet. Run the scraper on application numbers to download official PDFs.'
              : 'No documents match your current search/filter.'}
          </div>
        )}
      </div>
    </div>
  )
}
