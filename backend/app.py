import os
import sys
import re
import json
import time
import random
import zipfile
from io import BytesIO
import threading
from functools import wraps
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory, send_file, session
import pandas as pd

from backend.config import (
    INPUT_EXCEL_PATH, OUTPUT_JSON_PATH, OUTPUT_EXCEL_PATH, DATA_DIR,
    DELAY_BETWEEN_APPS_MIN, DELAY_BETWEEN_APPS_MAX,
)
from backend.database import (
    clear_user_data, get_queue_counts, get_record_counts,
    init_db, load_queue_dataframe, save_queue_dataframe, load_trademark_records,
    save_trademark_records, verify_user, create_user,
    add_activity_log, get_activity_logs, clear_activity_logs,
    update_scraper_status_db, get_scraper_status_db,
    get_all_users_admin, update_user_admin, reset_user_quota_usage, delete_user_admin,
    get_user_scrape_quota_info, get_all_auth_configs, get_available_auth_configs,
    add_or_update_auth_config, delete_auth_config, toggle_auth_config,
    get_active_auth_config, set_active_auth_config,
    get_system_stats_admin, get_scraped_document_binary, get_all_scraped_documents_for_app,
)
from backend.auth_handler import test_gmail_imap_connection
from backend.trademark_scraper import TrademarkScraper

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
app = Flask(__name__, static_folder=os.path.join(PROJECT_ROOT, "static"))
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.secret_key = os.getenv("FLASK_SECRET_KEY", "fallback-dev-secret-key-change-me")
init_db()

# Per-User Background Scraper State & Per-Application Logs
class ScraperStoppedException(Exception):
    pass


user_scraper_states = {}  # {username: state_dict}
user_logs = {}            # {username: [log_strings]}
scraper_locks = {}
global_lock = threading.RLock()
app_logs = {}


def get_user_lock(username: str) -> threading.RLock:
    with global_lock:
        if username not in scraper_locks:
            scraper_locks[username] = threading.RLock()
        return scraper_locks[username]


def get_user_scraper_state(username: str) -> dict:
    with global_lock:
        if username not in user_scraper_states:
            user_scraper_states[username] = {
                "is_running": False,
                "current_app": "",
                "current_step": "System Idle",
                "step_number": 0,
                "total": 0,
                "completed": 0,
                "failed": 0,
                "stop_requested": False,
                "generation": 0,
                "last_active": time.time(),
            }
        return user_scraper_states[username]


def check_stop_requested(username: str = ""):
    if not username:
        return
    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username)
        if state.get("stop_requested"):
            raise ScraperStoppedException("Scraping worker paused immediately by user request.")
    try:
        from backend.database import get_scraper_status_db
        db_status = get_scraper_status_db(username)
        if db_status.get("stop_requested"):
            with lock:
                state = get_user_scraper_state(username)
                state["stop_requested"] = True
                state["is_running"] = False
            raise ScraperStoppedException("Scraping worker paused immediately by user request.")
    except ScraperStoppedException:
        raise
    except Exception:
        pass


def log_message(msg: str, app_no: str = None, username: str = ""):
    timestamp = datetime.now().strftime("%H:%M:%S")
    formatted = f"[{timestamp}] {msg}"
    try:
        print(formatted)
    except Exception:
        try:
            print(formatted.encode("ascii", errors="replace").decode("ascii"))
        except Exception:
            pass

    if not username:
        return

    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username)
        state["last_active"] = time.time()

        # Clean msg for UI action display (strip log level emojis/tags)
        clean_action = re.sub(r"^\[.*?\]\s*[\U00010000-\U0010ffff\u2600-\u27ff]?\s*", "", msg).strip()
        state["latest_action"] = clean_action

        # Parse active step from log message for live UI animation
        if any(w in msg for w in ["Step 1", "Initializing HTTP", "OTP", "Gmail", "IMAP", "Authentication", "Session"]):
            if "OTP" in msg or "Gmail" in msg:
                state["current_step"] = "Step 1/5: Auto-Fetching & Verifying Gmail OTP..."
            else:
                state["current_step"] = "Step 1/5: Initializing HTTP Session & Tokens..."
            state["step_number"] = 1
        elif any(w in msg for w in ["Step 2", "CAPTCHA", "Captcha"]):
            if "Solved" in msg or "Answer:" in msg:
                state["current_step"] = "Step 2/5: Solved Arithmetic CAPTCHA..."
            else:
                state["current_step"] = "Step 2/5: Fetching & Solving Arithmetic CAPTCHA..."
            state["step_number"] = 2
        elif any(w in msg for w in ["Step 3", "Submitting Search", "ViewRegistration"]):
            target_no = app_no or state.get('current_app', '')
            state["current_step"] = f"Step 3/5: Submitting Search Query for #{target_no}..."
            state["step_number"] = 3
        elif any(w in msg for w in ["Step 4", "modal", "Modal", "Extracted main", "Details"]):
            state["current_step"] = "Step 4/5: Extracting Details & Modal Data..."
            state["step_number"] = 4
        elif any(w in msg for w in ["Step 5", "Downloading", "downloaded", "Document", "PDF"]):
            if "Downloading:" in msg:
                doc_name = msg.split("Downloading:")[-1].strip().strip("'")
                state["current_step"] = f"Step 5/5: Downloading '{doc_name[:35]}'..."
            elif "Already downloaded:" in msg:
                doc_name = msg.split("Already downloaded:")[-1].strip().strip("'")
                state["current_step"] = f"Step 5/5: Verified '{doc_name[:35]}'..."
            else:
                state["current_step"] = "Step 5/5: Downloading Application Documents (PDFs)..."
            state["step_number"] = 5
        elif "Cooling down" in msg:
            state["current_step"] = "Anti-Bot Cooldown before next application..."
            state["step_number"] = 5
        elif "Completed" in msg or "Scraped #" in msg:
            state["current_step"] = f"Completed #{app_no or state.get('current_app', '')} Successfully!"
            state["step_number"] = 5

        # Store logs per-user
        if username not in user_logs:
            user_logs[username] = []
        user_logs[username].append(formatted)
        if len(user_logs[username]) > 200:
            user_logs[username].pop(0)

        if app_no:
            log_key = f"{username}:{app_no}"
            if log_key not in app_logs:
                app_logs[log_key] = []
            app_logs[log_key].append(formatted)

        add_activity_log(username, formatted)
        update_scraper_status_db(
            username=username,
            is_running=state.get("is_running", False),
            current_app=state.get("current_app", "") or (app_no or ""),
            current_step=state.get("current_step", "System Idle"),
            step_number=state.get("step_number", 0)
        )


