import React from 'react'
import {
  ChevronLeftIcon,
  DocumentIcon,
  PdfIcon,
  OfficeIcon,
  CheckIcon,
  ExportIcon,
  TrademarksIcon,
} from '../components/Icons'

export default function TrademarkDetailPage({
  trademark,
  onBack,
  onExportSingleZip,
}) {
  if (!trademark) {
    return (
      <div className="page-container py-12 text-center">
        <p className="text-slate-500 mb-4">No trademark selected for inspection.</p>
        <button onClick={onBack} className="btn-primary text-xs">
          Back to Trademarks Registry
        </button>
      </div>
    )
  }

  const appNo = String(trademark['Application Number'] || trademark['application_number'] || 'N/A')
  const wordMark = trademark['TM Applied For'] || trademark['Modal Word Mark'] || trademark['Word Mark'] || trademark['trademark_name'] || trademark['Trademark Name'] || 'Trademark Application'
  const cls = trademark['Class'] || trademark['Modal Class'] || trademark['class_number']
  const status = trademark['status'] || trademark['Status'] || trademark['Modal Status'] || 'Under Examination'
  const office = trademark['State/Jurisdiction'] || trademark['Jurisdiction'] || trademark['office_location'] || trademark['Modal State'] || 'IP India Registry'
  const filingDate = trademark['Filing Date'] || trademark['Date of Application'] || trademark['Modal Date of Application'] || trademark['Application Date'] || trademark['filing_date']
  const validUpto = trademark['Valid Upto'] || trademark['Modal Valid Upto'] || trademark['Valid Upto/ Renewal Date'] || trademark['valid_upto']
  const proprietor = trademark['Applicant Name'] || trademark['Proprietor Name'] || trademark['Modal Proprietor Name'] || trademark['applicant_name'] || 'N/A'
  const address = trademark['Modal Address'] || trademark['Proprietor Address'] || trademark['Address'] || trademark['address'] || 'N/A'
  const goods = trademark['Modal Goods & Service Details'] || trademark['Goods & Services Details'] || trademark['Goods and Services'] || trademark['goods_services'] || trademark['User Detail']
  const attorney = trademark['Agent Name'] || trademark['Attorney'] || trademark['agent_name'] || 'Self / Direct Filing'
  const filingMode = trademark['Filing Mode'] || trademark['Modal Filing Mode'] || 'e-Filing'
  const tmType = trademark['TM Type'] || trademark['Modal TM Type'] || 'Device / Word'
  const usedSince = trademark['User Detail'] || trademark['Used Since'] || trademark['used_since'] || 'Proposed to be used'
  const publication = trademark['Publication Details'] || trademark['Modal Publication Details']

  // Parse attached documents if available
  let documents = []
  const docRaw = trademark['Document Info'] || trademark['documents'] || trademark['Attached Documents']
  if (Array.isArray(docRaw)) {
    documents = docRaw
  } else if (typeof docRaw === 'string' && docRaw.trim().startsWith('[')) {
    try {
      documents = JSON.parse(docRaw)
    } catch {
      documents = []
    }
  }

  // Find all other modal / extra keys dynamically
  const extraFields = Object.entries(trademark).filter(([key, val]) => {
    if (!val || typeof val === 'object') return false
    const skip = [
      'Application Number', 'application_number', 'Word Mark', 'trademark_name',
      'Trademark Name', 'TM Applied For', 'Class', 'class_number', 'status', 'Status',
      'Filing Date', 'Date of Application', 'Application Date', 'filing_date',
      'Applicant Name', 'Proprietor Name', 'applicant_name', 'Goods & Services Details',
      'Goods and Services', 'goods_services', 'Document Info', 'documents'
    ]
    return !skip.includes(key)
  })

  return (
    <div className="page-container space-y-6">
      {/* Back Navigation Link */}
      <button
        onClick={onBack}
        className="inline-flex items-center text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
      >
        <ChevronLeftIcon className="w-4 h-4 mr-1" />
        <span>← Back to Trademarks Registry</span>
      </button>

      {/* ================= HERO DETAIL HEADER ================= */}
      <div className="card bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border-0 shadow-xl !p-6 rounded-2xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-mono text-xs font-bold bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-lg border border-indigo-500/30">
                Application #{appNo}
              </span>
              {cls && (
                <span className="badge badge-info text-xs font-bold">
                  Class {cls}
                </span>
              )}
              <span
                className={`badge ${
                  status.toLowerCase().includes('reg')
                    ? 'badge-success'
                    : status.toLowerCase().includes('opp') || status.toLowerCase().includes('obj')
                    ? 'badge-error'
                    : 'badge-info'
                } text-xs font-bold`}
              >
                {status}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {wordMark}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onExportSingleZip(appNo)}
              className="btn-primary !bg-indigo-600 hover:!bg-indigo-500 text-xs flex items-center space-x-1.5 shadow-glow"
            >
              <PdfIcon className="w-4 h-4" />
              <span>Download Documents ZIP</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= METADATA GRID ================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Application Number */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Application Number
          </span>
          <p className="text-base font-mono font-extrabold text-slate-900 mt-1">
            #{appNo}
          </p>
        </div>

        {/* Filing Date */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Filing Date
          </span>
          <p className="text-sm font-bold text-slate-900 mt-1">
            {filingDate || 'Not specified'}
          </p>
        </div>

        {/* TM Type & Mode */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            TM Type / Filing Mode
          </span>
          <p className="text-sm font-bold text-indigo-600 mt-1">
            {tmType} ({filingMode})
          </p>
        </div>

        {/* User Detail / Used Since */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            User / Used Since
          </span>
          <p className="text-sm font-bold text-slate-800 mt-1">
            {usedSince}
          </p>
        </div>
      </div>

      {/* ================= PROPRIETOR & LEGAL DETAILS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Proprietor Card */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-base">Proprietor &amp; Applicant Information</h3>
            <p className="card-desc text-xs">Official intellectual property owner details</p>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Proprietor Name</span>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{proprietor}</p>
            </div>

            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Registered Address</span>
              <p className="text-slate-700 leading-relaxed mt-0.5">{address}</p>
            </div>

            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Registry Office</span>
              <p className="text-slate-800 font-semibold mt-0.5">{office}</p>
            </div>
          </div>
        </div>

        {/* Legal & Attorney Card */}
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-base">Legal Representation &amp; Publication</h3>
            <p className="card-desc text-xs">Attorney and publication registry records</p>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Attorney / Agent Name</span>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{attorney}</p>
            </div>

            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Publication Details</span>
              <p className="text-slate-800 font-bold mt-0.5">
                {publication || 'Under Official Examination / Not Published Yet'}
              </p>
            </div>

            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Valid Upto / Renewal</span>
              <p className="text-indigo-600 font-bold mt-0.5">
                {validUpto || 'Under Examination'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ================= GOODS & SERVICES SPECIFICATION ================= */}
      <div className="card space-y-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="card-title text-base">Goods &amp; Services Description</h3>
            <p className="card-desc text-xs">Official NICE classification scope of registration</p>
          </div>
          {cls && (
            <span className="badge badge-info font-bold text-xs">
              Class {cls}
            </span>
          )}
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
          <p className="text-slate-800 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-medium">
            {goods || 'No specific goods or services description provided in registry entry.'}
          </p>
        </div>
      </div>

      {/* ================= ATTACHED DOCUMENTS & PDF FILES ================= */}
      <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <PdfIcon className="w-5 h-5 text-rose-600" />
            <div>
              <h3 className="card-title text-base">Attached Documents &amp; PDF Vault ({documents.length})</h3>
              <p className="card-desc text-xs">Official PDF documents and gazette downloads for Application #{appNo}</p>
            </div>
          </div>
          <button
            onClick={() => onExportSingleZip(appNo)}
            className="btn-secondary !text-xs !py-1 !px-3 font-bold text-rose-700 border-rose-200 hover:bg-rose-50"
          >
            Download All ZIP
          </button>
        </div>

        {documents.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {documents.map((doc, dIdx) => {
              const docName = typeof doc === 'string' ? doc : doc.filename || doc.name || `Document_${dIdx + 1}.pdf`
              const docTitle = typeof doc === 'object' && doc.title ? doc.title : docName.replace(/\.pdf$/i, '')
              const docUrl = `/api/download/pdf/${appNo}/${encodeURIComponent(docName)}`

              return (
                <div key={dIdx} className="p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between transition-all">
                  <div className="flex items-center space-x-2.5 overflow-hidden">
                    <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                      <PdfIcon className="w-4 h-4" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-slate-900 truncate" title={docTitle}>
                        {docTitle}
                      </p>
                      <span className="text-[10px] text-slate-400 block font-mono truncate">{docName}</span>
                    </div>
                  </div>
                  <a
                    href={docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary !py-1 !px-2.5 !text-[11px] font-bold shrink-0 ml-2 text-rose-600 hover:bg-rose-50 border-rose-200"
                  >
                    View PDF
                  </a>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-6 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
            <p className="mb-2">Document files downloaded during scrape are stored in the local vault.</p>
            <button
              onClick={() => onExportSingleZip(appNo)}
              className="btn-primary !text-xs"
            >
              Export Application Documents (#{appNo})
            </button>
          </div>
        )}
      </div>

      {/* ================= ALL EXTRA EXTRACTED METADATA ================= */}
      {extraFields.length > 0 && (
        <div className="card space-y-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-base">Additional Extracted IP India Attributes</h3>
            <p className="card-desc text-xs">Complete modal popup fields and registry metadata</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {extraFields.map(([k, v]) => (
              <div key={k} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{k}</span>
                <span className="font-semibold text-slate-900 mt-0.5 break-words">{String(v)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
