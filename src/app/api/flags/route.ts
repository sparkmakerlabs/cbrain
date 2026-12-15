import { NextResponse } from 'next/server';
import { assertSameOrigin, requireUserFromRequest } from '@/lib/auth';
import { getDb, insertFlag, listFlags, setFlagStatus } from '@/lib/db';
import { toClientFlag } from '@/lib/flag-dto';
import { createFlag, FlagBody } from '@/lib/flags';
import { memory } from '@/lib/harness/memory';
import { HttpError, toErrorResponse } from '@/lib/http';
import { normalizeTicker } from '@/lib/tickers';

export const runtime = 'nodejs';

const MAX_BODY_BYTES = 64_000;

// Save a flag to the session firm's memory. 202: the Cognee write runs in the background.
export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
    const user = await requireUserFromRequest(req); // the firm comes from the session only
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw new HttpError(413, 'Request too large.');
    const raw = await req.json().catch(() => {
      throw new HttpError(400, 'Invalid request.');
    });
    const body = FlagBody.parse(raw);
    const db = getDb();
    const { row } = createFlag(user, body, {
      insert: (n) => insertFlag(db, n),
      setStatus: (id, s, e) => setFlagStatus(db, id, s, e),
      remember: (u, r) => memory.rememberRecord(u, r),
    });
    return NextResponse.json(toClientFlag({ ...row, username: user.username, displayName: user.displayName }), { status: 202 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

// The session firm's flags for one ticker, newest first, 50 or fewer.
export async function GET(req: Request): Promise<Response> {
  try {
    const user = await requireUserFromRequest(req);
    const ticker = normalizeTicker(new URL(req.url).searchParams.get('ticker') ?? '');
    if (!ticker) throw new HttpError(400, 'Invalid ticker.');
    const flags = listFlags(getDb(), user.firm.id, ticker).map(toClientFlag);
    return NextResponse.json(flags, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return toErrorResponse(err);
  }
}
