# TestCase Pro

TestCase Pro is a test-case management app for QA teams. It runs as one Cloudflare Worker: Hono renders the pages and the JSON API, D1 stores the data, R2 stores attachments, and KV holds sessions limits and upload tokens. Admins connect Gemini Spark through a Model Context Protocol server at `/mcp`.

Technical detail lives in [architecture.md](architecture.md).

## What you can do

- **Requirements.** Track user stories as `Open`, `In Progress`, `Implemented`, or `Closed`, and link them to test cases. Requirement ids such as `REQ-001` are unique inside an organization.
- **AI test cases.** From a requirement, generate titles, preconditions, priority, steps, and expected results with Workers AI (`@cf/meta/llama-3-8b-instruct`). Matching titles update existing cases. New titles are inserted. A progress stream reports reading, scenarios, and creation.
- **Test plans.** Browse cases in a folder tree, draft cases, tag them, and import or export CSV.
- **Test runs.** Build a suite from selected cases and record each step as Passed, Failed, Blocked, or Not Run. Formal run records also accept `passed`, `failed`, `blocked`, `skipped`, and `untested`, with notes, duration, and defects.
- **Dashboard.** See counts for cases, requirements, suites, and runs, plus outcome charts.
- **Organizations.** Signup creates a company and its first admin in one step. Admins add managers, testers, and viewers.
- **Private work.** Suites, plans, cases, and runs are public to the organization or private to the owner, admins, managers, and people you grant access.
- **API keys and Gemini Spark.** Admins create `tcm_live_` keys. Gemini Spark calls `/mcp` with that key.

Guests can open the site. Lists stay empty until someone signs in, because every query is limited to an organization.

## Roles

| Role | What they can do |
| --- | --- |
| Admin | Manage users, API keys, and every resource in the organization |
| Manager | Create, edit, and delete resources. Cannot manage users or keys |
| Tester | Create and update. Cannot delete. Private items need ownership or a grant |
| Viewer | Read only |

Public means every member of your organization. It does not publish the item on the internet. Private means admins, managers, the owner, and members you select with read, write, or manage access.

## Day to day

### Create the organization

1. Open **Sign up**.
2. Enter the organization name, your name, email, and a password of at least 8 characters.
3. You land on the dashboard as that organization's admin.

There is no email service. When an admin adds someone, they set a temporary password and share it through a channel you already trust.

### Add people and keys

1. Open **Admin**. Only admins see this page.
2. On **Users**, add a person, choose a role, and revoke access when they should stop signing in. The organization keeps at least one active admin, and you cannot revoke yourself.
3. On **API Keys**, generate a key, choose `read`, `write`, and `admin` scopes, and copy the secret. It is shown once. The server stores a SHA-256 hash and a short prefix. Revoke a key to stop it immediately.
4. On **MCP & Integrations**, copy the server URL and the JSON snippet into Gemini Spark. Send `Authorization: Bearer tcm_live_…` on every request, including initialize.

### Write and run tests

1. Open **Requirements**, choose **New Story**, and save a title, acceptance criteria, and status.
2. Choose **Generate**, optionally pick a folder, and start generation. The progress overlay reports each milestone, then the linked cases appear in **Test Plan**.
3. Open **Test Plan** to review steps, tags, and visibility. Choose **Private** and select members when the case should stay off the shared list.
4. Open **Test Run**, create a suite from the cases you want to execute, and mark each step. The dashboard charts update from those results.

Workers AI runs in production. `npm run dev` uses `wrangler dev --local`, which keeps D1, KV, and R2 on your machine and does not call Workers AI.

## Setup

You need Node.js 18 or newer and a Cloudflare account. Wrangler is installed with the project dependencies. Use that copy (`npx wrangler` or the npm scripts) rather than a global install.

```bash
npm install
npm run css:build
```

Create the resources once, then put the ids Wrangler prints into `wrangler.toml`:

```bash
npx wrangler d1 create testcase-pro-db
npx wrangler kv namespace create SESSIONS
npx wrangler r2 bucket create testcase-pro-attachments
```

The Worker bindings are `DB`, `SESSIONS`, and `ATTACHMENTS`. The attachments bucket name in this project is `testcase-pro-attachments`.

Apply every file in `drizzle/`, in order:

```bash
npm run db:migrate          # local D1
npm run db:migrate:prod     # remote D1
```

`npm run db:migrate:prod` runs `wrangler d1 migrations apply testcase-pro-db --remote`. Wrangler records applied files in `d1_migrations` and rolls back a file that fails. Remote D1 cannot add a column with `DEFAULT CURRENT_TIMESTAMP` or a `REFERENCES` clause that also has a non-null default. `drizzle/0002_enterprise.sql` follows those limits and backfills existing rows into organization `1` (`default`) as active admins, with visibility `public`.

Local secrets live in `.dev.vars` (this file stays out of git):

```
JWT_SECRET="replace-with-a-long-random-string"
```

For the deployed Worker:

```bash
npx wrangler secret put JWT_SECRET
```

Start the app:

```bash
npm run dev
```

Open `http://127.0.0.1:8787`. Session cookies are `Secure` only on HTTPS, so local HTTP can store the login. Production always sets `Secure`.

Deploy after the remote database migration and the R2 bucket exist:

```bash
npm run css:build
npm run deploy
```

`scripts/seed.sql` is sample folders and tags. Its user row uses a placeholder password hash, so create your admin with signup instead of that seed login.

## Pages

