import { ZodError } from 'zod';
import { redactSecrets } from '@/lib/redact';

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

// The response body is always a fixed, safe message. It never has a stack.
export function toErrorResponse(err: unknown): Response {
  if (err instanceof ZodError) {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  // The stack stays in the server log for debugging, with keys removed.
  console.error('[api] unhandled error', redactSecrets(err instanceof Error ? (err.stack ?? err.message) : err, 2000));
  return Response.json({ error: 'Internal error.' }, { status: 500 });
}
