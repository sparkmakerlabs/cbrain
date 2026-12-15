import { z } from 'zod';
import type { FlagRow, NewFlag } from '@/lib/db';
import { ASPECTS, STANCES, type Analyst } from '@/lib/harness/types';
import { redactSecrets } from '@/lib/redact';
import { companyName, normalizeTicker } from '@/lib/tickers';

// Client-safe: no db, no Cognee. The dialog imports toExcerpt from here; the route injects deps.
// (redact.ts only reads process.env at call time, and storedError runs on the server only.)

export const EXCERPT_MAX = 2000;
const ERROR_MAX = 500;

export function toExcerpt(text: string): string {
  return text.slice(0, EXCERPT_MAX);
}

const Ticker = z
  .string()
  .max(20)
  .transform((t, ctx) => {
    const n = normalizeTicker(t);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'Invalid ticker.' });
      return z.NEVER;
    }
    return n;
  });

// The firm, user and dataset never come from the body: createFlag takes them from the session.
export const FlagBody = z.strictObject({
  ticker: Ticker,
  aspect: z.enum(ASPECTS),
  stance: z.enum(STANCES),
  comment: z.string().trim().max(1000).optional(),
  excerpt: z.string().min(1).max(EXCERPT_MAX),
});
export type FlagBody = z.infer<typeof FlagBody>;

export type FlagDeps = {
  insert(n: NewFlag): FlagRow;
  setStatus(id: string, s: 'stored' | 'failed', e?: string): void;
  remember(u: Analyst, r: FlagRow): Promise<void>;
};

// The error is shown to the firm in the status tooltip: no dataset names, no key values.
// Same redactor as the server logs (configured keys, key=/token= values, key headers, Google keys).
function storedError(err: unknown): string {
  const msg = redactSecrets(err, ERROR_MAX * 2) || 'Saving to memory failed.';
  return msg.replace(/\b(?:firm_[a-z0-9_]+|public_financials|cbrain_dev|smoke_test)\b/g, '[dataset]').slice(0, ERROR_MAX);
}

export function createFlag(user: Analyst, body: FlagBody, deps: FlagDeps): { row: FlagRow; done: Promise<void> } {
  const row = deps.insert({
    firmId: user.firm.id,
    userId: user.id,
    ticker: body.ticker,
    companyName: companyName(body.ticker),
    aspect: body.aspect,
    stance: body.stance,
    comment: body.comment || undefined,
    excerpt: toExcerpt(body.excerpt),
    dataset: user.firm.dataset, // a record of where it went; memory.ts picks the Cognee dataset itself
    kind: 'flag',
    status: 'indexing',
  });

  // Runs in the background. It never rejects, so an un-awaited `done` cannot crash the server.
  const done = Promise.resolve()
    .then(() => deps.remember(user, row))
    .then(
      () => deps.setStatus(row.id, 'stored'),
      (err: unknown) => deps.setStatus(row.id, 'failed', storedError(err)),
    )
    .then(
      () => console.info('[flags] remember finished', row.id),
      (err: unknown) => console.error('[flags] status update failed', row.id, err instanceof Error ? err.message.slice(0, 200) : ''),
    );
  return { row, done };
}