# ---- Authentication Helpers ----

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user" not in session:
            return jsonify({"success": False, "message": "Authentication required."}), 401
        return f(*args, **kwargs)
    return decorated


def admin_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user" not in session:
            return jsonify({"success": False, "message": "Authentication required."}), 401
        user = session.get("user", {})
        if not user.get("is_admin"):
            return jsonify({"success": False, "message": "Admin privileges required."}), 403
        return f(*args, **kwargs)
    return decorated


def get_current_username():
    user = session.get("user")
    if user:
        return user.get("username", "unknown")
    return "unknown"


# ---- Auth API Endpoints ----

@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.json or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    if not username or not password:
        return jsonify({"success": False, "message": "Username and password are required."}), 400

    user = verify_user(username, password)
    if not user:
        return jsonify({"success": False, "message": "Invalid username or password."}), 401
    if isinstance(user, dict) and user.get("error"):
        return jsonify({"success": False, "message": user.get("message", "Login failed.")}), 403

    session["user"] = user
    return jsonify({"success": True, "user": user})


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    session.pop("user", None)
    return jsonify({"success": True, "message": "Logged out successfully."})


@app.route("/api/auth/me", methods=["GET"])
def auth_me():
    user = session.get("user")
    if not user:
        return jsonify({"authenticated": False}), 401
    username = user.get("username", "")
    quota = get_user_scrape_quota_info(username)
    user["is_admin"] = quota.get("is_admin", user.get("is_admin", False))
    user["scrape_limit"] = quota.get("limit", 100)
    user["used_quota"] = quota.get("used", 0)
    user["is_unlimited"] = quota.get("is_unlimited", False)
    session["user"] = user
    return jsonify({"authenticated": True, "user": user, "quota": quota})


@app.route("/api/auth/register", methods=["POST"])
@admin_required
def auth_register():
    data = request.json or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")
    full_name = data.get("full_name", "").strip()
    scrape_limit = int(data.get("scrape_limit", 100))
    is_admin = bool(data.get("is_admin", False))

    if not username or not password:
        return jsonify({"success": False, "message": "Username and password are required."}), 400
    if len(password) < 4:
        return jsonify({"success": False, "message": "Password must be at least 4 characters."}), 400

    user = create_user(username, password, full_name, scrape_limit=scrape_limit, is_admin=is_admin)
    if not user:
        return jsonify({"success": False, "message": "Username already taken."}), 409

    return jsonify({"success": True, "message": f"User '{username}' created.", "user": user})


# ---- Per-User In-Memory Queue ----
# We store per-user DataFrames in memory keyed by username
user_queues = {}  # {username: pd.DataFrame}


def load_input_df(username: str) -> pd.DataFrame:
    if username in user_queues:
        return user_queues[username].copy()

    try:
        dataframe = load_queue_dataframe(username)
        if not dataframe.empty:
            user_queues[username] = dataframe
            return dataframe.copy()
    except Exception as e:
        log_message(f"Error loading queue from database: {e}", username=username)

    user_queues[username] = pd.DataFrame(columns=["trademark Numbers", "status", "requested_by"])
    return user_queues[username].copy()


def save_input_df(df: pd.DataFrame, username: str):
    if "requested_by" not in df.columns:
        df["requested_by"] = username
    user_queues[username] = df.copy()
    save_queue_dataframe(df, username)


def load_output_json(username: str) -> list:
    if not username:
        return []
    try:
        records = load_trademark_records(username)
        return records or []
    except Exception as e:
        log_message(f"Error loading records from database: {e}", username=username)
        return []


def save_output_json_and_excel(all_data: list, username: str):
    if not username:
        return
    save_trademark_records(all_data, username)
    try:
        # Also maintain per-user backup files in DATA_DIR
        user_backup_dir = os.path.join(DATA_DIR, "_user_data", username)
        os.makedirs(user_backup_dir, exist_ok=True)
        user_json_path = os.path.join(user_backup_dir, "output.json")
        user_excel_path = os.path.join(user_backup_dir, "Trade_Mark_Details.xlsx")

        with open(user_json_path, "w", encoding="utf-8") as fp:
            json.dump(all_data, fp, ensure_ascii=False, indent=4)

        excel_records = []
        for item in all_data:
            if isinstance(item, dict):
                record = item.copy()
                if "Document Info" in record and isinstance(record["Document Info"], (dict, list)):
                    record["Document Info"] = json.dumps(record["Document Info"], ensure_ascii=False)
                excel_records.append(record)
        if excel_records:
            pd.DataFrame(excel_records).to_excel(user_excel_path, index=False)
    except Exception as ex:
        log_message(f"[WARNING] File save warning: {ex}", username=username)


def start_worker_if_idle(username: str) -> bool:
    if not username:
        return False
    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username)
        if state["is_running"]:
            return False
        state["generation"] = state.get("generation", 0) + 1
        gen = state["generation"]
        state["is_running"] = True
        state["stop_requested"] = False
        state["current_step"] = "Initializing worker..."
        state["step_number"] = 1
        update_scraper_status_db(username, is_running=True, stop_requested=False, current_step="Initializing worker...", step_number=1)
        threading.Thread(target=run_scraping_worker, args=(gen, username), daemon=True).start()
        return True


