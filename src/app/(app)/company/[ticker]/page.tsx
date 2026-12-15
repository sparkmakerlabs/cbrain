import { notFound, redirect } from 'next/navigation';
import { Chat } from '@/components/Chat';
import { requireUserForPage } from '@/lib/auth-page';
import { companyName, normalizeTicker } from '@/lib/tickers';

export default async function CompanyPage({ params }: { params: Promise<{ ticker: string }> }) {
  await requireUserForPage(); // session first, before any redirect or 404
  const { ticker: raw } = await params;
  const ticker = normalizeTicker(raw);
  if (!ticker) notFound();
  if (ticker !== raw) redirect(`/company/${ticker}`);
  return (
    <div className="mx-auto flex h-[calc(100vh-3rem)] w-full max-w-4xl flex-col">
      {/* key: a new ticker gets a new chat, so recall never runs with the previous company */}
      <Chat key={ticker} ticker={ticker} companyName={companyName(ticker)} />
    </div>
  );
}
