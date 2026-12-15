import { NextResponse } from 'next/server';
import { assertSameOrigin, cookieOptions, SESSION_COOKIE } from '@/lib/auth';
import { toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
    const res = new NextResponse(null, { status: 204 });
    res.cookies.set(SESSION_COOKIE, '', { ...cookieOptions(req), maxAge: 0 });
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
