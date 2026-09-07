/**
 * IP India Scraper Web Dashboard - Enterprise 10+ Year Lead Designer JS Controller
 */

let allResults = [];
let globalLogs = [];
let userPaused = false;

document.addEventListener("DOMContentLoaded", () => {
    // Initial data fetch
    fetchStatus();
    fetchResults();

    // Poll status every 3 seconds
    setInterval(fetchStatus, 3000);
    // Poll results every 5 seconds
    setInterval(fetchResults, 5000);
});

// DYNAMIC SEGMENTED TOGGLE MODE SWITCHING (MANUAL INPUT vs BULK EXCEL UPLOAD)
function switchInputMode(mode) {
    const singleBtn = document.getElementById('toggleSingleBtn');
    const uploadBtn = document.getElementById('toggleUploadBtn');
    const paneSingle = document.getElementById('paneSingle');
    const paneUpload = document.getElementById('paneUpload');

    if (mode === 'single') {
        if (singleBtn) singleBtn.classList.add('active');
        if (uploadBtn) uploadBtn.classList.remove('active');
        if (paneSingle) paneSingle.className = 'input-pane active';
        if (paneUpload) paneUpload.className = 'input-pane hidden';
    } else {
        if (uploadBtn) uploadBtn.classList.add('active');
        if (singleBtn) singleBtn.classList.remove('active');
        if (paneUpload) paneUpload.className = 'input-pane active';
        if (paneSingle) paneSingle.className = 'input-pane hidden';
    }
}

// FETCH SYSTEM STATUS & LOGS
async function fetchStatus() {
    try {
        const res = await fetch('/api/status');
        if (!res.ok) return;
        const data = await res.json();

        // Update KPI Counters
        document.getElementById('kpiTotal').innerText = data.total || 0;
        document.getElementById('kpiCompleted').innerText = data.completed || 0;
        document.getElementById('kpiPending').innerText = data.pending || 0;
        document.getElementById('kpiPdfCount').innerText = data.pdf_count || 0;

        // Update Status Badge & Enable/Disable Buttons
        const badge = document.getElementById('statusBadge');
        const activeAppBadge = document.getElementById('activeAppBadge');
        const btnStart = document.getElementById('btnStart');
        const btnStop = document.getElementById('btnStop');
        const btnUploadStart = document.getElementById('btnUploadStart');

        if (data.is_running && !userPaused) {
            badge.className = 'badge status-running';
            badge.innerHTML = `<span class="status-dot"></span><span class="status-label">Scraping: #${data.current_app}</span>`;
            if (activeAppBadge) activeAppBadge.innerText = `#${data.current_app}`;
            if (btnStart) btnStart.disabled = true;
            if (btnUploadStart) btnUploadStart.disabled = true;
            if (btnStop) btnStop.disabled = false;
        } else {
            badge.className = 'badge status-idle';
            badge.innerHTML = `<span class="status-dot"></span><span class="status-label">System Idle</span>`;
            if (activeAppBadge) activeAppBadge.innerText = `Idle`;
            if (btnStart) btnStart.disabled = false;
            if (btnUploadStart) btnUploadStart.disabled = false;
            if (btnStop) btnStop.disabled = true;
        }

        const uploadQueueCount = document.getElementById('uploadQueueCount');
        if (uploadQueueCount && data.total > 0) {
            uploadQueueCount.innerText = `${data.total} application(s) in queue`;
        }

        // Update Console Logs & Workflow Pipeline Steps
        if (data.logs && data.logs.length > 0) {
            globalLogs = data.logs;
            renderConsoleLogs(document.getElementById('consoleLogs'), data.logs);

            // Also render fullscreen logs if modal is active
            const fullConsoleLogs = document.getElementById('fullConsoleLogs');
            if (fullConsoleLogs && document.getElementById('fullLogModal').classList.contains('active')) {
                renderConsoleLogs(fullConsoleLogs, data.logs);
            }

            updateWorkflowSteps(data.logs);
        }
    } catch (err) {
        console.error("Error fetching status:", err);
    }
}