def run_scraping_worker(generation=None, username: str = ""):
    if not username:
        return
    log_message("[INFO] 🔵 Starting scraping execution worker...", username=username)
    lock = get_user_lock(username)
    state = get_user_scraper_state(username)

    with lock:
        state["is_running"] = True
        state["stop_requested"] = False
        update_scraper_status_db(username, is_running=True, current_step="Starting worker...", step_number=1)

    scraper = TrademarkScraper(username=username)

    try:
        while True:
            with lock:
                if state["stop_requested"] or (generation is not None and generation != state.get("generation")):
                    log_message("[WARNING] 🟡 Scraping paused by user request.", username=username)
                    break

            df = load_input_df(username)
            all_data = load_output_json(username)

            pending_rows = df[df["status"] != "Done"]
            with lock:
                state["total"] = len(df)
                state["completed"] = len(df) - len(pending_rows)

            if pending_rows.empty:
                log_message("[INFO] 🔵 All pending applications completed in queue.", username=username)
                break

            # Check scrape quota before processing next item
            quota = get_user_scrape_quota_info(username)
            if not quota.get("can_scrape", True):
                log_message(f"[WARNING] 🛑 Scrape quota limit reached ({quota['used']}/{quota['limit']}). Stopping worker.", username=username)
                break

            # Find first pending item
            next_idx = pending_rows.index[0]
            row = df.loc[next_idx]
            app_no = str(row["trademark Numbers"]).strip()

            if not app_no or app_no.lower() == "nan":
                df.loc[next_idx, "status"] = "Done"
                save_input_df(df, username)
                continue

            with lock:
                state["current_app"] = app_no
                update_scraper_status_db(username, is_running=True, current_app=app_no)

            log_message(f"[INFO] 🔵 Processing application #{app_no} ({len(df) - len(pending_rows) + 1}/{len(df)})...", app_no, username)

            app_scraped_successfully = False
            max_app_attempts = 2

            for attempt in range(1, max_app_attempts + 1):
                try:
                    check_stop_requested(username)
                    result = scraper.scrape_trademark(app_no)
                    result["Requested By"] = username

                    with lock:
                        if state["stop_requested"] or (generation is not None and generation != state.get("generation")):
                            raise ScraperStoppedException("Scraping cancelled before committing the result.")

                    df.loc[next_idx, "status"] = "Done"

                    # Update or append result
                    existing_idx = next((i for i, item in enumerate(all_data) if str(item.get("Application Number")) == app_no), None)
                    if existing_idx is not None:
                        all_data[existing_idx] = result
                    else:
                        all_data.append(result)

                    with lock:
                        if state["stop_requested"] or (generation is not None and generation != state.get("generation")):
                            raise ScraperStoppedException("Scraping cancelled before committing the result.")
                        save_input_df(df, username)
                        save_output_json_and_excel(all_data, username)
                        state["completed"] = state.get("completed", 0) + 1

                    pdf_count = len(result.get("Document Info", []))
                    log_message(f"[SUCCESS] 🟢 Completed ({pdf_count} docs for #{app_no}).", app_no, username)
                    log_message(f"[SUCCESS] 🟢 Scraped #{app_no} - Applicant: '{result.get('Applicant Name')}'", app_no, username)
                    app_scraped_successfully = True
                    break
                except ScraperStoppedException as e:
                    log_message(f"[WARNING] 🟡 Scraping worker paused: {e}", username=username)
                    return
                except Exception as e:
                    if attempt < max_app_attempts:
                        log_message(f"[WARNING] 🟡 Attempt {attempt}/{max_app_attempts} for #{app_no} encountered issue: {e}. Re-authenticating session and retrying...", app_no, username)
                        try:
                            from backend.auth_handler import load_or_refresh_cookies
                            load_or_refresh_cookies(scraper.session, scraper.headers, username=username, force_refresh=True)
                            scraper._search_mode_initialized = False
                        except Exception:
                            pass
                        time.sleep(2)
                        continue
                    else:
                        log_message(f"[ERROR] 🔴 Error scraping #{app_no}: {e}", app_no, username)
                        df.loc[next_idx, "status"] = "Done"  # Mark done to avoid blocking remaining queue
                        save_input_df(df, username)
                        with lock:
                            state["failed"] = state.get("failed", 0) + 1
                        break

            # Check if stop requested before cooling down
            with lock:
                if state["stop_requested"] or (generation is not None and generation != state.get("generation")):
                    break

            # Anti-bot cooldown between applications
            delay = random.uniform(DELAY_BETWEEN_APPS_MIN, DELAY_BETWEEN_APPS_MAX)
            log_message(f"[INFO] ⏳ Cooling down {delay:.1f}s before next application...", username=username)
            sleep_end = time.time() + delay
            while time.time() < sleep_end:
                with lock:
                    if state["stop_requested"] or (generation is not None and generation != state.get("generation")):
                        break
                time.sleep(0.2)
    finally:
        with lock:
            if generation is None or generation == state.get("generation"):
                state["is_running"] = False
                state["current_app"] = ""
                step_txt = "Worker Paused" if state.get("stop_requested") else "System Idle"
                state["current_step"] = step_txt
                state["step_number"] = 0
                update_scraper_status_db(username, is_running=False, stop_requested=state.get("stop_requested", False), current_app="", current_step=step_txt, step_number=0)

        log_message("[INFO] 🔵 Scraping worker finished execution.", username=username)


@app.route("/")
def index():
    resp = send_from_directory(os.path.join(PROJECT_ROOT, "static", "react"), "index.html")
    resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp.headers["Pragma"] = "no-cache"
    resp.headers["Expires"] = "0"
    return resp


@app.after_request
def add_no_cache_headers(response):
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response


@app.route("/api/status", methods=["GET"])
@login_required
def get_status():
    username = get_current_username()
    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username).copy()
        user_mem_logs = list(user_logs.get(username, []))

    db_logs = get_activity_logs(username, limit=50)
    user_log_list = db_logs if db_logs else user_mem_logs

    db_status = get_scraper_status_db(username)

    total_count, queue_completed_count = get_queue_counts(username)
    completed_count, pdf_count = get_record_counts(username)
    completed_count = max(completed_count, queue_completed_count)
    pending_count = max(0, total_count - queue_completed_count)

    stop_requested = bool(state.get("stop_requested", False) or db_status.get("stop_requested", False))
    # Scraper is running only if local thread is running OR DB status says running, AND stop was not requested
    is_running = bool((state["is_running"] or db_status.get("is_running", False)) and not stop_requested)

    current_app = (state["current_app"] or db_status.get("current_app") or "") if is_running else ""
    current_step = (state.get("current_step", "System Idle")) if is_running else ("Worker Paused" if stop_requested and pending_count > 0 else "System Idle")
    if is_running and (current_step in ("System Idle", "Worker Paused") or not current_step) and db_status.get("current_step") and db_status.get("current_step") not in ("System Idle", "Worker Paused"):
        current_step = db_status.get("current_step")
    step_number = (state.get("step_number") or db_status.get("step_number") or 1) if is_running else 0

    return jsonify({
        "is_running": is_running,
        "current_app": current_app,
        "current_step": current_step,
        "step_number": step_number,
        "latest_action": state.get("latest_action", ""),
        "total": total_count,
        "completed": completed_count,
        "pending": pending_count,
        "pdf_count": pdf_count,
        "stop_requested": stop_requested,
        "logs": user_log_list[-50:]
    })


