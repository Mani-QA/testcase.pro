# TestCase Pro

TestCase Pro is a production-ready test-case management platform for QA teams, deployed as a single Cloudflare Worker. Hono renders both the server-side HTML pages and the JSON API, Cloudflare D1 stores relational data, R2 stores file attachments, KV holds rate-limit buckets and signed upload tokens, and Workers AI generates test cases from requirements. Admins can connect AI agents such as Gemini Spark via the built-in Model Context Protocol (MCP) server at `/mcp`.

Technical implementation details live in [architecture.md](architecture.md), and repository development rules live in [AGENTS.md](AGENTS.md).

## Functional Features

### 1. Executive Dashboard (`/dashboard`)
- **KPI overview cards** with live counts for Test Cases, Pass Rate, Test Suites, and Executed Runs (plus linked requirements count).
- **Interactive status distribution doughnut chart** (Passed, Failed, Blocked, Not Run) — click any slice to jump directly to filtered test runs.
- **30-day execution trend line chart** showing daily execution activity.
- **Recent test suites table** with inline segmented progress bars, monospace result counts, status pills, and pass rates.

### 2. Guest Mode Demo Workspace
- Unauthenticated visitors can immediately explore a realistic, read-only **CloudShop Core** QA workspace before signing in — without touching D1 or exposing any real tenant data.
- Includes **6 hierarchical folders**, **6 tags**, **2 test plans**, **8 requirements** (`REQ-001`–`REQ-008`), **16 detailed test cases** with steps, **4 test suites**, **3 formal execution runs**, and **31 run entries** anchored to today's date so 30-day charts are always active.
- All mutation endpoints remain strictly blocked with HTTP `401`.

### 3. Requirements Management & AI Test Case Generation (`/requirements`)
- Create, edit, view, and track user stories with unique per-organization IDs (`REQ-001`, etc.), acceptance criteria, and semantic status pills (`Approved`, `In Review`, `In Progress`, `Open`, `Draft`, `Closed`).
- Link requirements to test cases and view linked case counts and full step details.
- **AI test case generation** powered by Cloudflare Workers AI (`@cf/meta/llama-3-8b-instruct`) via Server-Sent Events (SSE), streaming real-time progress across reading, scenario synthesis, and database creation. Matching titles update existing cases; new titles insert linked cases into the chosen folder.

### 4. Test Plans & Test Case Authoring (`/test-plan`, `/test-case/:id`)
- Organize test cases in a **nested folder tree** with recursive descendant filtering (`?folderId=`).
- Create and manage test plans alongside detailed test cases featuring preconditions, priority (`High`, `Medium`, `Low`), status, automation flag, tags, visibility (`public` / `private`), and ordered step-by-step expected results.
- **CSV import and export** for bulk test case management.
- Bulk delete support for managing large suites.

### 5. Test Runs & Wide-Screen Active Execution (`/test-run`, `/test-run/:id`)
- View **Tracked Runs** (formal execution records with environment tags such as `staging` / `pre-prod` and inline pass/fail/blocked counts) alongside **Test Suites** in a responsive 2-column grid.
- Filter suites by status chip (`All Suites`, `Passed`, `Failed`, `Blocked`, `Not Run`).
- **Wide-screen master-detail split view** on `/test-run/:id`: a sticky left rail lists all test suites with active highlight and progress bars; clicking any suite opens its execution details on the right without losing context. Collapses cleanly on mobile/tablet viewports.
- Expand individual test cases to record or inspect step-level statuses (`Passed`, `Failed`, `Blocked`, `Not Run`) with single-line monospace step badges and **Execution Notes / Actual Result** (visible in both edit and read-only Guest Mode).

### 6. Analytics & Filterable Reports (`/reports`)
- Summary KPIs covering total test cases, test suites, total executions, and overall pass rate.
- Theme-aware **Execution Status** doughnut, **Test Case Priority** bar, **Execution Trend** line, and **Suite Performance** progress bars.
- Filterable **Test Cases Report** table (`?priority=`, `?status=`, `?automated=`) with toggleable columns and one-click CSV export.

