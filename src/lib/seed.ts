import bcrypt from 'bcryptjs';
import type { DB } from '@/lib/db';

// Sample data only. The demo password is public by design.
const DEMO_PASSWORD = 'cbrain-demo';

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
export async function seedDemoData(db: DB, opts: { rounds?: number } = {}): Promise<void> {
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
    // deepcode ignore HardcodedNonCryptoSecret: public demo password by design (PRD 3.1, shown on the login page); seeded only by npm run seed:db, never by the server
    const hash = await bcrypt.hash(DEMO_PASSWORD, rounds);
    insertUser.run(id, username, u.displayName, hash);
  }
}
