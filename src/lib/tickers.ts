export const DEMO_TICKERS: readonly string[] = ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'TSLA'];

const COMPANY_NAMES = new Map<string, string>([
  ['AAPL', 'Apple Inc.'],
  ['NVDA', 'NVIDIA Corporation'],
  ['MSFT', 'Microsoft Corporation'],
  ['AMZN', 'Amazon.com, Inc.'],
  ['TSLA', 'Tesla, Inc.'],
]);

const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

// Trim and upper-case, then check the shape. Anything else (paths, markup, spaces) gives null.
export function normalizeTicker(input: string): string | null {
  if (typeof input !== 'string') return null;
  const t = input.trim().toUpperCase();
  return TICKER_RE.test(t) ? t : null;
}

export function companyName(ticker: string): string {
  return COMPANY_NAMES.get(ticker) ?? ticker;
}