### 7. Modern UI Shell, Themes & Navigation
- Built on the **Stitch Master Design System** (reference screens preserved in `screens/`): Inter + JetBrains Mono typography, crisp 1px borders, semantic QA status palette (`passed`, `failed`, `blocked`, `retest`, `untested`).
- **Collapsible sidebar** (`240px` desktop ↔ `64px` icon rail, persisted in `localStorage`) plus responsive mobile drawer and bottom navigation bar.
- **Sticky `56px` top bar** with breadcrumb trail, workspace status pill, quick create/sign-in button, and **Light / Dark theme toggle** (persisted with early hydration to prevent flash).
- **Global Command Palette (`⌘K` / `Ctrl+K`)** for instant keyboard navigation across pages and quick actions.
- Inline SVG favicon and cache-busted stylesheet delivery.

### 8. Multi-Tenant Organizations, RBAC & Private Access (`/admin`)
- Self-service signup creates an organization and its first `admin` user atomically via D1 `batch()`.
- Role-based access control: `admin`, `manager`, `tester`, and `viewer`.
- Per-resource visibility (`public` to the organization, or `private` to admins, managers, owners, and explicitly granted users with `read` / `write` / `manage` permissions) across suites, plans, cases, and runs.
- Admin console for managing organization users, disabling accounts, issuing/revoking `tcm_live_` API keys, and viewing MCP setup snippets.

