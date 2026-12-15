import type { FlagRow } from '@/lib/db';
import { env } from '@/lib/env';
import { callCognee, CogneeToolError, type CallCognee } from '@/lib/harness/cognee';
import type { Analyst, MemoryItem, RecallResult } from '@/lib/harness/types';
import { companyName as defaultCompanyName } from '@/lib/tickers';

// The only module that names Cognee datasets. The model never sees or picks one, and
// nothing this module returns (records, recall items) contains a dataset name.

export const PUBLIC_DATASET = 'public_financials';
const FIXED_DATASETS = new Set<string>(['public_financials', 'cbrain_dev', 'smoke_test']);
const SLUG_RE = /^[a-z0-9_]+$/;

// For scripts only (seed, snapshot, smoke). A closed list, so only this module names datasets.
export type ScriptDataset = { firmSlug: string } | 'public_financials' | 'cbrain_dev' | 'smoke_test';

export function datasetFor(t: ScriptDataset): string {
  if (typeof t === 'string') {
    if (!FIXED_DATASETS.has(t)) throw new Error('Unknown dataset target.');
    return t;
  }
  if (!SLUG_RE.test(t.firmSlug)) throw new Error('Invalid firm slug.');
  return `firm_${t.firmSlug}`;
}

export function nodeSetFor(user: Analyst, rec: FlagRow): string[] {
  return nodeSetTags({ firmSlug: user.firm.slug, username: user.username, ticker: rec.ticker,
    aspect: rec.aspect, stance: rec.stance, kind: rec.kind });
}

// One tag format for app records and seed notes alike.
export function nodeSetTags(t: { firmSlug: string; username: string; ticker: string; aspect: string; stance: string; kind: string }): string[] {
  return [`firm:${t.firmSlug}`, `analyst:${t.username}`, `ticker:${t.ticker}`,
    `aspect:${t.aspect}`, `stance:${t.stance}`, `kind:${t.kind}`];
}

// Free text goes on one line, so a comment or excerpt can never add a header line
// or start a new cbrain_record block when the record is parsed back.
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

const VERB: Record<FlagRow['kind'], [string, string]> = {
  flag: ['flagged', 'as'],
  note: ['noted', 'as'],
  correction: ['corrected', 'to'],
};

// PRD 9.3. The first line is a plain sentence for Cognee's entity extraction; the header
// lines give exact labels for the UI.
export function formatMemoryRecord(user: Analyst, rec: FlagRow): string {
  const company = oneLine(rec.companyName ?? defaultCompanyName(rec.ticker));
  const stanceWords = rec.stance.replace(/_/g, ' ').toUpperCase();
  const [verb, prep] = VERB[rec.kind];
  const comment = rec.comment ? oneLine(rec.comment) : '';
  const excerpt = oneLine(rec.excerpt).slice(0, 2000);
  return [
    `Analyst ${oneLine(user.displayName)} (${user.username}) at ${oneLine(user.firm.name)} ${verb} ` +
      `${company} (${rec.ticker}) ${rec.aspect} ${prep} ${stanceWords} on ${rec.createdAt.slice(0, 10)}.`,
    `cbrain_record: ${rec.kind}`,
    `record_id: ${rec.id}`,
    ...(rec.kind === 'correction' && rec.correctsRecordId ? [`corrects: ${oneLine(rec.correctsRecordId)}`] : []),
    `firm: ${oneLine(user.firm.name)}`,
    `analyst: ${user.username}`,
    `ticker: ${rec.ticker}`,
    `company: ${company}`,
    `aspect: ${rec.aspect}`,
    `stance: ${rec.stance}`,
    `date: ${rec.createdAt}`,
    `source: cbrain chat ${rec.kind}`,
    '---',
    ...(comment ? [`Analyst comment: ${comment}`] : []),
    ...(excerpt ? [`Answer excerpt: ${excerpt}`] : []),
  ].join('\n');
}

const RECORD_RE = /^cbrain_record:/;
const HEADER_RE = /^(\w+):\s*(.+)$/;
const SUMMARY_RE = /^\s*\d+\s+memor(?:y|ies)\s+found\b/i;
// The sentence before each record's header block: formatMemoryRecord's, the seed notes'
// ("wrote a note on", PRD F.1-F.3) and the financial snapshots' (PRD F.4).
const PROSE_RE = /^(?:Analyst .+ \([a-z0-9_.-]+\) at .+ (?:flagged|noted|corrected|wrote a note on) |Public financial snapshot for )/;
const DATASET_LINE_RE = /firm_|public_financials|cbrain_dev|smoke_test/;
const TEXT_ERROR_RE = /^(?:error:|recall failed)|^memory indexing failed|memory build failed/i;