// RENDER COLOR-CODED HIGH CONTRAST CONSOLE LOGS WITHOUT FLICKERING
function renderConsoleLogs(container, logs) {
    if (!container || !logs || logs.length === 0) return;

    const signature = logs.length + ":" + logs[logs.length - 1];
    if (container._lastLogSignature === signature) {
        return; // Nothing changed, skip DOM re-render to prevent blinking
    }
    container._lastLogSignature = signature;

    const htmlContent = logs.map(log => {
        const text = escapeHtml(log);
        let logClass = "log-info";

        if (text.includes("ERROR") || text.includes("Error") || text.includes("Exception") || text.includes("Failed") || text.includes("🔴")) {
            logClass = "log-error";
        } else if (text.includes("SUCCESS") || text.includes("Successfully") || text.includes("🟢")) {
            logClass = "log-success";
        } else if (text.includes("Warning") || text.includes("WARN") || text.includes("🟡")) {
            logClass = "log-warn";
        }

        return `<div class="log-line ${logClass}">${text}</div>`;
    }).join('');

    const isScrolledNearBottom = (container.scrollHeight - container.scrollTop - container.clientHeight) < 80;
    container.innerHTML = htmlContent;

    if (isScrolledNearBottom) {
        container.scrollTop = container.scrollHeight;
    }
}

// FULLSCREEN LOG MODAL CONTROLS
function openFullLogModal() {
    const fullConsole = document.getElementById('fullConsoleLogs');
    if (fullConsole) {
        fullConsole._lastLogSignature = "";
        renderConsoleLogs(fullConsole, globalLogs);
    }
    document.getElementById('fullLogModal').classList.add('active');
}

function closeFullLogModal() {
    document.getElementById('fullLogModal').classList.remove('active');
}

// DYNAMIC WORKFLOW PIPELINE HIGHLIGHTER (STEPS 1 to 5) WITHOUT FLICKERING
function updateWorkflowSteps(logs) {
    if (!logs || logs.length === 0) return;
    const lastLog = logs[logs.length - 1] || "";
    const signature = logs.length + ":" + lastLog;
    if (updateWorkflowSteps._lastSignature === signature) return;
    updateWorkflowSteps._lastSignature = signature;

    const combinedLogs = logs.join(' ');

    const stepElements = [
        { el: document.getElementById('step1'), match: combinedLogs.includes("Step 1") || combinedLogs.includes("Session") || combinedLogs.includes("antiforgery"), active: lastLog.includes("Step 1") },
        { el: document.getElementById('step2'), match: combinedLogs.includes("Step 2") || combinedLogs.includes("CAPTCHA"), active: lastLog.includes("Step 2") },
        { el: document.getElementById('step3'), match: combinedLogs.includes("Step 3") || combinedLogs.includes("OTP"), active: lastLog.includes("Step 3") },
        { el: document.getElementById('step4'), match: combinedLogs.includes("Step 4") || combinedLogs.includes("Extracting details"), active: lastLog.includes("Step 4") },
        { el: document.getElementById('step5'), match: combinedLogs.includes("Step 5") || combinedLogs.includes("PDF") || combinedLogs.includes("Downloaded") || combinedLogs.includes("Completed"), active: lastLog.includes("Step 5") || lastLog.includes("Completed") }
    ];

    stepElements.forEach(s => {
        if (!s.el) return;
        let targetClass = 'pipeline-step step-idle';
        if (s.active) {
            targetClass = (s.el.id === 'step5' && (lastLog.includes("Completed") || lastLog.includes("Downloaded"))) ? 'pipeline-step step-done' : 'pipeline-step step-active';
        } else if (s.match) {
            targetClass = 'pipeline-step step-done';
        }
        if (s.el.className !== targetClass) {
            s.el.className = targetClass;
        }
    });
}

// FETCH RESULTS TABLE DATA
async function fetchResults() {
    try {
        const res = await fetch('/api/results');
        if (!res.ok) return;
        const data = await res.json();
        allResults = data.results || [];
        filterResultsTable();
    } catch (err) {
        console.error("Error fetching results:", err);
    }
}

// SELECTION STATE MANAGEMENT
let selectedAppNumbers = new Set();

function toggleSelectAll(masterCheckbox) {
    const isChecked = masterCheckbox.checked;
    const checkboxes = document.querySelectorAll('.row-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        const appNo = cb.value;
        if (isChecked) {
            selectedAppNumbers.add(appNo);
        } else {
            selectedAppNumbers.delete(appNo);
        }
    });
    updateSelectionUI();
}

function toggleRowSelection(appNo, isChecked) {
    if (isChecked) {
        selectedAppNumbers.add(String(appNo));
    } else {
        selectedAppNumbers.delete(String(appNo));
    }
    updateSelectionUI();
}

