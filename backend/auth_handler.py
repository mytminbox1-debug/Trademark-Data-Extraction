import os
import re
import time
import json
import requests
from imap_tools import MailBox, AND
from backend.config import BASE_URL, COOKIES_FILE, COOKIE_EXPIRE_SECONDS, IMAP_TIMEOUT_SECONDS
from backend.database import (
    get_available_auth_configs,
    mark_auth_config_cooldown,
    mark_auth_config_used,
)
from backend.captcha_solver import solve_math_captcha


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


def test_gmail_imap_connection(email: str, app_password: str) -> tuple[bool, str]:
    """Test Gmail IMAP login credentials and return status and descriptive message."""
    clean_email = str(email).strip()
    clean_pass = str(app_password).replace(" ", "").strip()
    if not clean_email or "@" not in clean_email:
        return False, "Invalid Gmail address format."
    if not clean_pass:
        return False, "Gmail App Password cannot be empty."

    try:
        with MailBox("imap.gmail.com").login(clean_email, clean_pass, "INBOX") as mailbox:
            count = mailbox.folder.status("INBOX").get("MESSAGES", 0)
            return True, f"Connection verified! Successfully connected to Gmail ({clean_email}). Found {count} messages in INBOX."
    except Exception as e:
        return False, f"IMAP connection failed: {str(e)}"


def get_otp_from_gmail(email: str = "", app_password: str = "", timeout: int = IMAP_TIMEOUT_SECONDS, min_time: float = None, username: str = "") -> str:
    """
    Fetches fresh OTP from Gmail inbox via IMAP protocol for the specified credentials.
    Filters out stale emails received prior to min_time timestamp.
    """
    if min_time is None:
        min_time = time.time()

    target_email = str(email).strip()
    target_app_pass = str(app_password).replace(" ", "").strip()

    if not target_email or not target_app_pass:
        auth_cfgs = get_available_auth_configs()
        if auth_cfgs:
            target_email = auth_cfgs[0]["email"]
            target_app_pass = auth_cfgs[0]["app_password"]

    if not target_email or not target_app_pass:
        log_message("[WARNING] 🟡 No Gmail address or App Password available.", username=username)
        return ""

    start_time = time.time()
    log_message(f"[INFO] 🔵 Auto-fetching fresh OTP from Gmail inbox ({target_email})...", username=username)

    while time.time() - start_time < timeout:
        elapsed = int(time.time() - start_time)
        try:
            with MailBox("imap.gmail.com").login(target_email, target_app_pass, "INBOX") as mailbox:
                messages = mailbox.fetch(
                    AND(to=target_email),
                    reverse=True,
                    limit=5
                )

                for msg in messages:
                    if msg.date:
                        try:
                            if msg.date.timestamp() < (min_time - 15):
                                continue
                        except Exception:
                            pass

                    body = msg.text or msg.html or ""
                    full_text = f"{msg.subject} {body}"
                    otp_match = re.search(r"\b\d{4,8}\b", full_text)

                    if otp_match:
                        otp_code = otp_match.group()
                        log_message(f"[SUCCESS] 🟢 Fresh OTP Auto-Fetched from Gmail ({target_email}): {otp_code}", username=username)
                        return otp_code
        except Exception as e:
            log_message(f"[WARNING] 🟡 Gmail IMAP Error ({target_email}): {e}", username=username)
            break

        log_message(f"[INFO] 🔵 Waiting for fresh OTP in Gmail ({target_email})... ({elapsed}s/{timeout}s)", username=username)
        time.sleep(3)

    return ""


def invalidate_cookies():
    """Removes cached cookies.json to force re-authentication on the next request."""
    try:
        if os.path.exists(COOKIES_FILE):
            os.remove(COOKIES_FILE)
    except Exception:
        pass


