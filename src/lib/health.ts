import { env } from '@/lib/env';
import { listCogneeTools } from '@/lib/harness/cognee';
import { openMarketData } from '@/lib/harness/market';

export type Check = { ok: boolean; detail: string };
export type HealthReport = { cognee: Check; cogneeTools: Check & { tools: string[] }; market: Check };

type Deps = {
  checkCognee(): Promise<Check>;
  checkCogneeTools(): Promise<Check & { tools: string[] }>;
  checkMarket(): Promise<Check>;
  now?: () => number;
  marketTtlMs?: number;
};

const CHECK_TIMEOUT_MS = 10_000;
const FAILED_MARKET_TTL_MS = 60_000; // recover faster from an FMP outage than from a pass

// Never let a key reach the client: drop it before cutting the text to length. Every
// detail goes through here, whether a check returned it or threw it.
function shortReason(err: unknown): string {
  let msg = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').trim() || 'check failed';
  const key = process.env.FMP_API_KEY;
  if (key) msg = msg.split(key).join('[redacted]');
  msg = msg
    .replace(/\b(api[_-]?key|access[_-]?token|token)=[^&\s]+/gi, '$1=[redacted]')
    .replace(/\b(x-api-key|authorization)\s*:\s*\S+/gi, '$1: [redacted]');
  return msg.slice(0, 120);
}

async function safely<T extends Check>(run: () => Promise<T>, fallback: Omit<T, keyof Check>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${CHECK_TIMEOUT_MS / 1000}s`)), CHECK_TIMEOUT_MS);
    });
    const result = await Promise.race([run(), timeout]);
    return { ...result, detail: shortReason(result.detail) };
  } catch (err) {
    return { ...fallback, ok: false, detail: shortReason(err) } as T;
  } finally {
    clearTimeout(timer);
  }
}

export function createHealthChecker(d: Deps): { check(): Promise<HealthReport> } {
  const now = d.now ?? Date.now;
  const ttl = d.marketTtlMs ?? 600_000;
  let market: { at: number; value: Promise<Check> } | undefined;

  return {
    async check() {
      const t = now();
      if (!market) {
        market = { at: t, value: safely(d.checkMarket, {}) };
      } else {
        const last = await market.value;
        if (t - market.at > (last.ok ? ttl : Math.min(ttl, FAILED_MARKET_TTL_MS))) {
          market = { at: t, value: safely(d.checkMarket, {}) };
        }
      }
      const [cognee, cogneeTools, marketCheck] = await Promise.all([
        safely(d.checkCognee, {}),
        safely(d.checkCogneeTools, { tools: [] as string[] }),
        market.value,
      ]);
      return { cognee, cogneeTools, market: marketCheck };
    },
  };
}

// ---- real checks ----

async function checkCognee(): Promise<Check> {
  const res = await fetch(new URL('/health', env().COGNEE_MCP_URL), { signal: AbortSignal.timeout(5_000) });
  const body = (await res.json().catch(() => ({}))) as { status?: string };
  return body.status === 'ok' ? { ok: true, detail: 'ok' } : { ok: false, detail: `HTTP ${res.status}` };
}

async function checkCogneeTools(): Promise<Check & { tools: string[] }> {
  const tools = (await listCogneeTools()).map((t) => t.name);
  const ok = tools.includes('recall') && tools.includes('remember');
  return { ok, detail: ok ? `${tools.length} tools` : 'recall or remember is missing', tools };
}

type ExecutableTool = { execute?: (input: unknown, opts: { toolCallId: string; messages: [] }) => Promise<unknown> };

// The same real call as the smoke test, so a bad key or plan shows up here.
async function checkMarket(): Promise<Check> {
  const m = await openMarketData();
  if (!m.available) return { ok: false, detail: m.reason }; // safely() redacts and cuts
  try {
    const statements = m.tools.statements as ExecutableTool | undefined;
    if (!statements?.execute) return { ok: true, detail: `${Object.keys(m.tools).length} tools` };
    const out = (await statements.execute(
      { endpoint: 'income-statement', symbol: 'AAPL', limit: 1 },
      { toolCallId: 'health', messages: [] },
    )) as { isError?: boolean } | undefined;
    return out?.isError ? { ok: false, detail: 'statements returned an error' } : { ok: true, detail: 'ok' };
  } finally {
    await m.close().catch(() => {});
  }
}

// On globalThis so the market cache survives across requests and hot reloads.
const g = globalThis as unknown as { __cbrainHealth?: { check(): Promise<HealthReport> } };
export function getHealthChecker(): { check(): Promise<HealthReport> } {
  return (g.__cbrainHealth ??= createHealthChecker({ checkCognee, checkCogneeTools, checkMarket }));
}
