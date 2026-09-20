import React, { useState, useMemo } from 'react'
import {
  ExportIcon,
  ExcelIcon,
  PdfIcon,
  DocumentIcon,
  CheckIcon,
  SearchIcon,
  CloseIcon,
  ChevronRightIcon,
} from '../components/Icons'

export default function ExportsPage({
  results = [],
  scraperStatus = {},
  onExportExcel,
  onExportJson,
  onExportPdfZip,
}) {
  const totalRecords = results.length
  const pdfCount = scraperStatus?.pdf_count || 0
  const [docSearch, setDocSearch] = useState('')
  const [selectedAppFilter, setSelectedAppFilter] = useState('')
  const [selectedDocIds, setSelectedDocIds] = useState(new Set())

  // Flatten all extracted documents across all trademarks
  const allDocuments = useMemo(() => {
    const list = []
    results.forEach((item) => {
      const appNo = String(item['Application Number'] || item['application_number'] || '')
      const wordMark = item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
      const filingDate = item['Filing Date'] || item['Date of Application'] || item['Modal Date of Application'] || item['Application Date'] || item['filing_date'] || ''
      const status = item['status'] || item['Status'] || item['Modal Status'] || 'Under Examination'
      const docRaw = item['Document Info'] || item['documents'] || []
      const docs = Array.isArray(docRaw) ? docRaw : []

      docs.forEach((doc, idx) => {
        let filename = ''
        let title = ''
        if (typeof doc === 'string') {
          filename = doc
          title = doc.replace(/\.pdf$/i, '')
        } else if (typeof doc === 'object' && doc !== null) {
          filename = doc.filename || doc.name || `Document_${idx + 1}.pdf`
          title = doc.title || doc.name || filename.replace(/\.pdf$/i, '')
        }

        const cleanDocName = title || filename || 'Official Gazette / Examination Doc'
        const docId = `${appNo}_${filename}_${idx}`
        const downloadUrl = `/api/download/pdf/${appNo}/${encodeURIComponent(filename)}`

        list.push({
          id: docId,
          appNo,
          wordMark,
          filingDate,
          status,
          filename,
          title: cleanDocName,
          downloadUrl,
        })
      })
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
    // Extract unique application numbers from selected docs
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

  return (
    <div className="page-container space-y-6">
      {/* ================= PAGE HEADER ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Document Vault &amp; Export Center</h1>
            <span className="badge badge-info text-xs font-bold">
              {allDocuments.length.toLocaleString()} Total PDF Documents
            </span>
          </div>
          <p className="page-subtitle">
            Browse, inspect, and download official IP India PDF files individually or in bulk structured ZIP packages.
          </p>
        </div>
      </div>

      {/* ================= EXPORT FORMAT CARDS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Excel Spreadsheet */}
        <div className="card card-hover flex flex-col justify-between space-y-4 border-emerald-100 bg-white shadow-xs rounded-2xl p-5">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 shadow-xs">
              <ExcelIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              Excel Spreadsheet (.xlsx)
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Standardized Excel file including Application Number, Word Mark, Class, Filing Date, Renewal, Proprietor, Legal Address, Jurisdiction, and Goods &amp; Services.
            </p>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Included Records:</span>
              <span className="font-extrabold text-slate-900">{totalRecords.toLocaleString()}</span>
            </div>
            <button
              onClick={() => onExportExcel()}
              disabled={totalRecords === 0}
              className="btn-primary w-full text-xs flex items-center justify-center space-x-1.5 !bg-emerald-600 hover:!bg-emerald-700"
            >
              <ExcelIcon className="w-4 h-4" />
              <span>Download Excel Sheet</span>
            </button>
          </div>
        </div>

        {/* Structured PDF Document ZIP */}
        <div className="card card-hover flex flex-col justify-between space-y-4 border-rose-100 bg-white shadow-xs rounded-2xl p-5">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3 shadow-xs">
              <PdfIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              PDF Documents Archive (.zip)
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Structured ZIP file containing all downloaded official PDF gazettes, examination reports, and application forms organized into subfolders per application number.
            </p>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>PDF Files in Vault:</span>
              <span className="font-extrabold text-slate-900">{allDocuments.length.toLocaleString()}</span>
            </div>
            <button
              onClick={() => onExportPdfZip()}
              disabled={allDocuments.length === 0}
              className="btn-primary w-full text-xs flex items-center justify-center space-x-1.5 !bg-rose-600 hover:!bg-rose-700"
            >
              <PdfIcon className="w-4 h-4" />
              <span>Download PDF ZIP Archive</span>
            </button>
          </div>
        </div>

        {/* JSON Dataset */}
        <div className="card card-hover flex flex-col justify-between space-y-4 border-indigo-100 bg-white shadow-xs rounded-2xl p-5">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 shadow-xs">
              <DocumentIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              Complete JSON Dataset (.json)
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Raw structured JSON data for developers, automated workflows, custom legal APIs, and database migrations.
            </p>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Format:</span>
              <span className="font-mono text-indigo-600 font-bold">UTF-8 JSON Array</span>
            </div>
            <button
              onClick={() => onExportJson()}
              disabled={totalRecords === 0}
              className="btn-primary w-full text-xs flex items-center justify-center space-x-1.5 !bg-indigo-600 hover:!bg-indigo-700"
            >
              <DocumentIcon className="w-4 h-4" />
              <span>Download JSON Dataset</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= EXTRACTED DOCUMENTS EXPLORER ================= */}
      <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="card-header pb-3 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="card-title text-base">Extracted PDF Documents Vault</h3>
            <p className="card-desc text-xs">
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
                className="btn-primary !text-xs !py-1.5 !px-3 flex items-center space-x-1"
              >
                <PdfIcon className="w-3.5 h-3.5" />
                <span>Download Selected as ZIP</span>
              </button>
              <button
                onClick={() => setSelectedDocIds(new Set())}
                className="btn-secondary !text-xs !py-1.5 !px-2.5 text-slate-500"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
        </div>

        {/* Documents Table */}
        {filteredDocuments.length > 0 ? (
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
                    <th className="text-right">Download Action</th>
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
                          <div className="font-bold text-slate-800 text-xs truncate max-w-[180px]" title={doc.wordMark}>
                            {doc.wordMark}
                          </div>
                        </td>

                        <td>
                          <div className="flex items-center space-x-2">
                            <PdfIcon className="w-4 h-4 text-rose-500 shrink-0" />
                            <span className="font-semibold text-slate-800 text-xs" title={doc.filename}>
                              {doc.title}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap">
                          <span
                            className={`badge ${
                              doc.status.toLowerCase().includes('reg')
                                ? 'badge-success'
                                : doc.status.toLowerCase().includes('opp') || doc.status.toLowerCase().includes('obj')
                                ? 'badge-error'
                                : 'badge-info'
                            } text-[10px] font-bold`}
                          >
                            {doc.status}
                          </span>
                        </td>

                        <td className="text-right whitespace-nowrap space-x-2">
                          <a
                            href={doc.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary !text-xs !py-1 !px-2.5 font-bold text-rose-600 hover:bg-rose-50 border-rose-200 inline-flex items-center space-x-1"
                            title="Download this PDF document"
                          >
                            <PdfIcon className="w-3.5 h-3.5" />
                            <span>Download PDF</span>
                          </a>

                          <a
                            href={`/api/download/pdf-zip/${doc.appNo}`}
                            className="btn-secondary !text-xs !py-1 !px-2.5 font-bold text-indigo-600 hover:bg-indigo-50 border-indigo-200 inline-flex items-center space-x-1"
                            title={`Download all PDFs for #${doc.appNo}`}
                          >
                            <span>App ZIP</span>
                          </a>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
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