def login(session: requests.Session, username: str = "", retry_count: int = 0, max_retries: int = 3) -> dict:
    """
    Performs pure REST API authentication with IP India OTP portal using Multi-Account Pool rotation.
    If one Gmail account hits cooldown (90s) or fails, it immediately rotates to the next available account.
    """
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    }
    req_timeout = (5, 12)

    try:
        accounts = get_available_auth_configs()
        if not accounts:
            log_message("[ERROR] 🔴 No active Gmail OTP accounts configured in database or .env!", username=username)
            return {}

        ready_accounts = [a for a in accounts if a["cooldown_remaining_sec"] == 0]

        # If ALL accounts are in cooldown, wait for the shortest cooldown among active accounts
        if not ready_accounts:
            min_wait = min(a["cooldown_remaining_sec"] for a in accounts)
            min_wait = max(min_wait, 3)
            if retry_count >= max_retries:
                log_message(f"[ERROR] 🔴 All {len(accounts)} Gmail accounts in pool exhausted max retries.", username=username)
                return {}

            log_message(f"[INFO] ⏳ All {len(accounts)} Gmail accounts in pool are in IP India cooldown. Shortest wait is {min_wait}s. Waiting before retry...", username=username)
            for _ in range(min_wait):
                try:
                    from backend.app import check_stop_requested
                    check_stop_requested(username=username)
                except Exception as ex:
                    if "paused" in str(ex) or "ScraperStoppedException" in type(ex).__name__:
                        raise ex
                time.sleep(1)

            return login(session, username=username, retry_count=retry_count + 1, max_retries=max_retries)

        # Iterate through ready accounts in pool
        for idx, account in enumerate(ready_accounts):
            curr_email = account["email"]
            curr_pass = account["app_password"]
            curr_mobile = account.get("mobile", "")

            log_message(f"[INFO] 🔵 [Step 1/5] Initializing HTTP Session for account [{idx + 1}/{len(ready_accounts)}: {curr_email}]...", username=username)
            session.cookies.clear()
            session.get(BASE_URL, headers=headers, timeout=req_timeout)

            log_message(f"[INFO] 🔵 [Step 2/5] Fetching Arithmetic CAPTCHA...", username=username)
            r_cap = session.get(f"{BASE_URL}/Otp/GetCaptcha", headers=headers, timeout=req_timeout)
            captcha_q = r_cap.json()["question"]
            captcha_ans = solve_math_captcha(captcha_q)
            log_message(f"[INFO] 🔵 CAPTCHA: '{captcha_q}' -> Answer: {captcha_ans}", username=username)

            has_mobile = bool(curr_mobile and len(curr_mobile) == 10)
            has_email = bool(curr_email and "@" in curr_email)
            identifier_email = curr_email if has_email else None
            identifier_mobile = curr_mobile if (has_mobile and not has_email) else None
            target_desc = f"Email ({identifier_email})" if identifier_email else f"Mobile ({identifier_mobile})"

            log_message(f"[INFO] 🔵 [Step 3/5] Requesting OTP from IP India for {target_desc}...", username=username)
            send_otp_time = time.time()
            payload_send = {
                "Email": identifier_email,
                "Mobile": identifier_mobile,
                "CaptchaAnswer": int(captcha_ans)
            }

            r_send = session.post(
                f"{BASE_URL}/Otp/SendOtp",
                json=payload_send,
                headers={'Content-Type': 'application/json', 'User-Agent': headers['User-Agent']},
                timeout=req_timeout
            )
            res_send = r_send.json()

            if not res_send.get("success"):
                err_msg = res_send.get("message", "")
                log_message(f"[WARNING] 🟡 Send OTP Response for '{curr_email}': {err_msg}", username=username)

                # Detect cooldown period
                sleep_sec = 0
                if res_send.get("waitTime") is not None and int(res_send["waitTime"]) > 0:
                    sleep_sec = max(int(res_send["waitTime"]), 3)
                else:
                    m = re.search(r"(\d+)\s*sec", err_msg, re.IGNORECASE)
                    if m:
                        sleep_sec = int(m.group(1)) + 3
                    elif "already logged in" in err_msg.lower() or "previous logout" in err_msg.lower():
                        sleep_sec = 92

                if sleep_sec > 0:
                    mark_auth_config_cooldown(curr_email, sleep_sec)
                    log_message(f"[INFO] ⏳ Account '{curr_email}' marked in cooldown for {sleep_sec}s.", username=username)

                # Check if there are other accounts in pool
                remaining_in_pool = [a for a in ready_accounts[idx + 1:]]
                if remaining_in_pool:
                    log_message(f"[INFO] 🔄 Instantly switching to next active Gmail account in pool ({remaining_in_pool[0]['email']}) with 0s wait!", username=username)
                    continue
                else:
                    # All currently ready accounts tried, recurse to handle remaining/cooling accounts
                    return login(session, username=username, retry_count=retry_count + 1, max_retries=max_retries)

            log_message(f"[SUCCESS] 🟢 OTP sent successfully to {target_desc}.", username=username)

            log_message(f"[INFO] 🔵 [Step 4/5] Retrieving OTP from Gmail ({curr_email})...", username=username)
            otp = get_otp_from_gmail(email=curr_email, app_password=curr_pass, timeout=25, min_time=send_otp_time, username=username) if identifier_email else ""

            # Mobile fallback if email OTP timed out
            if not otp and identifier_email and has_mobile:
                mobile_num = curr_mobile
                log_message(f"[INFO] 🔵 Email OTP timeout. Triggering Mobile SMS Fallback to ({mobile_num})...", username=username)
                r_cap_fb = session.get(f"{BASE_URL}/Otp/GetCaptcha", headers=headers, timeout=req_timeout)
                ans_fb = solve_math_captcha(r_cap_fb.json()["question"])
                r_send_fb = session.post(
                    f"{BASE_URL}/Otp/SendOtp",
                    json={"Email": None, "Mobile": mobile_num, "CaptchaAnswer": int(ans_fb)},
                    headers={'Content-Type': 'application/json', 'User-Agent': headers['User-Agent']},
                    timeout=req_timeout
                )
                if r_send_fb.json().get("success"):
                    identifier_email = None
                    identifier_mobile = mobile_num
                    target_desc = f"Mobile SMS ({mobile_num})"

            if not otp:
                log_message(f"[ERROR] 🔴 OTP not received for account '{curr_email}'.", username=username)
                mark_auth_config_cooldown(curr_email, 60)
                remaining_in_pool = [a for a in ready_accounts[idx + 1:]]
                if remaining_in_pool:
                    log_message(f"[INFO] 🔄 Switching to next Gmail account in pool...", username=username)
                    continue
                else:
                    return login(session, username=username, retry_count=retry_count + 1, max_retries=max_retries)

            log_message(f"[INFO] 🔵 [Step 5/5] Verifying OTP Code: '{otp}'...", username=username)
            payload_verify = {
                "Email": identifier_email,
                "Mobile": identifier_mobile,
                "OtpCode": otp
            }
            r_verify = session.post(
                f"{BASE_URL}/Otp/VerifyOtp",
                json=payload_verify,
                headers={'Content-Type': 'application/json', 'User-Agent': headers['User-Agent']},
                timeout=req_timeout
            )
            res_verify = r_verify.json()

            if not res_verify.get("success"):
                log_message(f"[ERROR] 🔴 OTP Verification Failed for '{curr_email}': {res_verify.get('message')}", username=username)
                mark_auth_config_cooldown(curr_email, 30)
                continue

            tab_token = res_verify.get("tabToken", "")
            log_message(f"[SUCCESS] 🟢 Verification Successful! Authenticated with account '{curr_email}'.", username=username)
            mark_auth_config_used(curr_email)

            session.get(f"{BASE_URL}/TradeMarkApplication/ViewRegistered", headers=headers, timeout=req_timeout)

            cookies_dict = session.cookies.get_dict()
            if tab_token:
                cookies_dict["TabToken"] = tab_token

            cookies_data = {
                "cookies": cookies_dict,
                "created_at": time.time(),
                "account_email": curr_email
            }

            with open(COOKIES_FILE, "w", encoding='utf-8') as fp:
                json.dump(cookies_data, fp, ensure_ascii=False, indent=4)

            log_message("[SUCCESS] 🟢 Fresh session cookies extracted and saved!", username=username)
            return cookies_dict

        return {}

    except Exception as e:
        if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
            raise e
        log_message(f"[ERROR] 🔴 Exception during pure REST login: {e}", username=username)
        return {}