function updateSelectionUI() {
    const totalCount = selectedAppNumbers.size;
    const actionBar = document.getElementById('selectionActionBar');
    const countText = document.getElementById('selectedCountText');
    const masterCheckbox = document.getElementById('selectAllCheckbox');

    if (actionBar && countText) {
        if (totalCount > 0) {
            actionBar.style.display = 'flex';
            countText.innerText = `${totalCount} item(s) selected`;
        } else {
            actionBar.style.display = 'none';
        }
    }

    if (masterCheckbox) {
        const visibleCheckboxes = document.querySelectorAll('.row-checkbox');
        if (visibleCheckboxes.length > 0) {
            const allChecked = Array.from(visibleCheckboxes).every(cb => cb.checked);
            masterCheckbox.checked = allChecked;
        } else {
            masterCheckbox.checked = false;
        }
    }
}

function clearSelection() {
    selectedAppNumbers.clear();
    document.querySelectorAll('.row-checkbox').forEach(cb => cb.checked = false);
    const masterCheckbox = document.getElementById('selectAllCheckbox');
    if (masterCheckbox) masterCheckbox.checked = false;
    updateSelectionUI();
}

// RENDER & FILTER DATA TABLE
function filterResultsTable() {
    const query = document.getElementById('tableSearch').value.toLowerCase().trim();
    const filtered = allResults.filter(item => {
        if (!query) return true;
        const appNo = String(item['Application Number'] || '').toLowerCase();
        const applicant = String(item['Applicant Name'] || '').toLowerCase();
        const status = String(item['status'] || item['Modal Status'] || '').toLowerCase();
        const mark = String(item['TM Applied For'] || item['Modal TM Applied For'] || item['Modal Trade Mark'] || '').toLowerCase();
        return appNo.includes(query) || applicant.includes(query) || status.includes(query) || mark.includes(query);
    });

    const tbody = document.getElementById('tableBody');
    document.getElementById('recordCounter').innerText = `Showing ${filtered.length} of ${allResults.length} records`;

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    <i class="fa-solid fa-box-open"></i>
                    <p>No matching trademark records found.</p>
                </td>
            </tr>`;
        updateSelectionUI();
        return;
    }

    tbody.innerHTML = filtered.map(item => {
        const appNo = escapeHtml(item['Application Number'] || '');
        const applicant = escapeHtml(item['Applicant Name'] || '-');
        const status = escapeHtml(item['status'] || item['Modal Status'] || 'Extracted');
        const filingDate = escapeHtml(item['Filing Date'] || item['Modal Date of Application'] || item['Date of Application'] || '-');
        const mark = escapeHtml(item['TM Applied For'] || item['Modal TM Applied For'] || item['Modal Trade Mark'] || '-');
        const cls = escapeHtml(item['Class'] || item['Modal Class'] || '-');
        const isChecked = selectedAppNumbers.has(String(item['Application Number'] || ''));

        // Document PDFs
        let pdfsHtml = '<span class="text-dim">No docs</span>';
        let hasPdfs = false;
        if (item['Document Info'] && Array.isArray(item['Document Info']) && item['Document Info'].length > 0) {
            hasPdfs = true;
            pdfsHtml = item['Document Info'].map(doc => {
                const docName = escapeHtml(doc.FileName || 'Document');
                const pdfFileName = docName.endsWith('.pdf') ? docName : `${docName}.pdf`;
                return `<a href="/api/download/pdf/${appNo}/${encodeURIComponent(pdfFileName)}" target="_blank" class="pdf-pill" title="View PDF Document">
                            <i class="fa-solid fa-file-pdf"></i> ${docName.substring(0, 14)}...
                        </a>`;
            }).join('');
        }

        const zipBtn = hasPdfs
            ? `<a href="/api/download/pdf-zip/${appNo}" class="btn-action-zip" title="Download all PDFs for #${appNo} as ZIP (folder structure)"><i class="fa-solid fa-file-zipper"></i></a>`
            : '';

        return `
            <tr>
                <td style="text-align: center;">
                    <input type="checkbox" class="row-checkbox" value="${appNo}" ${isChecked ? 'checked' : ''} onchange="toggleRowSelection('${appNo}', this.checked)">
                </td>
                <td><a class="app-link" onclick="openDetailsModal('${appNo}')">#${appNo}</a></td>
                <td><strong>${applicant}</strong></td>
                <td><span class="tag-status tag-done">${status}</span></td>
                <td>${filingDate}</td>
                <td>${mark}</td>
                <td>${cls}</td>
                <td>${pdfsHtml}</td>
                <td style="text-align: center; white-space: nowrap;">
                    <button class="btn-action-eye" onclick="openDetailsModal('${appNo}')" title="View Full Details Modal">
                        <i class="fa-regular fa-eye"></i>
                    </button>
                    ${zipBtn}
                </td>
            </tr>`;
    }).join('');

    updateSelectionUI();
}

// OPEN DETAILED POPUP MODAL
function openDetailsModal(appNo) {
    const item = allResults.find(r => String(r['Application Number']) === String(appNo));
    if (!item) return;

    document.getElementById('modalAppNo').innerText = `Application #${appNo} Full Details`;
    const body = document.getElementById('modalBody');

    let html = '<div class="modal-detail-grid">';
    for (const [key, value] of Object.entries(item)) {
        if (key === 'Document Info') continue;
        const valStr = typeof value === 'object' ? JSON.stringify(value) : String(value || '-');
        html += `<div class="modal-label">${escapeHtml(key)}</div>`;
        html += `<div class="modal-val">${escapeHtml(valStr)}</div>`;
    }
    html += '</div>';

    body.innerHTML = html;
    document.getElementById('detailModal').classList.add('active');
}

