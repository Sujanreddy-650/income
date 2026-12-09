# InvoicePilot — AI-Powered Invoice & Expense Management Platform

InvoicePilot is a full-stack invoice processing, OCR extraction, deterministic financial validation, categorization, analytics, and reporting platform built with **React + Vite + Tailwind CSS** on the frontend and **FastAPI + MongoDB** on the backend.

## Features

- **JWT Authentication & Per-User Isolation**: Registration, login, logout, bcrypt password hashing, protected routes, user profile editing, and strict per-user database isolation.
- **Professional SaaS Dashboard**: Live KPI cards (total invoices, total expenses, monthly expenses, paid amounts, pending amounts), monthly spending area chart, category breakdown pie chart, payment status overview, pending approvals, and recent invoices table.
- **Multi-File Invoice & Receipt Upload**: Drag-and-drop batch uploads for PDF, JPG, PNG, and WEBP files with MIME/extension/size validation, progress indicator, and upload history.
- **OCR & Dual-Provider AI Extraction**: PyMuPDF text-layer extraction + Pillow/Tesseract OCR for images and scanned PDFs, parsed into structured JSON via **Google Gemini** or **Groq** (with runtime provider switching, missing API key detection, and timeout handling).
- **Human Review & Correction**: Editable invoice review form for vendor metadata, line items, quantities, unit prices, GST, discounts, totals, and explicit human confirmation before payment approval.
- **Deterministic Financial Validation**: Server-side `Python Decimal` validation checking `quantity × unit_price`, subtotal vs. line items, discount sanity, GST rate math, total amount reconciliation, missing fields, and duplicate invoice numbers (`Valid`, `Warning`, `Error`).
- **Expense Categorization & Analytics**: Auto-categorization into 8 categories (`Food`, `Shopping`, `Travel`, `Medical`, `Office expenses`, `Utilities`, `Education`, `Other`) with manual override, vendor spending table, and month-over-month comparisons.
- **AI Invoice Summary**: Executive summary generation combining deterministic validation checks with Gemini/Groq insights.
- **Project RAG Chat**: Authenticated assistant searches project documentation with Gemini embeddings and MongoDB Atlas Vector Search, cites source paths, and declines questions unsupported by indexed material.
- **PDF & Excel Reporting**: Individual invoice PDF, combined invoice ledger PDF, monthly expense PDF (ReportLab), monthly summary JSON, and multi-sheet `.xlsx` export (OpenPyXL).
- **Personal & Retailer Modes**: Switch modes within an account. Personal mode highlights analytics and quick-access expense categories (Food, Shopping, Travel, Medical, and more); Retailer mode provides reports and invoice summaries. Shared invoice processing remains available in both modes.

## Project Structure

```
.
├── frontend/                  # React + Vite + Tailwind CSS + Recharts
│   ├── src/
│   │   ├── components/        # ProtectedRoute, KpiCard, StatusBadge, ProjectChatWidget
│   │   ├── contexts/          # Workspace mode context
│   │   ├── hooks/             # AuthProvider, useAuth, useTheme
│   │   ├── layouts/           # AppLayout (Amazon-inspired top bar + sidebar)
│   │   ├── pages/             # Dashboard, Upload, Invoices, InvoiceDetail, Extraction, Validation, Categories, Analytics, Reports, Settings, Login, Register
│   │   ├── services/          # Axios API client with JWT interceptors
│   │   └── utils/             # Currency/date formatters & category constants
│   ├── package.json
│   └── vite.config.js
├── backend/                   # Python FastAPI + MongoDB
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── models/                # User, Invoice, InvoiceItem
│   ├── schemas/               # Pydantic v2 request/response schemas
│   ├── routers/               # auth, invoices, analytics, reports, ai, chat
│   ├── services/              # OCR, AI, validation, categorization, reporting, project knowledge retrieval
│   ├── utils/                 # security (JWT + bcrypt)
│   ├── tests/                 # Pytest test suite
│   ├── uploads/               # Stored invoice documents (per-user subdirectories)
│   └── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

## Quick Start

### Run locally

Copy the environment template and configure MongoDB Atlas, a unique `SECRET_KEY`,
and AI provider keys if needed:

```bash
cp .env.example .env
```

Start the backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # On Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Deploy frontend and backend to Vercel

The root `vercel.json` defines two Vercel services in one project: the Vite
frontend in `frontend/` and the FastAPI app in `backend/`. Set the Vercel project
root to the repository root and set its Framework Preset to **Services** in
Project Settings → Build & Deployment. Requests under `/api/` are routed to FastAPI with
their original path (for example, `/api/auth/register`); all other requests go
to the frontend, whose rewrite serves the SPA for routes such as `/login` and
`/register`.

The frontend API client defaults to `/api` and appends endpoint paths without
duplicating the `/api` prefix. For this single-project deployment, leave
`VITE_API_BASE_URL` unset or set it to `/api`.

Set these backend environment variables in Vercel:

- `APP_ENV=production` and a unique generated `SECRET_KEY`.
- `MONGODB_URI` to your MongoDB Atlas connection string and `MONGODB_DATABASE`
  to the database name. Keep the URI in the deployment environment settings.
- `CORS_ORIGINS` to include `https://incomeai.vercel.app` and any other
  explicitly trusted origins. FastAPI also permits HTTPS origins matching
  `*.vercel.app` for Vercel preview deployments.
- Add `GEMINI_API_KEY` or `GROQ_API_KEY` if AI extraction is required.
- Set `GEMINI_API_KEY` for project chat embeddings (text generation still follows each account's Gemini or Groq setting).
- Set `KNOWLEDGE_ADMIN_KEY` to a long random value to allow reindexing through the protected API. Reindex requests require a logged-in account and the `X-Knowledge-Admin-Key` header.

The backend refuses to start in production unless `MONGODB_URI` is configured
and `SECRET_KEY` is a unique value. Uploaded files stored in
`/tmp/invoicepilot_uploads` are temporary; use durable object storage for files
that must survive requests or deployments.

Existing SQL database records and uploaded files are not automatically migrated
to MongoDB. Move them separately if they contain data you need to keep.

### Project chatbot knowledge

The indexer reads allowlisted project code and documentation. It excludes all
`.env*` files, uploads, dependencies, build outputs, lockfiles, and arbitrary
PDF/DOCX files outside `docs/` or `documentation/`. It does not ingest users'
uploaded invoices. Stable chunk IDs make reruns incremental without duplicate
chunks. MongoDB Atlas Vector Search must be available for the configured cluster.

For local setup, configure the RAG settings in `.env.example` as needed and
generate an admin key (for example, `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
Then run the indexer from the repository root:

```bash
backend/.venv/bin/python backend/scripts/ingest_project_knowledge.py
```

The indexer creates the Atlas vector index named by `RAG_INDEX_NAME` and
indexes the current project. Atlas may take a while to finish building the
index; chat search works once its status is `READY`. Reindexing can also be
triggered with `POST /api/chat/knowledge/reindex` using a valid bearer token
and the `X-Knowledge-Admin-Key` header. Chat questions use the authenticated
`POST /api/chat/message` endpoint. The floating assistant keeps the active
conversation in browser session storage and offers a clear button.

## Running Tests

### Backend API & Unit Tests
```bash
backend/.venv/bin/pytest backend/tests -v
```

### Frontend Production Build
```bash
cd frontend && npm run build
```
