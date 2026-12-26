# Agent Rules: TestCase Pro (`testcase.pro`)

This file holds the active Antigravity rules and development guidelines for this repository (converted from the removed `.cursorrules` and updated for the actual Cloudflare Workers architecture; see [architecture.md](architecture.md)).

## 1. Code Graph Workflow (GitNexus)

This repository is indexed locally with **GitNexus** (stored in `.gitnexus/`, gitignored) and wired to Antigravity MCP (`gitnexus`). Use the code graph for modifications, refactors, and bug fixes.

1. **Orient with the graph first**
   - Before editing code or investigating a bug, check symbol/flow context with the GitNexus MCP tools (or CLI):
     - `gitnexus context "<symbol>"` — inspect incoming/outgoing calls and execution flows.
     - `gitnexus query "<terms>"` — locate relevant symbols and flows (requires FTS extension; falls back to `gitnexus cypher` or text search if unavailable).
     - `gitnexus cypher "<query>"` — run direct graph queries over `CodeRelation` edges (`DEFINES`, `CALLS`, `ACCESSES`, `IMPORTS`, `CONTAINS`, `HANDLES_ROUTE`, `USES`, `STEP_IN_PROCESS`, etc.).

2. **Check blast radius before modifying shared code**
   - Run `gitnexus impact "<symbol>"` before changing any exported function, middleware, DB helper (e.g., `createDb`), service, or shared component.
   - Treat `HIGH` or `CRITICAL` risk results by reviewing all direct callers, affected processes, and affected modules before editing.
   - If `impact` reports `0` callers (`UNKNOWN`), do **not** assume the symbol is unused — confirm with a targeted text search (Hono middleware wiring, dynamic dispatch, and plain-object property access may not produce call edges).

3. **Keep the graph in sync**
   - Local `.git/hooks/post-commit` and `.git/hooks/post-merge` automatically refresh the index in the background using `gitnexus analyze --index-only`.
   - After large multi-file edits before committing, or if `gitnexus status` reports stale state, run:
     ```powershell
     $env:PATH = "C:\Users\Maniv\AppData\Roaming\fnm\node-versions\v22.22.1\installation;$env:PATH"
     gitnexus analyze --index-only
     ```
   - Never run `gitnexus analyze` without `--index-only` unless you explicitly want GitNexus to inject its own `AGENTS.md` / `CLAUDE.md` / skill blocks.

4. **Repository hygiene**
   - Never commit `.gitnexus/` or its LadybugDB files (`lbug`, caches).
   - GitNexus requires Node.js `^22.18.0 || >=24.11.0`; use the `fnm` `v22.22.1` installation when running CLI commands on this machine.
   - If keyword search reports FTS unavailable, run with network access:
     ```powershell
     $env:GITNEXUS_LBUG_EXTENSION_INSTALL = "auto"
     gitnexus analyze --repair-fts
     ```

## 2. Architecture & Stack Rules

- **Single Cloudflare Worker**: Hono serves both server-rendered JSX/HTML pages (`src/routes/pages/*`) and JSON API endpoints (`src/routes/api/*`) from one isolate (`src/index.ts`). Do not split frontend and backend into separate projects.
- **Bindings**: Use `env.DB` (Cloudflare D1), `env.SESSIONS` (KV for rate limits and upload tokens), `env.ATTACHMENTS` (R2 for attachments), `env.AI` (Workers AI), and `env.JWT_SECRET` (Worker secret / local `.dev.vars`).
- **Maintain auth separation**: Keep public routes separate from authenticated routes and enforce tenant (`org_id`) and role/permission checks on every resource query.
- **Build & CSS**: Run `npm run build` (`css:build`) after Tailwind/style changes so `src/static/styles.ts` stays in sync with `src/styles/input.css`.

## 3. Code Style & Component Organization

- Use TypeScript for all source files.
- Use Hono JSX functional components under `src/components/` with named exports.
- Keep components small, focused, and composable; maintain consistent prop naming.
- Use Tailwind CSS classes for styling.

## 4. Security Requirements

- Validate all request input on the server side (Zod / `@hono/zod-validator`).
- Use the existing authentication middleware (`src/middleware/auth.ts`) supporting `auth_token` `HttpOnly` cookies, Bearer JWTs, and `tcm_live_…` API keys with constant-time hash comparison.
- Never expose sensitive fields (password hashes, raw API key secrets after creation, stack traces) in API responses.
- Never hardcode secrets, credentials, or tokens in code; use Worker secrets and `.dev.vars` locally.
- Enforce `/api/*` `Cache-Control: private, no-store` and `Vary: Cookie, Authorization`, and keep KV rate limiting fail-closed.
- Use parameterized queries via Drizzle ORM.

## 5. Database Operations (Cloudflare D1 + Drizzle)

- Use Drizzle ORM (`createDb(c.env.DB)`) for all database queries; always scope queries by `org_id`.
- **D1 transaction rule**: D1 sessions reject SQL `BEGIN`, so do **not** use Drizzle `transaction()` — use D1 `batch()` for atomic multi-step writes.
- Respect foreign key constraints and maintain indexes for frequently queried columns.
- Never edit a migration file under `drizzle/*.sql` after Wrangler has applied it; add a new numbered migration instead.
- Avoid `ALTER TABLE ... ADD COLUMN ... REFERENCES ...` with a non-null default and `ADD COLUMN ... DEFAULT CURRENT_TIMESTAMP` in D1 migrations (see [architecture.md](architecture.md#migrations)).

## 6. UI/UX & Accessibility Guidelines

- Maintain the existing blue/purple/neutral design palette.
- Keep all pages and components responsive across mobile and desktop viewports.
- Show loading states during async operations and clear, actionable error/feedback messages (toasts/banners).
- Ensure semantic HTML, labels, focus states, and WCAG-compliant contrast.

## 7. Testing User Flows

- Start generated or authored test cases with `"Login with [Role]"` where role-based authentication applies.
- Follow the established folder/suite structure and preserve data integrity across test runs.
