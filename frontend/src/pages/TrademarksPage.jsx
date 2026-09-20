import React, { useState, useMemo } from 'react'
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
  OfficeIcon,
  TrademarksIcon,
  DocumentIcon,
} from '../components/Icons'

const JURISDICTION_OFFICES = ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Ahmedabad']

export default function TrademarksPage({
  results = [],
  initialFilters = {},
  onSelectTrademark,
  onExportExcel,
  onExportPdfZip,
}) {
  const [search, setSearch] = useState('')
  const [selectedOffice, setSelectedOffice] = useState(initialFilters.office_location || '')
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false)
  const [viewMode, setViewMode] = useState('table') // 'table' | 'grid'
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)

  // Advanced filters
  const [filterAppNo, setFilterAppNo] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterApplicant, setFilterApplicant] = useState('')
  const [filterStatus, setFilterStatus] = useState('')

  // Selection state
  const [selectedIds, setSelectedIds] = useState(new Set())

  // Reset page when search or filters change
  function handleFilterChange(setter, value) {
    setter(value)
    setPage(1)
  }

  function handleResetFilters() {
    setSearch('')
    setSelectedOffice('')
    setFilterAppNo('')
    setFilterClass('')
    setFilterApplicant('')
    setFilterStatus('')
    setPage(1)
  }

  const activeFilterCount = [
    selectedOffice,
    filterAppNo,
    filterClass,
    filterApplicant,
    filterStatus,
  ].filter(Boolean).length

  // Filtered dataset
  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      const appNo = String(item['Application Number'] || item['application_number'] || '').toLowerCase()
      const wordMark = String(item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || '').toLowerCase()
      const applicant = String(item['Proprietor Name'] || item['Applicant Name'] || item['applicant_name'] || '').toLowerCase()
      const cls = String(item['Class'] || item['class_number'] || '').toLowerCase()
      const status = String(item['Status'] || item['status'] || '').toLowerCase()
      const office = String(item['State/Jurisdiction'] || item['Jurisdiction'] || item['office_location'] || '').toLowerCase()
      const goods = String(item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services'] || '').toLowerCase()

      // Universal search
      if (search) {
        const q = search.toLowerCase()
        const matches = appNo.includes(q) || wordMark.includes(q) || applicant.includes(q) || goods.includes(q)
        if (!matches) return false
      }

      // Office
      if (selectedOffice) {
        if (!office.includes(selectedOffice.toLowerCase())) return false
      }

      // Advanced filters
      if (filterAppNo && !appNo.includes(filterAppNo.toLowerCase())) return false
      if (filterClass && cls !== filterClass.toLowerCase()) return false
      if (filterApplicant && !applicant.includes(filterApplicant.toLowerCase())) return false
      if (filterStatus && !status.includes(filterStatus.toLowerCase())) return false

      return true
    })
  }, [results, search, selectedOffice, filterAppNo, filterClass, filterApplicant, filterStatus])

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
    <div className="page-container">
      {/* ================= PAGE HEADER & TOOLBAR ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Registered Trademarks Registry</h1>
            <span className="badge badge-info text-xs font-bold">
              {filteredResults.length.toLocaleString()} Records
            </span>
          </div>
          <p className="page-subtitle">
            Search, filter, and inspect intellectual property applications with full document records.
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
            className="btn-secondary text-xs flex items-center space-x-1.5"
            title="Export filtered records to Excel"
          >
            <ExcelIcon className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>

          {/* Export PDF ZIP */}
          <button
            onClick={() => onExportPdfZip(Array.from(selectedIds))}
            className="btn-secondary text-xs flex items-center space-x-1.5"
            title="Export all PDFs in structured ZIP"
          >
            <PdfIcon className="w-4 h-4 text-rose-600" />
            <span>PDF ZIP</span>
          </button>

          {/* Filter Drawer Toggle */}
          <button
            onClick={() => setFilterDrawerOpen(!filterDrawerOpen)}
            className={`btn-secondary text-xs flex items-center space-x-1.5 ${
              filterDrawerOpen || activeFilterCount > 0 ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50' : ''
            }`}
          >
            <FilterIcon className="w-4 h-4" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ================= SEARCH & JURISDICTION BAR ================= */}
      <div className="card !p-4 space-y-3">
        {/* Universal Search Bar */}
        <div className="relative">
          <SearchIcon className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleFilterChange(setSearch, e.target.value)}
            placeholder="Search by trademark name, word mark, applicant name, application number, or goods & services..."
            className="input-field !pl-11 w-full text-sm font-medium"
          />
          {search && (
            <button
              onClick={() => handleFilterChange(setSearch, '')}
              className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Office Jurisdiction Quick Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-slate-400 font-semibold mr-1 flex items-center space-x-1">
            <OfficeIcon className="w-3.5 h-3.5" />
            <span>Jurisdiction:</span>
          </span>
          <button
            onClick={() => handleFilterChange(setSelectedOffice, '')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
              !selectedOffice ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Offices
          </button>
          {JURISDICTION_OFFICES.map((office) => (
            <button
              key={office}
              onClick={() => handleFilterChange(setSelectedOffice, selectedOffice === office ? '' : office)}
              className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                selectedOffice === office
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {office}
            </button>
          ))}
        </div>
      </div>

      {/* ================= ADVANCED FILTERS DRAWER ================= */}
      {filterDrawerOpen && (
        <div className="card !p-5 bg-slate-50/80 border border-slate-200 animate-slide-down">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <FilterIcon className="w-4 h-4 text-indigo-600" />
              <span>Refine Search &amp; Filter Parameters</span>
            </h3>
            {activeFilterCount > 0 && (
              <button
                onClick={handleResetFilters}
                className="text-xs text-rose-600 hover:text-rose-700 font-bold flex items-center space-x-1"
              >
                <CloseIcon className="w-3.5 h-3.5" />
                <span>Reset All Filters</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Application Number</label>
              <input
                type="text"
                value={filterAppNo}
                onChange={(e) => handleFilterChange(setFilterAppNo, e.target.value)}
                placeholder="e.g. 5824901"
                className="input-field w-full text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Class Number (1 - 45)</label>
              <input
                type="text"
                value={filterClass}
                onChange={(e) => handleFilterChange(setFilterClass, e.target.value)}
                placeholder="e.g. 5, 9, 30, 35, 42"
                className="input-field w-full text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Applicant / Proprietor Name</label>
              <input
                type="text"
                value={filterApplicant}
                onChange={(e) => handleFilterChange(setFilterApplicant, e.target.value)}
                placeholder="Company or individual name"
                className="input-field w-full text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Registration Status</label>
              <select
                value={filterStatus}
                onChange={(e) => handleFilterChange(setFilterStatus, e.target.value)}
                className="input-field w-full text-xs"
              >
                <option value="">All Statuses</option>
                <option value="Registered">Registered</option>
                <option value="Pending">Pending</option>
                <option value="Opposed">Opposed</option>
                <option value="Objected">Objected</option>
                <option value="Abandoned">Abandoned</option>
              </select>
            </div>
          </div>
        </div>
      )}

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
      {viewMode === 'table' ? (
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
                  <th>App No &amp; Filing</th>
                  <th className="min-w-[220px]">Trademark Name</th>
                  <th className="text-center">Class</th>
                  <th className="min-w-[200px]">Applicant &amp; Proprietor</th>
                  <th>Office &amp; Jurisdiction</th>
                  <th>Status</th>
                  <th className="min-w-[220px]">Goods &amp; Services</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.map((item, idx) => {
                  const appNo = String(item['Application Number'] || item['application_number'] || idx)
                  const wordMark = item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
                  const cls = item['Class'] || item['class_number']
                  const applicant = item['Proprietor Name'] || item['Applicant Name'] || item['applicant_name'] || 'N/A'
                  const office = item['State/Jurisdiction'] || item['Jurisdiction'] || item['office_location'] || 'Mumbai'
                  const status = item['Status'] || item['status'] || 'Indexed'
                  const filingDate = item['Application Date'] || item['filing_date']
                  const goods = item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services']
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

                      {/* Office */}
                      <td className="whitespace-nowrap">
                        <span className="badge badge-warning text-[11px] font-bold">
                          {office}
                        </span>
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
      ) : (
        /* ================= GRID VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedData.map((item, idx) => {
            const appNo = String(item['Application Number'] || item['application_number'] || idx)
            const wordMark = item['Word Mark'] || item['trademark_name'] || item['Trademark Name'] || 'Unnamed Mark'
            const cls = item['Class'] || item['class_number']
            const applicant = item['Proprietor Name'] || item['Applicant Name'] || item['applicant_name'] || 'N/A'
            const office = item['State/Jurisdiction'] || item['Jurisdiction'] || item['office_location'] || 'Mumbai'
            const status = item['Status'] || item['status'] || 'Indexed'
            const filingDate = item['Application Date'] || item['filing_date']
            const goods = item['Goods & Services Details'] || item['Goods and Services'] || item['goods_services']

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
                    <span className="badge badge-warning text-[10px]">{office}</span>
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

      {/* Empty State */}
      {filteredResults.length === 0 && (
        <div className="card text-center py-16 space-y-3">
          <TrademarksIcon className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No trademarks found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            No trademark records match your search or filter criteria. Try clearing search filters.
          </p>
          {activeFilterCount > 0 && (
            <button onClick={handleResetFilters} className="btn-primary !text-xs mt-2">
              Clear All Filters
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
