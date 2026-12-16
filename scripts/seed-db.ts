import { getDb } from '../src/lib/db';
import { demoPasswordFromEnv, seedDemoData } from '../src/lib/seed';

async function main() {
  const db = getDb();
  await seedDemoData(db, { password: demoPasswordFromEnv() });
  const count = (table: 'firms' | 'users') =>
    (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  console.log(`seeded ${count('firms')} firms, ${count('users')} users`);
}

main().catch((err) => {
  console.error('seed:db failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
