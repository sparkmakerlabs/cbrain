import { NextResponse } from 'next/server';
import { requireUserFromRequest } from '@/lib/auth';
import { toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';

export async function GET(req: Request): Promise<Response> {
  try {
    const u = await requireUserFromRequest(req);
    // No dataset name: the client never needs it.
    return NextResponse.json({
      username: u.username,
      displayName: u.displayName,
      firm: { slug: u.firm.slug, name: u.firm.name },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
