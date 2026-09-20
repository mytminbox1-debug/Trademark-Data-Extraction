import React, { useState, useMemo, useEffect } from 'react'
import {
  SearchIcon,
  FilterIcon,
  TableIcon,
  GridIcon,
  ExcelIcon,
  PdfIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  TrademarksIcon,
  DocumentIcon,
  RefreshIcon,
} from '../components/Icons'

export default function TrademarksPage({
  results = [],
  initialFilters = {},
  onSelectTrademark,
  onExportExcel,
  onExportPdfZip,
}) {
  const [search, setSearch] = useState('')
  const [filterClass, setFilterClass] = useState(initialFilters.class_number || '')
  const [filterStatus, setFilterStatus] = useState(initialFilters.status || '')
  const [viewMode, setViewMode] = useState('table') // 'table' | 'grid'
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)

  // Selection state
  const [selectedIds, setSelectedIds] = useState(new Set())

  // Sync initial filters if updated from outside
  useEffect(() => {
    if (initialFilters.class_number !== undefined) {
      setFilterClass(initialFilters.class_number || '')
      setPage(1)
    }
    if (initialFilters.status !== undefined) {
      setFilterStatus(initialFilters.status || '')
      setPage(1)
    }
  }, [initialFilters])

  // Compute dynamic lists from real data
  const availableClasses = useMemo(() => {
    const set = new Set()
    results.forEach((item) => {
      const cls = item['Class'] || item['Modal Class'] || item['class_number']
      if (cls && String(cls).trim() && String(cls) !== 'Unknown') set.add(String(cls).trim())
    })
    return Array.from(set).sort((a, b) => Number(a) - Number(b))
  }, [results])

  const availableStatuses = useMemo(() => {
    const set = new Set()
    results.forEach((item) => {
      const st = item['status'] || item['Status'] || item['Modal Status']
      if (st && String(st).trim()) set.add(String(st).trim())
    })
    return Array.from(set).sort()
  }, [results])

  function handleResetFilters() {
    setSearch('')
    setFilterClass('')
    setFilterStatus('')
    setPage(1)
  }

  const hasActiveFilters = Boolean(search.trim() || filterClass || filterStatus)

  // Filtered dataset
  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      const appNo = String(item['Application Number'] || item['application_number'] || '').toLowerCase()
      const wordMark = String(item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || '').toLowerCase()
      const applicant = String(item['Applicant Name'] || item['Proprietor Name'] || item['Modal Proprietor Name'] || item['applicant_name'] || '').toLowerCase()
      const cls = String(item['Class'] || item['Modal Class'] || item['class_number'] || '').toLowerCase()
      const status = String(item['status'] || item['Status'] || item['Modal Status'] || '').toLowerCase()
      const goods = String(item['Modal Goods & Service Details'] || item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services'] || item['User Detail'] || '').toLowerCase()

      // Universal search
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const matches = appNo.includes(q) || wordMark.includes(q) || applicant.includes(q) || goods.includes(q) || cls.includes(q)
        if (!matches) return false
      }

      // Class Filter
      if (filterClass && cls !== filterClass.toLowerCase()) return false

      // Status Filter
      if (filterStatus && !status.includes(filterStatus.toLowerCase())) return false

      return true
    })
  }, [results, search, filterClass, filterStatus])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredResults.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const paginatedData = filteredResults.slice(startIndex, startIndex + pageSize)

  // Selection handlers
  function toggleSelectAll() {
    if (selectedIds.size === paginatedData.length && paginatedData.length > 0) {
      setSelectedIds(new Set())
    } else {
      const newSet = new Set(paginatedData.map((d, i) => String(d['Application Number'] || i)))
      setSelectedIds(newSet)
    }
  }

  function toggleSelectItem(id) {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  return (
    <div className="page-container space-y-5">
      {/* ================= PAGE HEADER & TOOLBAR ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Registered Trademarks Registry</h1>
            <span className="badge badge-info text-xs font-bold">
              {filteredResults.length.toLocaleString()} of {results.length.toLocaleString()} Records
            </span>
          </div>
          <p className="page-subtitle">
            Search, inspect, and export officially scraped trademark records and documents.
          </p>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Page Size Selector */}
          <div className="flex items-center space-x-1.5 text-xs text-slate-600 font-semibold bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-xs">
            <span>Show:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
              className="bg-transparent border-none text-slate-900 font-bold focus:ring-0 cursor-pointer"
            >
              {[10, 25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>
                  {size} / page
                </option>
              ))}
            </select>
          </div>

          {/* Table / Grid Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('table')}
              className={`view-switcher-btn ${viewMode === 'table' ? 'view-switcher-active' : ''}`}
              title="Table view"
            >
              <TableIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`view-switcher-btn ${viewMode === 'grid' ? 'view-switcher-active' : ''}`}
              title="Grid view"
            >
              <GridIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          </div>

          {/* Export Excel */}
          <button
            onClick={() => onExportExcel(Array.from(selectedIds))}
            className="btn-secondary text-xs flex items-center space-x-1.5 font-bold text-emerald-700 hover:bg-emerald-50 border-emerald-200"
            title="Export to Excel spreadsheet"
          >
            <ExcelIcon className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>

          {/* Export PDF ZIP */}
          <button
            onClick={() => onExportPdfZip(Array.from(selectedIds))}
            className="btn-secondary text-xs flex items-center space-x-1.5 font-bold text-rose-700 hover:bg-rose-50 border-rose-200"
            title="Export PDF documents archive"
          >
            <PdfIcon className="w-4 h-4 text-rose-600" />
            <span>PDF ZIP</span>
          </button>
        </div>
      </div>

      {/* ================= SEARCH & REAL FILTER CONTROLS ================= */}
      <div className="card !p-3.5 bg-white border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Universal Search */}
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search by trademark name, applicant, application #, or class..."
              className="input-field !pl-10 w-full text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Dynamic Class Filter */}
          {availableClasses.length > 0 && (
            <div className="w-full md:w-44">
              <select
                value={filterClass}
                onChange={(e) => {
                  setFilterClass(e.target.value)
                  setPage(1)
                }}
                className="input-field w-full text-xs font-semibold"
              >
                <option value="">All Classes ({availableClasses.length})</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Class {cls}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dynamic Status Filter */}
          {availableStatuses.length > 0 && (
            <div className="w-full md:w-48">
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value)
                  setPage(1)
                }}
                className="input-field w-full text-xs font-semibold"
              >
                <option value="">All Statuses ({availableStatuses.length})</option>
                {availableStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Clear Filters button */}
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="btn-secondary text-xs !py-2 px-3 text-rose-600 border-rose-200 hover:bg-rose-50 flex items-center justify-center space-x-1 shrink-0 font-bold"
              title="Reset all filters"
            >
              <CloseIcon className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= SELECTED ITEMS FLOATING BAR ================= */}
      {selectedIds.size > 0 && (
        <div className="selection-floating-bar">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-800">
            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px]">
              {selectedIds.size}
            </span>
            <span>Trademarks Selected</span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => onExportExcel(Array.from(selectedIds))}
              className="btn-primary !py-1 !px-3 text-xs"
            >
              Export Selected ({selectedIds.size})
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="btn-secondary !py-1 !px-2.5 text-xs text-slate-500"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* ================= TABLE VIEW ================= */}
      {viewMode === 'table' && filteredResults.length > 0 && (
        <div className="card !p-0 overflow-hidden shadow-card border border-slate-200/90 rounded-2xl bg-white">
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === paginatedData.length && paginatedData.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </th>
                  <th>App No &amp; Date</th>
                  <th className="min-w-[200px]">Trademark Name</th>
                  <th className="text-center">Class</th>
                  <th className="min-w-[200px]">Applicant &amp; Proprietor</th>
                  <th>Status</th>
                  <th className="min-w-[220px]">Goods &amp; Services</th>
                  <th className="text-center">Docs</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.map((item, idx) => {
                  const appNo = String(item['Application Number'] || item['application_number'] || idx)
                  const wordMark = item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
                  const cls = item['Class'] || item['Modal Class'] || item['class_number']
                  const applicant = item['Applicant Name'] || item['Proprietor Name'] || item['Modal Proprietor Name'] || item['applicant_name'] || 'N/A'
                  const status = item['status'] || item['Status'] || item['Modal Status'] || 'Under Examination'
                  const filingDate = item['Filing Date'] || item['Date of Application'] || item['Modal Date of Application'] || item['Application Date'] || item['filing_date']
                  const goods = item['Modal Goods & Service Details'] || item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services'] || item['User Detail']
                  const docs = Array.isArray(item['Document Info']) ? item['Document Info'] : []
                  const isSelected = selectedIds.has(appNo)

                  return (
                    <tr
                      key={appNo + idx}
                      className={`hover:bg-indigo-50/30 transition-colors ${isSelected ? 'bg-indigo-50/50' : ''}`}
                    >
                      <td className="text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectItem(appNo)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </td>

                      {/* Application No */}
                      <td className="whitespace-nowrap font-mono">
                        <div className="font-extrabold text-slate-900 text-xs">#{appNo}</div>
                        {filingDate && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{filingDate}</div>
                        )}
                      </td>

                      {/* Trademark Name */}
                      <td>
                        <div
                          className="font-bold text-slate-900 text-sm hover:text-indigo-600 cursor-pointer"
                          onClick={() => onSelectTrademark(item)}
                          title={wordMark}
                        >
                          {wordMark}
                        </div>
                      </td>

                      {/* Class */}
                      <td className="text-center whitespace-nowrap">
                        {cls ? (
                          <span className="badge badge-info font-extrabold text-xs">
                            Class {cls}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Applicant */}
                      <td>
                        <div className="font-semibold text-slate-800 text-xs line-clamp-1" title={applicant}>
                          {applicant}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="whitespace-nowrap">
                        <span
                          className={`badge ${
                            status.toLowerCase().includes('reg')
                              ? 'badge-success'
                              : status.toLowerCase().includes('opp') || status.toLowerCase().includes('obj')
                              ? 'badge-error'
                              : 'badge-info'
                          } text-[11px] font-bold`}
                        >
                          {status}
                        </span>
                      </td>

                      {/* Goods/Services */}
                      <td>
                        {goods ? (
                          <p className="text-[11px] text-slate-500 line-clamp-2" title={goods}>
                            {goods}
                          </p>
                        ) : (
                          <span className="text-slate-300 italic text-[11px]">Not specified</span>
                        )}
                      </td>

                      {/* Documents count */}
                      <td className="text-center whitespace-nowrap">
                        {docs.length > 0 ? (
                          <span className="badge badge-success text-[10px] font-bold">
                            {docs.length} PDF{docs.length > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-300 text-[11px]">0</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="text-right whitespace-nowrap">
                        <button
                          onClick={() => onSelectTrademark(item)}
                          className="btn-secondary !text-xs !py-1 !px-2.5 font-bold text-indigo-600 hover:text-indigo-700"
                        >
                          Details →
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

      {/* ================= GRID VIEW ================= */}
      {viewMode === 'grid' && filteredResults.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedData.map((item, idx) => {
            const appNo = String(item['Application Number'] || item['application_number'] || idx)
            const wordMark = item['TM Applied For'] || item['Modal Word Mark'] || item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
            const cls = item['Class'] || item['Modal Class'] || item['class_number']
            const applicant = item['Applicant Name'] || item['Proprietor Name'] || item['Modal Proprietor Name'] || item['applicant_name'] || 'N/A'
            const status = item['status'] || item['Status'] || item['Modal Status'] || 'Under Examination'
            const filingDate = item['Filing Date'] || item['Date of Application'] || item['Modal Date of Application'] || item['Application Date'] || item['filing_date']
            const goods = item['Modal Goods & Service Details'] || item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services'] || item['User Detail']
            const docs = Array.isArray(item['Document Info']) ? item['Document Info'] : []

            return (
              <div
                key={appNo + idx}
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
                  {filingDate && (
                    <p className="text-[11px] text-slate-400">
                      <span>Filing Date:</span> {filingDate}
                    </p>
                  )}
                  {goods && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 pt-1 border-t border-slate-100">
                      {goods}
                    </p>
                  )}
                </div>

                <div className="card-bottom-row">
                  <span className="badge badge-success text-[10px]">{status}</span>
                  <span className="text-xs font-bold text-indigo-600 flex items-center">
                    Details <ChevronRightIcon className="w-3 h-3 ml-0.5" />
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ================= EMPTY STATE ================= */}
      {filteredResults.length === 0 && (
        <div className="card text-center py-16 space-y-3 bg-white border border-slate-200 rounded-2xl">
          <TrademarksIcon className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">
            {results.length === 0 ? 'No trademarks in database yet' : 'No trademarks match your filters'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {results.length === 0
              ? 'Enter application numbers or upload an Excel list in Scraper Control to start extracting trademarks.'
              : 'Try searching for different keywords, or clear your active filters to view all stored records.'}
          </p>
          {hasActiveFilters && (
            <button onClick={handleResetFilters} className="btn-primary !text-xs mt-3">
              Clear All Filters &amp; Show All ({results.length} Records)
            </button>
          )}
        </div>
      )}

      {/* ================= PAGINATION CONTROLS ================= */}
      {filteredResults.length > 0 && (
        <div className="pagination-wrapper">
          <div className="pagination-info">
            Showing <strong>{startIndex + 1}</strong> to{' '}
            <strong>{Math.min(startIndex + pageSize, filteredResults.length)}</strong> of{' '}
            <strong>{filteredResults.length.toLocaleString()}</strong> records
          </div>

          <div className="pagination-controls">
            <button
              onClick={() => setPage(page - 1)}
              disabled={page === 1}
              className="pagination-btn"
            >
              <ChevronLeftIcon className="w-4 h-4 mr-1" />
              <span>Previous</span>
            </button>

            <span className="pagination-page-indicator">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
              className="pagination-btn"
            >
              <span>Next</span>
              <ChevronRightIcon className="w-4 h-4 ml-1" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