const empty = (): RecallResult => ({ state: 'empty', items: [] });

// Cognee tags the first line of each hit with its memory source, e.g. "[graph] " (seen live).
const SOURCE_TAG_RE = /^\[(?:graph|session|session_context|trace|tools|code)\]\s*/;

// FR-MEM-3: drop refs lines and every line that names a dataset. Strip source tags.
function sanitize(lines: string[]): string[] {
  return lines
    .filter((l) => !/^\s*refs:/i.test(l) && !DATASET_LINE_RE.test(l))
    .map((l) => l.replace(SOURCE_TAG_RE, ''));
}

const HEADER_FIELDS: Record<string, keyof MemoryItem> = {
  cbrain_record: 'kind',
  record_id: 'recordId',
  analyst: 'analyst',
  ticker: 'ticker',
  aspect: 'aspect',
  stance: 'stance',
  date: 'date',
};

// blockLines may start with the prose sentence; headers run from the cbrain_record line to '---'.
function toItem(blockLines: string[], recordAt: number): MemoryItem {
  const fields: Partial<Record<keyof MemoryItem, string>> = {};
  for (const line of blockLines.slice(recordAt)) {
    if (line.trim() === '---') break;
    const m = HEADER_RE.exec(line.trim());
    const key = m && HEADER_FIELDS[m[1]];
    if (key && fields[key] === undefined) fields[key] = m[2].trim();
  }
  const item: MemoryItem = {
    text: blockLines.join('\n').trim(),
    scope: fields.kind === 'financial_snapshot' ? 'public' : 'firm',
  };
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) (item as Record<string, unknown>)[k] = v;
  return item;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

function matchesWorkspace(item: MemoryItem, ticker: string, company?: string): boolean {
  if (item.ticker) return item.ticker.toUpperCase() === ticker;
  if (new RegExp(`(^|[^A-Za-z0-9])${escapeRe(ticker)}([^A-Za-z0-9]|$)`).test(item.text)) return true;
  return !!company && item.text.toLowerCase().includes(company.toLowerCase());
}

// PRD 10.4 rules. The result goes to both the model and the UI, so it is sanitized here.
export function parseRecall(text: string, opts: { ticker?: string; companyName?: string } = {}): RecallResult {
  const raw = text.trim();
  if (/^no matching memories/i.test(raw)) return empty();
  if (/still indexing/i.test(raw)) return { state: 'indexing', items: [] };
  // Cognee reports some failures as plain text, not as isError (seen live in the smoke test).
  if (TEXT_ERROR_RE.test(raw)) return classifyRecallError(new CogneeToolError('recall', raw));

  const lines = sanitize(raw.split(/\r?\n/));
  const starts = lines.flatMap((l, i) => (RECORD_RE.test(l) ? [i] : []));

  if (starts.length === 0) {
    // Graph triplets or a summary instead of record text: one unlabeled item, no ticker filter.
    const body = lines.filter((l) => !SUMMARY_RE.test(l)).join('\n').trim();
    return body ? { state: 'ok', items: [{ text: body, scope: 'firm' }] } : empty();
  }

  // A block starts at its cbrain_record line, or at the prose sentence just above it.
  const cuts = starts.map((s) => {
    let k = s;
    while (k > 0 && lines[k - 1].trim() === '') k--;
    return k > 0 && PROSE_RE.test(lines[k - 1]) ? k - 1 : s;
  });

  const items: MemoryItem[] = [];
  const preamble = lines.slice(0, cuts[0]).filter((l) => !SUMMARY_RE.test(l)).join('\n').trim();
  if (preamble) items.push({ text: preamble, scope: 'firm' });
  cuts.forEach((cut, i) => {
    const end = i + 1 < cuts.length ? cuts[i + 1] : lines.length;
    items.push(toItem(lines.slice(cut, end), starts[i] - cut));
  });

  const ticker = opts.ticker?.trim().toUpperCase();
  const kept = ticker ? items.filter((it) => matchesWorkspace(it, ticker, opts.companyName)) : items;
  return kept.length ? { state: 'ok', items: kept } : empty();
}

// Empty-dataset errors mean "nothing stored yet". Everything else (transport, timeout) is an outage.
export function classifyRecallError(err: unknown): RecallResult {
  const msg = err instanceof CogneeToolError ? err.detail : err instanceof Error ? err.message : String(err);
  if (/RecallPreconditionError|DatasetNotFoundError|NoDataError/.test(msg)) return empty();
  return { state: 'offline', items: [], message: 'MEMORY_OFFLINE' };
}

// ---------------------------------------------------------------------------
// I/O. Each call names its dataset from the session analyst (or a closed script
// target), never from the model or the request body.

export type MemoryConfig = { useNodeSet: boolean; onlyContext: boolean; searchType?: string };

