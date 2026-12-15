import { parseEnv } from '@/lib/env';
const base = { SESSION_SECRET: 'x'.repeat(32) };

test('rejects SESSION_SECRET shorter than 32 characters', () => {
  expect(() => parseEnv({ SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
});
test('applies defaults', () => {
  const e = parseEnv(base);
  expect(e.GEMINI_MODEL).toBe('gemini-3.8-flash');
  expect(e.COGNEE_MCP_URL).toBe('http://localhost:8000/mcp');
  expect(e.MARKET_DATA).toBe('fmp');
  expect(e.COGNEE_USE_NODE_SET).toBe(true);
});
test('parses boolean flags and treats empty search type as unset', () => {
  const e = parseEnv({ ...base, COGNEE_USE_NODE_SET: 'false', COGNEE_RECALL_SEARCH_TYPE: '' });
  expect(e.COGNEE_USE_NODE_SET).toBe(false);
  expect(e.COGNEE_RECALL_SEARCH_TYPE).toBeUndefined();
});
