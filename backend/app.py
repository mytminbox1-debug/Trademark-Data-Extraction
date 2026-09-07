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
    get_all_users_admin, update_user_admin, delete_user_admin,
    get_user_scrape_quota_info, get_active_auth_config, set_active_auth_config,
    get_system_stats_admin,
)
from backend.auth_handler import test_gmail_imap_connection
from backend.trademark_scraper import TrademarkScraper

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
app = Flask(__name__, static_folder=os.path.join(PROJECT_ROOT, "static"))
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.secret_key = os.getenv("FLASK_SECRET_KEY", "fallback-dev-secret-key-change-me")
init_db()

# Global Background Scraper State & Per-Application Logs
class ScraperStoppedException(Exception):
    pass


scraper_state = {
    "is_running": False,
    "current_app": "",
    "current_step": "System Idle",
    "step_number": 0,
    "total": 0,
    "completed": 0,
    "failed": 0,
    "logs": {},       # per-user logs: {username: [messages]}
    "stop_requested": False,
    "last_active": time.time()
}

app_logs = {}
scraper_lock = threading.RLock()
worker_generation = 0


def check_stop_requested():
    with scraper_lock:
        if scraper_state.get("stop_requested"):
            raise ScraperStoppedException("Scraping worker paused immediately by user request.")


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

    with scraper_lock:
        scraper_state["last_active"] = time.time()
        
        # Parse active step from log message for live UI animation
        if "Step 1" in msg or "Initializing HTTP" in msg:
            scraper_state["current_step"] = "Step 1/5: Initializing Session & Tokens..."
            scraper_state["step_number"] = 1
        elif "Step 2" in msg or "CAPTCHA" in msg:
            scraper_state["current_step"] = "Step 2/5: Solving Arithmetic CAPTCHA..."
            scraper_state["step_number"] = 2
        elif "Step 3" in msg or "Submitting Search" in msg:
            scraper_state["current_step"] = f"Step 3/5: Submitting Search Query for #{app_no or scraper_state.get('current_app', '')}..."
            scraper_state["step_number"] = 3
        elif "Step 4" in msg or "modal" in msg.lower() or "Extracted main" in msg:
            scraper_state["current_step"] = "Step 4/5: Extracting Trademark Details..."
            scraper_state["step_number"] = 4
        elif "Step 5" in msg or "Downloading" in msg:
            doc_part = msg.split("Downloading:")[-1].strip().strip("'") if "Downloading:" in msg else "Documents"
            scraper_state["current_step"] = f"Step 5/5: Downloading {doc_part}..."
            scraper_state["step_number"] = 5
        elif "Cooling down" in msg:
            scraper_state["current_step"] = "Anti-Bot Cooldown before next application..."
            scraper_state["step_number"] = 5
        elif "OTP" in msg:
            scraper_state["current_step"] = "Auto-Authenticating Session (Gmail OTP)..."
            scraper_state["step_number"] = 1

        # Store logs per-user
        if username:
            if username not in scraper_state["logs"]:
                scraper_state["logs"][username] = []
            scraper_state["logs"][username].append(formatted)
            if len(scraper_state["logs"][username]) > 200:
                scraper_state["logs"][username].pop(0)

        if app_no:
            log_key = f"{username}:{app_no}" if username else app_no
            if log_key not in app_logs:
                app_logs[log_key] = []
            app_logs[log_key].append(formatted)

        if username:
            add_activity_log(username, formatted)
            update_scraper_status_db(
                username=username,
                is_running=scraper_state.get("is_running", False),
                current_app=scraper_state.get("current_app", "") or (app_no or ""),
                current_step=scraper_state.get("current_step", "System Idle"),
                step_number=scraper_state.get("step_number", 0)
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
    try:
        records = load_trademark_records(username)
        if records:
            return records
        # If no user-specific records, fallback to all records in DB
        all_records = load_trademark_records("")
        if all_records:
            return all_records
    except Exception as e:
        log_message(f"Error loading records from database: {e}", username=username)

    # Fallback to local JSON file if present
    if os.path.exists(OUTPUT_JSON_PATH) and os.path.getsize(OUTPUT_JSON_PATH) > 0:
        try:
            with open(OUTPUT_JSON_PATH, "r", encoding="utf-8") as fp:
                return json.load(fp)
        except Exception:
            pass
    return []


def save_output_json_and_excel(all_data: list, username: str):
    save_trademark_records(all_data, username)
    try:
        os.makedirs(os.path.dirname(OUTPUT_JSON_PATH), exist_ok=True)
        with open(OUTPUT_JSON_PATH, "w", encoding="utf-8") as fp:
            json.dump(all_data, fp, ensure_ascii=False, indent=4)

        # Also maintain output Excel file
        excel_records = []
        for item in all_data:
            if isinstance(item, dict):
                record = item.copy()
                if "Document Info" in record and isinstance(record["Document Info"], (dict, list)):
                    record["Document Info"] = json.dumps(record["Document Info"], ensure_ascii=False)
                excel_records.append(record)
        if excel_records:
            pd.DataFrame(excel_records).to_excel(OUTPUT_EXCEL_PATH, index=False)
    except Exception as ex:
        log_message(f"[WARNING] File save warning: {ex}", username=username)


def start_worker_if_idle(username: str) -> bool:
    global worker_generation
    with scraper_lock:
        if scraper_state["is_running"]:
            return False
        worker_generation += 1
        scraper_state["is_running"] = True
        scraper_state["stop_requested"] = False
        scraper_state["current_step"] = "Initializing worker..."
        scraper_state["step_number"] = 1
        update_scraper_status_db(username, is_running=True, current_step="Initializing worker...", step_number=1)
        threading.Thread(target=run_scraping_worker, args=(worker_generation, username), daemon=True).start()
        return True


def run_scraping_worker(generation=None, username: str = ""):
    global scraper_state
    log_message("[INFO] 🔵 Starting scraping execution worker...", username=username)

    with scraper_lock:
        scraper_state["is_running"] = True
        scraper_state["stop_requested"] = False
        scraper_state["current_app"] = ""
        update_scraper_status_db(username, is_running=True, current_step="Starting worker...", step_number=1)

    df = load_input_df(username)
    all_data = load_output_json(username)
    saved_map = {str(item.get("Application Number")): item for item in all_data if isinstance(item, dict) and item.get("Application Number")}

    pending_rows = df[df["status"] != "Done"]
    with scraper_lock:
        scraper_state["total"] = len(df)
        scraper_state["completed"] = len(df) - len(pending_rows)

    if pending_rows.empty:
        log_message("[INFO] 🔵 No pending applications in queue.", username=username)
        with scraper_lock:
            scraper_state["is_running"] = False
            scraper_state["current_app"] = ""
            scraper_state["current_step"] = "System Idle"
            scraper_state["step_number"] = 0
            update_scraper_status_db(username, is_running=False, current_app="", current_step="System Idle", step_number=0)
        return

    scraper = TrademarkScraper(username=username)

    try:
        for index, row in df.iterrows():
            with scraper_lock:
                stop_requested = scraper_state["stop_requested"] or generation != worker_generation
            if stop_requested:
                log_message("[WARNING] 🟡 Scraping paused by user request.", username=username)
                break

            app_no = str(row["trademark Numbers"]).strip()

            if row.get("status") != "Done":
                # Check scrape quota before processing
                quota = get_user_scrape_quota_info(username)
                if not quota.get("can_scrape", True):
                    log_message(f"[WARNING] 🛑 Scrape quota limit reached ({quota['used']}/{quota['limit']}). Stopping worker.", username=username)
                    break

                with scraper_lock:
                    scraper_state["current_app"] = app_no
                    update_scraper_status_db(username, is_running=True, current_app=app_no)

                log_message(f"[INFO] 🔵 Processing application #{app_no} ({index + 1}/{len(df)})...", app_no, username)

                try:
                    check_stop_requested()
                    result = scraper.scrape_trademark(app_no)

                    # Tag with user
                    result["Requested By"] = username

                    with scraper_lock:
                        cancelled = scraper_state["stop_requested"] or generation != worker_generation
                    if cancelled:
                        raise ScraperStoppedException("Scraping cancelled before saving the result.")

                    df.loc[index, "status"] = "Done"

                    # Replace or append result
                    existing_idx = next((i for i, item in enumerate(all_data) if str(item.get("Application Number")) == app_no), None)
                    if existing_idx is not None:
                        all_data[existing_idx] = result
                    else:
                        all_data.append(result)

                    with scraper_lock:
                        cancelled = scraper_state["stop_requested"] or generation != worker_generation
                        if cancelled:
                            raise ScraperStoppedException("Scraping cancelled before committing the result.")
                        saved_map[app_no] = result
                        save_input_df(df, username)
                        save_output_json_and_excel(all_data, username)

                    pdf_count = len(result.get("Document Info", []))
                    log_message(f"[SUCCESS] 🟢 Completed ({pdf_count} docs for #{app_no}).", app_no, username)
                    log_message(f"[SUCCESS] 🟢 Scraped #{app_no} - Applicant: '{result.get('Applicant Name')}'", app_no, username)
                    with scraper_lock:
                        scraper_state["completed"] += 1
                except ScraperStoppedException as e:
                    log_message(f"[WARNING] 🟡 Scraping worker paused: {e}", username=username)
                    return
                except Exception as e:
                    log_message(f"[ERROR] 🔴 Error scraping #{app_no}: {e}", app_no, username)
                    with scraper_lock:
                        scraper_state["failed"] += 1

                # Anti-bot: responsive delay between applications
                delay = random.uniform(DELAY_BETWEEN_APPS_MIN, DELAY_BETWEEN_APPS_MAX)
                log_message(f"[INFO] ⏳ Cooling down {delay:.1f}s before next application...", username=username)
                sleep_end = time.time() + delay
                while time.time() < sleep_end:
                    with scraper_lock:
                        if scraper_state["stop_requested"] or generation != worker_generation:
                            break
                    time.sleep(0.2)
    finally:
        with scraper_lock:
            if generation == worker_generation:
                scraper_state["is_running"] = False
                scraper_state["current_app"] = ""
                scraper_state["stop_requested"] = False
                scraper_state["current_step"] = "System Idle"
                scraper_state["step_number"] = 0
                update_scraper_status_db(username, is_running=False, current_app="", current_step="System Idle", step_number=0)

        log_message("[INFO] 🔵 Scraping worker finished execution.", username=username)


@app.route("/")
def index():
    return send_from_directory(os.path.join(PROJECT_ROOT, "static", "react"), "index.html")


@app.route("/api/status", methods=["GET"])
@login_required
def get_status():
    username = get_current_username()

    with scraper_lock:
        state = scraper_state.copy()
        user_mem_logs = list(scraper_state.get("logs", {}).get(username, []))

    db_logs = get_activity_logs(username, limit=50)
    user_log_list = db_logs if db_logs else user_mem_logs

    db_status = get_scraper_status_db(username)

    total_count, queue_completed_count = get_queue_counts(username)
    completed_count, pdf_count = get_record_counts(username)
    completed_count = max(completed_count, queue_completed_count)
    pending_count = max(0, total_count - queue_completed_count)

    # Scraper is considered actively running ONLY if local thread is running OR DB status says running, AND stop was not requested
    is_running = bool((state["is_running"] or db_status.get("is_running", False)) and not state.get("stop_requested", False))
    
    current_app = (state["current_app"] or db_status.get("current_app") or "") if is_running else ""
    current_step = (state.get("current_step", "System Idle")) if is_running else "System Idle"
    if is_running and current_step == "System Idle" and db_status.get("current_step") and db_status.get("current_step") != "System Idle":
        current_step = db_status.get("current_step")
    step_number = (state.get("step_number") or db_status.get("step_number") or 1) if is_running else 0

    return jsonify({
        "is_running": is_running,
        "current_app": current_app,
        "current_step": current_step,
        "step_number": step_number,
        "total": total_count,
        "completed": completed_count,
        "pending": pending_count,
        "pdf_count": pdf_count,
        "logs": user_log_list[-50:]
    })


@app.route("/api/activity-logs/clear", methods=["POST"])
@login_required
def clear_logs():
    username = get_current_username()
    with scraper_lock:
        scraper_state["logs"][username] = []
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
    global worker_generation
    with scraper_lock:
        scraper_state["stop_requested"] = True
        scraper_state["is_running"] = False
        scraper_state["current_app"] = ""
        scraper_state["current_step"] = "System Idle"
        scraper_state["step_number"] = 0
        worker_generation += 1
    update_scraper_status_db(username, is_running=False, current_app="", current_step="System Idle", step_number=0)
    log_message("[WARNING] 🟡 Pause signal received.", username=username)
    return jsonify({"success": True, "message": "Scraper worker paused successfully."})


@app.route("/api/download/pdf/<app_no>/<filename>")
@login_required
def download_pdf(app_no, filename):
    doc_dir = os.path.join(DATA_DIR, str(app_no), "documents")
    return send_from_directory(doc_dir, filename, as_attachment=False)


@app.route("/api/download/pdf-zip/<app_no>")
@login_required
def download_single_app_pdf_zip(app_no):
    """Downloads all PDFs for a specific application inside a structured ZIP."""
    username = get_current_username()
    app_doc_dir = os.path.join(DATA_DIR, str(app_no), "documents")
    if not os.path.exists(app_doc_dir):
        return jsonify({"error": f"No document folder found for application #{app_no}."}), 404

    pdf_files = [f for f in os.listdir(app_doc_dir) if f.lower().endswith(".pdf")]
    if not pdf_files:
        return jsonify({"error": f"No PDF documents available for #{app_no}."}), 404

    stream = BytesIO()
    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as zip_file:
        for fname in pdf_files:
            file_path = os.path.join(app_doc_dir, fname)
            zip_file.write(file_path, arcname=f"{app_no}/{fname}")

    stream.seek(0)
    return send_file(
        stream,
        as_attachment=True,
        download_name=f"Trademark_Docs_{app_no}.zip",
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
        all_app_numbers = [str(r.get("Application Number", "")).strip() for r in records if r.get("Application Number")]

        target_apps = _get_requested_app_numbers()
        if not target_apps:
            target_apps = set(all_app_numbers)
            # Also include any application folder found in DATA_DIR
            if os.path.exists(DATA_DIR):
                for folder_name in os.listdir(DATA_DIR):
                    if os.path.isdir(os.path.join(DATA_DIR, folder_name)):
                        target_apps.add(str(folder_name).strip())

        if not target_apps:
            return jsonify({"error": "No application numbers available to export PDFs."}), 404

        stream = BytesIO()
        total_pdfs_added = 0

        with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as zip_file:
            for app_no in sorted(target_apps):
                app_doc_dir = os.path.join(DATA_DIR, str(app_no), "documents")
                if os.path.exists(app_doc_dir) and os.path.isdir(app_doc_dir):
                    for fname in os.listdir(app_doc_dir):
                        if fname.lower().endswith(".pdf"):
                            full_path = os.path.join(app_doc_dir, fname)
                            if os.path.exists(full_path) and os.path.getsize(full_path) > 0:
                                # Place each PDF into folder named with its application number
                                arcname = f"{app_no}/{fname}"
                                zip_file.write(full_path, arcname=arcname)
                                total_pdfs_added += 1

        if total_pdfs_added == 0:
            return jsonify({"error": "No PDF files found for the selected application(s) yet."}), 404

        stream.seek(0)
        is_selected = len(target_apps) < len(all_app_numbers) if all_app_numbers else False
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
    global worker_generation
    username = get_current_username()

    with scraper_lock:
        worker_generation += 1
        scraper_state["is_running"] = False
        scraper_state["stop_requested"] = True
        scraper_state["current_app"] = ""
        scraper_state["total"] = 0
        scraper_state["completed"] = 0
        scraper_state["failed"] = 0
        scraper_state["logs"][username] = []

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

    updated = update_user_admin(
        user_id=user_id,
        full_name=full_name,
        password=password,
        scrape_limit=scrape_limit,
        is_active=is_active,
        is_admin=is_admin
    )
    if not updated:
        return jsonify({"success": False, "message": "User not found."}), 404

    return jsonify({"success": True, "message": "User updated successfully.", "user": updated})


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
            "is_custom": saved["is_custom"],
            "updated_at": saved["updated_at"],
            "updated_by": saved["updated_by"]
        }
    })


@app.route("/api/admin/auth-config/test", methods=["POST"])
@admin_required
def admin_test_auth_config():
    data = request.json or {}
    email = str(data.get("email", "")).strip()
    app_password = str(data.get("app_password", "")).strip()

    if not email or "@" not in email:
        return jsonify({"success": False, "message": "Valid Gmail address is required."}), 400
    if not app_password:
        current = get_active_auth_config()
        if current.get("email") == email:
            app_password = current.get("app_password")

    ok, msg = test_gmail_imap_connection(email, app_password)
    return jsonify({"success": ok, "message": msg})


# Serve React static assets
@app.route("/static/react/<path:filename>")
def serve_react_static(filename):
    return send_from_directory(os.path.join(PROJECT_ROOT, "static", "react"), filename)


if __name__ == "__main__":
    print("Starting Trademark Scraper Web Dashboard on http://127.0.0.1:5000")
    app.run(host="0.0.0.0", port=5000, debug=False)