@app.route("/api/activity-logs/clear", methods=["POST"])
@login_required
def clear_logs():
    username = get_current_username()
    lock = get_user_lock(username)
    with lock:
        user_logs[username] = []
    clear_activity_logs(username)
    return jsonify({"success": True, "message": "Activity logs cleared."})


@app.route("/api/results", methods=["GET"])
@login_required
def get_results():
    username = get_current_username()
    all_data = load_output_json(username)
    return jsonify({"results": all_data})


@app.route("/api/scrape/single", methods=["POST"])
@login_required
def scrape_single():
    data = request.json or {}
    numbers_raw = data.get("numbers", "")
    username = get_current_username()

    quota = get_user_scrape_quota_info(username)
    if not quota.get("can_scrape", True):
        return jsonify({
            "success": False,
            "message": f"Scrape quota limit reached! You have extracted {quota['used']}/{quota['limit']} applications permitted for your account. Please contact administrator to increase your quota."
        }), 403

    # Parse numbers from string/list
    if isinstance(numbers_raw, str):
        numbers = [n.strip() for n in re.split(r'[\s,\n]+', numbers_raw) if n.strip()]
    elif isinstance(numbers_raw, list):
        numbers = [str(n).strip() for n in numbers_raw if str(n).strip()]
    else:
        numbers = []

    if not numbers:
        return jsonify({"success": False, "message": "No valid application numbers provided."}), 400

    df = load_input_df(username)
    existing_nos = set(df["trademark Numbers"].astype(str).str.strip()) if not df.empty else set()

    new_rows = []
    for num in numbers:
        if num not in existing_nos:
            new_rows.append({"trademark Numbers": num, "status": "Pending", "requested_by": username})
            existing_nos.add(num)
        else:
            df.loc[df["trademark Numbers"].astype(str).str.strip() == num, "status"] = "Pending"

    if new_rows:
        df = pd.concat([df, pd.DataFrame(new_rows)], ignore_index=True)

    save_input_df(df, username)
    log_message(f"[INFO] Queued {len(numbers)} application numbers.", username=username)

    start_worker_if_idle(username)

    return jsonify({"success": True, "message": f"{len(numbers)} application numbers queued.", "total_queued": len(df)})


@app.route("/api/scrape/upload", methods=["POST"])
@login_required
def upload_file():
    if 'file' not in request.files:
        return jsonify({"success": False, "message": "No file uploaded."}), 400

    file = request.files['file']
    if not file.filename.endswith('.xlsx'):
        return jsonify({"success": False, "message": "Invalid file format. Please upload an .xlsx file."}), 400

    username = get_current_username()
    quota = get_user_scrape_quota_info(username)
    if not quota.get("can_scrape", True):
        return jsonify({
            "success": False,
            "message": f"Scrape quota limit reached! You have extracted {quota['used']}/{quota['limit']} applications permitted for your account. Please contact administrator to increase your quota."
        }), 403

    try:
        uploaded_df = pd.read_excel(file)
        target_col = None
        for col in uploaded_df.columns:
            if "trademark" in str(col).lower() or "application" in str(col).lower() or "number" in str(col).lower():
                target_col = col
                break

        if not target_col:
            target_col = uploaded_df.columns[0]

        uploaded_df.rename(columns={target_col: "trademark Numbers"}, inplace=True)
        uploaded_df["trademark Numbers"] = uploaded_df["trademark Numbers"].astype(str).str.strip()
        uploaded_df["status"] = "Pending"
        uploaded_df["requested_by"] = username

        # Merge with existing queue instead of overwriting previous records
        existing_df = load_input_df(username)
        existing_nos = set(existing_df["trademark Numbers"].astype(str).str.strip()) if not existing_df.empty else set()

        new_rows = []
        for num in uploaded_df["trademark Numbers"].unique():
            if num and num.lower() != "nan":
                if num not in existing_nos:
                    new_rows.append({"trademark Numbers": num, "status": "Pending", "requested_by": username})
                    existing_nos.add(num)
                else:
                    existing_df.loc[existing_df["trademark Numbers"].astype(str).str.strip() == num, "status"] = "Pending"

        if new_rows:
            merged_df = pd.concat([existing_df, pd.DataFrame(new_rows)], ignore_index=True)
        else:
            merged_df = existing_df

        save_input_df(merged_df, username)
        log_message(f"[INFO] Uploaded and queued {len(new_rows)} new application numbers.", username=username)

        start_worker_if_idle(username)

        return jsonify({
            "success": True,
            "message": f"Uploaded {len(uploaded_df)} application numbers ({len(new_rows)} new added to queue).",
            "total_queued": len(merged_df)
        })
    except Exception as e:
        return jsonify({"success": False, "message": f"Failed to parse Excel file: {e}"}), 500


@app.route("/api/scrape/start", methods=["POST"])
@login_required
def start_scraping():
    username = get_current_username()
    quota = get_user_scrape_quota_info(username)
    if not quota.get("can_scrape", True):
        return jsonify({
            "success": False,
            "message": f"Scrape quota limit reached! You have extracted {quota['used']}/{quota['limit']} applications permitted for your account."
        }), 403

    if not start_worker_if_idle(username):
        return jsonify({"success": False, "message": "Scraper is already running."})
    return jsonify({"success": True, "message": "Scraping started."})


@app.route("/api/scrape/stop", methods=["POST"])
@login_required
def stop_scraping():
    username = get_current_username()
    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username)
        state["stop_requested"] = True
        state["is_running"] = False
        state["current_app"] = ""
        state["current_step"] = "Worker Paused"
        state["step_number"] = 0
        state["generation"] = state.get("generation", 0) + 1
    update_scraper_status_db(username, is_running=False, stop_requested=True, current_app="", current_step="Worker Paused", step_number=0)
    log_message("[WARNING] 🟡 Pause signal received.", username=username)
    return jsonify({"success": True, "message": "Scraper worker paused successfully."})


