import { normalizeTicker, companyName } from '@/lib/tickers';
test('normalizeTicker trims and upper-cases', () => expect(normalizeTicker(' aapl ')).toBe('AAPL'));
test('normalizeTicker accepts dots and dashes', () => {
  expect(normalizeTicker('BRK.B')).toBe('BRK.B');
  expect(normalizeTicker('rds-a')).toBe('RDS-A');
});
test('normalizeTicker rejects bad input', () => {
  for (const bad of ['', '1ABC', '../etc', 'AAPL;DROP', 'ABCDEFGHIJK', '<script>', 'A B'])
    expect(normalizeTicker(bad)).toBeNull();
});
test('companyName uses the demo map and falls back to the ticker', () => {
  expect(companyName('AAPL')).toBe('Apple Inc.');
  expect(companyName('NVDA')).toBe('NVIDIA Corporation');
  expect(companyName('ZZZZ')).toBe('ZZZZ');
});
