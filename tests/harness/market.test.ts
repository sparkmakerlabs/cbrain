import { pickTools, openMarketData, FMP_TOOLS } from '@/lib/harness/market';
test('pickTools keeps only allow-listed tools', () => {
  expect(Object.keys(pickTools({ statements: 1, quote: 2, insiderTrades: 3, earningsTranscript: 4 }, FMP_TOOLS))).toEqual(['statements', 'quote']);
});
test('openMarketData returns allow-listed tools when connect works', async () => {
  const r = await openMarketData({ connect: async () => ({ tools: async () => ({ statements: {}, insiderTrades: {} }), close: async () => {} }) });
  expect(r.available && Object.keys(r.tools)).toEqual(['statements']);
});
test('openMarketData returns unavailable when connect fails', async () => {
  // FMP_API_KEY = 'secret-key-value' comes from tests/setup.ts (env() is cached)
  const r = await openMarketData({ connect: async () => { throw new Error('401 Unauthorized secret-key-value'); } });
  expect(r).toEqual({ available: false, reason: expect.stringContaining('401') });
  expect(JSON.stringify(r)).not.toContain('secret-key-value');
});
