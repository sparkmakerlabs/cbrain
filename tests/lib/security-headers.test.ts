import { securityHeaders } from '@/lib/security-headers';
const map = (dev: boolean) => Object.fromEntries(securityHeaders({ dev }).map((h) => [h.key, h.value]));

test('production headers include CSP, framing and sniffing protections', () => {
  const h = map(false);
  expect(h['Content-Security-Policy']).toContain("default-src 'self'");
  expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  expect(h['Content-Security-Policy']).toContain("object-src 'none'");
  expect(h['Content-Security-Policy']).not.toContain('unsafe-eval');
  expect(h['X-Frame-Options']).toBe('DENY');
  expect(h['X-Content-Type-Options']).toBe('nosniff');
  expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  expect(h['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()');
});
test('dev CSP allows unsafe-eval for React refresh', () => {
  expect(map(true)['Content-Security-Policy']).toContain("'unsafe-eval'");
});
