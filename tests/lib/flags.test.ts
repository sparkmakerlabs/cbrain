import { FlagBody, toExcerpt, createFlag } from '@/lib/flags';
import { alice, flagRow } from '../fixtures';
const body = { ticker: 'aapl', aspect: 'profitability', stance: 'red_flag', comment: 'Watch FY26.', excerpt: 'Answer text' };
const deps = (remember: () => Promise<void>) => ({ insert: vi.fn((n) => flagRow({ ...n, id: 'f1' })), setStatus: vi.fn(), remember: vi.fn(remember) });

test('FlagBody normalizes the ticker and rejects bad values and extra keys', () => {
  expect(FlagBody.parse(body).ticker).toBe('AAPL');
  expect(() => FlagBody.parse({ ...body, aspect: 'vibes' })).toThrow();
  expect(() => FlagBody.parse({ ...body, stance: 'moon' })).toThrow();
  expect(() => FlagBody.parse({ ...body, comment: 'x'.repeat(1001) })).toThrow();
  expect(() => FlagBody.parse({ ...body, firmId: 2 })).toThrow();
});
test('toExcerpt truncates to 2000 characters', () => {
  expect(toExcerpt('x'.repeat(5000))).toHaveLength(2000);
  expect(toExcerpt('short')).toBe('short');
});
test('createFlag uses the session firm and marks stored after remember', async () => {
  const d = deps(async () => {});
  const { row, done } = createFlag(alice, FlagBody.parse(body), d);
  expect(d.insert).toHaveBeenCalledWith(expect.objectContaining({ firmId: 1, userId: 1, dataset: 'firm_jane_street',
    status: 'indexing', companyName: 'Apple Inc.', ticker: 'AAPL' }));
  await done;
  expect(d.setStatus).toHaveBeenCalledWith(row.id, 'stored');
});
test('createFlag marks failed with a truncated error when remember rejects', async () => {
  const d = deps(async () => { throw new Error('e'.repeat(900)); });
  await createFlag(alice, FlagBody.parse(body), d).done;
  const [, status, err] = d.setStatus.mock.calls[0];
  expect(status).toBe('failed'); expect(err.length).toBeLessThanOrEqual(500);
});
test('the stored error hides dataset names and key values', async () => {
  const d = deps(async () => { throw new Error('cognee remember: dataset firm_jane_street failed, url https://x.test/v1?key=AIzaFAKE123&alt=json'); });
  await createFlag(alice, FlagBody.parse(body), d).done;
  const err = d.setStatus.mock.calls[0][2] as string;
  expect(err).not.toMatch(/firm_jane_street|AIzaFAKE123/);
  expect(err).toContain('key=[redacted]');
});
test('done never rejects, even when the status update throws', async () => {
  const d = { ...deps(async () => {}), setStatus: vi.fn(() => { throw new Error('db closed'); }) };
  await expect(createFlag(alice, FlagBody.parse(body), d).done).resolves.toBeUndefined();
});
test('the stored error also hides configured key values and bare Google keys', async () => {
  // setup.ts sets FMP_API_KEY to a fake test value
  const d = deps(async () => { throw new Error('fmp said secret-key-value is bad; google AIzaFAKEFAKEFAKEFAKEFAKE123 rejected; dataset firm_jane_street'); });
  await createFlag(alice, FlagBody.parse(body), d).done;
  const err = d.setStatus.mock.calls[0][2] as string;
  expect(err).not.toMatch(/secret-key-value|AIzaFAKE|firm_jane_street/);
  expect(err.length).toBeLessThanOrEqual(500);
});