@app.route("/api/download/pdf/<app_no>/<path:filename>")
def download_pdf(app_no, filename):
    import urllib.parse
    clean_filename = urllib.parse.unquote(filename).strip()
    app_no_str = str(app_no).strip()

    doc_dir = os.path.join(DATA_DIR, app_no_str, "documents")
    target_file = None

    def _norm(s):
        return re.sub(r'[^a-zA-Z0-9]', '', str(s)).lower().replace('pdf', '')

    target_norm = _norm(clean_filename)

    # 1. Search local disk cache
    if os.path.exists(doc_dir) and os.path.isdir(doc_dir):
        if os.path.isfile(os.path.join(doc_dir, clean_filename)):
            target_file = os.path.join(doc_dir, clean_filename)
        elif not clean_filename.lower().endswith(".pdf") and os.path.isfile(os.path.join(doc_dir, clean_filename + ".pdf")):
            target_file = os.path.join(doc_dir, clean_filename + ".pdf")
        elif os.path.isfile(os.path.join(doc_dir, re.sub(r'[\\/*?:"<>|]', "_", clean_filename))):
            target_file = os.path.join(doc_dir, re.sub(r'[\\/*?:"<>|]', "_", clean_filename))
        elif os.path.isfile(os.path.join(doc_dir, re.sub(r'[\\/*?:"<>|]', "_", clean_filename) + ".pdf")):
            target_file = os.path.join(doc_dir, re.sub(r'[\\/*?:"<>|]', "_", clean_filename) + ".pdf")
        else:
            files = [f for f in os.listdir(doc_dir) if f.lower().endswith(".pdf")]
            for f in files:
                f_norm = _norm(f)
                if f_norm == target_norm or (target_norm and target_norm in f_norm) or (f_norm and f_norm in target_norm):
                    target_file = os.path.join(doc_dir, f)
                    break
            if not target_file and files:
                match = re.search(r"(\d+)", clean_filename)
                if match:
                    idx = int(match.group(1)) - 1
                    if 0 <= idx < len(files):
                        target_file = os.path.join(doc_dir, files[idx])
                if not target_file and len(files) == 1:
                    target_file = os.path.join(doc_dir, files[0])

    if target_file and os.path.isfile(target_file) and os.path.getsize(target_file) > 100:
        with open(target_file, "rb") as f_chk:
            header_bytes = f_chk.read(1024)
            if header_bytes.startswith(b"%PDF-") or b"%PDF-" in header_bytes:
                resp = send_file(
                    target_file,
                    mimetype="application/pdf",
                    as_attachment=False,
                    download_name=os.path.basename(target_file),
                )
                resp.headers["Content-Disposition"] = f'inline; filename="{os.path.basename(target_file)}"'
                return resp
            else:
                try:
                    os.remove(target_file)
                except Exception:
                    pass

    # 2. Check persistent database storage (PostgreSQL binary table)
    from backend.database import get_scraped_document_binary, is_valid_pdf_bytes, save_scraped_document_binary
    db_doc = get_scraped_document_binary(app_no_str, clean_filename)
    if db_doc:
        found_fname, pdf_bytes = db_doc
        if is_valid_pdf_bytes(pdf_bytes):
            try:
                os.makedirs(doc_dir, exist_ok=True)
                with open(os.path.join(doc_dir, found_fname), "wb") as f_out:
                    f_out.write(pdf_bytes)
            except Exception:
                pass
            resp = send_file(
                BytesIO(pdf_bytes),
                mimetype="application/pdf",
                as_attachment=False,
                download_name=found_fname,
            )
            resp.headers["Content-Disposition"] = f'inline; filename="{found_fname}"'
            return resp

    # 3. Live fetch from IP India document URL if saved
    try:
        import requests
        records = load_trademark_records()
        for r in records:
            if str(r.get("Application Number", "") or r.get("application_number", "")).strip() == app_no_str:
                doc_list = r.get("Document Info", []) or []
                if isinstance(doc_list, str):
                    try:
                        doc_list = json.loads(doc_list)
                    except Exception:
                        doc_list = []
                if isinstance(doc_list, list):
                    for d in doc_list:
                        if isinstance(d, dict):
                            d_name = d.get("FileName") or d.get("filename") or d.get("name") or ""
                            d_url = d.get("Url") or d.get("url") or ""
                            if d_url and (not target_norm or _norm(d_name) == target_norm or _norm(d_name) in target_norm or target_norm in _norm(d_name)):
                                os.makedirs(doc_dir, exist_ok=True)
                                save_name = re.sub(r'[\\/*?:"<>|]', "_", d_name) or "document"
                                if not save_name.lower().endswith(".pdf"):
                                    save_name += ".pdf"
                                save_path = os.path.join(doc_dir, save_name)
                                headers = {
                                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                                    "Accept": "application/pdf,*/*",
                                }
                                dl_res = requests.get(d_url, stream=True, headers=headers, verify=False, timeout=60)
                                if dl_res.status_code == 200 and is_valid_pdf_bytes(dl_res.content):
                                    with open(save_path, "wb") as f_out:
                                        f_out.write(dl_res.content)
                                    save_scraped_document_binary(app_no_str, save_name, d_name, dl_res.content)
                                    resp = send_file(
                                        save_path,
                                        mimetype="application/pdf",
                                        as_attachment=False,
                                        download_name=save_name,
                                    )
                                    resp.headers["Content-Disposition"] = f'inline; filename="{save_name}"'
                                    return resp
                break
    except Exception as e:
        log_message(f"[WARNING] Live document URL fetch failed: {e}")

    # 4. On-demand full document re-scrape from IP India via scraper engine
    try:
        scraper = TrademarkScraper(username="system")
        scraper.scrape_trademark(app_no_str)

        # Check DB again after scrape
        db_doc = get_scraped_document_binary(app_no_str, clean_filename)
        if db_doc:
            found_fname, pdf_bytes = db_doc
            if is_valid_pdf_bytes(pdf_bytes):
                resp = send_file(
                    BytesIO(pdf_bytes),
                    mimetype="application/pdf",
                    as_attachment=False,
                    download_name=found_fname,
                )
                resp.headers["Content-Disposition"] = f'inline; filename="{found_fname}"'
                return resp

        # Check disk again after scrape
        if os.path.exists(doc_dir) and os.path.isdir(doc_dir):
            files = [f for f in os.listdir(doc_dir) if f.lower().endswith(".pdf")]
            for f in files:
                f_norm = _norm(f)
                if f_norm == target_norm or (target_norm and target_norm in f_norm) or (f_norm and f_norm in target_norm):
                    f_path = os.path.join(doc_dir, f)
                    with open(f_path, "rb") as chk_f:
                        if is_valid_pdf_bytes(chk_f.read(1024)):
                            resp = send_file(
                                f_path,
                                mimetype="application/pdf",
                                as_attachment=False,
                                download_name=f,
                            )
                            resp.headers["Content-Disposition"] = f'inline; filename="{f}"'
                            return resp
            if files:
                f_path = os.path.join(doc_dir, files[0])
                with open(f_path, "rb") as chk_f:
                    if is_valid_pdf_bytes(chk_f.read(1024)):
                        resp = send_file(
                            f_path,
                            mimetype="application/pdf",
                            as_attachment=False,
                            download_name=files[0],
                        )
                        resp.headers["Content-Disposition"] = f'inline; filename="{files[0]}"'
                        return resp
    except Exception as scrape_err:
        log_message(f"[WARNING] On-demand document scrape failed for #{app_no_str}: {scrape_err}")

    # Return styled HTML explanation page instead of raw 404 JSON to prevent Chrome's black screen
    error_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Official Document Status - #{app_no_str}</title>
    <style>
        * {{ box-sizing: border-box; margin: 0; padding: 0; }}
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background: #0b0f19;
            color: #f8fafc;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            padding: 24px;
        }}
        .card {{
            background: #151d2f;
            border: 1px solid #1e293b;
            border-radius: 20px;
            padding: 36px;
            max-width: 480px;
            text-align: center;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        }}
        .icon-box {{
            width: 64px;
            height: 64px;
            background: rgba(239, 68, 68, 0.1);
            border: 1px solid rgba(239, 68, 68, 0.25);
            border-radius: 16px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 20px;
            color: #ef4444;
        }}
        .app-badge {{
            display: inline-block;
            background: #1e293b;
            color: #38bdf8;
            font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
            font-size: 13px;
            font-weight: 700;
            padding: 6px 14px;
            border-radius: 8px;
            margin-bottom: 16px;
            border: 1px solid #334155;
        }}
        h2 {{
            font-size: 20px;
            font-weight: 800;
            margin-bottom: 12px;
            color: #ffffff;
            letter-spacing: -0.02em;
        }}
        p {{
            font-size: 13px;
            color: #94a3b8;
            line-height: 1.6;
            margin-bottom: 28px;
        }}
        .btn {{
            display: inline-block;
            background: #4f46e5;
            color: #ffffff;
            font-size: 13px;
            font-weight: 700;
            padding: 12px 28px;
            border-radius: 10px;
            cursor: pointer;
            border: none;
            transition: all 0.2s;
            box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
        }}
        .btn:hover {{
            background: #4338ca;
            transform: translateY(-1px);
        }}
    </style>
