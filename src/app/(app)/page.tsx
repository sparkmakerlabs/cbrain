import { requireUserForPage } from '@/lib/auth-page';

// Placeholder home. Task 3.5 replaces it with the company picker and recent desk flags.
export default async function HomePage() {
  const analyst = await requireUserForPage();
  return (
    <section className="mx-auto w-full max-w-3xl p-6">
      <h1 className="text-lg font-semibold">Welcome, {analyst.displayName}</h1>
      <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
        Signed in to {analyst.firm.name}. The company workspace arrives in a later step.
      </p>
    </section>
  );
}
