import React from 'react'
import {
  ExportIcon,
  ExcelIcon,
  PdfIcon,
  DocumentIcon,
  CheckIcon,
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

  return (
    <div className="page-container space-y-6">
      {/* ================= PAGE HEADER ================= */}
      <div className="page-header-row">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="page-title">Document Vault &amp; Export Center</h1>
            <span className="badge badge-info text-xs font-bold">
              {totalRecords.toLocaleString()} Indexed Marks
            </span>
          </div>
          <p className="page-subtitle">
            Export standardized spreadsheets, full machine-readable JSON datasets, and organized PDF document ZIP archives.
          </p>
        </div>
      </div>

      {/* ================= EXPORT FORMAT CARDS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Excel Spreadsheet */}
        <div className="card card-hover flex flex-col justify-between space-y-4 border-emerald-100">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <ExcelIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              Excel Spreadsheet (.xlsx)
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Standardized Excel file including Application Number, Word Mark, Class, Filing Date, Renewal, Proprietor, Legal Address, Jurisdiction, and Goods &amp; Services specifications.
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
        <div className="card card-hover flex flex-col justify-between space-y-4 border-rose-100">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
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
              <span className="font-extrabold text-slate-900">{pdfCount.toLocaleString()}</span>
            </div>
            <button
              onClick={() => onExportPdfZip()}
              disabled={totalRecords === 0}
              className="btn-primary w-full text-xs flex items-center justify-center space-x-1.5 !bg-rose-600 hover:!bg-rose-700"
            >
              <PdfIcon className="w-4 h-4" />
              <span>Download PDF ZIP Archive</span>
            </button>
          </div>
        </div>

        {/* JSON Dataset */}
        <div className="card card-hover flex flex-col justify-between space-y-4 border-indigo-100">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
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

      {/* ================= VAULT SPECIFICATION DETAILS ================= */}
      <div className="card space-y-4">
        <div className="card-header pb-3 border-b border-slate-100">
          <h3 className="card-title text-base">Export Capabilities &amp; Specifications</h3>
          <p className="card-desc text-xs">Standardized schema mapping for IP India intellectual property data</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 flex items-center space-x-1.5">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Complete Legal Metadata</span>
            </h4>
            <p className="text-slate-500 text-[11px] mt-1">
              Word mark, proprietor, registered address, attorney representation, and filing date.
            </p>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 flex items-center space-x-1.5">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>NICE Classifications</span>
            </h4>
            <p className="text-slate-500 text-[11px] mt-1">
              Class numbers 1 through 45 with full goods and services text descriptions.
            </p>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 flex items-center space-x-1.5">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Structured Folders in ZIP</span>
            </h4>
            <p className="text-slate-500 text-[11px] mt-1">
              Downloaded PDF files are neatly structured inside <code>&lt;app_number&gt;/</code> folders.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
