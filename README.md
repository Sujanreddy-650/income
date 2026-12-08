# InvoicePilot — AI-Powered Invoice & Expense Management Platform

InvoicePilot is a full-stack invoice processing, OCR extraction, deterministic financial validation, categorization, analytics, and reporting platform built with **React + Vite + Tailwind CSS** on the frontend and **FastAPI + SQLAlchemy** on the backend. Local Docker uses SQLite; hosted deployments can use PostgreSQL.

## Features

- **JWT Authentication & Per-User Isolation**: Registration, login, logout, bcrypt password hashing, protected routes, user profile editing, and strict per-user database isolation.
- **Professional SaaS Dashboard**: Live KPI cards (total invoices, total expenses, monthly expenses, paid amounts, pending amounts), monthly spending area chart, category breakdown pie chart, payment status overview, pending approvals, and recent invoices table.
- **Multi-File Invoice & Receipt Upload**: Drag-and-drop batch uploads for PDF, JPG, PNG, and WEBP files with MIME/extension/size validation, progress indicator, and upload history.
- **OCR & Dual-Provider AI Extraction**: PyMuPDF text-layer extraction + Pillow/Tesseract OCR for images and scanned PDFs, parsed into structured JSON via **Google Gemini** or **Groq** (with runtime provider switching, missing API key detection, and timeout handling).
- **Human Review & Correction**: Editable invoice review form for vendor metadata, line items, quantities, unit prices, GST, discounts, totals, and explicit human confirmation before payment approval.
- **Deterministic Financial Validation**: Server-side `Python Decimal` validation checking `quantity × unit_price`, subtotal vs. line items, discount sanity, GST rate math, total amount reconciliation, missing fields, and duplicate invoice numbers (`Valid`, `Warning`, `Error`).
- **Expense Categorization & Analytics**: Auto-categorization into 8 categories (`Food`, `Shopping`, `Travel`, `Medical`, `Office expenses`, `Utilities`, `Education`, `Other`) with manual override, vendor spending table, and month-over-month comparisons.
- **AI Invoice Summary**: Executive summary generation combining deterministic validation checks with Gemini/Groq insights.
- **PDF & Excel Reporting**: Individual invoice PDF, combined invoice ledger PDF, monthly expense PDF (ReportLab), monthly summary JSON, and multi-sheet `.xlsx` export (OpenPyXL).
- **Personal & Retailer Modes**: Switch modes within an account. Personal mode highlights analytics and quick-access expense categories (Food, Shopping, Travel, Medical, and more); Retailer mode provides reports and invoice summaries. Shared invoice processing remains available in both modes.

## Project Structure

```
.
├── frontend/                  # React + Vite + Tailwind CSS + Recharts
│   ├── src/
│   │   ├── components/        # ProtectedRoute, KpiCard, StatusBadge
│   │   ├── contexts/          # Workspace mode context
│   │   ├── hooks/             # AuthProvider, useAuth, useTheme
│   │   ├── layouts/           # AppLayout (Amazon-inspired top bar + sidebar)
│   │   ├── pages/             # Dashboard, Upload, Invoices, InvoiceDetail, Extraction, Validation, Categories, Analytics, Reports, Settings, Login, Register
│   │   ├── services/          # Axios API client with JWT interceptors
│   │   └── utils/             # Currency/date formatters & category constants
│   ├── package.json
│   └── vite.config.js
├── backend/                   # Python FastAPI + SQLAlchemy + SQLite/PostgreSQL
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── models/                # User, Invoice, InvoiceItem
│   ├── schemas/               # Pydantic v2 request/response schemas
│   ├── routers/               # auth, invoices, analytics, reports, ai
│   ├── services/              # ocr_service, ai_service, validation_service, categorization_service, report_service
│   ├── utils/                 # security (JWT + bcrypt)
│   ├── tests/                 # Pytest test suite
│   ├── uploads/               # Stored invoice documents (per-user subdirectories)
│   └── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

## Quick Start

### Run with Docker Compose

Install Docker with Docker Compose, then run these commands from the project root:

```bash
cp .env.example .env
```

Generate a signing key and set `SECRET_KEY` in `.env`; also set
`APP_ENV=production`. Add a `GEMINI_API_KEY` or `GROQ_API_KEY` if you want to
use AI extraction. For example, generate a key with:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Then start the application:

```bash
docker compose up --build -d
```

Open `http://localhost:8080` (or the port configured by `APP_PORT` in `.env`).
The frontend container serves the built app and proxies `/api` requests to the
backend. SQLite data and uploaded invoices are stored in Docker volumes and
survive container recreation. To stop the services without deleting that data:

```bash
docker compose down
```

To remove the persisted database and uploads as well, run
`docker compose down --volumes`.

### Deploy frontend and backend to Vercel

The root `vercel.json` defines two Vercel services in one project: the Vite
frontend in `frontend/` and the FastAPI app in `backend/`. Set the Vercel project
root to the repository root. Requests under `/api/` are routed to FastAPI with
their original path (for example, `/api/auth/register`); all other requests go
to the frontend, whose rewrite serves the SPA for routes such as `/login` and
`/register`.

The frontend API client defaults to `/api` and appends endpoint paths without
duplicating the `/api` prefix. For this single-project deployment, leave
`VITE_API_BASE_URL` unset or set it to `/api`.

Set these backend environment variables in Vercel:

- `APP_ENV=production` and a unique generated `SECRET_KEY`.
- `DATABASE_URL` to managed PostgreSQL (`postgres://` and `postgresql://` URLs
  are normalized to psycopg automatically). PostgreSQL is required for durable
  user accounts and data in serverless deployments.
- `CORS_ORIGINS` to include `https://incomeai.vercel.app` and any other
  explicitly trusted origins. FastAPI also permits HTTPS origins matching
  `*.vercel.app` for Vercel preview deployments.
- Add `GEMINI_API_KEY` or `GROQ_API_KEY` if AI extraction is required.

If `DATABASE_URL` is unset in production, the backend falls back to SQLite at
`/tmp/invoicepilot.db`; relative SQLite paths and upload directories also fall
back to `/tmp`. This avoids write attempts in Vercel's read-only deployment
directory, but `/tmp` is ephemeral and may be isolated between function
instances. Do not rely on this fallback for production persistence. Uploaded
files stored in `/tmp/invoicepilot_uploads` are likewise temporary; use durable
object storage for files that must survive requests or deployments.

The existing SQLite database and uploaded files are not automatically migrated
to hosted services. Move them separately if they contain data you need to keep.
For an initial target of 100 concurrent users, start with a PostgreSQL-backed
instance sized for at least 2 vCPUs and configure workers to match available CPU,
then load-test authenticated dashboard, invoice, and upload workflows in staging.
This is a starting point, not a capacity guarantee; OCR and AI requests have
different CPU and external-service limits.

### Run locally without Docker

### 1. Configure Environment
Copy `.env.example` to `backend/.env`, set a unique `SECRET_KEY`, and configure
`GEMINI_API_KEY` and/or `GROQ_API_KEY` if needed:
```bash
cp .env.example backend/.env
```

### 2. Backend Setup & Run
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # On Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Frontend Setup & Run
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## Running Tests

### Backend API & Unit Tests
```bash
backend/.venv/bin/pytest backend/tests -v
```

### Frontend Production Build
```bash
cd frontend && npm run build
```