function closeModal() {
    document.getElementById('detailModal').classList.remove('active');
}

// SUBMIT SINGLE / MANUAL INPUT NUMBERS & START SCRAPER
async function submitSingleNumbers() {
    const input = document.getElementById('inputAppNumbers');
    const rawVal = input.value.trim();

    // If input is empty, trigger scraper start for existing queue
    if (!rawVal) {
        startScraping();
        return;
    }

    try {
        const res = await fetch('/api/scrape/single', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ numbers: rawVal })
        });

        if (!res.ok) {
            const errText = await res.text();
            console.error(`Server Error (${res.status}):`, errText.substring(0, 150));
            return;
        }

        const data = await res.json();
        if (data.success) {
            input.value = '';
            fetchStatus();
            fetchResults();
        } else {
            console.error(data.message || "Failed to submit numbers.");
        }
    } catch (err) {
        console.error("Error submitting application numbers:", err);
    }
}

// HANDLE BULK EXCEL FILE UPLOAD
async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
        const res = await fetch('/api/scrape/upload', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();

        if (data.success) {
            const uploadQueueCount = document.getElementById('uploadQueueCount');
            if (uploadQueueCount) {
                uploadQueueCount.innerText = `${data.total_queued || 0} application(s) uploaded`;
            }
            fetchStatus();
            fetchResults();
        } else {
            console.error(data.message || "File upload failed.");
        }
    } catch (err) {
        console.error("Error uploading file:", err);
    }
}

