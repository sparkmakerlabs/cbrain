import { NextResponse } from 'next/server';
import { requireUserFromRequest } from '@/lib/auth';
import { getHealthChecker } from '@/lib/health';
import { toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';

// Polled by the header dots every 30 s. Signed-in users only.
export async function GET(req: Request): Promise<Response> {
  try {
    await requireUserFromRequest(req);
    const report = await getHealthChecker().check();
    return NextResponse.json(report, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return toErrorResponse(err);
  }
}
