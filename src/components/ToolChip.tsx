import { toolChipLabel } from '@/lib/ui';

type State = 'input-streaming' | 'input-available' | 'output-available' | 'output-error' | string;

export function ToolChip({ name, input, state }: { name: string; input: unknown; state?: State }) {
  const running = state === 'input-streaming' || state === 'input-available';
  const failed = state === 'output-error';
  return (
    <div className="my-1">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-xs ${
          failed
            ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
            : 'border-neutral-300 bg-neutral-50 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
        }`}
        title={failed ? 'This market-data call failed.' : undefined}
      >
        {running && <span className="h-2 w-2 animate-spin rounded-full border border-neutral-500 border-t-transparent" />}
        {toolChipLabel(name, input)}
      </span>
    </div>
  );
}
