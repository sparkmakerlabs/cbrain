import { openDb, listFirms, findLoginUser, getAnalystById, insertFlag, listFlags, getFlag, setFlagStatus } from '@/lib/db';
import { seedDemoData } from '@/lib/seed';
let db: ReturnType<typeof openDb>;
beforeEach(async () => { db = openDb(':memory:'); await seedDemoData(db, { rounds: 4, password: 'cbrain-demo' }); });
const newFlag = (firmId: number, userId: number) => ({ firmId, userId, ticker: 'AAPL', aspect: 'profitability' as const,
  stance: 'red_flag' as const, excerpt: 'x', dataset: firmId === 1 ? 'firm_jane_street' : 'firm_rbc_capital_markets', status: 'indexing' as const });

test('seed is idempotent and makes 2 firms and 4 users', async () => {
  await seedDemoData(db, { rounds: 4, password: 'cbrain-demo' });
  expect((db.prepare('select count(*) n from users').get() as { n: number }).n).toBe(4);
  expect(listFirms(db)).toEqual([{ slug: 'jane_street', name: 'Jane Street' }, { slug: 'rbc_capital_markets', name: 'RBC Capital Markets' }]);
});
test('firm datasets follow firm_<slug>', () => {
  expect(getAnalystById(db, 1)!.firm.dataset).toBe('firm_jane_street');
  expect(getAnalystById(db, 3)!.firm.dataset).toBe('firm_rbc_capital_markets');
});
test('findLoginUser is scoped to the firm', () => {
  expect(findLoginUser(db, 'jane_street', 'alice')).not.toBeNull();
  expect(findLoginUser(db, 'rbc_capital_markets', 'alice')).toBeNull();
});
test('listFlags returns only the given firm', () => {
  insertFlag(db, newFlag(1, 1));
  expect(listFlags(db, 1, 'AAPL')).toHaveLength(1);
  expect(listFlags(db, 2, 'AAPL')).toHaveLength(0);
  expect(listFlags(db, 1, 'AAPL')[0]).toMatchObject({ username: 'alice', displayName: 'Alice Chen', status: 'indexing', kind: 'flag' });
});
test('getFlag hides flags of another firm', () => {
  const row = insertFlag(db, newFlag(1, 1));
  expect(getFlag(db, 2, row.id)).toBeNull();
  expect(getFlag(db, 1, row.id)?.id).toBe(row.id);
});
test('setFlagStatus stores the error text', () => {
  const row = insertFlag(db, newFlag(1, 1));
  setFlagStatus(db, row.id, 'failed', 'timeout');
  expect(getFlag(db, 1, row.id)).toMatchObject({ status: 'failed', error: 'timeout' });
});
test('schema rejects an unknown kind', () => {
  expect(() => insertFlag(db, { ...newFlag(1, 1), kind: 'bogus' as never })).toThrow();
});
