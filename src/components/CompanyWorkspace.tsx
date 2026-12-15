'use client';

import { useCallback, useState } from 'react';
import { Chat } from './Chat';
import { FlagDialog } from './FlagDialog';
import { FlagLog } from './FlagLog';

// Client state for the company page: which answer is being flagged, and when the log reloads.
export function CompanyWorkspace({ ticker, companyName, firmName }: { ticker: string; companyName: string; firmName: string }) {
  const [excerpt, setExcerpt] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const close = useCallback(() => setExcerpt(null), []);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-h-0 flex-col md:border-r md:border-neutral-200 md:dark:border-neutral-800">
        <Chat ticker={ticker} companyName={companyName} onFlag={setExcerpt} />
      </div>
      <FlagLog ticker={ticker} refreshKey={refreshKey} />
      {excerpt !== null && (
        <FlagDialog
          ticker={ticker}
          companyName={companyName}
          firmName={firmName}
          excerpt={excerpt}
          onClose={close}
          onSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
