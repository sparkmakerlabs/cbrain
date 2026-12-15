import type { FlagRow } from '@/lib/db';
import type { Analyst, Firm } from '@/lib/harness/types';

// Seed order: Jane Street is firm 1, RBC is firm 2; alice, bob, carol are users 1, 2, 3.
const janeStreet: Firm = { id: 1, slug: 'jane_street', name: 'Jane Street', dataset: 'firm_jane_street' };
const rbc: Firm = { id: 2, slug: 'rbc_capital_markets', name: 'RBC Capital Markets', dataset: 'firm_rbc_capital_markets' };

export const alice: Analyst = { id: 1, username: 'alice', displayName: 'Alice Chen', firm: janeStreet };
export const bob: Analyst = { id: 2, username: 'bob', displayName: 'Bob Patel', firm: janeStreet };
export const carol: Analyst = { id: 3, username: 'carol', displayName: 'Carol Nguyen', firm: rbc };

export function flagRow(overrides: Partial<FlagRow> = {}): FlagRow {
  return {
    id: '6f1c2e0a-0000-4000-8000-000000000001',
    firmId: 1,
    userId: 1,
    ticker: 'AAPL',
    companyName: 'Apple Inc.',
    aspect: 'profitability',
    stance: 'red_flag',
    comment: null,
    excerpt: 'Services gross margin fell for the second quarter in a row.',
    dataset: 'firm_jane_street',
    kind: 'flag',
    status: 'indexing',
    error: null,
    createdAt: '2026-12-15T19:05:12Z',
    correctsRecordId: null,
    ...overrides,
  };
}
