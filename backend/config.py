import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Base URLs & Endpoints
BASE_URL = "https://tmrsearch.ipindia.gov.in/estatus"

# Normalize PostgreSQL URL if provided by Render (postgres:// or postgresql:// -> postgresql+psycopg://)
_raw_db_url = os.getenv("DATABASE_URL", "").strip()
if _raw_db_url:
    if _raw_db_url.startswith("postgres://"):
        _raw_db_url = _raw_db_url.replace("postgres://", "postgresql+psycopg://", 1)
    elif _raw_db_url.startswith("postgresql://") and not _raw_db_url.startswith("postgresql+"):
        _raw_db_url = _raw_db_url.replace("postgresql://", "postgresql+psycopg://", 1)

# Default to SQLite if no DATABASE_URL is provided
if not _raw_db_url:
    DATABASE_URL = f"sqlite:///{os.path.join(PROJECT_ROOT, 'trademark.db')}"
else:
    DATABASE_URL = _raw_db_url

# Credentials & User Settings
EMAIL = os.getenv("EMAIL", "nirajchauhan5911@gmail.com")
APP_PASSWORD = os.getenv("APP_PASSWORD", "")
MOBILE = os.getenv("MOBILE", "")

# File & Directory Paths
OUTPUT_DIR = os.path.join(PROJECT_ROOT, "Output")
DATA_DIR = os.path.join(PROJECT_ROOT, "data")
COOKIES_FILE = os.path.join(PROJECT_ROOT, "cookies.json")

INPUT_EXCEL_PATH = os.path.join(OUTPUT_DIR, os.getenv("output_excel_file_name", "Trade mark.xlsx"))
OUTPUT_JSON_PATH = os.path.join(OUTPUT_DIR, os.getenv("output_json_file_name", "Trade mark.json"))
OUTPUT_EXCEL_PATH = os.path.join(OUTPUT_DIR, "Trade_Mark_Details.xlsx")

# Session & Cookie Expiry Settings (in seconds)
COOKIE_EXPIRE_SECONDS = 25 * 60  # 25 minutes
IMAP_TIMEOUT_SECONDS = 45        # Gmail IMAP wait timeout

# Anti-Bot Delay Settings (in seconds) - Safe-Fast Anti-Block Profile
# Delay between scraping two different application numbers (Prevents IP rate-limiting)
DELAY_BETWEEN_APPS_MIN = float(os.getenv("DELAY_BETWEEN_APPS_MIN", "2.0"))
DELAY_BETWEEN_APPS_MAX = float(os.getenv("DELAY_BETWEEN_APPS_MAX", "4.0"))

# Delay between individual steps within one scrape (Mimics fast human navigation)
DELAY_BETWEEN_STEPS_MIN = float(os.getenv("DELAY_BETWEEN_STEPS_MIN", "0.4"))
DELAY_BETWEEN_STEPS_MAX = float(os.getenv("DELAY_BETWEEN_STEPS_MAX", "0.9"))

# Small random jitter added to HTTP requests (Prevents fixed-cadence bot detection)
DELAY_REQUEST_JITTER_MIN = float(os.getenv("DELAY_REQUEST_JITTER_MIN", "0.1"))
DELAY_REQUEST_JITTER_MAX = float(os.getenv("DELAY_REQUEST_JITTER_MAX", "0.3"))

# Pool of realistic User-Agent strings to rotate per session
USER_AGENT_POOL = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.0.0",
]