### 9. Anti-Spam Signup Protection & Security
- Layered defenses on `POST /api/auth/signup`:
  - Off-screen **honeypot field** (`website`) hidden from assistive tech (`aria-hidden="true"`, `tabindex="-1"`).
  - **HMAC-SHA256 signed form timing token** (`formToken`) rejecting instant bot POSTs (< 2s) and stale tokens (> 1h).
  - **Layered fail-closed KV rate limits**: per-IP (`3`/hr), global burst cap (`20`/hr), and per-email-domain cap (`5`/24h consumer providers, `2`/24h custom domains).
  - **Disposable / known-spam email domain blocklist** and whitespace rejection.
  - **Content filtering** blocking URLs, shorteners, newlines, crypto/casino promo keywords, and random gibberish in name fields.
  - **Optional Cloudflare Turnstile** verification — activates automatically when `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are configured.
- Authentication via `HttpOnly`, `SameSite=Strict` JWT cookies (browser `POST /api/auth/signout` redirects cleanly with `303` → `/dashboard`), Bearer JWTs, or constant-time hashed `tcm_live_` API keys.
- All `/api/*` responses set `Cache-Control: private, no-store` and `Vary: Cookie, Authorization`.
- File uploads validated by MIME magic bytes (up to 10 MB) and stored in R2 via short-lived KV upload tokens.

### 10. MCP Server & Automation (`/mcp`)
- JSON-RPC 2.0 Model Context Protocol endpoint (`POST /mcp`, SSE `GET /mcp`, `DELETE /mcp`) supporting protocol version `2025-03-26`.
- Tools: `suites_*`, `plans_*`, `cases_*`, `runs_*`, `results_record`, `attachments_upload`.
- Resources: `tcm://suites/{id}`, `tcm://plans/{id}`, `tcm://runs/{id}/summary`.
- All tool arguments validated with Zod and scoped by API key permissions (`read`, `write`, `admin`).

---

## User Guide

### Explore in Guest Mode
1. Visit `https://testcase.pro/dashboard` — no account needed.
2. Browse **Requirements**, **Test Plans**, **Test Runs**, **Active Execution** (`/test-run/1`), and **Reports** using the sample **CloudShop Core** dataset.
3. Press **`⌘K`** (or **`Ctrl+K`**) anywhere to open the Command Palette, and use the moon/sun button in the top bar to switch between Light and Dark mode.

### Create Your Organization & Run Tests
1. Open **Sign up** (`/auth/signup`), enter your organization name, full name, email, and a password (8+ characters). You become the organization's `admin`.
2. Open **Requirements** → **New Story**, add a title, acceptance criteria, and status.
3. Click **Generate** on a requirement, optionally choose a folder, and watch the SSE progress stream create linked test cases in **Test Plan**.
4. Open **Test Plan** to organize folders, refine steps/tags, import/export CSV, or restrict visibility to **Private** with explicit member grants.
5. Open **Test Runs** → **New Test Suite**, pick test cases, and execute them step-by-step on `/test-run/:id`. Use the wide-screen left rail to switch between suites.
6. Open **Reports** to analyze pass rates, filter test cases, and export CSV.

### Manage Users, API Keys & MCP
1. Open **Admin** (`/admin`, visible to `admin` users only).
2. Add team members (`manager`, `tester`, `viewer`) or disable accounts under **Users**.
3. Generate scoped `tcm_live_` API keys under **API Keys** (the raw secret is displayed once; only the prefix and SHA-256 hash are stored).
4. Copy the `/mcp` endpoint URL and JSON snippet from **MCP & Integrations** to connect Gemini Spark or other MCP clients.

### Roles Summary

| Role | Access |
| --- | --- |
| `admin` | Manage users, API keys, and every resource in the organization |
| `manager` | Create, edit, and delete resources. No user or API key administration |
| `tester` | Create and update resources. Cannot delete. Private items require ownership or a grant |
| `viewer` | Read-only access to permitted resources |

---

## Architecture Information

TestCase Pro ships as a **single Cloudflare Worker** serving HTML pages, static assets, JSON REST APIs, and the MCP server from one isolate.

### Bindings (`wrangler.toml`)

| Binding | Service | Purpose |
| --- | --- | --- |
| `DB` | Cloudflare D1 (`testcase-pro-db`) | Multi-tenant relational SQL database |
| `SESSIONS` | Cloudflare KV | Fail-closed rate-limit buckets & 10-minute signed upload tokens |
| `ATTACHMENTS` | Cloudflare R2 (`testcase-pro-attachments`) | Binary attachment storage (`{org_id}/{type}/{id}/{uuid}-{filename}`) |
| `AI` | Workers AI | Requirement-to-test-case generation |
| `JWT_SECRET` | Worker Secret (`.dev.vars` locally) | JWT signing & HMAC form-timing tokens |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Optional Vars/Secret | Enables Cloudflare Turnstile on signup when set |

### Database Schema & Tenancy Flow

```mermaid
erDiagram
    organizations ||--o{ users : employs
    organizations ||--o{ test_cases : owns
    users ||--o{ test_cases : authors
    folders ||--o{ test_cases : organizes
    test_cases ||--o{ test_case_steps : contains
    requirements ||--o{ test_case_requirements : maps
    test_cases ||--o{ test_case_requirements : links

    organizations {
        int id PK
        string name
        string slug UK
    }
    users {
        int id PK
        int org_id FK
        string email UK
        string role
        string status
    }
    requirements {
        int id PK
        int org_id FK
        string reqId
        string title
        string status
    }
    test_cases {
        int id PK
        int org_id FK
        string title
        string visibility
        int folderId FK
    }
```

### AI Generation Stream Flow

```mermaid
sequenceDiagram
    participant Browser
    participant Worker as Cloudflare Worker
    participant D1
    participant AI as Workers AI

    Browser->>Worker: POST /api/requirements/:id/generate-test-cases
    Worker-->>Browser: text/event-stream (reading)
    Worker->>D1: Load requirement & linked cases
    Worker-->>Browser: text/event-stream (scenarios)
    Worker->>AI: @cf/meta/llama-3-8b-instruct
    AI-->>Worker: Structured JSON test cases
    Worker-->>Browser: text/event-stream (creating)
    Worker->>D1: Insert/update org-scoped cases & steps
    Worker-->>Browser: text/event-stream (complete)
```

### Project Layout

```text
src/
  index.ts                 # Hono app entry and route mounting
  types.ts                 # Bindings and shared TypeScript types
  db/schema.ts             # Drizzle ORM schema for D1
  lib/auth.ts              # PBKDF2 passwords, JWT, API key hashing
  lib/access.ts            # org_id & private/public visibility helpers
  lib/rate-limit.ts        # Fail-closed KV sliding-window rate limiter
  lib/spam-guard.ts        # Honeypot, form timing, domain & content filters, Turnstile
  lib/guest-demo.ts        # Read-only CloudShop demo dataset (epoch-safe dates)
  middleware/auth.ts       # Cookie, Bearer JWT, and tcm_live_ API key auth
  services/catalog.ts      # Shared domain logic for REST and MCP
  mcp/handler.ts           # JSON-RPC 2.0 / SSE MCP server
  routes/api/              # JSON API endpoints
  routes/pages/            # Server-rendered Hono JSX pages
  components/              # Reusable UI components (Stitch Design System)
  styles/input.css         # Tailwind CSS source
  static/styles.ts         # Generated CSS module bundled into the Worker
drizzle/                   # Ordered D1 SQL migrations
screens/                   # Preserved Stitch Master Design System & reference HTML screens
scripts/                   # Active build/seed helpers (generate-css-module.js, seed.sql)
architecture.md            # Detailed backend/migration architecture notes
AGENTS.md                  # Antigravity development & GitNexus code-graph rules
```

### Local Setup & Deployment

```bash
npm install
npm run build            # Compiles Tailwind CSS -> src/static/styles.css & styles.ts
npm run db:migrate       # Apply Drizzle migrations to local D1
npm run dev              # Local Wrangler dev server at http://127.0.0.1:8787
```

Production deploy:

```bash
npm run db:migrate:prod  # Apply migrations to remote D1
npm run build
npm run deploy           # Deploy single Worker via Wrangler
```

---

## Tech Stack

- **Runtime & Hosting:** Cloudflare Workers (`nodejs_compat`)
- **Backend & SSR Framework:** Hono + Hono JSX
- **Database & ORM:** Cloudflare D1 (SQLite) + Drizzle ORM
- **Storage & Edge State:** Cloudflare R2 (attachments), Cloudflare KV (rate limits & signed upload tokens)
- **AI:** Cloudflare Workers AI (`@cf/meta/llama-3-8b-instruct`)
- **Styling & Typography:** Tailwind CSS (Stitch Master Design System), Inter, JetBrains Mono, Material Symbols Outlined
- **Client Interactivity & Charts:** HTMX, Alpine.js, Chart.js
- **Validation & Security:** Zod / `@hono/zod-validator`, Web Crypto API (PBKDF2, SHA-256, HMAC, constant-time comparison), optional Cloudflare Turnstile
- **Developer Tooling:** TypeScript, Wrangler CLI, GitNexus local code graph (`.gitnexus/`, gitignored)

---

## Pending Features and Roadmap

- **Email delivery & verification:** Transactional email integration for signup verification, password resets, and user invites.
- **Cloudflare Turnstile activation:** Configure `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in production if bot traffic increases.
- **Dedicated Defects tracker:** First-class defect records linked directly to failed test results and external issue trackers.
- **Integrations:** Jira / GitHub Issues import and bidirectional status sync.
- **Automation export:** Generate Playwright / Cypress test skeletons from approved test cases.
- **Custom AI prompts:** Allow organizations to configure custom generation templates and select newer Workers AI models per workspace.
- **Remaining UI polish:** Address minor non-blocking Alpine `x-collapse` warning on `/test-plan` and expand Stitch dark-mode styling inside legacy form/modal views.

## License

MIT
