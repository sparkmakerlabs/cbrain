import { NextResponse } from 'next/server';
import { getDb, listFirms } from '@/lib/db';
import { toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';

// Public: the login page needs the firm list before anyone signs in. Slug and name only.
export async function GET(): Promise<Response> {
  try {
    return NextResponse.json(listFirms(getDb()));
  } catch (err) {
    return toErrorResponse(err);
  }
}
