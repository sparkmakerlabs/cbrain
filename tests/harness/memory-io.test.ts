import { createMemory, recallWithMissingDataset } from '@/lib/harness/memory';
import { alice, carol, flagRow } from '../fixtures';
const rec = () => { const calls: { name: string; args: Record<string, unknown>; timeoutMs: number }[] = [];
  return { calls, call: async (name: string, args: Record<string, unknown>, timeoutMs: number) => { calls.push({ name, args, timeoutMs }); return 'no matching memories'; } }; };
const cfg = { useNodeSet: true, onlyContext: true };

test('recallFirmMemory reads only the session firm and public datasets', async () => {
  const r = rec(); await createMemory(r.call, cfg).recallFirmMemory(alice, 'margins?', 'AAPL');
  expect(r.calls[0]).toMatchObject({ name: 'recall', timeoutMs: 45_000, args: {
    query: 'AAPL: margins?', datasets: 'firm_jane_street,public_financials', top_k: 10, include_references: true, only_context: true } });
  expect(r.calls[0].args).not.toHaveProperty('session_id');
});
test('carol recall never includes the Jane Street dataset', async () => {
  const r = rec(); await createMemory(r.call, cfg).recallFirmMemory(carol, 'margins?', 'AAPL');
  expect(r.calls[0].args.datasets).toBe('firm_rbc_capital_markets,public_financials');
});
test('search_type is sent only when configured', async () => {
  const r = rec(); await createMemory(r.call, { ...cfg, searchType: 'CHUNKS' }).recallFirmMemory(alice, 'q?', 'AAPL');
  expect(r.calls[0].args.search_type).toBe('CHUNKS');
});
test('recallFirmMemory returns offline when Cognee is unreachable', async () => {
  const m = createMemory(async () => { throw new Error('ECONNREFUSED'); }, cfg);
  expect(await m.recallFirmMemory(alice, 'q?', 'AAPL')).toEqual({ state: 'offline', items: [], message: 'MEMORY_OFFLINE' });
});
test('rememberRecord writes to the firm dataset with node_set, no self-improvement, 180 s', async () => {
  const r = rec(); await createMemory(r.call, cfg).rememberRecord(alice, flagRow());
  expect(r.calls[0]).toMatchObject({ name: 'remember', timeoutMs: 180_000, args: {
    dataset_name: 'firm_jane_street', self_improvement: false, node_set: expect.arrayContaining(['ticker:AAPL']) } });
  expect(String(r.calls[0].args.data)).toContain('cbrain_record: flag');
});
test('rememberRecord omits node_set when it is turned off', async () => {
  const r = rec(); await createMemory(r.call, { ...cfg, useNodeSet: false }).rememberRecord(alice, flagRow());
  expect(r.calls[0].args).not.toHaveProperty('node_set');
});
test('improveFirm calls improve on the firm dataset', async () => {
  const r = rec(); await createMemory(r.call, cfg).improveFirm(carol);
  expect(r.calls[0]).toMatchObject({ name: 'improve', timeoutMs: 180_000, args: { dataset_name: 'firm_rbc_capital_markets' } });
});
test('recallWithMissingDataset (smoke only) adds one unknown dataset to smoke_test', async () => {
  const r = rec(); await recallWithMissingDataset('probe', r.call);
  expect(r.calls[0]).toMatchObject({ name: 'recall', timeoutMs: 45_000, args: { query: 'probe', datasets: 'smoke_test,does_not_exist' } });
});
test('rememberRecord rejects when Cognee replies with a plain-text failure', async () => {
  const call = async () => 'Error: Remember failed: LLMPaymentRequiredError: credits depleted';
  await expect(createMemory(call, cfg).rememberRecord(alice, flagRow())).rejects.toThrow(/remember/i);
});