| Path | Purpose |
| --- | --- |
| `/auth/signup`, `/auth/signin` | Create a company or sign in |
| `/dashboard` | Counts and charts |
| `/requirements` | User stories and AI generation |
| `/test-plan` | Folders, plans, and cases |
| `/test-run` | Suites and step execution |
| `/reports` | Filterable case report |
| `/admin` | Users, API keys, and Gemini Spark |

## API

All `/api` responses use `Cache-Control: private, no-store`. Send the session cookie or `Authorization: Bearer` with a JWT or a `tcm_live_` key.

### Authentication

- `POST /api/auth/signup` — organization name, name, email, password. Optional `slug`.
- `POST /api/auth/signin`
- `POST /api/auth/signout`
- `GET /api/auth/session`

Signup is limited to 5 attempts per IP per hour. Sign-in is limited to 10 attempts per IP and email per 15 minutes.

### Organization

- `GET /api/org/members` — active members, for private-access pickers
- `GET /api/admin/users` — admin only
- `POST /api/admin/users` — add a user with a role and temporary password
- `PUT /api/admin/users/:id` — change name, role, or status
- `DELETE /api/admin/users/:id` — disable the user
- `GET /api/admin/api-keys`
- `POST /api/admin/api-keys` — returns the raw secret once. Limited to 20 creates per user per hour
- `DELETE /api/admin/api-keys/:id` — revoke

### Catalog

- `GET|POST /api/folders`, `PUT|DELETE /api/folders/:id`
- `GET|POST /api/tags`
- `GET|POST /api/test-cases`, `GET|PUT|DELETE /api/test-cases/:id`
- `GET /api/test-cases/export`, `POST /api/test-cases/import`, `DELETE /api/test-cases/bulk-delete`
- `GET|POST /api/test-suites`, `GET|PUT|DELETE /api/test-suites/:id`
- `GET|PUT /api/test-runs/:id` — a single execution entry inside a suite
- `GET|POST /api/plans`, `GET|PUT|DELETE /api/plans/:id`
- `GET|POST /api/execution-runs`, `GET|PUT|DELETE /api/execution-runs/:id`
- `POST /api/execution-runs/results` — record `passed`, `failed`, `blocked`, `skipped`, or `untested`
- `GET /api/requirements`, `POST /api/requirements`, `PUT|DELETE /api/requirements/:id`
- `POST /api/requirements/:id/generate-test-cases` — Server-Sent Events
- `GET /api/dashboard/stats`
- `POST /api/attachments` — JSON metadata plus base64 bytes
- `PUT /api/attachments/upload/:token` — bytes for a signed upload link. The token is 48 hex characters and expires in 10 minutes

Create and update bodies accept `visibility` (`public` or `private`) and `memberAccess` (`userId` plus `read`, `write`, or `manage`). Attachments allow PNG, JPEG, GIF, WebP, PDF, plain text, CSV, JSON, and ZIP, up to 10 MB. The declared type must match the file bytes.

### MCP

- `POST /mcp` — JSON-RPC 2.0. `Accept: text/event-stream` returns the same result as an SSE `message` event.
- `GET /mcp` — SSE stream with the endpoint URL and keepalives.
- `DELETE /mcp` — `204`.

`ping` is the only method that works without a key. Tools: `suites_*`, `plans_*`, `cases_*`, `runs_*`, `results_record`, `attachments_upload`. Resources: `tcm://suites/{id}`, `tcm://plans/{id}`, `tcm://runs/{id}/summary`.

## Project layout

```
src/
  index.ts                 # Hono app and route mounting
  types.ts
  db/schema.ts             # Drizzle schema
  lib/auth.ts              # Passwords, JWT, API key hashing
  lib/access.ts            # Organization and visibility filters
  lib/rate-limit.ts
  middleware/auth.ts       # Cookie, JWT, and API key auth
  services/catalog.ts      # Shared create/update/delete used by REST and MCP
  mcp/handler.ts
  routes/api/              # JSON routes, including admin, plans, runs, attachments
  routes/pages/            # Server-rendered pages
  components/              # Hono JSX
  static/styles.css        # Built Tailwind output
drizzle/                   # Ordered D1 migrations, including 0002_enterprise.sql
wrangler.toml
architecture.md
```

## How the Worker is put together

Pages and JSON routes ship in the same Worker. Static CSS is cached for one year. API responses are private and are not stored in the shared edge cache, so one organization's data cannot be served to another. ETags still allow a `304` when the body is unchanged.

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

```mermaid
sequenceDiagram
    participant Browser
    participant Worker as Cloudflare Worker
    participant D1
    participant AI as Workers AI

    Browser->>Worker: POST /api/requirements/:id/generate-test-cases
    Worker-->>Browser: text/event-stream
    Worker-->>Browser: status reading
    Worker->>D1: Load the requirement and linked cases
    Worker-->>Browser: status scenarios
    Worker->>AI: llama-3-8b-instruct
    AI-->>Worker: JSON test cases
    Worker-->>Browser: status creating
    Worker->>D1: Insert or update cases in this organization
    Worker-->>Browser: status complete
```

## Stack

- **Cloudflare Workers** runs the app at the edge with the D1, KV, R2, and Workers AI bindings in `wrangler.toml`.
- **Hono** provides the router, JSX server rendering, and middleware.
- **D1 and Drizzle** store relational data. Migrations are SQL files in `drizzle/`, applied by Wrangler.
- **Tailwind CSS** is built to `src/static/styles.css` before deploy.
- **HTMX and Alpine.js** handle partial updates and form state in the browser.
- **Chart.js** draws the dashboard.

## Later

Custom generation prompts, Jira or GitHub import, and Playwright export are not in this version.

## License

MIT
