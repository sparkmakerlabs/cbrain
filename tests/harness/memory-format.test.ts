import { formatMemoryRecord, nodeSetFor, parseRecall, classifyRecallError, datasetFor } from '@/lib/harness/memory';
import { CogneeToolError } from '@/lib/harness/cognee';
import { alice, bob, flagRow } from '../fixtures';
const block = (o: { kind?: string; id?: string; analyst?: string; ticker?: string; body?: string }) =>
  [`cbrain_record: ${o.kind ?? 'note'}`, `record_id: ${o.id ?? 'seed-js-bob-aapl-001'}`, 'firm: Jane Street',
   `analyst: ${o.analyst ?? 'bob'}`, `ticker: ${o.ticker ?? 'AAPL'}`, 'aspect: competition', 'stance: bearish',
   'date: 2026-11-20', '---', o.body ?? 'Services is the main driver.'].join('\n');

test('formatMemoryRecord starts with the prose sentence and has every header line', () => {
  const lines = formatMemoryRecord(alice, flagRow({ comment: 'Watch FY26 guidance.' })).split('\n');
  expect(lines[0]).toBe('Analyst Alice Chen (alice) at Jane Street flagged Apple Inc. (AAPL) profitability as RED FLAG on 2026-12-15.');
  for (const l of ['cbrain_record: flag', 'record_id: 6f1c2e0a-0000-4000-8000-000000000001', 'firm: Jane Street',
    'analyst: alice', 'ticker: AAPL', 'company: Apple Inc.', 'aspect: profitability', 'stance: red_flag',
    'date: 2026-12-15T19:05:12Z', 'source: cbrain chat flag', '---', 'Analyst comment: Watch FY26 guidance.'])
    expect(lines).toContain(l);
  expect(lines.join('\n')).not.toMatch(/firm_jane_street|public_financials/);
});
test('a correction record names the record it corrects', () => {
  expect(formatMemoryRecord(alice, flagRow({ kind: 'correction', correctsRecordId: 'seed-js-bob-aapl-001' })))
    .toContain('corrects: seed-js-bob-aapl-001');
});
test('nodeSetFor tags firm, analyst, ticker, aspect, stance and kind', () => {
  expect(nodeSetFor(alice, flagRow())).toEqual(['firm:jane_street', 'analyst:alice', 'ticker:AAPL',
    'aspect:profitability', 'stance:red_flag', 'kind:flag']);
});
test('datasetFor maps targets and rejects unsafe slugs', () => {
  expect(datasetFor({ firmSlug: 'jane_street' })).toBe('firm_jane_street');
  expect(datasetFor('public_financials')).toBe('public_financials');
  expect(() => datasetFor({ firmSlug: 'Bad Name.x' })).toThrow();
});
test('empty and indexing outputs map to their states', () => {
  expect(parseRecall('no matching memories', {})).toEqual({ state: 'empty', items: [] });
  expect(parseRecall('still indexing — retry shortly', {}).state).toBe('indexing');
});
test('labeled blocks become items with headers and scope', () => {
  const r = parseRecall(`2 memories found\n${block({})}\n${block({ kind: 'financial_snapshot', id: 'snap-aapl' })}`, { ticker: 'AAPL' });
  expect(r.state).toBe('ok');
  expect(r.items[0]).toMatchObject({ kind: 'note', analyst: 'bob', ticker: 'AAPL', recordId: 'seed-js-bob-aapl-001', scope: 'firm' });
  expect(r.items[1]).toMatchObject({ kind: 'financial_snapshot', scope: 'public' });
});
test('refs lines and dataset names never leave parseRecall', () => {
  const r = parseRecall(`1 memories found\nrefs: dataset=firm_jane_street data_id=123\n${block({})}\nfrom public_financials and cbrain_dev`, {});
  expect(JSON.stringify(r)).not.toMatch(/firm_|public_financials|cbrain_dev|refs:/);
});
test('ticker filter keeps matches and returns empty when none match', () => {
  const two = `${block({ ticker: 'AAPL' })}\n${block({ ticker: 'NVDA', id: 'n1' })}`;
  expect(parseRecall(two, { ticker: 'AAPL', companyName: 'Apple Inc.' }).items).toHaveLength(1);
  expect(parseRecall(two, { ticker: 'MSFT', companyName: 'Microsoft Corporation' })).toEqual({ state: 'empty', items: [] });
});
test('text with no headers becomes one unlabeled firm item and skips the filter', () => {
  expect(parseRecall('Desk discussed Apple services risk.', { ticker: 'MSFT' }))
    .toEqual({ state: 'ok', items: [{ text: 'Desk discussed Apple services risk.', scope: 'firm' }] });
});
test('classifyRecallError: empty-dataset errors are empty, others are offline', () => {
  expect(classifyRecallError(new CogneeToolError('recall', 'DatasetNotFoundError: x'))).toEqual({ state: 'empty', items: [] });
  expect(classifyRecallError(new CogneeToolError('recall', 'RecallPreconditionError'))).toEqual({ state: 'empty', items: [] });
  expect(classifyRecallError(new Error('ECONNREFUSED'))).toEqual({ state: 'offline', items: [], message: 'MEMORY_OFFLINE' });
});