// CLEAR ALL DATA & RESET
async function clearAllData() {
    if (!confirm("Are you sure you want to clear ALL scraped records, queue data, and downloaded PDF files?")) {
        return;
    }
    try {
        const btnStart = document.getElementById('btnStart');
        const btnUploadStart = document.getElementById('btnUploadStart');
        const btnStop = document.getElementById('btnStop');
        if (btnStart) btnStart.disabled = false;
        if (btnUploadStart) btnUploadStart.disabled = false;
        if (btnStop) btnStop.disabled = true;

        allResults = [];
        document.getElementById('kpiTotal').innerText = '0';
        document.getElementById('kpiCompleted').innerText = '0';
        document.getElementById('kpiPending').innerText = '0';
        document.getElementById('kpiPdfCount').innerText = '0';
        document.getElementById('tableBody').innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    <i class="fa-solid fa-box-open"></i>
                    <p>No trademark data extracted yet. Enter application numbers above to start!</p>
                </td>
            </tr>`;
        document.getElementById('consoleLogs').innerHTML = '<div class="log-line">[INFO] All data cleared.</div>';

        const res = await fetch('/api/scrape/clear', { method: 'POST' });
        const data = await res.json();

        if (data.success) {
            fetchStatus();
            fetchResults();
        } else {
            console.error(data.message || "Failed to clear data.");
        }
    } catch (err) {
        console.error("Error clearing data:", err);
    }
}

async function validateAndExport(event, format) {
    if (event) event.preventDefault();

    try {
        const res = await fetch('/api/results');
        const data = await res.json();
        const results = Array.isArray(data.results) ? data.results : [];

        if (results.length === 0 && format !== 'pdf-zip') {
            alert('Warning: No trademark data is available to export.');
            return false;
        }

        let exportUrl = '/api/export/excel';
        let defaultFileName = 'Trade_Mark_Details.xlsx';
        let confirmText = `Export all ${results.length} trademark record(s) to EXCEL?`;

        if (format === 'json') {
            exportUrl = '/api/export/json';
            defaultFileName = 'Trade_Mark_Details.json';
            confirmText = `Export all ${results.length} trademark record(s) to JSON?`;
        } else if (format === 'pdf-zip') {
            exportUrl = '/api/export/pdf-zip';
            defaultFileName = 'Trademark_PDFs_All.zip';
            confirmText = `Download all available application PDFs packaged inside per-application folders as a ZIP?`;
        }

        if (confirm(confirmText)) {
            const exportResponse = await fetch(exportUrl);
            if (!exportResponse.ok) {
                const error = await exportResponse.json().catch(() => ({}));
                throw new Error(error.error || `Export failed (HTTP ${exportResponse.status}).`);
            }

            // Extract filename if provided in header
            const disposition = exportResponse.headers.get('Content-Disposition');
            let filename = defaultFileName;
            if (disposition && disposition.includes('filename=')) {
                const match = disposition.match(/filename="?([^";]+)"?/);
                if (match && match[1]) filename = match[1];
            }

            const blob = await exportResponse.blob();
            const downloadUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(downloadUrl);
        }
    } catch (err) {
        alert(err.message || 'Unable to export data. Please try again.');
        console.error('Export failed:', err);
    }

    return false;
}

// EXPORT SELECTED RECORDS (EXCEL / JSON / PDF ZIP)
async function exportSelected(format) {
    if (!selectedAppNumbers || selectedAppNumbers.size === 0) {
        alert('Please select at least one application row using the checkboxes first.');
        return;
    }

    const selectedList = Array.from(selectedAppNumbers);
    const count = selectedList.length;

    let endpoint = '/api/export/excel';
    let defaultFileName = `Trade_Mark_Details_Selected_${count}.xlsx`;

    if (format === 'json') {
        endpoint = '/api/export/json';
        defaultFileName = `Trade_Mark_Details_Selected_${count}.json`;
    } else if (format === 'pdf-zip') {
        endpoint = '/api/export/pdf-zip';
        defaultFileName = `Trademark_PDFs_Selected_${count}_apps.zip`;
    }

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ application_numbers: selectedList })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.error || `Export failed (HTTP ${response.status}).`);
        }

        const disposition = response.headers.get('Content-Disposition');
        let filename = defaultFileName;
        if (disposition && disposition.includes('filename=')) {
            const match = disposition.match(/filename="?([^";]+)"?/);
            if (match && match[1]) filename = match[1];
        }

        const blob = await response.blob();
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(downloadUrl);
    } catch (err) {
        alert(err.message || 'Unable to export selected items. Please try again.');
        console.error('Selected export failed:', err);
    }
}

// CONTROL ACTIONS
async function startScraping() {
    userPaused = false;
    const btnStart = document.getElementById('btnStart');
    const btnStop = document.getElementById('btnStop');
    if (btnStart) btnStart.disabled = true;
    if (btnStop) btnStop.disabled = false;

    const res = await fetch('/api/scrape/start', { method: 'POST' });
    const data = await res.json();
    fetchStatus();
}

async function stopScraping() {
    userPaused = true;
    const btnStart = document.getElementById('btnStart');
    const btnStop = document.getElementById('btnStop');
    const badge = document.getElementById('statusBadge');
    const activeAppBadge = document.getElementById('activeAppBadge');

    if (btnStart) btnStart.disabled = false;
    if (btnStop) btnStop.disabled = true;
    if (badge) {
        badge.className = 'badge status-idle';
        badge.innerHTML = `<span class="status-dot"></span><span class="status-label">System Idle</span>`;
    }
    if (activeAppBadge) activeAppBadge.innerText = 'Idle';

    const res = await fetch('/api/scrape/stop', { method: 'POST' });
    const data = await res.json();
    fetchStatus();
}

// UTILS
function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
