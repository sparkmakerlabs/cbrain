import { openDb } from '@/lib/db';
import { seedDemoData } from '@/lib/seed';
import { hashPassword, verifyPassword, createSessionToken, readSession, sessionUserFromRequest, assertSameOrigin, SESSION_COOKIE } from '@/lib/auth';
import { HttpError } from '@/lib/http';
import { alice } from '../fixtures';
let db: ReturnType<typeof openDb>;
beforeEach(async () => { db = openDb(':memory:'); await seedDemoData(db, { rounds: 4, password: 'cbrain-demo' }); });
const post = (headers: Record<string, string> = {}) => new Request('http://localhost:3000/api/flags', { method: 'POST', headers });

test('hashPassword makes a bcrypt hash that verifies', async () => {
  const h = await hashPassword('cbrain-demo', 4);
  expect(h).toMatch(/^\$2[aby]\$04\$/);
  expect(await verifyPassword('cbrain-demo', h)).toBe(true);
  expect(await verifyPassword('wrong', h)).toBe(false);
});
test('session token round-trips to the same analyst', async () => {
  expect((await readSession(await createSessionToken(alice), db))?.username).toBe('alice');
});
test('tampered and expired tokens are rejected', async () => {
  const t = await createSessionToken(alice);
  // Flip the first signature character: all 6 of its bits are data. (The last character has
  // 2 ignored padding bits, so changing it could leave the decoded signature the same.)
  const s = t.lastIndexOf('.') + 1;
  expect(await readSession(t.slice(0, s) + (t[s] === 'A' ? 'B' : 'A') + t.slice(s + 1), db)).toBeNull();
  expect(await readSession(await createSessionToken(alice, { expiresInSec: -10 }), db)).toBeNull();
  expect(await readSession(undefined, db)).toBeNull();
});
test('rejects token whose username or firm no longer matches', async () => {
  const t = await createSessionToken(alice);
  db.prepare("update users set username = 'mallory' where id = 1").run();
  expect(await readSession(t, db)).toBeNull();
});
test('sessionUserFromRequest reads the cbrain_session cookie', async () => {
  const req = new Request('http://localhost:3000/api/me', { headers: { cookie: `${SESSION_COOKIE}=${await createSessionToken(alice)}` } });
  expect((await sessionUserFromRequest(req, db))?.firm.slug).toBe('jane_street');
});
test('assertSameOrigin rejects missing or foreign Origin and accepts same origin', () => {
  expect(() => assertSameOrigin(post())).toThrow(HttpError);
  expect(() => assertSameOrigin(post({ Origin: 'http://evil.test' }))).toThrow(HttpError);
  expect(() => assertSameOrigin(post({ Origin: 'http://localhost:3000' }))).not.toThrow();
});