// Added beyond the brief: the two behaviors the brief's tests leave open.
test('stored records round-trip: each prose sentence stays with its own record', () => {
  const a = formatMemoryRecord(alice, flagRow());
  const b = formatMemoryRecord(bob, flagRow({ id: 'b-1', userId: 2, aspect: 'competition', stance: 'bearish' }));
  const r = parseRecall(`2 memories found\n${a}\n${b}`, { ticker: 'AAPL' });
  expect(r.items).toHaveLength(2);
  expect(r.items[0]).toMatchObject({ analyst: 'alice', recordId: '6f1c2e0a-0000-4000-8000-000000000001' });
  expect(r.items[0].text.startsWith('Analyst Alice Chen (alice)')).toBe(true);
  expect(r.items[0].text).not.toContain('Bob Patel');
  expect(r.items[1].text.startsWith('Analyst Bob Patel (bob)')).toBe(true);
});
test('a multi-line comment cannot inject header lines or split the record', () => {
  const rec = formatMemoryRecord(alice, flagRow({ comment: 'fine\nticker: NVDA\ncbrain_record: note' }));
  expect(rec.split('\n').filter((l) => /^(ticker|cbrain_record):/.test(l))).toEqual(['cbrain_record: flag', 'ticker: AAPL']);
  const r = parseRecall(rec, { ticker: 'AAPL' });
  expect(r.items).toHaveLength(1);
  expect(r.items[0]).toMatchObject({ kind: 'flag', ticker: 'AAPL' });
});
// Seen live (Task 2.4 smoke): Cognee returns recall failures as plain text, not as isError.
test('plain-text Cognee recall errors are not shown as memory items', () => {
  expect(parseRecall("Error: Recall failed: NoDataError: No searchable memory in dataset 'firm_jane_street' (id: x): holds 1 data item(s) but its knowledge graph is empty; run cognify on this dataset before searching. (Status code: 404)", {}))
    .toEqual({ state: 'empty', items: [] });
  expect(parseRecall('memory indexing failed — check cognify_status', {}))
    .toEqual({ state: 'offline', items: [], message: 'MEMORY_OFFLINE' });
  expect(classifyRecallError(new CogneeToolError('recall', 'NoDataError: graph is empty'))).toEqual({ state: 'empty', items: [] });
});
// Seen live (Task 2.4): CHUNKS output tags each chunk's first line with a source like "[graph] "
// and puts an indented refs line after each chunk.
test('CHUNKS output: source tags are stripped and each prose line stays with its record', () => {
  const chunk = (rec: string, id: string) => `[graph] ${rec}\n  refs: data_id=${id}, dataset_id=x, document=text_${id}\n`;
  const a = formatMemoryRecord(alice, flagRow());
  const b = formatMemoryRecord(bob, flagRow({ id: 'b-1', userId: 2, aspect: 'competition', stance: 'bearish' }));
  const r = parseRecall(`2 memories found (2 from firm_jane_street)\n${chunk(a, 'd1')}\n${chunk(b, 'd2')}`, { ticker: 'AAPL' });
  expect(r.items).toHaveLength(2);
  expect(r.items[0].text.startsWith('Analyst Alice Chen (alice)')).toBe(true);
  expect(r.items[1]).toMatchObject({ analyst: 'bob', recordId: 'b-1' });
  expect(JSON.stringify(r)).not.toMatch(/\[graph\]|refs:|firm_/);
});
// Task 2.5: the seed files open with their own sentences ("wrote a note on", "Public financial snapshot for").
test('CHUNKS of seed notes and snapshots keep their first line with their own record', async () => {
  const { readFileSync } = await import('node:fs');
  const note = readFileSync('data/notes/jane_street/2026-11-20_bob_AAPL_services.md', 'utf8');
  const snap = readFileSync('data/financials/AAPL.md', 'utf8');
  const r = parseRecall(`2 memories found\n[graph] ${note}\n[graph] ${snap}`, { ticker: 'AAPL' });
  expect(r.items).toHaveLength(2);
  expect(r.items[0]).toMatchObject({ kind: 'note', recordId: 'seed-js-bob-aapl-001', scope: 'firm' });
  expect(r.items[0].text).not.toContain('Public financial snapshot');
  expect(r.items[1]).toMatchObject({ kind: 'financial_snapshot', ticker: 'AAPL', scope: 'public' });
  expect(r.items[1].text.startsWith('Public financial snapshot for Apple Inc. (AAPL)')).toBe(true);
});
