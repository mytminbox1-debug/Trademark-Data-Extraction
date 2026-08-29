# Trademark Data Extraction – IP India (Production Ready)

## Overview

This project automates the extraction of trademark application data from the official IP India portal:

https://tmrsearch.ipindia.gov.in/estatus

## Important Notes:-

`extract_cookies.py` contains the login and cookie extraction logic for maintaining an active session.

Because the website session expires every **30 minutes**, this script automatically performs re-login, extracts the OTP from Gmail using an app password/code, submits the OTP, extracts fresh cookies, and updates them into the active session.

## How to execute script

`request_session.py`-This file extracte all Trade mark Applicant data and this file can call login function which
login site again when cookies can be expire and set them to session it collect otp automatically through gmail .

`How to Run`- python request_session.py

It simulates the full browser workflow including:

- Session & cookie handling
- CAPTCHA solving (math-based)
- RSA encryption
- Secure form submission
- Data scraping
- Document (PDF) downloading

---

- Key Features

- **Session Management**

- Automatic cookie reuse & refresh
- Persistent session using `cookies.json`

- **Automated CAPTCHA Solver**

- Handles arithmetic and positional questions

- **RSA Encryption Support**

- Encrypts CAPTCHA & application number before sending

- **Structured Data Extraction**
  - Application Number
  - Applicant Name
  - Status
  - Filing Date
  - Document Metadata

- **Document Downloader**

- Downloads PDF files for each application
- Organized folder structure

- **Data Storage**

- JSON output
- Excel output (auto-updated)

---

## 📁 Modular Senior Developer Architecture (5+ Years Standard)

```
Trademark-Data-Extraction/
│
├── main.py                  # Primary Scraper Execution Controller
├── trademark_scraper.py     # Core Scraper Engine & Modal Popup Extractor
├── auth_handler.py          # Session, Cookie & OTP Authentication Handler
├── captcha_solver.py        # Arithmetic CAPTCHA Solver & RSA Crypto Engine
├── config.py                # Centralized Config & Environment Settings
├── request_session.py       # Entrypoint Wrapper (Backwards Compatible)
├── .env                     # Credentials & Settings
├── cookies.json             # Cached Session Cookies
│
├── Output/
│   ├── Trade mark.xlsx      # Input Application Numbers (Status: Pending)
│   ├── Trade mark.json      # Structured Extracted Output (JSON)
│   └── Trade_Mark_Details.xlsx # Structured Extracted Output (Excel)
│
├── data/                    # PDF Document Store ({app_no}/documents/*.pdf)
└── README.md                # Technical Documentation
```

The current layout separates responsibilities into two application layers:

```
frontend/                    # React + Vite dashboard source
backend/                     # Flask API, scraping, authentication and CLI modules
app.py                       # Root compatibility launcher for the backend
static/react/                # Generated React production bundle
data/                        # Downloaded PDF documents
Output/                      # Input and extracted data files
```

---

## ⚙️ Installation

### 1. Install Dependencies

```bash
pip install requests pandas parsel pycryptodome openpyxl scrapy
```

### React Dashboard

The dashboard frontend is built with React and Vite. The Flask/Python backend remains unchanged.

```bash
cd frontend
npm install
npm run build
cd ..
python app.py
```

For the CLI extractor, run `python -m backend.request_session` from the project root.

### PostgreSQL Storage

Set `DATABASE_URL` in `.env`, then start the backend. On startup, the application creates `scrape_queue` and `trademark_records` tables and imports existing Excel/JSON data when the tables are empty. PostgreSQL is now the primary store; Excel and JSON are generated as export copies.

```bash
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000`. The Vite build is written to `static/react/` and is served by Flask.

---

## 🧾 Input File Format

Place Excel file inside `Output/` folder:

📄 **File:** `Trade mark.xlsx`

### Required Column:

```
trademark Numbers
```

### Example:

| trademark Numbers |
| ----------------- |
| 1234567           |
| 9876543           |

---

## 🔄 Execution Flow

1. Load or refresh cookies
2. Fetch antiforgery token
3. Get CAPTCHA question
4. Solve CAPTCHA automatically
5. Fetch RSA public key
6. Encrypt CAPTCHA answer
7. Validate CAPTCHA
8. Encrypt application number
9. Store application session
10. Track click event
11. Submit form
12. Extract trademark data
13. Fetch document list
14. Download PDFs
15. Save results

---

## 📤 Output

### 📄 JSON Output

```
Output/Trade mark.json
```

### 📊 Excel Output

```
Output/Trade_Mark_Details.xlsx
```

(Status column updated automatically)

### 📁 Documents

```
data/{application_number}/documents/
```

---

## Cookie Management

- Cookies stored in:

  ```
  cookies.json
  ```

- Auto-refresh after:

  ```
  25 minutes
  ```

- Uses:

  ```python
  login()
  ```

---

## CAPTCHA Handling Logic

Supports:

- Addition → `1 + 2`
- Subtraction → `5 - 3`
- Multiplication → `2 x 4`
- Positional → first, second, third, last number

---

## Error Handling

Handles failures such as:

- Expired cookies
- CAPTCHA validation failure
- Token missing
- API failure
- Document download errors

Example logs:

```
Issue found when validating captcha
Issue Found when Extract Document
Cookies expired. Refreshing...
```

---

## 🧩 Core Functions

| Function                    | Purpose                   |
| --------------------------- | ------------------------- |
| `load_or_refresh_cookies()` | Manage session cookies    |
| `rsa_encrypt()`             | Encrypt sensitive data    |
| `get_token()`               | Extract antiforgery token |
| `solve_captcha()`           | Solve CAPTCHA             |
| `validate_captcha()`        | Validate CAPTCHA          |
| `store_application()`       | Store session data        |
| `track_click()`             | Simulate user action      |
| `submit_form()`             | Submit search form        |
| `get_result()`              | Extract trademark info    |
| `extract_document()`        | Download documents        |

---

## 👨‍💻 Author

**Niraj Chauhan**
Python Developer | Web Scraping Specialist

Email: [mrchauhan783@gmail.com](mailto:mrchauhan783@gmail.com)

Phone: +91 8849038588

Linkdin: https://www.linkedin.com/in/niraj-chauhan-4b91142a8/

---
