import Link from 'next/link';
import type { Analyst } from '@/lib/harness/types';
import { companyName } from '@/lib/tickers';
import { SignOutButton } from './SignOutButton';

export function Header({ analyst, ticker }: { analyst: Analyst; ticker?: string }) {
  return (
    <header className="flex items-center gap-4 border-b border-neutral-200 px-4 py-2 text-sm dark:border-neutral-800">
      <Link href="/" className="font-semibold">
        cBrain
      </Link>
      <span className="text-neutral-600 dark:text-neutral-400">
        {analyst.firm.name} · {analyst.displayName}
      </span>
      {ticker && (
        <span className="font-medium">
          {ticker} — {companyName(ticker)}
        </span>
      )}
      <span className="ml-auto" />
      <SignOutButton />
    </header>
  );
}
