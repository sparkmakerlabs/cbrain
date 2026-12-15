import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { randomBytes } from 'node:crypto';
import { getAnalystById, getDb, type DB } from '@/lib/db';
import { env } from '@/lib/env';
import type { Analyst } from '@/lib/harness/types';
import { HttpError } from '@/lib/http';

export const SESSION_COOKIE = 'cbrain_session';
const ISSUER = 'cbrain';
const SESSION_MAX_AGE_SEC = 28800;

export function hashPassword(pw: string, rounds = 12): Promise<string> {
  return bcrypt.hash(pw, rounds);
}

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

// Login compares against this when the user does not exist, so a missing user costs the
// same bcrypt time as a wrong password (no user enumeration by timing). Same cost as real hashes.
export const DUMMY_HASH: string = bcrypt.hashSync(randomBytes(24).toString('hex'), 12);

export function cookieOptions(req: Request) {
  return {
    httpOnly: true as const,
    sameSite: 'lax' as const,
    secure: new URL(req.url).protocol === 'https:',
    path: '/' as const,
    maxAge: SESSION_MAX_AGE_SEC as 28800,
  };
}

const signingKey = () => new TextEncoder().encode(env().SESSION_SECRET);

export async function createSessionToken(a: Analyst, opts: { expiresInSec?: number } = {}): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + (opts.expiresInSec ?? SESSION_MAX_AGE_SEC);
  return new SignJWT({ usr: a.username, firm: a.firm.slug })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(a.id))
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(signingKey());
}

// A valid signature is not enough: the user id must still map to the same username and firm.
// After a reseed, an old cookie must not become a different person.
export async function readSession(token: string | undefined, db: DB = getDb()): Promise<Analyst | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, signingKey(), { issuer: ISSUER, algorithms: ['HS256'] });
    const id = Number(payload.sub);
    if (!Number.isSafeInteger(id)) return null;
    const analyst = getAnalystById(db, id);
    if (!analyst || analyst.username !== payload.usr || analyst.firm.slug !== payload.firm) return null;
    return analyst;
  } catch {
    return null;
  }
}

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

export function sessionUserFromRequest(req: Request, db: DB = getDb()): Promise<Analyst | null> {
  return readSession(readCookie(req.headers.get('cookie'), SESSION_COOKIE), db);
}

export async function requireUserFromRequest(req: Request, db: DB = getDb()): Promise<Analyst> {
  const user = await sessionUserFromRequest(req, db);
  if (!user) throw new HttpError(401, 'Not signed in.');
  return user;
}

// CSRF defense in depth on top of SameSite=Lax: every POST must come from our own origin.
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get('origin');
  if (!origin || origin !== new URL(req.url).origin) throw new HttpError(403, 'Forbidden.');
}
