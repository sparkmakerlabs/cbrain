import type { FlagView } from '@/lib/db';

// What the browser gets for a flag. The dataset name and internal ids stay on the server.
export type ClientFlag = {
  id: string;
  ticker: string;
  companyName: string | null;
  aspect: string;
  stance: string;
  comment: string | null;
  excerpt: string;
  kind: string;
  status: 'indexing' | 'stored' | 'failed';
  error: string | null;
  createdAt: string;
  correctsRecordId: string | null;
  username: string;
  displayName: string;
};

export function toClientFlag(f: FlagView): ClientFlag {
  return {
    id: f.id,
    ticker: f.ticker,
    companyName: f.companyName,
    aspect: f.aspect,
    stance: f.stance,
    comment: f.comment,
    excerpt: f.excerpt,
    kind: f.kind,
    status: f.status,
    error: f.error,
    createdAt: f.createdAt,
    correctsRecordId: f.correctsRecordId,
    username: f.username,
    displayName: f.displayName,
  };
}
