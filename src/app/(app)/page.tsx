import Link from 'next/link';
import { OpenCompanyForm } from '@/components/OpenCompanyForm';
import { RecentFlags } from '@/components/RecentFlags';
import { requireUserForPage } from '@/lib/auth-page';
import { getDb, recentFlags } from '@/lib/db';
import { toClientFlag } from '@/lib/flag-dto';
import { DEMO_TICKERS } from '@/lib/tickers';

export default async function HomePage() {
  const analyst = await requireUserForPage(); // the firm comes from the session only
  const flags = recentFlags(getDb(), analyst.firm.id).map(toClientFlag);
  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <OpenCompanyForm />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Coverage list:</span>
        {DEMO_TICKERS.map((t) => (
          <Link
            key={t}
            href={`/company/${t}`}
            className="rounded border border-neutral-300 px-2 py-0.5 font-mono hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            {t}
          </Link>
        ))}
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Recent desk flags ({analyst.firm.name})</h2>
        <RecentFlags initial={flags} />
      </div>
    </section>
  );
}
