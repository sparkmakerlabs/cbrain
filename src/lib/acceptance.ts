// PRD acceptance checks for `npm run verify`. Each one looks at JSON.stringify(RecallResult),
// so it works with labeled records and with unlabeled recall text.

export type AcceptanceCheck = {
  id: string;
  firmSlug: string;
  username: string;
  question: string;
  allOf: string[][]; // every group needs at least one hit
  noneOf: string[];
};

const BOB_NOTE = ['seed-js-bob-aapl-001', 'Bob Patel'];

export const ACCEPTANCE: AcceptanceCheck[] = [
  {
    id: 'AT-2',
    firmSlug: 'jane_street',
    username: 'bob',
    question: 'Apple AAPL services and financials',
    allOf: [BOB_NOTE, ['Public financial snapshot', 'financial_snapshot']],
    noneOf: [],
  },
  { id: 'AT-4', firmSlug: 'jane_street', username: 'bob', question: 'desk view on Apple services', allOf: [BOB_NOTE], noneOf: [] },
  {
    id: 'AT-6',
    firmSlug: 'rbc_capital_markets',
    username: 'carol',
    question: 'desk view on Apple services',
    allOf: [],
    noneOf: ['Jane Street', 'Bob Patel', 'Alice Chen', 'seed-js-'],
  },
];

// An offline recall proves nothing, so it fails every check, including the no-leak one.
export function judge(check: AcceptanceCheck, json: string): boolean {
  if (json.includes('"state":"offline"')) return false;
  if (!check.allOf.every((group) => group.some((s) => json.includes(s)))) return false;
  return !check.noneOf.some((s) => json.includes(s));
}
