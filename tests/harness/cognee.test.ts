import { createCogneeCaller, CogneeToolError, type McpToolClient } from '@/lib/harness/cognee';
type R = Error | { content: { type: 'text'; text: string }[]; isError?: boolean };
function fake(results: R[]) {
  const calls: { name: string; opts?: { timeout?: number } }[] = []; let connects = 0;
  const client: McpToolClient = { callTool: async (p, _s, o) => { calls.push({ name: p.name, opts: o });
    const r = results.shift()!; if (r instanceof Error) throw r; return r; } };
  return { connect: async () => { connects++; return client; }, calls, connects: () => connects };
}
const text = (t: string, isError = false) => ({ content: [{ type: 'text' as const, text: t }], isError });

test('returns the joined text content and passes the timeout', async () => {
  const f = fake([text('3 memories found')]);
  expect(await createCogneeCaller(f.connect)('recall', { query: 'q' }, 45_000)).toBe('3 memories found');
  expect(f.calls[0].opts).toEqual({ timeout: 45_000 });
});
test('a tool error throws CogneeToolError and is not retried', async () => {
  const f = fake([text('DatasetNotFoundError', true)]);
  await expect(createCogneeCaller(f.connect)('recall', {}, 45_000)).rejects.toBeInstanceOf(CogneeToolError);
  expect(f.calls).toHaveLength(1);
});
test('recall retries once on a new connection after a transport error', async () => {
  const f = fake([new Error('fetch failed'), text('ok')]);
  expect(await createCogneeCaller(f.connect)('recall', {}, 45_000)).toBe('ok');
  expect(f.connects()).toBe(2);
});
test('remember is not retried after a transport error', async () => {
  const f = fake([new Error('fetch failed'), text('ok')]);
  await expect(createCogneeCaller(f.connect)('remember', {}, 180_000)).rejects.toThrow('fetch failed');
  expect(f.calls).toHaveLength(1);
});
