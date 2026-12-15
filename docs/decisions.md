# Decisions

## Template — <short decision title>

### Decision

### What we tried

### What we learned

### What we changed

### Checkpoint ID

## Environment — Cognee MCP image (2026-12-15)

- Image: `cognee/cognee-mcp:main` at digest `sha256:4ea269657ec0f4a472c491af8557770d9f0c4df023ecb52bfa8aa1351bcb4f7f` (image built 2026-12-14). Inside: cognee 1.6.13, litellm 1.108.0.
- Recorded: 2026-12-15.
- Runs on `127.0.0.1:8000` only. `/health` gives `{"status":"ok"}`. `GET /mcp` gives 406 with no redirect, so `COGNEE_MCP_URL` stays `http://localhost:8000/mcp`.
- LLM provider: Gemini (`gemini/gemini-3.8-flash`, embeddings `gemini/gemini-embedding-2`, 3072 dimensions). See the Gemini decision below.

## Decision — use Gemini instead of OpenAI (2026-12-15)

### Decision
Gemini for chat (`gemini-3.8-flash` via `@ai-sdk/google`), Cognee extraction (`gemini/gemini-3.8-flash`) and embeddings (`gemini/gemini-embedding-2`, 3072). The user chose it before any memory was stored.

### What we tried
The plan's OpenAI stack (`gpt-6.2-sol`, `gpt-6-luna`, `text-embedding-3-large`).

### What we learned
Cognee passes model names to LiteLLM unchanged, so the `gemini/` prefix is required. The embedding key falls back to `LLM_API_KEY`. gitleaks' default rules miss this Gemini key format, so `check-secrets.sh` is the real check. Gemini 4's status was unclear, so we avoided it.

### What we changed
`cognee.env.example`, `check-secrets.sh`, `CLAUDE.md` and the plan copy (14 edits plus a deviation row). `.env.example` follows.

### Checkpoint ID
01M9XSFYXC9B5AJHZPMRYGFHY1 (commit b28c677)

## Decision — turn off Next.js cacheComponents (2026-12-15)

### Decision
Drop the scaffold's `cacheComponents` and `partialPrefetching` from `next.config.ts`. Every page is session-gated and dynamic.

### What we tried
A build with both flags on, plus `export const runtime = 'nodejs'` on the API routes, as the plan requires.

### What we learned
Next 16.5 rejects route `runtime` config under `cacheComponents` (build exit 1, 4 errors). With the flags off, the `(app)` layout reads `cookies()` and sends a 307 to `/login` without Suspense. curl confirmed it.

### What we changed
`next.config.ts` only. All routes stay on Node, with no middleware.

### Checkpoint ID
01M9XW5MV4J30KMYEY74AFZNX7 (commit 643853d)

## Decision — remember timing and recall mode (2026-12-15)

### Decision
Keep D2: `remember` runs in the background with a 180-second timeout. Recall uses `search_type: CHUNKS` with `only_context: false`. `node_set` stays on.

### What we tried
A blocking `remember` of a probe record in `smoke_test`. Then recall in three modes: `only_context` true, `only_context` false, and CHUNKS.

### What we learned
`remember` took 5.7 s and 22.0 s, both under the 60-second MCP default. All three modes found the probe. Only CHUNKS gave clean records (0.4 s, no LLM). `only_context: true` wrapped the records in Cognee's own prompt. Cognee returns some errors as plain text.

### What we changed
`.env.example`, `.env.local`, and `parseRecall` (it strips source tags and handles text errors).

### Checkpoint ID
01M9XYD4127ZQM53VANEYCMQ2W (commit c41f89b)

## Decision — flag status checks the remember reply text (2026-12-15)

### Decision
`rememberRecord` throws when Cognee's reply text reports a failure, so the flag is marked `failed`, not `stored`.

### What we tried
Trusting the MCP call. It only throws on `isError` or on transport errors.

### What we learned
Cognee sends some failures as normal text, for example "Error: Remember failed: LLMPaymentRequiredError". The flag would still have shown `stored`. Live flags took about 8 s, both for Jane Street and for RBC.

### What we changed
`memory.ts` checks the reply against a failure pattern. `flags.ts` stores the error cut to 500 characters, with dataset names and key values removed.

### Checkpoint ID
01M9Y06YTPE0MMMHBBND0TAJYX (commit 275a1c5)

## Decision — low Gemini thinking for chat (2026-12-15)

### Decision
`/api/chat` sends `thinkingConfig: { thinkingLevel: 'low' }`, the same setting as the smoke test.

### What we tried
AT-3 timing with Gemini's default thinking: full answers took 23.9, 52.1 and 22.7 s. Step 1 started at 4.9, 30.4 and 8.0 s.

### What we learned
Cognee recall took 0.5 s or less. The slow and variable part was the model steps. With low thinking, answers took 10.2 to 11.2 s and step 1 started at 5.3 to 6.6 s. The FMP calls, figures and headings stayed the same.

### What we changed
`src/app/api/chat/route.ts` only.

### Checkpoint ID
01M9Y1BTZX8ZGN0ZYAXH0VKAV4 (commit ca1ff7b)
