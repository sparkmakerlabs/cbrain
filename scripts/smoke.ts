// npm run smoke [-- --no-probe]
// The seven PRD 13.9 checks, in order. Stops at the first failure with a clear reason.
// Prints no keys: FMP goes in a header, and Gemini reads its key from the environment.
import { google } from '@ai-sdk/google';
import { createMCPClient } from '@ai-sdk/mcp';
import { generateText } from 'ai';
import type { FlagRow } from '../src/lib/db';
import { env } from '../src/lib/env';
import { callCognee, listCogneeTools } from '../src/lib/harness/cognee';
import { createMemory, formatMemoryRecord, nodeSetFor, recallWithMissingDataset } from '../src/lib/harness/memory';
import type { Analyst } from '../src/lib/harness/types';

type Result = 'pass' | 'fail' | 'warn' | 'info' | 'skip';
const rows: { check: string; result: Result; detail: string }[] = [];
class CheckFailed extends Error {}

const note = (check: string, result: Result, detail: string) => rows.push({ check, result, detail });
function fail(check: string, detail: string): never {
  note(check, 'fail', detail);
  throw new CheckFailed(`${check}: ${detail}`);
}
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').slice(0, 200);
const clip = (s: string, n = 300) => s.replace(/\s+/g, ' ').trim().slice(0, n);
const props = (schema: unknown): Record<string, unknown> =>
  ((schema as { properties?: Record<string, unknown> })?.properties ?? {});

// Property name → type, without the long descriptions.
function schemaSummary(schema: unknown): string {
  const p = props(schema);
  const typeOf = (v: unknown): string => {
    const o = v as { type?: string; anyOf?: { type?: string }[]; enum?: unknown[] };
    if (o?.enum) return `enum(${o.enum.length})`;
    if (o?.type) return o.type;
    if (o?.anyOf) return o.anyOf.map((a) => a.type ?? '?').join('|');
    return '?';
  };
  const required = (schema as { required?: string[] })?.required ?? [];
  return Object.entries(p)
    .map(([k, v]) => `${k}${required.includes(k) ? '*' : ''}: ${typeOf(v)}`)
    .join(', ');
}

// The live recall schema has no enum for search_type; its description lists the names.
function searchTypes(recallSchema: unknown): string[] {
  const st = props(recallSchema).search_type as
    | { enum?: string[]; anyOf?: { enum?: string[] }[]; description?: string }
    | undefined;
  if (!st) return [];
  const listed = st.enum ?? st.anyOf?.find((a) => a.enum)?.enum;
  if (listed?.length) return listed;
  return [...new Set(st.description?.match(/\b[A-Z][A-Z_]{2,}[A-Z]\b/g) ?? [])].filter((t) => !t.startsWith('COGNEE_'));
}

const PROBE_ID = 'smoke-probe-001';
const probeUser: Analyst = {
  id: 0, username: 'smoke', displayName: 'Smoke Probe',
  firm: { id: 0, slug: 'smoke', name: 'cBrain Smoke Test', dataset: '' },
};
const probeRow: FlagRow = {
  id: PROBE_ID, firmId: 0, userId: 0, ticker: 'PROBE', companyName: 'cBrain Probe Co.',
  aspect: 'other', stance: 'neutral', comment: 'Smoke probe for the cBrain memory round trip.',
  excerpt: 'This record checks that recall returns the stored record text.', dataset: '',
  kind: 'note', status: 'stored', error: null,
  createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), correctsRecordId: null,
};

