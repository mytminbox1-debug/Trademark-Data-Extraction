import React from 'react'
import {
  ChevronLeftIcon,
  DocumentIcon,
  PdfIcon,
  OfficeIcon,
  CheckIcon,
  ExportIcon,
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
  const filingDate = trademark['Filing Date'] || trademark['Date of Application'] || trademark['Modal Date of Application'] || trademark['Application Date'] || trademark['filing_date']
  const validUpto = trademark['Valid Upto'] || trademark['Modal Valid Upto'] || trademark['Valid Upto/ Renewal Date'] || trademark['valid_upto']
  const proprietor = trademark['Applicant Name'] || trademark['Proprietor Name'] || trademark['Modal Proprietor Name'] || trademark['applicant_name'] || 'N/A'
  const address = trademark['Modal Address'] || trademark['Proprietor Address'] || trademark['Address'] || trademark['address'] || 'N/A'
  const goods = trademark['Modal Goods & Service Details'] || trademark['Goods & Services Details'] || trademark['Goods and Services'] || trademark['goods_services'] || trademark['User Detail']
  const attorney = trademark['Agent Name'] || trademark['Attorney'] || trademark['agent_name'] || 'Self / Direct Filing'
  const filingMode = trademark['Filing Mode'] || trademark['Modal Filing Mode'] || 'e-Filing'
  const tmType = trademark['TM Type'] || trademark['Modal TM Type'] || 'Device / Word'
  const usedSince = trademark['User Detail'] || trademark['Used Since'] || trademark['used_since']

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

  return (
    <div className="page-container space-y-6">
      {/* Back Navigation Link */}
      <button
        onClick={onBack}
        className="inline-flex items-center text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
      >
        <ChevronLeftIcon className="w-4 h-4 mr-1" />
        <span>Back to Trademarks Registry</span>
      </button>

      {/* ================= HERO DETAIL HEADER ================= */}
      <div className="card bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border-0 shadow-xl !p-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-mono text-xs font-bold text-indigo-300">
                Application #{appNo}
              </span>
              {cls && (
                <span className="badge badge-info text-xs font-bold">
                  Class {cls}
                </span>
              )}
              <span className="badge badge-warning text-xs font-bold">
                {office}
              </span>
              <span className="badge badge-success text-xs font-bold">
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

        {/* Valid Upto / Renewal */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Valid Upto / Renewal
          </span>
          <p className="text-sm font-bold text-indigo-600 mt-1">
            {validUpto || 'Under Review / 10 Years'}
          </p>
        </div>

        {/* Used Since */}
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            User / Used Since
          </span>
          <p className="text-sm font-bold text-slate-800 mt-1">
            {usedSince || 'Proposed to be used'}
          </p>
        </div>
      </div>

      {/* ================= PROPRIETOR & LEGAL DETAILS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Proprietor Card */}
        <div className="card space-y-4">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-base">Proprietor &amp; Applicant Information</h3>
            <p className="card-desc text-xs">Official intellectual property owner details</p>
          </div>

          <div className="space-y-3 text-xs">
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
              <p className="text-slate-800 font-semibold mt-0.5">{office} Jurisdiction</p>
            </div>
          </div>
        </div>

        {/* Legal & Attorney Card */}
        <div className="card space-y-4">
          <div className="card-header pb-3 border-b border-slate-100">
            <h3 className="card-title text-base">Legal Representation &amp; Gazette</h3>
            <p className="card-desc text-xs">Attorney and publication registry records</p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <span className="font-bold text-slate-500 uppercase text-[10px] block">Attorney / Agent</span>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{attorney}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="font-bold text-slate-500 uppercase text-[10px] block">Journal Number</span>
                <p className="text-slate-800 font-mono font-bold mt-0.5">
                  {journalNo ? `#${journalNo}` : 'Pending Publication'}
                </p>
              </div>

              <div>
                <span className="font-bold text-slate-500 uppercase text-[10px] block">Journal Date</span>
                <p className="text-slate-800 font-bold mt-0.5">
                  {journalDate || 'N/A'}
                </p>
              </div>
            </div>

            {viennaCode && (
              <div>
                <span className="font-bold text-slate-500 uppercase text-[10px] block">Vienna Code Classification</span>
                <p className="text-slate-800 font-mono font-bold mt-0.5">{viennaCode}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= GOODS & SERVICES SPECIFICATION ================= */}
      <div className="card space-y-4">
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

        <div className="goods-box">
          <p className="text-slate-700 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
            {goods || 'No specific goods or services description provided in registry entry.'}
          </p>
        </div>
      </div>

      {/* ================= ATTACHED DOCUMENTS & PDF FILES ================= */}
      <div className="card space-y-4">
        <div className="card-header pb-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <PdfIcon className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="card-title text-base">Attached Documents &amp; PDF Vault</h3>
              <p className="card-desc text-xs">Official PDF documents and gazette downloads for Application #{appNo}</p>
            </div>
          </div>
          <button
            onClick={() => onExportSingleZip(appNo)}
            className="btn-secondary !text-xs !py-1 !px-3 font-bold"
          >
            Download ZIP
          </button>
        </div>

        {documents.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {documents.map((doc, dIdx) => {
              const docName = typeof doc === 'string' ? doc : doc.name || doc.filename || `Document_${dIdx + 1}.pdf`
              const docUrl = typeof doc === 'object' && doc.url ? doc.url : `/api/download/pdf/${appNo}/${docName}`

              return (
                <div key={dIdx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5 overflow-hidden">
                    <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                      <PdfIcon className="w-4 h-4" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-slate-800 truncate" title={docName}>
                        {docName}
                      </p>
                      <span className="text-[10px] text-slate-400">PDF Document</span>
                    </div>
                  </div>
                  <a
                    href={docUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary !py-1 !px-2.5 !text-[11px] font-bold shrink-0 ml-2"
                  >
                    View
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
              Export Application Documents ({appNo})
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
