'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { normalizeTicker } from '@/lib/tickers';

export function OpenCompanyForm() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const t = normalizeTicker(value);
        if (!t) {
          setError('Enter a ticker such as AAPL.');
          return;
        }
        setError('');
        router.push(`/company/${t}`);
      }}
    >
      <label htmlFor="ticker" className="text-sm font-medium">
        Open a company
      </label>
      <input
        id="ticker"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={10}
        placeholder="AAPL"
        autoComplete="off"
        className="w-32 rounded-md border border-neutral-300 bg-white px-2 py-1 font-mono text-sm uppercase dark:border-neutral-700 dark:bg-neutral-950"
      />
      <button type="submit" className="rounded-md bg-neutral-900 px-3 py-1 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900">
        Open
      </button>
      {error && (
        <span role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </span>
      )}
    </form>
  );
}