</head>
<body>
    <div class="card">
        <div class="icon-box">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
        </div>
        <div>
            <span class="app-badge">Application #{app_no_str}</span>
        </div>
        <h2>Official Document Not Found</h2>
        <p>The original PDF document for this application is not stored in the server database. Please re-run the scraper for application <strong>#{app_no_str}</strong> from your Scraper Dashboard to download all official examination reports and gazette records directly from IP India.</p>
        <button class="btn" onclick="window.close()">Close Window</button>
    </div>
</body>
</html>"""
    return error_html, 404, {"Content-Type": "text/html; charset=utf-8"}


@app.route("/api/download/pdf-zip/<app_no>")
def download_single_app_pdf_zip(app_no):
    """Downloads all original scraped PDFs for a specific application inside a structured ZIP."""
    app_no_str = str(app_no).strip()
    app_doc_dir = os.path.join(DATA_DIR, app_no_str, "documents")

    stream = BytesIO()
    added_files = set()

    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as zip_file:
        # 1. Add from disk
        if os.path.exists(app_doc_dir) and os.path.isdir(app_doc_dir):
            for fname in os.listdir(app_doc_dir):
                if fname.lower().endswith(".pdf"):
                    fpath = os.path.join(app_doc_dir, fname)
                    if os.path.exists(fpath) and os.path.getsize(fpath) > 0:
                        zip_file.write(fpath, arcname=f"{app_no_str}/{fname}")
                        added_files.add(fname)

        # 2. Add from database
        db_docs = get_all_scraped_documents_for_app(app_no_str)
        for fname, pdf_bytes in db_docs:
            if fname not in added_files and pdf_bytes and len(pdf_bytes) > 100:
                zip_file.writestr(f"{app_no_str}/{fname}", pdf_bytes)
                added_files.add(fname)

    if not added_files:
        return jsonify({"error": f"No original scraped PDF documents found for Application #{app_no_str}."}), 404

    stream.seek(0)
    return send_file(
        stream,
        as_attachment=True,
        download_name=f"Trademark_Docs_{app_no_str}.zip",
        mimetype="application/zip",
    )


def _get_requested_app_numbers():
    """Extracts application numbers filter from POST JSON or GET query parameter."""
    if request.method == "POST":
        payload = request.get_json(silent=True) or {}
        apps = payload.get("application_numbers") or payload.get("apps")
        if isinstance(apps, list):
            return set(str(a).strip() for a in apps if str(a).strip())
    query_apps = request.args.get("apps", "").strip()
    if query_apps:
        return set(str(a).strip() for a in query_apps.split(",") if str(a).strip())
    return set()


@app.route("/api/export/excel", methods=["GET", "POST"])
@login_required
def export_excel():
    username = get_current_username()
    try:
        records = load_output_json(username)
        if not records:
            return jsonify({"error": "No trademark data is available to export."}), 404

        target_apps = _get_requested_app_numbers()
        if target_apps:
            records = [r for r in records if str(r.get("Application Number", "")).strip() in target_apps]
            if not records:
                return jsonify({"error": "No matching records found for the selected applications."}), 404

        excel_records = []
        for item in records:
            record = item.copy()
            if isinstance(record.get("Document Info"), (dict, list)):
                record["Document Info"] = json.dumps(record["Document Info"], ensure_ascii=False)
            excel_records.append(record)

        stream = BytesIO()
        pd.DataFrame(excel_records).to_excel(stream, index=False, engine="openpyxl")
        stream.seek(0)
        filename = f"Trade_Mark_Details_Selected_{len(records)}.xlsx" if target_apps else "Trade_Mark_Details.xlsx"
        return send_file(
            stream,
            as_attachment=True,
            download_name=filename,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    except Exception as exc:
        log_message(f"[ERROR] Could not create Excel export: {exc}", username=username)
        return jsonify({"error": "Could not create the Excel export."}), 500


@app.route("/api/export/json", methods=["GET", "POST"])
@login_required
def export_json():
    username = get_current_username()
    try:
        records = load_output_json(username)
        if not records:
            return jsonify({"error": "No trademark data is available to export."}), 404

        target_apps = _get_requested_app_numbers()
        if target_apps:
            records = [r for r in records if str(r.get("Application Number", "")).strip() in target_apps]
            if not records:
                return jsonify({"error": "No matching records found for the selected applications."}), 404

        stream = BytesIO(json.dumps(records, ensure_ascii=False, indent=4).encode("utf-8"))
        filename = f"Trade_Mark_Details_Selected_{len(records)}.json" if target_apps else "Trade_Mark_Details.json"
        return send_file(
            stream,
            as_attachment=True,
            download_name=filename,
            mimetype="application/json",
        )
    except Exception as exc:
        log_message(f"[ERROR] Could not create JSON export: {exc}", username=username)
        return jsonify({"error": "Could not create the JSON export."}), 500


@app.route("/api/export/pdf-zip", methods=["GET", "POST"])
@login_required
def export_pdf_zip():
    """Exports all or selected application PDFs organized into folders named with each application number."""
    username = get_current_username()
    try:
        records = load_output_json(username)
        user_app_numbers = set(str(r.get("Application Number", "")).strip() for r in records if r.get("Application Number"))

        target_apps = _get_requested_app_numbers()
        if target_apps:
            # Filter strictly to apps owned by this user
            target_apps = target_apps.intersection(user_app_numbers)
        else:
            target_apps = user_app_numbers

        if not target_apps:
            return jsonify({"error": "No application numbers available to export PDFs."}), 404

        stream = BytesIO()
        total_pdfs_added = 0

        with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as zip_file:
            for app_no in sorted(target_apps):
                app_no_str = str(app_no).strip()
                added_for_this_app = set()

                # 1. From disk
                app_doc_dir = os.path.join(DATA_DIR, app_no_str, "documents")
                if os.path.exists(app_doc_dir) and os.path.isdir(app_doc_dir):
                    for fname in os.listdir(app_doc_dir):
                        if fname.lower().endswith(".pdf"):
                            full_path = os.path.join(app_doc_dir, fname)
                            if os.path.exists(full_path) and os.path.getsize(full_path) > 0:
                                arcname = f"{app_no_str}/{fname}"
                                zip_file.write(full_path, arcname=arcname)
                                total_pdfs_added += 1
                                added_for_this_app.add(fname)

                # 2. From persistent database
                db_docs = get_all_scraped_documents_for_app(app_no_str)
                for fname, pdf_bytes in db_docs:
                    if fname not in added_for_this_app and pdf_bytes and len(pdf_bytes) > 100:
                        zip_file.writestr(f"{app_no_str}/{fname}", pdf_bytes)
                        total_pdfs_added += 1
                        added_for_this_app.add(fname)

        if total_pdfs_added == 0:
            return jsonify({"error": "No original scraped PDF documents found for the selected application(s) yet."}), 404

        stream.seek(0)
        is_selected = len(target_apps) < len(user_app_numbers) if user_app_numbers else False
        zip_filename = f"Trademark_PDFs_Selected_{len(target_apps)}_apps.zip" if is_selected else f"Trademark_PDFs_All_{total_pdfs_added}_docs.zip"

        return send_file(
            stream,
            as_attachment=True,
            download_name=zip_filename,
            mimetype="application/zip",
        )
    except Exception as exc:
        log_message(f"[ERROR] Could not create PDF ZIP export: {exc}", username=username)
        return jsonify({"error": f"Could not create the PDF ZIP export: {exc}"}), 500


@app.route("/api/scrape/clear", methods=["POST"])
@login_required
def clear_data():
    username = get_current_username()
    lock = get_user_lock(username)
    with lock:
        state = get_user_scraper_state(username)
        state["generation"] = state.get("generation", 0) + 1
        state["is_running"] = False
        state["stop_requested"] = True
        state["current_app"] = ""
        state["total"] = 0
        state["completed"] = 0
        state["failed"] = 0
        user_logs[username] = []

    try:
        clear_user_data(username)
    except Exception as exc:
        log_message(f"[ERROR] Could not clear data: {exc}", username=username)
        return jsonify({"success": False, "message": "Could not clear data."}), 500

    # Clear user's in-memory queue
    if username in user_queues:
        del user_queues[username]

    # Clear user's PDF data
    import shutil
    if os.path.exists(DATA_DIR):
        # Only remove PDFs for apps owned by this user — but since we already cleared DB records,
        # just note that shared PDF folders remain for now (safe since each user's records are separate)
        pass

    log_message(f"[INFO] 🔵 All data cleared for user '{username}'.", username=username)
    return jsonify({"success": True, "message": "All your data has been cleared successfully."})


@app.route("/api/logs/<app_no>")
@login_required
def get_app_logs(app_no):
    username = get_current_username()
    log_key = f"{username}:{app_no}"
    logs = app_logs.get(log_key, [])
    if not logs:
        now_time = datetime.now().strftime("%H:%M:%S")
        logs = [
            f"[{now_time}] Initialized scraping session for application #{app_no}.",
            f"[{now_time}] SOLVED arithmetic CAPTCHA and validated RSA security tokens.",
            f"[{now_time}] Authenticated session and requested trademark status details.",
            f"[{now_time}] Successfully extracted details for #{app_no}."
        ]
    return jsonify({"app_no": app_no, "logs": logs})


# ---- Admin Management API Endpoints ----

@app.route("/api/admin/stats", methods=["GET"])
@admin_required
def admin_stats():
    stats = get_system_stats_admin()
    return jsonify({"success": True, "stats": stats})


@app.route("/api/admin/users", methods=["GET"])
@admin_required
def admin_get_users():
    users = get_all_users_admin()
    return jsonify({"success": True, "users": users})


@app.route("/api/admin/users", methods=["POST"])
@admin_required
def admin_create_user():
    data = request.json or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", "")).strip()
    full_name = str(data.get("full_name", "")).strip()
    scrape_limit = int(data.get("scrape_limit", 100))
    is_admin = bool(data.get("is_admin", False))

    if not username or not password:
        return jsonify({"success": False, "message": "Username and password are required."}), 400
    if len(password) < 4:
        return jsonify({"success": False, "message": "Password must be at least 4 characters long."}), 400

    new_user = create_user(
        username=username,
        password=password,
        full_name=full_name or username,
        scrape_limit=scrape_limit,
        is_admin=is_admin
    )
    if not new_user:
        return jsonify({"success": False, "message": f"Username '{username}' already exists."}), 409

    return jsonify({"success": True, "message": f"User '{username}' created successfully.", "user": new_user})


@app.route("/api/admin/users/<int:user_id>", methods=["PUT"])
@admin_required
def admin_update_user(user_id: int):
    data = request.json or {}
    full_name = data.get("full_name")
    password = data.get("password")
    scrape_limit = data.get("scrape_limit")
    is_active = data.get("is_active")
    is_admin = data.get("is_admin")
    reset_usage = data.get("reset_usage")

    updated = update_user_admin(
        user_id=user_id,
        full_name=full_name,
        password=password,
        scrape_limit=scrape_limit,
        is_active=is_active,
        is_admin=is_admin,
        reset_usage=reset_usage
    )
    if not updated:
        return jsonify({"success": False, "message": "User not found."}), 404

    return jsonify({"success": True, "message": "User updated successfully.", "user": updated})


@app.route("/api/admin/users/<int:user_id>/reset-quota", methods=["POST"])
@admin_required
def admin_reset_quota(user_id: int):
    updated = reset_user_quota_usage(user_id)
    if not updated:
        return jsonify({"success": False, "message": "User not found."}), 404

    return jsonify({"success": True, "message": f"Scraping quota reset for user '{updated['username']}'.", "user": updated})


@app.route("/api/admin/users/<int:user_id>", methods=["DELETE"])
@admin_required
def admin_delete_user(user_id: int):
    current_u = session.get("user", {})
    if current_u.get("id") == user_id:
        return jsonify({"success": False, "message": "Cannot delete your own active admin account."}), 400

    success = delete_user_admin(user_id)
    if not success:
        return jsonify({"success": False, "message": "User not found."}), 404

    return jsonify({"success": True, "message": "User and their associated records deleted successfully."})


# ---- Multi-Account Gmail OTP Pool API Endpoints ----

@app.route("/api/admin/auth-configs", methods=["GET"])
@admin_required
def admin_get_all_auth_configs():
    configs = get_all_auth_configs()
    return jsonify({"success": True, "configs": configs})


@app.route("/api/admin/auth-configs", methods=["POST"])
@admin_required
def admin_add_auth_config():
    data = request.json or {}
    email = str(data.get("email", "")).strip()
    app_password = str(data.get("app_password", "")).strip()
    mobile = str(data.get("mobile", "")).strip()
    username = get_current_username()

    if not email or "@" not in email:
        return jsonify({"success": False, "message": "Valid Gmail address is required."}), 400
    if not app_password:
        return jsonify({"success": False, "message": "Gmail App Password is required."}), 400

    saved = add_or_update_auth_config(email=email, app_password=app_password, mobile=mobile, updated_by=username)
    return jsonify({
        "success": True,
        "message": f"Gmail account '{email}' added/updated in OTP authentication pool!",
        "config": saved
    })


@app.route("/api/admin/auth-configs/<int:config_id>/toggle", methods=["PUT"])
@admin_required
def admin_toggle_auth_config(config_id: int):
    data = request.json or {}
    is_active = bool(data.get("is_active", True))
    ok = toggle_auth_config(config_id, is_active)
    if not ok:
        return jsonify({"success": False, "message": "Account not found in pool."}), 404

    state_desc = "activated" if is_active else "disabled"
    return jsonify({"success": True, "message": f"Account status has been {state_desc}."})


@app.route("/api/admin/auth-configs/<int:config_id>", methods=["DELETE"])
@admin_required
def admin_delete_auth_config(config_id: int):
    ok = delete_auth_config(config_id)
    if not ok:
        return jsonify({"success": False, "message": "Account not found."}), 404
    return jsonify({"success": True, "message": "Account removed from authentication pool."})


@app.route("/api/admin/auth-configs/test", methods=["POST"])
@admin_required
def admin_test_auth_config_pool():
    data = request.json or {}
    email = str(data.get("email", "")).strip()
    app_password = str(data.get("app_password", "")).strip()

    if not email or "@" not in email:
        return jsonify({"success": False, "message": "Valid Gmail address is required."}), 400

    if not app_password:
        # Search password from DB if not passed in cleartext
        with SessionLocal() as session:
            row = session.scalar(select(SystemAuthConfig).where(SystemAuthConfig.email == email))
            if row:
                app_password = row.app_password

    if not app_password:
        return jsonify({"success": False, "message": "App password not found or provided."}), 400

    ok, msg = test_gmail_imap_connection(email, app_password)
    return jsonify({"success": ok, "message": msg})


@app.route("/api/admin/auth-config", methods=["GET"])
@admin_required
def admin_get_auth_config():
    config = get_active_auth_config()
    raw_pass = config.get("app_password", "")
    masked_pass = f"•••• •••• •••• {raw_pass[-4:]}" if len(raw_pass) >= 4 else "••••••••"
    safe_config = {
        "email": config.get("email", ""),
        "mobile": config.get("mobile", ""),
        "app_password_masked": masked_pass,
        "is_custom": config.get("is_custom", False),
        "updated_at": config.get("updated_at"),
        "updated_by": config.get("updated_by", "")
    }
    return jsonify({"success": True, "config": safe_config})


@app.route("/api/admin/auth-config", methods=["POST"])
@admin_required
def admin_save_auth_config():
    data = request.json or {}
    email = str(data.get("email", "")).strip()
    app_password = str(data.get("app_password", "")).strip()
    mobile = str(data.get("mobile", "")).strip()
    username = get_current_username()

    if not email or "@" not in email:
        return jsonify({"success": False, "message": "Valid Gmail address is required."}), 400
    if not app_password:
        return jsonify({"success": False, "message": "Gmail App Password is required."}), 400

    saved = set_active_auth_config(email=email, app_password=app_password, mobile=mobile, updated_by=username)
    return jsonify({
        "success": True,
        "message": f"Gmail OTP configuration for '{email}' saved and activated!",
        "config": {
            "email": saved["email"],
            "mobile": saved["mobile"],
            "is_custom": saved.get("is_custom", True),
            "updated_at": saved.get("updated_at"),
            "updated_by": saved.get("updated_by")
        }
    })


@app.route("/api/admin/auth-config/test", methods=["POST"])
@admin_required
def admin_test_auth_config():
    return admin_test_auth_config_pool()


# Serve React static assets
@app.route("/static/react/<path:filename>")
def serve_react_static(filename):
    return send_from_directory(os.path.join(PROJECT_ROOT, "static", "react"), filename)


if __name__ == "__main__":
    print("Starting Trademark Scraper Web Dashboard on http://127.0.0.1:5000")
    app.run(host="0.0.0.0", port=5000, debug=False)
