import Link from 'next/link';
import type { Analyst } from '@/lib/harness/types';
import { HealthDots } from './HealthDots';
import { SignOutButton } from './SignOutButton';
import { WorkspaceSlot } from './WorkspaceSlot';

export function Header({ analyst }: { analyst: Analyst }) {
  return (
    <header className="flex flex-wrap items-center gap-4 border-b border-neutral-200 px-4 py-2 text-sm dark:border-neutral-800">
      <Link href="/" className="font-semibold">
        cBrain
      </Link>
      <span className="text-neutral-600 dark:text-neutral-400">
        {analyst.firm.name} · {analyst.displayName}
      </span>
      <WorkspaceSlot />
      <span className="ml-auto" />
      <HealthDots />
      <SignOutButton />
    </header>
  );
}
