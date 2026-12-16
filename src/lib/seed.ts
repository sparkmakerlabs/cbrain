import bcrypt from 'bcryptjs';
import type { DB } from '@/lib/db';

// Sample data only. The demo password comes from DEMO_PASSWORD (in .env.local), never from code.
const MIN_PASSWORD = 8;

export function demoPasswordFromEnv(env: Record<string, string | undefined> = process.env): string {
  const pw = env.DEMO_PASSWORD?.trim();
  if (!pw) throw new Error('Set DEMO_PASSWORD in .env.local to seed the demo users (see .env.example).');
  return pw;
}

export const DEMO_FIRMS = [
  { slug: 'jane_street', name: 'Jane Street' },
  { slug: 'rbc_capital_markets', name: 'RBC Capital Markets' },
] as const;

export const DEMO_USERS = [
  { username: 'alice', displayName: 'Alice Chen', firm: 'jane_street' },
  { username: 'bob', displayName: 'Bob Patel', firm: 'jane_street' },
  { username: 'carol', displayName: 'Carol Nguyen', firm: 'rbc_capital_markets' },
  { username: 'dave', displayName: 'Dave Okafor', firm: 'rbc_capital_markets' },
] as const;

// Idempotent: INSERT OR IGNORE, and an existing user is not hashed again.
export async function seedDemoData(db: DB, opts: { password: string; rounds?: number }): Promise<void> {
  const password = opts?.password;
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw new Error(`seedDemoData needs a DEMO_PASSWORD of ${MIN_PASSWORD} or more characters.`);
  }
  const rounds = opts.rounds ?? 12;

  const insertFirm = db.prepare('INSERT OR IGNORE INTO firms (slug, name, cognee_dataset) VALUES (?, ?, ?)');
  for (const f of DEMO_FIRMS) insertFirm.run(f.slug, f.name, `firm_${f.slug}`);

  const firmId = db.prepare('SELECT id FROM firms WHERE slug = ?');
  const userExists = db.prepare('SELECT 1 FROM users WHERE firm_id = ? AND username = ?');
  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (firm_id, username, display_name, password_hash) VALUES (?, ?, ?, ?)',
  );

  for (const u of DEMO_USERS) {
    const { id } = firmId.get(u.firm) as { id: number };
    const username = u.username.toLowerCase();
    if (userExists.get(id, username)) continue;
    const hash = await bcrypt.hash(password, rounds);
    insertUser.run(id, username, u.displayName, hash);
  }
}
