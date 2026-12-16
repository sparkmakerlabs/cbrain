import { openDb, findAnalyst } from '@/lib/db';
import { seedDemoData } from '@/lib/seed';
import { ACCEPTANCE, judge } from '@/lib/acceptance';

test('findAnalyst gives the first analyst of a firm, or the named one, and null otherwise', async () => {
  const db = openDb(':memory:'); await seedDemoData(db, { rounds: 4, password: 'cbrain-demo' });
  expect(findAnalyst(db, 'jane_street')!.username).toBe('alice');
  expect(findAnalyst(db, 'jane_street', 'bob')!.displayName).toBe('Bob Patel');
  expect(findAnalyst(db, 'rbc_capital_markets', 'bob')).toBeNull();
  expect(findAnalyst(db, 'nope')).toBeNull();
});

const at = (id: string) => ACCEPTANCE.find((c) => c.id === id)!;
test('AT-2 needs the desk note and the public snapshot', () => {
  expect(judge(at('AT-2'), '{"text":"Bob Patel ... Public financial snapshot for Apple"}')).toBe(true);
  expect(judge(at('AT-2'), '{"recordId":"seed-js-bob-aapl-001"}')).toBe(false);
  expect(judge(at('AT-2'), '{"kind":"financial_snapshot"}')).toBe(false);
});
test('AT-4 needs the desk note', () => {
  expect(judge(at('AT-4'), '{"recordId":"seed-js-bob-aapl-001"}')).toBe(true);
  expect(judge(at('AT-4'), '{"state":"empty","items":[]}')).toBe(false);
});
test('AT-6 fails on any Jane Street trace and passes on RBC-only memory', () => {
  expect(judge(at('AT-6'), '{"analyst":"carol","text":"RBC Capital Markets note"}')).toBe(true);
  for (const leak of ['Jane Street', 'Bob Patel', 'Alice Chen', 'seed-js-bob-aapl-001'])
    expect(judge(at('AT-6'), `{"text":"${leak}"}`)).toBe(false);
});
test('a check fails when memory is offline, even if no forbidden text appears', () => {
  expect(judge(at('AT-6'), '{"state":"offline","items":[],"message":"MEMORY_OFFLINE"}')).toBe(false);
});
test('the checks run as bob and carol', () => {
  expect(ACCEPTANCE.map((c) => [c.id, c.firmSlug, c.username])).toEqual([
    ['AT-2', 'jane_street', 'bob'], ['AT-4', 'jane_street', 'bob'], ['AT-6', 'rbc_capital_markets', 'carol']]);
});
