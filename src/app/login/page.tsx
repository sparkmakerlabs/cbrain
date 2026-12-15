'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

type FirmOption = { slug: string; name: string };

export default function LoginPage() {
  const router = useRouter();
  const [firms, setFirms] = useState<FirmOption[]>([]);
  const [firmSlug, setFirmSlug] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/firms')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: FirmOption[]) => {
        setFirms(list);
        if (list[0]) setFirmSlug((current) => current || list[0].slug);
      })
      .catch(() => setError('Could not load the firm list.'));
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ firmSlug, username, password }),
      });
      if (res.ok) {
        router.push('/');
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'Sign-in failed.');
    } catch {
      setError('Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  const input =
    'w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-700';

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg border border-neutral-200 p-6 dark:border-neutral-800"
      >
        <h1 className="text-lg font-semibold">cBrain · Company Brain for research desks</h1>

        <label className="block text-sm">
          <span className="mb-1 block">Firm</span>
          <select className={input} value={firmSlug} onChange={(e) => setFirmSlug(e.target.value)} required>
            {firms.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block">Username</span>
          <input
            className={input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            maxLength={100}
            required
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block">Password</span>
          <input
            className={input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            maxLength={100}
            required
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !firmSlug}
          className="w-full rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="text-xs text-neutral-500">
          Demo: alice / bob (Jane Street), carol / dave (RBC) · cbrain-demo
        </p>
      </form>
    </main>
  );
}
