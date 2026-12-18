# CivicAI – AI-Powered Smart City Civic Complaint Management Platform

CivicAI is a full-stack municipal grievance intake, triage, dispatch, and resolution tracking platform tailored for **Raipur, Chhattisgarh, India**. Citizens can report civic issues in **English or Hindi**, receive structured **Google Gemini AI** classification and urgency detection, and follow transparent resolution timelines while administrators and department officers manage assignments, analytics, and field resolution evidence.

---

## 1. Key Features

- **Role-Based Access Control (RBAC)**:
  - **Citizen**: Register/login, manage profile, submit bilingual complaints (English/Hindi) with photo evidence, view AI triage, track timeline, receive notifications, reopen resolved/rejected complaints, and submit 1–5 star feedback.
  - **Administrator**: Real-time dashboard & charts, search/filter/paginate all complaints, assign departments & officers, override priority/AI classification, manage departments and staff accounts, view city-wide analytics.
  - **Department Officer**: View complaints scoped strictly to their authorized department, update progress, upload resolution photo evidence, add resolution notes, and mark complaints resolved.
- **Google Gemini AI Complaint Intelligence (`google-genai`)**:
  - Uses structured JSON schema output via `client.interactions.create(...)` (`gemini-3.5-flash-lite`).
  - Automatically detects language, category, urgency (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), responsible department, concise summary, keywords, and recommended next action.
  - Validates AI output with Pydantic, retries transient failures, never blocks complaint submission, and falls back transparently to a bilingual English/Hindi rule-based classifier if Gemini is unavailable.
- **Security & Reliability**:
  - Bcrypt password hashing, signed JWT Bearer tokens with logout revocation blocklist, login brute-force lockout, API rate limiting, strict magic-byte image upload validation, and defensive HTTP headers.

---

## 2. Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide React, React Hook Form + Zod, Vitest + React Testing Library.
- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0 ORM, Alembic, Pydantic v2, PyJWT, Bcrypt, Google GenAI SDK (`google-genai`), Pytest.
- **Database**: SQLite (local development) / PostgreSQL 16 (production Docker Compose).

---

## 3. Project Structure

```text
civicai/
├── backend/
│   ├── alembic/              # Database migrations
│   ├── app/
│   │   ├── api/v1/           # REST endpoints (auth, complaints, ai, departments, notifications, analytics, feedback)
│   │   ├── core/             # Config, DB engine, constants, security, rate limiter
│   │   ├── middleware/       # Security headers, rate limiting, centralized error handlers
│   │   ├── models/           # SQLAlchemy ORM models (7 tables)
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── services/         # Gemini AI service, notifications, file storage, seeding
│   │   └── main.py           # FastAPI application entrypoint
│   ├── tests/                # Pytest unit & integration tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/       # ProtectedRoute, Badges, Timeline, AIAnalysisCard
│   │   ├── contexts/         # AuthContext
│   │   ├── layouts/          # DashboardLayout
│   │   ├── pages/            # 14 responsive pages (Citizen, Admin, Officer, Public)
│   │   ├── services/         # Typed Axios API client
│   │   ├── types/            # TypeScript interfaces
│   │   └── utils/            # Formatters and constants
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 4. Environment Configuration

Copy `.env.example` to `.env` in the repository root (or `backend/.env`):

```bash
cp .env.example .env
```

Key variables:
- `JWT_SECRET_KEY`: Random secret string (minimum 32 characters).
- `DATABASE_URL`: `sqlite:///./civicai.db` for local dev, or PostgreSQL URL for production.
- `GEMINI_API_KEY`: Your Google AI Studio Gemini API key. If omitted or placeholder, CivicAI runs cleanly using its bilingual rule-based fallback classifier.
- `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite`.

---

## 5. Local Development Setup

### Backend (FastAPI + Alembic)

```bash
cd civicai/backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive Swagger docs will be available at `http://localhost:8000/api/docs`.

When `ENVIRONMENT=development` and the database has no users, startup automatically seeds the 7 Raipur municipal departments plus demo accounts for immediate demonstration:
- **Citizen**: `citizen@civicai.in` / `Citizen@1234`
- **Admin**: `admin@civicai.in` / `Admin@1234`
- **Officer (Sanitation)**: `sanitation.officer@civicai.in` / `Officer@1234`

### Frontend (React + Vite)

```bash
cd civicai/frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## 6. Running Automated Tests

### Backend Tests (Pytest)
```bash
cd civicai/backend
python -m pytest -v
```

### Frontend Tests (Vitest + React Testing Library)
```bash
cd civicai/frontend
npm test
```

---

## 7. Production Deployment (Docker Compose)

```bash
cd civicai
cp .env.example .env
# Generate a strong random JWT_SECRET_KEY (>= 32 chars) and set GEMINI_API_KEY in .env
docker compose config --quiet
docker compose up --build -d
docker compose ps
docker compose exec backend alembic current
```

- Frontend (Nginx): `http://localhost:3000`
- Backend API & Swagger: `http://localhost:8000/api/docs`
- Direct backend health check: `http://localhost:8000/health`
- Proxied health check via Nginx: `http://localhost:3000/api/v1/health`

---

## 8. Example User Workflows

1. **Citizen Workflow**: Register at `/register` → Submit a bilingual complaint at `/submit-complaint` (with optional photo) → Inspect instant Gemini AI triage and tracking ID at `/complaints/:id` → Track notifications at `/notifications` → Rate resolution 1–5 stars or reopen if unsatisfied.
2. **Administrator Workflow**: Sign in → Inspect real-time KPIs & charts at `/admin` → Filter and assign complaints to a Raipur department and officer at `/admin/complaints` → Review/correct AI classifications → Manage departments & officers at `/admin/departments` → Explore trends at `/admin/analytics`.
3. **Officer Workflow**: Sign in → View department-scoped queue at `/officer` → Update complaint status to `IN_PROGRESS` → Upload resolution evidence photo and mark `RESOLVED`.
