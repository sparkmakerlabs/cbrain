import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { memory, type Memory } from '@/lib/harness/memory';
import type { Analyst } from '@/lib/harness/types';
import { normalizeTicker } from '@/lib/tickers';

// Message objects may carry extra keys (UIMessage metadata); the top level may not.
const ChatMessage = z.looseObject({
  id: z.string().min(1).max(200),
  role: z.enum(['user', 'assistant']),
  parts: z.array(z.unknown()).max(200),
});

export const ChatBody = z.strictObject({
  messages: z.array(ChatMessage).min(1).max(40),
  ticker: z
    .string()
    .max(20)
    .transform((t, ctx) => {
      const n = normalizeTicker(t);
      if (!n) {
        ctx.addIssue({ code: 'custom', message: 'Invalid ticker.' });
        return z.NEVER;
      }
      return n;
    }),
});
export type ChatBody = z.infer<typeof ChatBody>;

// The memory tool is added last, so a market tool with the same name cannot replace it.
// Its only input is the question: the firm comes from the session and the ticker from the
// workspace, so the model can never pick another firm's memory.
export function buildTools(
  user: Analyst,
  ticker: string,
  marketTools: Record<string, unknown>,
  mem: Pick<Memory, 'recallFirmMemory'> = memory,
): Record<string, Tool> {
  return {
    ...(marketTools as Record<string, Tool>),
    recall_firm_memory: tool({
      description: `Recall ${user.firm.name} desk notes and flags, and public financial snapshots.`,
      inputSchema: z.object({ question: z.string().min(3).max(500) }),
      execute: async ({ question }) => mem.recallFirmMemory(user, question, ticker),
    }),
  };
}
