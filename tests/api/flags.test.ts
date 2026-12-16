vi.mock('@/lib/harness/memory', () => ({ memory: { rememberRecord: vi.fn().mockResolvedValue(undefined) } }));
import { POST, GET } from '@/app/api/flags/route';
import { getDb } from '@/lib/db';
import { seedDemoData } from '@/lib/seed';
import { createSessionToken } from '@/lib/auth';
import { alice, carol } from '../fixtures';
beforeAll(async () => { await seedDemoData(getDb(), { rounds: 4, password: 'cbrain-demo' }); });
const req = async (method: string, who = alice, opts: { origin?: string | null; body?: object; qs?: string } = {}) =>
  new Request(`http://localhost:3000/api/flags${opts.qs ?? ''}`, { method, body: opts.body && JSON.stringify(opts.body),
    headers: { 'content-type': 'application/json', cookie: `cbrain_session=${await createSessionToken(who)}`,
      ...(opts.origin === null ? {} : { origin: opts.origin ?? 'http://localhost:3000' }) } });
const body = { ticker: 'AAPL', aspect: 'risk', stance: 'bearish', excerpt: 'x' };

test('POST without a session returns 401', async () => {
  const r = new Request('http://localhost:3000/api/flags', { method: 'POST', body: JSON.stringify(body), headers: { origin: 'http://localhost:3000' } });
  expect((await POST(r)).status).toBe(401);
});
test('POST from a foreign origin returns 403', async () => {
  expect((await POST(await req('POST', alice, { origin: 'http://evil.test', body }))).status).toBe(403);
});
test('POST returns 202 and the flag is visible to the same firm only', async () => {
  expect((await POST(await req('POST', alice, { body }))).status).toBe(202);
  expect(await (await GET(await req('GET', alice, { qs: '?ticker=AAPL' }))).json()).toHaveLength(1);
  expect(await (await GET(await req('GET', carol, { qs: '?ticker=AAPL' }))).json()).toHaveLength(0);
});
test('GET with an invalid ticker returns 400, and responses carry no dataset name', async () => {
  expect((await GET(await req('GET', alice, { qs: '?ticker=..%2Fetc' }))).status).toBe(400);
  const text = await (await GET(await req('GET', alice, { qs: '?ticker=AAPL' }))).text();
  expect(text).not.toMatch(/firm_|"dataset"/);
});
