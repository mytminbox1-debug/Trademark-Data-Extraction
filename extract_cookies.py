import json,os,subprocess,requests

from playwright.sync_api import sync_playwright
from imap_tools import MailBox, AND
import re,random
import time
from dotenv import load_dotenv
import os

# Load .env file
load_dotenv()

# Access variables
URL = os.getenv("URL")
DEBUG_URL = os.getenv("DEBUG_URL")
EMAIL = os.getenv("EMAIL")
APP_PASSWORD = os.getenv("APP_PASSWORD")
chrome_path = os.getenv("chrome_path")




def solve_captcha(question):
    nums = re.findall(r"\d+", question)

    if "+" in question:
        return str(int(nums[0]) + int(nums[1]))
    elif "-" in question:
        return str(int(nums[0]) - int(nums[1]))
    elif "*" in question or "x" in question.lower():
        return str(int(nums[0]) * int(nums[1]))
    elif "/" in question:
        return str(int(nums[0]) // int(nums[1]))

    question_lower = question.lower()

    if "first" in question_lower:
        return nums[0]
    elif "second" in question_lower:
        return nums[1]
    elif "third" in question_lower:
        return nums[2]
    elif "fourth" in question_lower:
        return nums[3]
    elif "last" in question_lower:
        return nums[-1]

    return None



def is_debug_running():
    try:
        r = requests.get(DEBUG_URL, timeout=2)
        return r.status_code == 200
    except:
        return False

def open_chrome_debug():


    cmd = [
        chrome_path,
        "--remote-debugging-port=9222",
        r'--user-data-dir=C:\chrome-debug'
    ]

    subprocess.Popen(cmd)
# 🔥 OTP Fetch Function
def get_otp_from_gmail(timeout=120):
    start = time.time()

    while time.time() - start < timeout:
        with MailBox("imap.gmail.com").login(EMAIL, APP_PASSWORD, "INBOX") as mailbox:
            messages = mailbox.fetch(
                AND(to=EMAIL),
                reverse=True,
                limit=10
            )

            for msg in messages:
                body = msg.text or msg.html or ""
                full_text = msg.subject + " " + body

                # Extract OTP (4–8 digit)
                otp_match = re.search(r"\b\d{4,8}\b", full_text)

                if otp_match:
                    print("OTP Found:", otp_match.group())
                    return otp_match.group()

        print("⏳ Waiting for OTP email...")
        time.sleep(5)

    return None

def kill_chrome():
    print("Closing existing Chrome...")
    os.system("taskkill /f /im chrome.exe")
    time.sleep(2)

def login():
    if is_debug_running():
        kill_chrome()

    open_chrome_debug()
    try:
        with sync_playwright() as p:


            browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222")

            context = browser.contexts[0]

            # give Chrome time to start
            time.sleep(3)

            # for tab in context.pages.copy():
            #     try:
            #         tab.close(timeout=500, run_before_unload=False)
            #     except:
            #         pass

            page = context.new_page()





            with page.expect_response(lambda r: "/Otp/GetCaptcha" in r.url) as res:
                page.goto(URL, wait_until="domcontentloaded")






            response = res.value
            data = response.json()["question"]

            print("Captcha:", data)

            answer = solve_captcha(data)
            print("Captcha Answer:", answer)

            # Step 2: Fill form
            page.locator("input[type='email']").fill(EMAIL)
            page.get_by_placeholder("Enter answer").fill(answer)

            # Step 3: Send OTP
            page.get_by_role("button", name="Send OTP").click()

            page.locator(".swal2-popup").wait_for(timeout=15000)

            popup_text = page.locator(".swal2-html-container").inner_text()

            if "please wait" in popup_text.lower():
                wait_match = re.search(r"wait\s+(\d+)\s+seconds", popup_text, re.I)
                wait_sec = int(wait_match.group(1)) if wait_match else 60

                return wait_sec

            # Wait popup
            page.get_by_role("heading", name="Success").wait_for(timeout=15000)

            delay = random.randint(10, 20)
            time.sleep(delay)
            page.get_by_role("button", name="OK").click()

            print("✅ OTP sent, fetching from Gmail...")
            delay = random.randint(15, 30)
            #
            time.sleep(delay)

            # Step 4: Get OTP from Gmail
            otp = get_otp_from_gmail(timeout=120)

            if not otp:
                print("❌ OTP not found")
                exit()

            print("Final OTP:", otp)

            # Step 5: Fill OTP
            page.locator("input[type='text']").last.fill(otp)

            # Step 6: Click Verify
            try:
                page.get_by_role("button", name=re.compile("Verify|Submit", re.I)).click()
            except:
                page.locator("button").last.click()

            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(2000)

            page.get_by_role("button", name="Trade Mark Application/Registered Mark").click()

            page.get_by_text("Select the Search Option").wait_for(timeout=15000)

            time.sleep(3)

            page.locator("input[type='radio']").nth(0).check()

            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(6000)

            cookies_list = context.cookies()
            check_cookies=[
                 '.AspNetCore.Cookies',
                 'AntiforgeryToken',
                 '_ga',
                 '.AspNetCore.Session',
                 'ASP.NET_SessionId',
                 '_ga_HLZ7ECRMLJ',
                 'TabToken',
                 '_ga_3RKRV9XVV3'
                ]
            cookies = {
                c["name"]: c["value"]
                for c in cookies_list
                if c["name"] in check_cookies
            }

            if cookies:

                cookies_time_stamp={
                    "cookies":cookies,
                    "created_at":time.time()
                }
                with open(rf"cookies.json","w",encoding='utf-8')as fp:
                    json.dump(cookies_time_stamp,fp,ensure_ascii=False,indent=4)

                print(rf"Cookies extracted successfully...")

                browser.close()

                return cookies
    except:
        pass

