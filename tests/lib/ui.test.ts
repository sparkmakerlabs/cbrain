import { chatErrorMessage, memoryChipLabel, timeAgo, toolChipLabel } from '@/lib/ui';
import { toClientFlag } from '@/lib/flag-dto';
import type { FlagView } from '@/lib/db';

test('memory chips show analyst · aspect · stance · date, or public', () => {
  expect(memoryChipLabel({ text: 't', scope: 'firm', analyst: 'bob', aspect: 'competition', stance: 'bearish', date: '2026-11-20' }))
    .toBe('bob · competition · bearish · 2026-11-20');
  expect(memoryChipLabel({ text: 't', scope: 'public', ticker: 'AAPL', kind: 'financial_snapshot' })).toBe('AAPL snapshot · public');
  expect(memoryChipLabel({ text: 't', scope: 'firm' })).toBe('desk memory');
});
test('tool chips name FMP, the tool and the endpoint, even while input streams', () => {
  expect(toolChipLabel('statements', { endpoint: 'income-statement', symbol: 'AAPL' })).toBe('FMP · statements · income-statement');
  expect(toolChipLabel('quote', undefined)).toBe('FMP · quote');
  expect(toolChipLabel('statements', { endpoint: 42 })).toBe('FMP · statements');
});
test('chat errors show the server message, and a sign-in hint on 401', () => {
  expect(chatErrorMessage(Object.assign(new Error('{"error":"Invalid request."}'), { statusCode: 400 }))).toBe('Invalid request.');
  expect(chatErrorMessage(Object.assign(new Error('{"error":"Not signed in."}'), { statusCode: 401 }))).toBe('Your session ended. Sign in again.');
  expect(chatErrorMessage(new Error('<html>gateway</html>'))).toBe('The answer could not be completed. Try again.');
});
test('timeAgo gives short relative times', () => {
  const now = Date.parse('2026-12-15T19:07:00Z');
  expect(timeAgo('2026-12-15T19:05:00Z', now)).toBe('2m ago');
  expect(timeAgo('2026-12-15T19:06:59Z', now)).toBe('just now');
  expect(timeAgo('2026-12-15T16:07:00Z', now)).toBe('3h ago');
  expect(timeAgo('2026-12-02T09:00:00Z', now)).toBe('1w ago');
  expect(timeAgo('not a date', now)).toBe('');
});
test('the client flag shape drops the dataset and internal ids', () => {
  const row: FlagView = { id: 'f1', firmId: 1, userId: 2, ticker: 'AAPL', companyName: 'Apple Inc.', aspect: 'profitability',
    stance: 'red_flag', comment: 'c', excerpt: 'e', dataset: 'firm_jane_street', kind: 'flag', status: 'stored', error: null,
    createdAt: '2026-12-15T19:05:00Z', correctsRecordId: null, username: 'alice', displayName: 'Alice Chen' };
  const out = toClientFlag(row);
  expect(Object.keys(out)).not.toEqual(expect.arrayContaining(['dataset']));
  expect(out).not.toHaveProperty('dataset'); expect(out).not.toHaveProperty('firmId'); expect(out).not.toHaveProperty('userId');
  expect(JSON.stringify(out)).not.toMatch(/firm_jane_street/);
  expect(out).toMatchObject({ id: 'f1', ticker: 'AAPL', username: 'alice', status: 'stored' });
});
import { flagDate } from '@/lib/ui';
test('a date-only flag shows its own calendar day in any time zone', () => {
  expect(flagDate('2026-11-20', 'America/Los_Angeles')).toBe('Nov 20');
  expect(flagDate('2026-11-20', 'Asia/Tokyo')).toBe('Nov 20');
  expect(flagDate('2026-12-15T23:24:52Z', 'UTC')).toBe('Dec 15 23:24');
  expect(flagDate('nope', 'UTC')).toBe('');
});
test('memory chips show the date only, not the full timestamp', () => {
  expect(memoryChipLabel({ text: 't', scope: 'firm', analyst: 'alice', aspect: 'profitability', stance: 'red_flag', date: '2026-12-15T23:24:52Z' }))
    .toBe('alice · profitability · red_flag · 2026-12-15');
});