async function main() {
  const e = env();
  const noProbe = process.argv.includes('--no-probe');

  // 1. Cognee health
  const healthUrl = new URL('/health', e.COGNEE_MCP_URL);
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(5_000) });
    const body = (await res.json()) as { status?: string };
    if (body.status !== 'ok') fail('cognee health', `HTTP ${res.status}, status=${String(body.status)}`);
    note('cognee health', 'pass', `${healthUrl.origin}/health ok`);
  } catch (err) {
    if (err instanceof CheckFailed) throw err;
    fail('cognee health', errText(err));
  }

  // 2. Cognee tools
  let tools: { name: string; inputSchema: unknown }[];
  try {
    tools = await listCogneeTools();
  } catch (err) {
    fail('cognee tools', errText(err));
  }
  const names = tools.map((t) => t.name);
  console.log('cognee tools:', names.join(', '));
  for (const need of ['remember', 'recall']) if (!names.includes(need)) fail('cognee tools', `missing ${need}`);
  note('cognee tools', 'pass', names.join(', '));

  // 3. remember schema and node_set
  const rememberSchema = tools.find((t) => t.name === 'remember')!.inputSchema;
  const recallSchema = tools.find((t) => t.name === 'recall')!.inputSchema;
  console.log('remember schema:', schemaSummary(rememberSchema));
  const nodeSet = 'node_set' in props(rememberSchema);
  console.log(`node_set supported: ${nodeSet ? 'yes' : 'no'}`);
  note('node_set supported', 'info', nodeSet ? 'yes' : 'no');

  // 4. Memory probe in smoke_test (the app never reads it)
  if (noProbe) {
    note('memory probe', 'skip', '--no-probe');
  } else {
    // Explicit settings, so the probe does not depend on the current .env.local choices.
    const mem = createMemory(callCognee, { useNodeSet: nodeSet, onlyContext: true });
    const t0 = Date.now();
    let rememberOut = '';
    try {
      rememberOut = await mem.rememberText('smoke_test', formatMemoryRecord(probeUser, probeRow), nodeSetFor(probeUser, probeRow));
    } catch (err) {
      fail('remember (blocking)', `${((Date.now() - t0) / 1000).toFixed(1)}s: ${errText(err)}`);
    }
    const secs = (Date.now() - t0) / 1000;
    console.log(`remember (blocking) took ${secs.toFixed(1)}s; returned: ${clip(rememberOut)}`);
    // A failed ingestion can come back as plain text rather than isError.
    if (/error|failed/i.test(rememberOut)) fail('remember (blocking)', `${secs.toFixed(1)}s, reported: ${clip(rememberOut, 200)}`);
    note('remember (blocking)', secs > 60 ? 'warn' : 'pass', `${secs.toFixed(1)}s (MCP default timeout 60s)`);

    const types = searchTypes(recallSchema);
    console.log('recall search_type values:', types.join(', ') || '(none listed)');

    const query = `PROBE ${PROBE_ID} cBrain smoke probe record`;
    const modes: { label: string; opts: { onlyContext: boolean; searchType?: string } }[] = [
      { label: 'only_context:true', opts: { onlyContext: true } },
      { label: 'only_context:false', opts: { onlyContext: false } },
      ...(types.includes('CHUNKS') ? [{ label: 'search_type:CHUNKS', opts: { onlyContext: false, searchType: 'CHUNKS' } }] : []),
    ];
    const found: string[] = [];
    for (const m of modes) {
      const t = Date.now();
      try {
        const out = await mem.recallText(['smoke_test'], query, m.opts);
        console.log(`recall [${m.label}] ${((Date.now() - t) / 1000).toFixed(1)}s: ${clip(out)}`);
        if (out.includes(`record_id: ${PROBE_ID}`)) found.push(m.label);
      } catch (err) {
        console.log(`recall [${m.label}] error: ${errText(err)}`);
      }
    }
    console.log(`probe found in: ${found.join(', ') || 'none'}`);
    note('recall probe', found.length ? 'pass' : 'warn', found.length ? found.join(', ') : 'none (unlabeled items)');

    let wholeCallFails: boolean;
    let missingDetail = '';
    try {
      await recallWithMissingDataset(query);
      wholeCallFails = false;
    } catch (err) {
      wholeCallFails = true;
      missingDetail = errText(err);
    }
    console.log(`missing dataset fails whole call: ${wholeCallFails ? 'yes' : 'no'}${missingDetail ? ` (${missingDetail})` : ''}`);
    note('missing dataset fails call', 'info', wholeCallFails ? 'yes' : 'no');
  }

  // 5. FMP market data
  if (!e.FMP_API_KEY) fail('fmp', 'FMP_API_KEY is not set');
  let fmp: Awaited<ReturnType<typeof createMCPClient>> | undefined;
  try {
    fmp = await createMCPClient({
      transport: { type: 'http', url: e.FMP_MCP_URL, headers: { 'X-API-Key': e.FMP_API_KEY } },
      clientName: 'cbrain-smoke',
    });
    const listed = await fmp.listTools();
    const fmpNames = listed.tools.map((t) => t.name);
    console.log('fmp tools:', fmpNames.join(', '));
    const statements = listed.tools.find((t) => t.name === 'statements');
    if (!statements) fail('fmp', 'no statements tool');
    console.log('fmp statements schema:', schemaSummary(statements.inputSchema));
    const res = await fmp.callTool({
      name: 'statements',
      arguments: { endpoint: 'income-statement', symbol: 'AAPL', limit: 1 },
    });
    const text = (res.content as { type: string; text?: string }[] | undefined)
      ?.filter((c) => c.type === 'text').map((c) => c.text ?? '').join(' ') ?? '';
    if (res.isError) fail('fmp', `statements isError: ${clip(text, 200)}`);
    note('fmp', 'pass', `${fmpNames.length} tools; AAPL income-statement: ${clip(text, 80)}`);
  } catch (err) {
    if (err instanceof CheckFailed) throw err;
    fail('fmp', errText(err));
  } finally {
    await fmp?.close().catch(() => {});
  }

  // 6. Gemini
  try {
    const r = await generateText({
      model: google(e.GEMINI_MODEL),
      prompt: 'Reply with the word OK.',
      maxOutputTokens: 256,
      providerOptions: { google: { thinkingConfig: { thinkingLevel: 'low' } } },
    });
    if (!r.text.trim()) fail('gemini', `empty text (finishReason ${r.finishReason})`);
    note('gemini', 'pass', `${e.GEMINI_MODEL}: "${clip(r.text, 40)}" (${r.totalUsage.totalTokens ?? '?'} tokens)`);
  } catch (err) {
    if (err instanceof CheckFailed) throw err;
    fail('gemini', errText(err));
  }
}

function printTable() {
  const w = Math.max(...rows.map((r) => r.check.length), 5);
  console.log(`\n${'check'.padEnd(w)}  result  detail`);
  for (const r of rows) console.log(`${r.check.padEnd(w)}  ${r.result.padEnd(6)}  ${r.detail}`);
}

main().then(
  () => {
    printTable(); // 7. summary
    process.exit(0);
  },
  (err) => {
    printTable();
    console.error(`\nSMOKE FAILED: ${err instanceof CheckFailed ? err.message : errText(err)}`);
    process.exit(1);
  },
);
