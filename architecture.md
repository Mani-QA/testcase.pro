# TestCase Pro architecture

TestCase Pro is a Cloudflare Worker. Hono serves HTML pages and JSON APIs from one isolate. D1 stores relational data. KV holds rate-limit buckets and short-lived attachment upload tokens. R2 stores attachment bytes. Sessions are stateless JWTs in an `HttpOnly` cookie.

## Tenancy

Every account belongs to one organization. Signup creates the organization and the first user, with role `admin`, in one D1 batch so both rows commit together. D1 sessions reject SQL `BEGIN`, so the app does not use Drizzle `transaction()` for signup.

Existing databases are migrated by `drizzle/0002_enterprise.sql`:

- Organization `1` / slug `default` is inserted.
- Current users become active admins of that organization.
- Current suites, cases, folders, requirements, tags, and run entries receive `org_id = 1`.
- Visibility on existing product rows defaults to `public` inside that organization.
- New tables (`test_plans`, `test_runs`, `test_results`, `attachments`, `api_keys`, `resource_permissions`) are empty except for one default plan per organization.

The display name column stays `full_name`. API responses expose it as `name`. Email remains globally unique so an existing login still resolves a single account.

## Authorization

Requests are authenticated by the `auth_token` cookie, a Bearer JWT, or a Bearer API key shaped `tcm_live_…`.

API keys are stored as a prefix plus a SHA-256 hash from the Web Crypto API. The raw secret is returned once. Lookup loads rows by prefix and compares hashes in constant time. Expired and revoked keys are rejected. `last_used_at` is updated after a successful match.

Roles:

| Role | Access |
| --- | --- |
| admin | Organization users, API keys, and every resource in the organization |
| manager | Every resource in the organization. No user or key administration |
| tester | Create and update. Cannot delete. Private resources require ownership or an explicit grant |
| viewer | Read only |

`public` resources are visible to members of the same organization. `private` resources are visible to admins, managers, the owner, and rows in `resource_permissions` (`read`, `write`, `manage`). Queries include `org_id` from the authenticated user. A missing grant is returned as not found.

API key scopes are `read`, `write`, and `admin`. Session cookies carry every scope and are still limited by role.

Rate limits live in KV and fail closed when KV cannot be read. Signup allows 5 attempts per IP per hour. Sign-in allows 10 attempts per IP and email per 15 minutes. API key creation allows 20 keys per user per hour.

`/api/*` responses set `Cache-Control: private, no-store` and `Vary: Cookie, Authorization` after the handler runs. Static CSS stays `public, max-age=31536000, immutable`. Guests receive empty collections. A disabled user is rejected even when the JWT is otherwise valid.

Session cookies are `HttpOnly` and `SameSite=Strict`. The `Secure` flag is set when the request URL or `x-forwarded-proto` is HTTPS, so `wrangler dev` on HTTP can store the cookie.

## Product model

The original execution checklist remains `test_suites` plus `test_run_entries`. That is the Test Run screen.

These tables were added beside it:

- `test_plans` groups cases for planning.
- `test_runs` is the formal run record used by the API and MCP server.
- `test_results` stores `passed`, `failed`, `blocked`, `skipped`, or `untested`, plus notes, duration, and defects.
- `attachments` points at R2 keys `{org_id}/{resource_type}/{resource_id}/{uuid}-{filename}`.

Uploads accept PNG, JPEG, GIF, WebP, PDF, plain text, CSV, JSON, and ZIP, up to 10 MB, and the declared type must match the file bytes. A signed upload stores a 48-character hex token in KV under `upload:{token}` for 10 minutes. `PUT /api/attachments/upload/:token` accepts the bytes without a session cookie.

## MCP

`POST /mcp` is JSON-RPC 2.0. Clients that send `Accept: text/event-stream` receive the same result as an SSE `message` event. `GET /mcp` opens an SSE stream that advertises the endpoint and sends keepalives.

Tools cover suites, plans, cases, runs, `results_record`, and `attachments_upload`. Resources are `tcm://suites/{id}`, `tcm://plans/{id}`, and `tcm://runs/{id}/summary`.

Tool arguments are validated with Zod. The admin page prints the server URL and the Gemini Spark configuration snippet. Protocol version is `2025-03-26`. `DELETE /mcp` returns `204`. `initialize` requires the same bearer key as every other method except `ping`.

## Bindings

| Binding | Resource | Name |
| --- | --- | --- |
| `DB` | D1 | `testcase-pro-db` |
| `SESSIONS` | KV | Rate limits, upload tokens |
| `ATTACHMENTS` | R2 | `testcase-pro-attachments` |
| `AI` | Workers AI | Requirement generation |
| `JWT_SECRET` | Secret | Local value in `.dev.vars`. Production value from `wrangler secret put JWT_SECRET` |

Create the bucket with `npx wrangler r2 bucket create testcase-pro-attachments` before the first deploy that writes attachments.

## Migrations

Wrangler applies `drizzle/*.sql` in filename order.

```bash
npm run db:migrate       # wrangler d1 migrations apply testcase-pro-db --local
npm run db:migrate:prod  # wrangler d1 migrations apply testcase-pro-db --remote
```

`0002_enterprise.sql` is additive. Remote D1 rejects two `ALTER TABLE` shapes, so the file avoids them:

- `ADD COLUMN ... REFERENCES ...` together with a non-null default. `org_id` is added as `INTEGER NOT NULL DEFAULT 1`. The Drizzle schema still declares the relation.
- `ADD COLUMN ... DEFAULT CURRENT_TIMESTAMP`. `test_suites.updated_at` is added as nullable text, then backfilled with `UPDATE`. Application writes set `updated_at` explicitly.

A failed migration file is rolled back. Do not edit a file after Wrangler has recorded it as applied on that database. Tags and requirements are rebuilt so uniqueness becomes `(org_id, name)` and `(org_id, req_id)` while keeping existing ids. Foreign keys are off for that rebuild and turned back on at the end.

## Local development

`npm run dev` runs `wrangler dev --local`. D1, KV, and R2 use `.wrangler/state`. The AI binding is reported as not supported in that mode, which avoids the remote preview session Workers AI otherwise requires. Generation from a requirement needs a deployed Worker, or `wrangler dev` without `--local` when the account can open that preview.

`npm run deploy` publishes the Worker with the AI binding enabled. Run the remote migration and confirm the R2 bucket before that deploy.