def load_or_refresh_cookies(session: requests.Session, global_headers: dict, username: str = "", force_refresh: bool = False) -> dict:
    """
    Loads active session cookies from cookies.json or triggers login() if expired or force_refresh is requested.
    Updates session cookie jar and global headers with TabToken.
    """
    try:
        if force_refresh:
            invalidate_cookies()

        if not force_refresh and os.path.exists(COOKIES_FILE):
            with open(COOKIES_FILE, "r", encoding="utf-8") as fp:
                data_dic = json.load(fp)

            cookies_created_at = data_dic.get("created_at", 0)
            old_cookies = data_dic.get("cookies") or {}
            is_expired = (time.time() - cookies_created_at) > COOKIE_EXPIRE_SECONDS

            if not is_expired and old_cookies:
                session.cookies.update(old_cookies)
                global_headers['Tab-Token'] = old_cookies.get('TabToken', '')
                return old_cookies

        log_message("[INFO] 🔵 Session cookies expired or missing. Initializing fresh authentication...", username=username)
        new_cookies = login(session, username=username)
        if not new_cookies:
            raise ValueError("login() failed to return valid session cookies.")

        session.cookies.clear()
        session.cookies.update(new_cookies)
        global_headers['Tab-Token'] = new_cookies.get('TabToken', '')
        return new_cookies

    except Exception as e:
        if "paused" in str(e) or "ScraperStoppedException" in type(e).__name__:
            raise e
        log_message(f"[ERROR] 🔴 Session cookie management error: {e}", username=username)
        raise e
