import { createMCPClient } from '@ai-sdk/mcp';
import { env } from '@/lib/env';

// Market data over MCP. Only allow-listed tools reach the model. Names confirmed live in Task 2.4.
export const FMP_TOOLS = ['statements', 'company', 'quote', 'news', 'secFilings', 'analyst'] as const;
export const EDGAR_TOOLS = ['edgar_company', 'edgar_filing', 'edgar_compare', 'edgar_trends', 'edgar_read'] as const;

export function pickTools<T>(all: Record<string, T>, allow: readonly string[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const name of allow) if (Object.hasOwn(all, name)) out[name] = all[name];
  return out;
}

type McpConnection = { tools(): Promise<Record<string, unknown>>; close(): Promise<void> };
type Connect = (cfg: { url: string; headers?: Record<string, string> }) => Promise<McpConnection>;

export type MarketData =
  | { available: true; tools: Record<string, unknown>; close(): Promise<void> }
  | { available: false; reason: string };

const defaultConnect: Connect = async ({ url, headers }) => {
  const client = await createMCPClient({ transport: { type: 'http', url, headers }, clientName: 'cbrain-harness' });
  return { tools: () => client.tools() as Promise<Record<string, unknown>>, close: () => client.close() };
};

// The key is removed before cutting to length, so no part of it can survive at the cut.
function safeReason(err: unknown, key: string | undefined): string {
  let msg = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').trim();
  if (key) msg = msg.split(key).join('[redacted]');
  return (msg || 'market data unavailable').slice(0, 200);
}

// Opens one connection per chat turn. The caller closes it when the turn ends.
export async function openMarketData(deps: { connect?: Connect } = {}): Promise<MarketData> {
  const e = env();
  const connect = deps.connect ?? defaultConnect;
  const fmp = e.MARKET_DATA === 'fmp';
  const key = fmp ? e.FMP_API_KEY : undefined;
  if (fmp && !key) return { available: false, reason: 'FMP_API_KEY is not set.' };

  let conn: McpConnection | undefined;
  try {
    conn = await connect(fmp ? { url: e.FMP_MCP_URL, headers: { 'X-API-Key': key! } } : { url: e.EDGAR_MCP_URL });
    const tools = pickTools(await conn.tools(), fmp ? FMP_TOOLS : EDGAR_TOOLS);
    if (Object.keys(tools).length === 0) {
      await conn.close().catch(() => {});
      return { available: false, reason: 'No allow-listed market data tools were found.' };
    }
    const open = conn;
    return { available: true, tools, close: () => open.close() };
  } catch (err) {
    await conn?.close().catch(() => {});
    return { available: false, reason: safeReason(err, key) };
  }
}
