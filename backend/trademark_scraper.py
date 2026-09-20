import os
import re
import html
import time
import random
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from requests.adapters import HTTPAdapter
from parsel import Selector
from backend.config import (
    BASE_URL, DATA_DIR,
    DELAY_BETWEEN_STEPS_MIN, DELAY_BETWEEN_STEPS_MAX,
    DELAY_REQUEST_JITTER_MIN, DELAY_REQUEST_JITTER_MAX,
    USER_AGENT_POOL,
)
from backend.captcha_solver import solve_math_captcha, rsa_encrypt
from backend.auth_handler import load_or_refresh_cookies


def log_message(msg: str, app_no: str = None, username: str = ""):
    try:
        print(msg)
    except Exception:
        pass
    try:
        from backend.app import log_message as _log_msg
        _log_msg(msg, app_no=app_no, username=username)
    except Exception:
        pass


def check_stop_requested(username: str = ""):
    try:
        from backend.app import check_stop_requested as _chk
        _chk(username=username)
    except Exception as e:
        if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
            raise e


class TrademarkScraper:
    def __init__(self, session: requests.Session = None, username: str = ""):
        self.session = session or requests.Session()
        # High performance connection pool with bounded retries to prevent socket stalls
        adapter = HTTPAdapter(pool_connections=20, pool_maxsize=20, max_retries=1)
        self.session.mount('https://', adapter)
        self.session.mount('http://', adapter)
        self.username = username
        self._search_mode_initialized = False
        self.headers = {
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Connection': 'keep-alive',
            'User-Agent': random.choice(USER_AGENT_POOL),
        }

    def _check_stop(self):
        check_stop_requested(username=self.username)

    def _log(self, msg: str, app_no: str = None):
        log_message(msg, app_no=app_no, username=self.username)

    def _human_delay(self):
        """Small random jitter before each HTTP request to mimic human browsing."""
        delay = random.uniform(DELAY_REQUEST_JITTER_MIN, DELAY_REQUEST_JITTER_MAX)
        time.sleep(delay)

    def _step_delay(self, step_name: str = ""):
        """Lightweight delay between steps to maintain connection stability."""
        delay = random.uniform(DELAY_BETWEEN_STEPS_MIN, DELAY_BETWEEN_STEPS_MAX)
        time.sleep(delay)

    def _ensure_session(self, force_refresh: bool = False):
        self._check_stop()
        load_or_refresh_cookies(self.session, self.headers, username=self.username, force_refresh=force_refresh)

    def select_search_mode(self, force: bool = False) -> bool:
        """
        Posts Location=National to ViewRegisterForm to initialize search session.
        Caches state to avoid redundant round-trips on every application.
        """
        if self._search_mode_initialized and not force:
            return True
        try:
            self._check_stop()
            self._ensure_session()
            self._log("[INFO] 🔵 Step 1: Initializing HTTP Session & National Mode Token...")
            self._human_delay()
            res_ereg = self.session.get(f"{BASE_URL}/TradeMarkApplication/eregister", headers=self.headers, timeout=(8, 25))
            token_match = re.search(r'name="AntiforgeryToken".*?value="(.*?)"', res_ereg.text)
            if token_match:
                token_ereg = token_match.group(1)
                headers_form = self.headers.copy()
                headers_form["Content-Type"] = "application/x-www-form-urlencoded"
                self._human_delay()
                self.session.post(
                    f"{BASE_URL}/TradeMarkApplication/ViewRegisterForm",
                    headers=headers_form,
                    data={"Location": "National", "AntiforgeryToken": token_ereg},
                    timeout=(8, 25)
                )
                self._search_mode_initialized = True
                return True
        except Exception as e:
            if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
                raise e
            self._log(f"[WARNING] 🟡 Failed to set National search mode: {e}")
        return False

    def get_antiforgery_token(self, retry_on_fail: bool = True) -> str:
        self._check_stop()
        self._ensure_session()
        self._human_delay()
        try:
            res = self.session.get(f"{BASE_URL}/TradeMarkApplication/ViewRegistered", headers=self.headers, timeout=(8, 25))
            token_match = re.search(r'name="AntiforgeryToken".*?value="(.*?)"', res.text)
            if token_match:
                return token_match.group(1)
        except Exception as e:
            if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
                raise e

        # If token not found on first attempt, retry with forced search mode or fresh session
        if retry_on_fail:
            self._log("[INFO] 🔵 Refreshing search mode & session tokens...")
            self.select_search_mode(force=True)
            try:
                res = self.session.get(f"{BASE_URL}/TradeMarkApplication/ViewRegistered", headers=self.headers, timeout=(8, 25))
                token_match = re.search(r'name="AntiforgeryToken".*?value="(.*?)"', res.text)
                if token_match:
                    return token_match.group(1)
            except Exception as e:
                if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
                    raise e

            # Server-side session expired - force fresh authentication
            self._log("[WARNING] 🟡 Server-side session expired. Re-authenticating...")
            self._ensure_session(force_refresh=True)
            self.select_search_mode(force=True)
            res = self.session.get(f"{BASE_URL}/TradeMarkApplication/ViewRegistered", headers=self.headers, timeout=(10, 30))
            token_match = re.search(r'name="AntiforgeryToken".*?value="(.*?)"', res.text)
            if token_match:
                return token_match.group(1)

        raise ValueError("AntiforgeryToken not found on ViewRegistered page.")

    def solve_captcha(self) -> str:
        self._check_stop()
        self._ensure_session()
        self._log("[INFO] 🔵 Step 2: Fetching & Solving Arithmetic CAPTCHA...")
        self._human_delay()
        res = self.session.get(f"{BASE_URL}/TradeMarkApplication/GetCaptcha", headers=self.headers, timeout=(8, 25))
        question = res.json().get("question", "")
        answer = solve_math_captcha(question)
        self._log(f"[SUCCESS] 🟢 CAPTCHA Solved: '{question}' -> Answer: {answer}")
        return answer

    def get_public_key(self) -> str:
        if hasattr(self, "_cached_public_key") and self._cached_public_key:
            return self._cached_public_key
        self._check_stop()
        self._ensure_session()
        self._human_delay()
        res = self.session.get(f"{BASE_URL}/Crypto/GetPublicKey", headers=self.headers, timeout=(8, 25))
        key = res.text.strip()
        if key:
            self._cached_public_key = key
        return key

    def validate_captcha(self, answer: str, public_key: str):
        self._check_stop()
        self._ensure_session()
        encrypted = rsa_encrypt(answer, public_key)
        payload = {"encryptedData": encrypted}
        self._human_delay()
        res = self.session.post(f"{BASE_URL}/TradeMarkApplication/ValidateCaptchaAjax", headers=self.headers, json=payload, timeout=(8, 25))
        if not res.json().get("success"):
            raise ValueError("CAPTCHA validation failed.")

    def store_application(self, app_no: str, public_key: str):
        self._check_stop()
        self._ensure_session()
        encrypted = rsa_encrypt(app_no, public_key)
        payload = {"encryptedData": encrypted}
        self._human_delay()
        res = self.session.post(f"{BASE_URL}/TradeMarkApplication/StoreSessionDataEncrypted", headers=self.headers, json=payload, timeout=(8, 25))
        if not res.json().get("success"):
            raise ValueError("Store application session failed.")

    def track_click(self):
        self._check_stop()
        self._ensure_session()
        self._human_delay()
        self.session.post(f"{BASE_URL}/Home/TrackClick", headers=self.headers, json={}, timeout=(8, 20))

    def submit_form(self, token: str, captcha_answer: str, app_no: str) -> str:
        self._check_stop()
        self._ensure_session()
        self._log(f"[INFO] 🔵 Step 3: Submitting Search Request for Application #{app_no}...", app_no)
        form_data = {
            "ApplicationNumber": str(app_no),
            "CaptchModel.CaptchaAnswer": captcha_answer,
            "__Invariant": "CaptchModel.CaptchaAnswer",
            "AntiforgeryToken": token
        }
        headers_form = self.headers.copy()
        headers_form["Content-Type"] = "application/x-www-form-urlencoded"
        self._human_delay()
        res = self.session.post(f"{BASE_URL}/TradeMarkApplication/ViewRegistration", headers=headers_form, data=form_data, timeout=(10, 35))
        return res.text

    def _get_safe_tab_token(self) -> str:
        """Safely extracts TabToken without throwing CookieConflictError."""
        token = next((c.value for c in self.session.cookies if c.name == "TabToken"), "")
        if not token:
            token = self.headers.get("Tab-Token", "")
        return token

    def extract_modal_details(self, res_html: str, antiforgery_token: str = "") -> dict:
        """
        Scrapes all detailed fields from the application details modal popup.
        """
        try:
            check_stop_requested()
            doc_token_match = re.search(r"onclick=\"ViewAppDetails\('([^']+)'\)\"", res_html)
            if not doc_token_match:
                doc_token_match = re.search(r'onclick="ViewAppDetails\(\'([^\']+)\'\)"', res_html)
            if not doc_token_match:
                self._log("[WARNING] 🟡 Modal: ViewAppDetails token not found in response HTML")
                return {}

            det_token = html.unescape(doc_token_match.group(1))
            tab_token_val = self._get_safe_tab_token()

            # Find RequestVerificationToken in response HTML
            req_verif_token = antiforgery_token
            m_rvt = re.search(r'name=["\'](?:__RequestVerificationToken|AntiforgeryToken)["\'][^>]*value=["\']([^"\']+)["\']', res_html)
            if not m_rvt:
                m_rvt = re.search(r'value=["\']([^"\']+)["\'][^>]*name=["\'](?:__RequestVerificationToken|AntiforgeryToken)["\']', res_html)
            if m_rvt:
                req_verif_token = m_rvt.group(1)

            headers_form = {
                'Accept': '*/*',
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Origin': 'https://tmrsearch.ipindia.gov.in',
                'Tab-Token': tab_token_val,
                'RequestVerificationToken': req_verif_token,
                'User-Agent': self.headers['User-Agent'],
                'X-Requested-With': 'XMLHttpRequest',
            }

            self._human_delay()
            res = self.session.post(f"{BASE_URL}/RegisteredTM/Details", headers=headers_form, data={'token': det_token}, timeout=(10, 30))
            if res.status_code != 200 or not res.text.strip():
                res = self.session.post(f"{BASE_URL}/RegisteredTM/ViewAppDetails", headers=headers_form, data={'token': det_token}, timeout=(10, 30))
            if res.status_code != 200:
                self._log(f"[WARNING] 🟡 Modal Details API returned status {res.status_code}")
                return {}

            sel = Selector(res.text)
            modal_data = {}

            # Strategy 1: Try class/style-based selectors (structured tables)
            label_xpath = '//table[contains(@class,"table")]//td[contains(@class,"label")]|//table[contains(@class,"table")]//td[contains(@style,"font-weight:bold")]|//table//td[contains(@style,"font-weight:bold")]|//table//td[contains(@style,"font-weight: bold")]'
            for td in sel.xpath(label_xpath):
                label_raw = td.xpath('string(.)').get("").strip()
                label_clean = re.sub(r'[\r\n\t:]+', ' ', label_raw).strip()
                if not label_clean:
                    continue
                val_td = td.xpath('following-sibling::td[1]')
                if val_td:
                    val_raw = val_td.xpath('string(.)').get("").strip()
                    val_clean = re.sub(r'[\r\n\t]+', ' ', val_raw).strip()
                    if label_clean and val_clean:
                        modal_data[f"Modal {label_clean}"] = val_clean

            # Strategy 2: Fallback - iterate all tr rows
            if not modal_data:
                for tr in sel.xpath('//table//tr'):
                    tds = tr.xpath('.//td')
                    if len(tds) >= 2:
                        label_raw = tds[0].xpath('string(.)').get("").strip()
                        label_clean = re.sub(r'[\r\n\t:]+', ' ', label_raw).strip()
                        val_raw = tds[1].xpath('string(.)').get("").strip()
                        val_clean = re.sub(r'[\r\n\t]+', ' ', val_raw).strip()
                        if label_clean and val_clean and len(label_clean) < 60:
                            modal_data[f"Modal {label_clean}"] = val_clean

            if modal_data:
                self._log(f"[SUCCESS] 🟢 Step 4: Extracted {len(modal_data)} modal popup fields.")
            return modal_data
        except Exception as e:
            if "paused" in str(e):
                raise e
            self._log(f"[WARNING] 🟡 Could not extract modal details: {e}")
            return {}

    def extract_and_download_documents(self, doc_tokens: list, app_no: str, res_html: str = "", antiforgery_token: str = "") -> list:
        """
        Fetches document list and downloads all related PDFs into data/<app_no>/documents/
        """
        if not doc_tokens:
            self._log(f"[INFO] 🔵 No document tokens found for #{app_no}", app_no)
            return []

        try:
            check_stop_requested()
            doc_token = doc_tokens[0]
            tab_token_val = self._get_safe_tab_token()

            # Find RequestVerificationToken in response HTML
            req_verif_token = antiforgery_token
            if res_html:
                m_rvt = re.search(r'name=["\'](?:__RequestVerificationToken|AntiforgeryToken)["\'][^>]*value=["\']([^"\']+)["\']', res_html)
                if not m_rvt:
                    m_rvt = re.search(r'value=["\']([^"\']+)["\'][^>]*name=["\'](?:__RequestVerificationToken|AntiforgeryToken)["\']', res_html)
                if m_rvt:
                    req_verif_token = m_rvt.group(1)

            headers_form = {
                'Accept': '*/*',
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'Origin': 'https://tmrsearch.ipindia.gov.in',
                'Tab-Token': tab_token_val,
                'RequestVerificationToken': req_verif_token,
                'User-Agent': self.headers['User-Agent'],
                'X-Requested-With': 'XMLHttpRequest',
            }

            self._human_delay()
            endpoints_to_try = [
                f"{BASE_URL}/RegisteredTM/GetDocumentsDetails",
                f"{BASE_URL}/RegisteredTM/UploadedDocuments",
                f"{BASE_URL}/RegisteredTM/ViewUploadedDocuments",
                f"{BASE_URL}/RegisteredTM/Documents",
            ]

            res = None
            for ep in endpoints_to_try:
                try:
                    candidate_res = self.session.post(ep, headers=headers_form, data={'token': doc_token}, timeout=(10, 30))
                    if candidate_res.status_code == 200 and ("<table" in candidate_res.text.lower() or "document" in candidate_res.text.lower()):
                        res = candidate_res
                        break
                except Exception:
                    continue

            if res is None or res.status_code != 200:
                self._log(f"[WARNING] 🟡 Documents API returned no valid table for #{app_no}", app_no)
                return []

            sel = Selector(res.text)
            all_rows = sel.xpath('//table[@class="document-table"]//tr').getall()
            if not all_rows:
                all_rows = sel.xpath('//table[contains(@class,"table")]//tr').getall()
            if not all_rows:
                all_rows = sel.xpath('//table//tr').getall()

            if not all_rows:
                self._log(f"[WARNING] 🟡 No document table rows found for #{app_no}.", app_no)
                return []

            doc_records = []
            valid_rows = []
            for row in all_rows:
                row_sel = Selector(row)
                if row_sel.xpath('.//th').get():
                    continue
                name_elem = row_sel.xpath('.//td[2]//text()').get()
                if not name_elem or "Document description" in name_elem or "Sr No" in name_elem:
                    continue
                name = name_elem.strip()
                doc_date_elem = row_sel.xpath('.//td[3]//text()').get()
                doc_date = doc_date_elem.strip() if doc_date_elem else ""

                link_elem = (
                    row_sel.xpath('.//td[4]//a/@href').get() or
                    row_sel.xpath('.//td[last()]//a/@href').get() or
                    row_sel.xpath('.//a[contains(text(),"View") or contains(text(),"view")]/@href').get() or
                    row_sel.xpath('.//a/@href').get()
                )

                onclick_elem = (
                    row_sel.xpath('.//td[4]//a/@onclick').get() or
                    row_sel.xpath('.//td[last()]//a/@onclick').get() or
                    row_sel.xpath('.//a/@onclick').get() or
                    row_sel.xpath('.//input/@onclick').get()
                )

                link_str = (link_elem or "").strip()
                if not link_str or link_str.startswith("javascript:") or link_str == "#":
                    if onclick_elem:
                        url_match = re.search(r"['\"]([^'\"]+\.pdf[^'\"]*)['\"]", onclick_elem, re.IGNORECASE)
                        if not url_match:
                            url_match = re.search(r"\(['\"]([^'\"]+)['\"]\)", onclick_elem)
                        if url_match:
                            link_str = url_match.group(1).strip()

                if not link_str or link_str.startswith("javascript:") or link_str == "#":
                    continue

                if link_str.startswith("http"):
                    doc_url = link_str
                elif link_str.startswith("/estatus"):
                    doc_url = f"https://tmrsearch.ipindia.gov.in{link_str}"
                elif link_str.startswith("/"):
                    doc_url = f"{BASE_URL}{link_str}"
                else:
                    if "RegisteredTM" in link_str:
                        doc_url = f"{BASE_URL}/{link_str}"
                    else:
                        doc_url = f"{BASE_URL}/RegisteredTM/{link_str}"

                valid_rows.append({
                    "name": name,
                    "date": doc_date,
                    "url": doc_url
                })

            if not valid_rows:
                self._log(f"[WARNING] 🟡 No valid document download links found for #{app_no}.", app_no)
                return []

            download_dir = os.path.join(DATA_DIR, str(app_no), "documents")
            os.makedirs(download_dir, exist_ok=True)

            self._log(f"[INFO] 🔵 Step 5: Fast parallel downloading {len(valid_rows)} document(s) for #{app_no}...", app_no)

            doc_records = []
            # Concurrency limit of 2 prevents IP India from throttling or timing out large PDF streams
            max_workers = min(len(valid_rows), 2) if len(valid_rows) > 0 else 1

            with ThreadPoolExecutor(max_workers=max_workers) as executor:
                futures = {
                    executor.submit(self._download_single_document, doc_item, download_dir, app_no, headers_form): doc_item
                    for doc_item in valid_rows
                }
                for future in as_completed(futures):
                    try:
                        record = future.result()
                        if record:
                            doc_records.append(record)
                    except Exception as ex:
                        if "paused" in str(ex) or "ScraperStoppedException" in type(ex).__name__:
                            raise ex
                        self._log(f"[WARNING] 🟡 Document download worker error: {ex}", app_no)

            # Preserve chronological/table order in final document list
            url_order = {item["url"]: idx for idx, item in enumerate(valid_rows)}
            doc_records.sort(key=lambda r: url_order.get(r.get("Url", ""), 0))

            return doc_records

        except Exception as e:
            if "paused" in str(e):
                raise e
            msg = f"[WARNING] 🟡 Failed to extract documents for #{app_no}: {e}"
            self._log(msg, str(app_no))
            return []

    def _download_single_document(self, doc_item: dict, download_dir: str, app_no: str, headers_form: dict) -> dict:
        """
        Reliable high-speed single document downloader with 64KB chunk streaming,
        180s read timeout, and automatic retry for large PDFs.
        """
        check_stop_requested()
        doc_name = doc_item["name"]
        doc_date = doc_item["date"]
        doc_url = doc_item["url"]

        clean_filename = re.sub(r'[\\/*?:"<>|]', "_", doc_name)
        if not clean_filename.lower().endswith(".pdf"):
            clean_filename += ".pdf"
        file_path = os.path.join(download_dir, clean_filename)

        # Skip re-downloading if already present and valid PDF
        if os.path.exists(file_path) and os.path.getsize(file_path) > 500:
            with open(file_path, "rb") as chk_fp:
                header = chk_fp.read(1024)
                if header.startswith(b"%PDF-") or b"%PDF-" in header:
                    mb_size = os.path.getsize(file_path) / (1024 * 1024)
                    size_str = f"{mb_size:.1f} MB" if mb_size >= 1.0 else f"{os.path.getsize(file_path) / 1024:.0f} KB"
                    self._log(f"[INFO] 📄 Already downloaded: '{clean_filename}' ({size_str})", app_no)
                    return {
                        "FileName": doc_name,
                        "Timestamp": doc_date,
                        "Type": "application/pdf",
                        "Url": doc_url
                    }
                else:
                    try:
                        os.remove(file_path)
                    except Exception:
                        pass

        self._log(f"[INFO] 📄 Downloading: '{clean_filename}'...", app_no)
        download_success = False
        downloaded_bytes = 0
        content_type = "application/pdf"

        # 64KB chunk streaming keeps network sockets active and prevents ReadTimeout on slow gov servers
        chunk_size = 65536
        # Generous timeout: 30s connection, 180s read to comfortably stream 20MB+ files
        dl_timeout = (30, 180)

        get_headers = self.headers.copy()
        get_headers['Referer'] = f"{BASE_URL}/TradeMarkApplication/UploadedDocuments"

        for attempt in range(1, 4):
            try:
                check_stop_requested()
                with self.session.get(doc_url, stream=True, headers=get_headers, timeout=dl_timeout) as doc_res:
                    if doc_res.status_code == 200:
                        downloaded_bytes = 0
                        with open(file_path, "wb") as fp:
                            for chunk in doc_res.iter_content(chunk_size=chunk_size):
                                if chunk:
                                    fp.write(chunk)
                                    downloaded_bytes += len(chunk)
                        if downloaded_bytes > 500 and os.path.exists(file_path):
                            with open(file_path, "rb") as chk_fp:
                                head_bytes = chk_fp.read(1024)
                                if head_bytes.startswith(b"%PDF-") or b"%PDF-" in head_bytes:
                                    download_success = True
                                    content_type = "application/pdf"
                                    break
                                else:
                                    # Corrupted HTML error page from server
                                    try:
                                        os.remove(file_path)
                                    except Exception:
                                        pass
                    if attempt == 1 and not download_success:
                        # Fallback to POST
                        with self.session.post(doc_url, stream=True, headers=headers_form, timeout=dl_timeout) as doc_post_res:
                            if doc_post_res.status_code == 200:
                                downloaded_bytes = 0
                                with open(file_path, "wb") as fp:
                                    for chunk in doc_post_res.iter_content(chunk_size=chunk_size):
                                        if chunk:
                                            fp.write(chunk)
                                            downloaded_bytes += len(chunk)
                                if downloaded_bytes > 500 and os.path.exists(file_path):
                                    with open(file_path, "rb") as chk_fp:
                                        head_bytes = chk_fp.read(1024)
                                        if head_bytes.startswith(b"%PDF-") or b"%PDF-" in head_bytes:
                                            download_success = True
                                            content_type = "application/pdf"
                                            break
                                        else:
                                            try:
                                                os.remove(file_path)
                                            except Exception:
                                                pass
            except Exception as dl_err:
                if "paused" in str(dl_err) or "ScraperStoppedException" in type(dl_err).__name__:
                    raise dl_err
                # Remove partially downloaded/corrupt file before retrying
                if os.path.exists(file_path):
                    try:
                        os.remove(file_path)
                    except Exception:
                        pass
                self._log(f"[WARNING] 🟡 Attempt {attempt}/3 error downloading '{clean_filename}': {dl_err}", app_no)
                time.sleep(attempt * 1.5)

        if download_success:
            mb_size = downloaded_bytes / (1024 * 1024)
            size_str = f"{mb_size:.1f} MB" if mb_size >= 1.0 else f"{downloaded_bytes / 1024:.0f} KB"
            self._log(f"[SUCCESS] 🟢 Downloaded: '{clean_filename}' ({size_str})", app_no)

            # Persist to database so Render restart never loses this original PDF
            try:
                with open(file_path, "rb") as fp_db:
                    pdf_blob = fp_db.read()
                    if len(pdf_blob) > 100:
                        from backend.database import save_scraped_document_binary
                        save_scraped_document_binary(app_no, clean_filename, doc_name, pdf_blob)
            except Exception as dbe:
                self._log(f"[WARNING] 🟡 Failed to persist PDF to database: {dbe}", app_no)

            return {
                "FileName": doc_name,
                "Timestamp": doc_date,
                "Type": content_type,
                "Url": doc_url
            }
        else:
            self._log(f"[WARNING] 🟡 Failed to download '{clean_filename}' for #{app_no}", app_no)
            return None

    def scrape_trademark(self, app_no: str) -> dict:
        """
        Orchestrates full scraping pipeline for a trademark application number.
        Extracts all available fields directly from the main results table.
        """
        check_stop_requested()
        # Rotate User-Agent for each new application to reduce fingerprinting
        self.headers['User-Agent'] = random.choice(USER_AGENT_POOL)
        self._ensure_session()
        self.select_search_mode()

        self._step_delay("fetching antiforgery token")
        check_stop_requested()
        token = self.get_antiforgery_token()

        self._step_delay("solving CAPTCHA")
        captcha = self.solve_captcha()
        public_key = self.get_public_key()

        self._step_delay("validating CAPTCHA")
        check_stop_requested()
        self.validate_captcha(captcha, public_key)
        self.store_application(app_no, public_key)
        self.track_click()

        self._step_delay("submitting search form")
        check_stop_requested()
        res_html = self.submit_form(token, captcha, app_no)
        sel = Selector(res_html)

        # ---- Extract from main results table ----
        # Table: class="nav-justified table table-bordered"
        # Columns: [1]TradeMarkNo [2]DateOfApp [3]Class [4]FilingMode [5]TradeMark [6]TMType [7]UserDetail [8]Publication [9]ValidUpto [10]ProprietorName
        main_row = sel.xpath('//div[@class="table-responsive"]//table[contains(@class,"nav-justified")]//tr[2]')
        if not main_row:
            main_row = sel.xpath('//table[contains(@class,"nav-justified") and contains(@class,"table-bordered")]//tr[2]')

        def _td(n):
            return (main_row.xpath(f'.//td[{n}]//text()').getall() or [''])
        def _td_text(n):
            return ' '.join(t.strip() for t in _td(n) if t.strip())

        app_no_extracted = main_row.xpath('.//td[1]//a/text()').get('').strip() or str(app_no)
        filing_date      = _td_text(2)
        class_no         = _td_text(3)
        filing_mode      = _td_text(4)
        tm_applied_for   = _td_text(5)
        tm_type          = _td_text(6)
        user_detail      = _td_text(7)
        publication      = _td_text(8)
        valid_upto       = _td_text(9)
        proprietor_name  = _td_text(10)

        # Status from first nav-justified table (Status: row)
        status_text = sel.xpath('//table[@class="nav-justified"]//tr[contains(., "Status:")]//span[contains(@style, "color:red")]/text()').get("").strip()
        if not status_text:
            status_text = sel.xpath('//table[@class="nav-justified"]//tr[contains(., "Status")]//span[contains(@style, "color:red")]/text()').get("").strip()
        if not status_text:
            status_text = sel.xpath('//span[contains(text(),"Status")]/following-sibling::span/text()').get("").strip()
        if not status_text:
            status_text = "Under Examination"

        data = {
            "Application Number": app_no_extracted,
            "Applicant Name": proprietor_name,
            "status": status_text,
            "Filing Date": filing_date,
            "Class": class_no,
            "TM Applied For": tm_applied_for,
            "TM Type": tm_type,
            "Filing Mode": filing_mode,
            "User Detail": user_detail,
            "Publication Details": publication,
            "Valid Upto": valid_upto,
        }

        self._log(f"[INFO] 🔵 Step 4: Extracted main table data - Class: {class_no}, TM: {tm_applied_for}, Applicant: {proprietor_name[:30] if proprietor_name else 'N/A'}", app_no)

        # ---- Extract modal details via ViewAppDetails ----
        self._step_delay("extracting modal details")
        check_stop_requested()
        modal_details = self.extract_modal_details(res_html, token)
        data.update(modal_details)

        # ---- Extract and download documents ----
        # Support all button variations: UploadedDocuments, Documents, ViewUploadedDocuments, etc.
        self._step_delay("fetching documents")
        check_stop_requested()

        doc_token_matches = []
        # 1. XPath search on elements containing Document in text, value, or onclick
        for onclick_val in sel.xpath('//*[contains(@value, "Document") or contains(text(), "Document") or contains(@onclick, "Document") or contains(@onclick, "document")]/@onclick').getall():
            m = re.search(r"\(['\"]?([^'\")\s]+)['\"]?\)", onclick_val)
            if m:
                doc_token_matches.append(m.group(1))

        # 2. Comprehensive Regex patterns across the entire HTML
        doc_patterns = [
            r"onclick=[\"'][A-Za-z0-9_]*Document[A-Za-z0-9_]*\(['\"]([^'\"]+)['\"]\)",
            r"onclick=[\"']UploadedDocuments\(['\"]([^'\"]+)['\"]\)",
            r"onclick=[\"']Documents\(['\"]([^'\"]+)['\"]\)",
            r"onclick=[\"']ViewUploadedDocuments\(['\"]([^'\"]+)['\"]\)",
            r"onclick=[\"']ViewDocuments\(['\"]([^'\"]+)['\"]\)",
            r"onclick=[\"']GetDocumentsDetails\(['\"]([^'\"]+)['\"]\)",
        ]
        for pat in doc_patterns:
            matches = re.findall(pat, res_html, re.IGNORECASE)
            if matches:
                doc_token_matches.extend(matches)

        # Deduplicate while preserving order & decode HTML entities
        seen_tokens = set()
        doc_tokens = []
        for t in doc_token_matches:
            unescaped = html.unescape(t.strip())
            if unescaped and unescaped not in seen_tokens:
                seen_tokens.add(unescaped)
                doc_tokens.append(unescaped)

        self._log(f"[INFO] 🔵 Document tokens found: {len(doc_tokens)}", app_no)

        doc_records = self.extract_and_download_documents(doc_tokens, app_no, res_html, token)

        if not data.get("Application Number") or data.get("Application Number") == "0":
            data["Application Number"] = str(app_no)

        data["Document Info"] = doc_records
        return data
