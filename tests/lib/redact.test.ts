import { redactSecrets } from '@/lib/redact';
test('removes the configured keys and key-shaped values, then cuts to length', () => {
  // setup.ts sets FMP_API_KEY to a fake test value
  const msg = `GET https://x.test/v1/models?key=AIzaFAKEFAKE123&alt=sse failed; fmp secret-key-value; x-goog-api-key: abc123; token=tok9 ` + 'y'.repeat(400);
  const out = redactSecrets(msg, 200);
  expect(out).not.toMatch(/AIzaFAKEFAKE123|secret-key-value|abc123|tok9/);
  expect(out).toContain('key=[redacted]');
  expect(out.length).toBeLessThanOrEqual(200);
});
test('collapses whitespace and handles non-Error values', () => {
  expect(redactSecrets('a\n\n  b')).toBe('a b');
  expect(redactSecrets(undefined)).toBe('undefined');
});
