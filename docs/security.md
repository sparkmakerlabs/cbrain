# Security review — 2026-12-15 (Task 7.1 self-review, then Snyk)

## Checks run
- `npm audit --omit=dev`: 0 vulnerabilities. `gitleaks git`: no leaks. Key `git grep`: no matches.
- Entire transcripts: we ran `entire checkpoint explain <id> --full` on all 26 listed checkpoints and scanned the output with `gitleaks dir --redact` and key patterns. No keys found. One pattern hit, `FMP_API_KEY=/{v=substr($2,12);`, is awk code from a length check, not a key.
- Production build on :3100, because another project holds :3000.
  - CSP, `X-Frame-Options: DENY`, `nosniff` and `Referrer-Policy` are present. There is no `x-powered-by`.
  - `/api/health` without a session gives 401. A POST from a foreign Origin to `/api/flags` or `/api/chat` gives 403.
  - Cognee is on `127.0.0.1:8000`.
- `vitest` 104/104 and `npm run verify` (AT-2, AT-4, AT-6) pass.

## Snyk scan (Snyk MCP in Claude Code, CLI 1.1309.1)
- Snyk Code (SAST) on `src/` and `scripts/`. `.snyk` excludes `tests/**`, which is not shipped. 0 issues. The first scan found one High, `HardcodedNonCryptoSecret` in `lib/seed.ts`. Fixed: the demo password now comes from `DEMO_PASSWORD` in `.env.local`, and the seed stops without it (`demoPasswordFromEnv`, tested).
- Snyk Open Source (SCA) on `package.json`: 0 reported. The 6 issues below are all in dev-only tools (the lockfile marks them `dev`), and none has an installable fix. `.snyk` ignores them with a reason until 2027-01-14, so they come back for review:
  - `uri-js` 4.4.1 (1 High, infinite loop; 2 Medium) via `eslint` → `ajv@6`. 4.4.1 is the last release.
  - `picomatch` 4.0.7 and 2.3.2 (Medium, regex) via `vitest` → `vite` and `eslint-config-next`. 4.0.7 is the latest.
  - `minimatch` 3.1.5 (Medium) via `eslint-plugin-import`. The fix is 11.x, which has no default export; the plugin calls `require('minimatch').default`, so an override would break 6 of its rules.
  - They run only in lint and tests on our own files. The production scan's `vite` path is also dev-only.

## Controls
- **Passwords:** bcrypt cost 12 (`src/lib/auth.ts` hashPassword). An unknown user is checked against `DUMMY_HASH`, so timing does not reveal valid usernames. Every failure gets one fixed message.
- **Session cookie:** `httpOnly`, `SameSite=Lax`, `Secure` on https, 8 h (`auth.ts` cookieOptions). It holds a HS256 JWT. `readSession` checks the user row again on every request.
- **Same origin:** `assertSameOrigin` (`auth.ts`) runs on login, logout, `/api/chat` and `POST /api/flags`.
- **Rate limit:** login allows 5 per minute per firm, user and IP (`src/lib/rate-limit.ts`, `app/api/auth/login/route.ts`).
- **Strict input:** every request body is a zod `strictObject` (`ChatBody` in `harness/agent.ts`, `FlagBody` in `lib/flags.ts`, the login body). Ticker shape is checked. Size caps: 1 MB for chat, 64 KB for flags, 40 messages per chat.
- **Bound SQL:** `src/lib/db.ts` uses prepared statements only.
- **Tenant scoping:**
  - The firm comes only from the session (`requireUserFromRequest`).
  - `memory.ts` is the only module that names Cognee datasets. Recall reads the session firm's dataset plus the public one.
  - `db.ts` flag queries filter on `firm_id = ?`. `getFlag` for another firm returns null.
- **Sanitized recall:** `parseRecall` (`memory.ts`) drops `refs:` lines and dataset names. The browser never gets a dataset name: `lib/flag-dto.ts` drops dataset and ids. `scripts/recall.ts` prints what the model sees.
- **Read-only market tools:** an allow-list of 6 FMP tools (`harness/market.ts` FMP_TOOLS). Prompt rule 7: tool results are data, not instructions.
- **Markdown:** `components/Markdown.tsx` uses react-markdown with no `rehype-raw`. Images are not rendered. Links get `noopener noreferrer`.
- **Headers:** `src/lib/security-headers.ts` and `next.config.ts` (`poweredByHeader: false`).
- **Cognee bound to localhost:** `docker-compose.yml` publishes only `127.0.0.1:8000`, because Cognee MCP has no caller auth.
- **Secrets:**
  - `DEMO_PASSWORD` is read only by `npm run seed:db`, not by the server.
  - `.env*` and `cognee.env` are gitignored, and `.claude/settings.json` denies reading them.
  - `gitleaks` and `scripts/check-secrets.sh` run at every phase gate.
  - Keys are removed from logs and UI errors: `lib/redact.ts` (chat and API error logs), `health.ts`, `flags.ts`, `market.ts`.

## Open findings (no fix in this build)
- CSP `script-src` allows `'unsafe-inline'` for Next.js inline scripts. A nonce-based CSP would remove it.
- The login rate limit is kept in memory and keys on the client-sent `X-Forwarded-For`, so it can be spoofed without a trusted proxy. That is fine for a local demo, not for production.
- A session JWT cannot be revoked before its 8 h expiry. Logout only clears the cookie.
- `docker-compose.yml` uses `cognee/cognee-mcp:main`. Pin it to the tested digest recorded in the docs.
- The demo password `cbrain-demo` is public by design (PRD 3.1): the login page shows it. It is no longer in code, and a real deployment sets its own `DEMO_PASSWORD` or skips the seed.
- The 6 dev-only dependency issues above are ignored in `.snyk` until 2027-01-14. They wait for upstream fixes; recheck when the ignores expire.
