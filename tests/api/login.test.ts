import { POST } from '@/app/api/auth/login/route';
import { getDb } from '@/lib/db';
import { seedDemoData } from '@/lib/seed';
beforeAll(async () => { await seedDemoData(getDb(), { rounds: 4, password: 'cbrain-demo' }); });
let ip = 0;
const login = (body: object) => new Request('http://localhost:3000/api/auth/login', {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', 'x-forwarded-for': `10.0.0.${++ip}` } });
const ok = { firmSlug: 'jane_street', username: 'alice', password: 'cbrain-demo' };

test('wrong password returns 401 with the generic message', async () => {
  const res = await POST(login({ ...ok, password: 'nope' }));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'Firm, username or password is incorrect.' });
});
test('alice cannot sign in under RBC, and gets the same message', async () => {
  const res = await POST(login({ ...ok, firmSlug: 'rbc_capital_markets' }));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'Firm, username or password is incorrect.' });
});
test('username is case- and space-insensitive', async () => {
  expect((await POST(login({ ...ok, username: '  Alice ' }))).status).toBe(200);
});
test('success sets an httpOnly SameSite=Lax cookie for 8 hours', async () => {
  const c = (await POST(login(ok))).headers.get('set-cookie')!;
  expect(c).toMatch(/cbrain_session=/);
  expect(c).toMatch(/HttpOnly/i);
  expect(c).toMatch(/SameSite=Lax/i);
  expect(c).toMatch(/Max-Age=28800/);
});
test('unknown keys in the body return 400', async () => {
  expect((await POST(login({ ...ok, firmId: 2 }))).status).toBe(400);
});
test('sixth attempt for the same account and IP within a minute returns 429', async () => {
  const req = () => new Request('http://localhost:3000/api/auth/login', { method: 'POST',
    body: JSON.stringify({ ...ok, username: 'bob', password: 'x' }),
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', 'x-forwarded-for': '10.9.9.9' } });
  for (let i = 0; i < 5; i++) expect((await POST(req())).status).toBe(401);
  expect((await POST(req())).status).toBe(429);
});
