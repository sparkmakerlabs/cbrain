type Status = 'indexing' | 'stored' | 'failed';

export function StatusPill({ status, error }: { status: Status; error?: string | null }) {
  if (status === 'indexing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        <span className="h-2 w-2 animate-spin rounded-full border border-amber-700 border-t-transparent" />
        indexing
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-200"
        title={error ?? 'Saving to memory failed.'}
      >
        failed
      </span>
    );
  }
  return (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
      stored
    </span>
  );
}
