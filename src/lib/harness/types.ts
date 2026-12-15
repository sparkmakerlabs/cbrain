export type Firm = { id: number; slug: string; name: string; dataset: string };
export type Analyst = { id: number; username: string; displayName: string; firm: Firm };

export const ASPECTS = ['revenue','profitability','balance_sheet','cash_flow','valuation',
  'management','competition','risk','other'] as const;
export const STANCES = ['bullish','bearish','neutral','red_flag','question'] as const;
export type Aspect = typeof ASPECTS[number];
export type Stance = typeof STANCES[number];

export type MemoryItem = {
  text: string;                 // record or chunk text, with refs lines and dataset names removed
  kind?: string;                // cbrain_record: note | flag | correction | financial_snapshot | checkpoint
  scope: 'firm' | 'public';     // 'public' when kind is financial_snapshot, else 'firm'
  recordId?: string;
  analyst?: string; ticker?: string; aspect?: string; stance?: string; date?: string;
};
// This is the tool output. The model and the UI both get it. It must not contain dataset names.
export type RecallResult =
  | { state: 'ok'; items: MemoryItem[] }
  | { state: 'empty'; items: [] }
  | { state: 'indexing'; items: MemoryItem[] }
  | { state: 'offline'; items: []; message: 'MEMORY_OFFLINE' };
