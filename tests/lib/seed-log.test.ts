import { openDb, getSeedLog, putSeedLog } from '@/lib/db';
test('seed_log stores one row per path and replaces it on a new hash', () => {
  const db = openDb(':memory:');
  expect(getSeedLog(db, 'data/a.md')).toBeNull();
  putSeedLog(db, { path: 'data/a.md', dataset: 'public_financials', sha256: 'h1', storedAt: '2026-12-15T00:00:00Z' });
  putSeedLog(db, { path: 'data/a.md', dataset: 'public_financials', sha256: 'h2', storedAt: '2026-12-15T01:00:00Z' });
  expect(getSeedLog(db, 'data/a.md')).toEqual({ path: 'data/a.md', dataset: 'public_financials', sha256: 'h2', storedAt: '2026-12-15T01:00:00Z' });
});