export type Memory = {
  recallFirmMemory(user: Analyst, question: string, ticker?: string): Promise<RecallResult>;
  rememberRecord(user: Analyst, rec: FlagRow): Promise<void>;
  improveFirm(user: Analyst): Promise<void>;
  rememberText(t: ScriptDataset, text: string, nodeSet?: string[]): Promise<string>;
  recallText(ts: ScriptDataset[], query: string, opts?: { onlyContext?: boolean; searchType?: string }): Promise<string>;
};

const RECALL_TIMEOUT_MS = 45_000;
const WRITE_TIMEOUT_MS = 180_000;

const firmDataset = (user: Analyst) => datasetFor({ firmSlug: user.firm.slug });
const WRITE_ERROR_RE = /^\s*error\b|\bremember failed\b|\bmemory build failed\b/i;

export function createMemory(call: CallCognee, cfg: MemoryConfig): Memory {
  return {
    async recallFirmMemory(user, question, ticker) {
      const started = Date.now();
      let result: RecallResult;
      try {
        const text = await call(
          'recall',
          {
            query: ticker ? `${ticker}: ${question}` : question,
            datasets: `${firmDataset(user)},${PUBLIC_DATASET}`, // comma-separated over MCP
            top_k: 10,
            include_references: true,
            only_context: cfg.onlyContext,
            ...(cfg.searchType && { search_type: cfg.searchType }),
          },
          RECALL_TIMEOUT_MS,
        );
        result = parseRecall(text, ticker ? { ticker, companyName: defaultCompanyName(ticker) } : {});
      } catch (err) {
        result = classifyRecallError(err);
      }
      // Count, state and time only. Never the text.
      console.info('[memory] recall', result.state, result.items.length, `${Date.now() - started}ms`);
      return result;
    },

    async rememberRecord(user, rec) {
      const reply = await call(
        'remember',
        {
          data: formatMemoryRecord(user, rec),
          dataset_name: firmDataset(user),
          ...(cfg.useNodeSet && { node_set: nodeSetFor(user, rec) }),
          self_improvement: false, // faster for the demo; improveFirm runs it on purpose
        },
        WRITE_TIMEOUT_MS,
      );
      // Cognee reports some failures as plain text, not isError. A flag must not show "stored" then.
      if (WRITE_ERROR_RE.test(reply)) throw new CogneeToolError('remember', reply.slice(0, 300));
    },

    async improveFirm(user) {
      await call('improve', { dataset_name: firmDataset(user) }, WRITE_TIMEOUT_MS);
    },

    rememberText(t, text, nodeSet) {
      return call(
        'remember',
        {
          data: text,
          dataset_name: datasetFor(t),
          ...(cfg.useNodeSet && nodeSet?.length && { node_set: nodeSet }),
          self_improvement: false,
        },
        WRITE_TIMEOUT_MS,
      );
    },

    // Scripts only: the raw text may name datasets, so it never reaches the model or the UI.
    recallText(ts, query, opts = {}) {
      const searchType = opts.searchType ?? cfg.searchType;
      return call(
        'recall',
        {
          query,
          datasets: ts.map(datasetFor).join(','),
          top_k: 10,
          include_references: true,
          only_context: opts.onlyContext ?? cfg.onlyContext,
          ...(searchType && { search_type: searchType }),
        },
        RECALL_TIMEOUT_MS,
      );
    },
  };
}

// Built on first use, so importing this module never parses the environment.
let defaultMemory: Memory | undefined;
function getMemory(): Memory {
  if (!defaultMemory) {
    const e = env();
    defaultMemory = createMemory(callCognee, {
      useNodeSet: e.COGNEE_USE_NODE_SET,
      onlyContext: e.COGNEE_RECALL_ONLY_CONTEXT,
      searchType: e.COGNEE_RECALL_SEARCH_TYPE,
    });
  }
  return defaultMemory;
}

export const memory: Memory = {
  recallFirmMemory: (...a) => getMemory().recallFirmMemory(...a),
  rememberRecord: (...a) => getMemory().rememberRecord(...a),
  improveFirm: (...a) => getMemory().improveFirm(...a),
  rememberText: (...a) => getMemory().rememberText(...a),
  recallText: (...a) => getMemory().recallText(...a),
};

// Smoke test only (PRD 13.9 step 4): does one unknown dataset make the whole recall fail?
// If it does, the seed script must create every dataset before the app runs (PRD 9.2).
export function recallWithMissingDataset(query: string, call: CallCognee = callCognee): Promise<string> {
  return call(
    'recall',
    { query, datasets: `${datasetFor('smoke_test')},does_not_exist`, top_k: 3, only_context: true },
    RECALL_TIMEOUT_MS,
  );
}
