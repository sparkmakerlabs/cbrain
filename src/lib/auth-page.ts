import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readSession, SESSION_COOKIE } from '@/lib/auth';
import type { Analyst } from '@/lib/harness/types';

// For server components and layouts. Kept apart from auth.ts so unit tests never load next/headers.
export async function requireUserForPage(): Promise<Analyst> {
  const store = await cookies();
  const user = await readSession(store.get(SESSION_COOKIE)?.value);
  if (!user) redirect('/login');
  return user;
}
