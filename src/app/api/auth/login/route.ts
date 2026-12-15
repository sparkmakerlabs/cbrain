import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertSameOrigin,
  cookieOptions,
  createSessionToken,
  DUMMY_HASH,
  SESSION_COOKIE,
  verifyPassword,
} from '@/lib/auth';
import { findLoginUser, getAnalystById, getDb } from '@/lib/db';
import { HttpError, toErrorResponse } from '@/lib/http';
import { createRateLimiter } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const LoginBody = z.strictObject({
  firmSlug: z.string().min(1).max(100),
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(100),
});

const LOGIN_FAILED = 'Firm, username or password is incorrect.';
const limiter = createRateLimiter({ limit: 5, windowMs: 60_000 });

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOrigin(req);
    const raw = await req.json().catch(() => {
      throw new HttpError(400, 'Invalid request.');
    });
    const body = LoginBody.parse(raw);
    const username = body.username.trim().toLowerCase();

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    if (!limiter.hit(`${body.firmSlug}:${username}:${ip}`)) {
      return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429 });
    }

    const db = getDb();
    const found = findLoginUser(db, body.firmSlug, username);
    if (!found) {
      await verifyPassword(body.password, DUMMY_HASH); // same bcrypt time as a real user
      return NextResponse.json({ error: LOGIN_FAILED }, { status: 401 });
    }
    if (!(await verifyPassword(body.password, found.passwordHash))) {
      return NextResponse.json({ error: LOGIN_FAILED }, { status: 401 });
    }

    const analyst = getAnalystById(db, found.id);
    if (!analyst) return NextResponse.json({ error: LOGIN_FAILED }, { status: 401 });

    const res = NextResponse.json({
      user: {
        username: analyst.username,
        displayName: analyst.displayName,
        firm: { slug: analyst.firm.slug, name: analyst.firm.name },
      },
    });
    res.cookies.set(SESSION_COOKIE, await createSessionToken(analyst), cookieOptions(req));
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
