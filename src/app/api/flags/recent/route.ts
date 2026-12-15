import { NextResponse } from 'next/server';
import { requireUserFromRequest } from '@/lib/auth';
import { getDb, recentFlags } from '@/lib/db';
import { toClientFlag } from '@/lib/flag-dto';
import { toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';

// The 10 newest flags of the session firm. The dataset name and internal ids are left out.
export async function GET(req: Request): Promise<Response> {
  try {
    const user = await requireUserFromRequest(req);
    const flags = recentFlags(getDb(), user.firm.id).map(toClientFlag);
    return NextResponse.json(flags, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return toErrorResponse(err);
  }
}
