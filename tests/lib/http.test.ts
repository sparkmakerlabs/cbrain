import { z } from 'zod';
import { HttpError, toErrorResponse } from '@/lib/http';

test('ZodError gives 400 Invalid request.', async () => {
  const err = z.object({ a: z.string() }).safeParse({}).error;
  const res = toErrorResponse(err);
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'Invalid request.' });
});

test('HttpError gives its status and message', async () => {
  const res = toErrorResponse(new HttpError(401, 'Not signed in.'));
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'Not signed in.' });
});

test('other errors give 500 with no message or stack, and log on the server', async () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = toErrorResponse(new Error('db failed at /private/path'));
  expect(res.status).toBe(500);
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ error: 'Internal error.' });
  expect(body).not.toContain('private');
  expect(body).not.toContain('at ');
  expect(spy).toHaveBeenCalled();
  spy.mockRestore();
});
