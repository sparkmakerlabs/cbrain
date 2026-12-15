import { google } from '@ai-sdk/google';
import { convertToModelMessages, isStepCount, streamText, type UIMessage } from 'ai';
import { assertSameOrigin, requireUserFromRequest } from '@/lib/auth';
import { env } from '@/lib/env';
import { buildTools, ChatBody } from '@/lib/harness/agent';
import { openMarketData, type MarketData } from '@/lib/harness/market';
import { systemPrompt } from '@/lib/harness/prompts';
import { HttpError, toErrorResponse } from '@/lib/http';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_BODY_BYTES = 1_000_000;
const RECALL_TOOL = 'recall_firm_memory';

export async function POST(req: Request): Promise<Response> {
  let market: MarketData | undefined;
  try {
    assertSameOrigin(req);
    const user = await requireUserFromRequest(req); // the firm comes from the session only
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw new HttpError(413, 'Request too large.');
    const raw = await req.json().catch(() => {
      throw new HttpError(400, 'Invalid request.');
    });
    const { messages, ticker } = ChatBody.parse(raw);

    market = await openMarketData();
    if (!market.available) console.warn('[chat] market data unavailable:', market.reason);
    const tools = buildTools(user, ticker, market.available ? market.tools : {});

    let closed = false;
    const opened = market;
    const closeMarket = () => {
      if (closed || !opened.available) return;
      closed = true;
      opened.close().catch(() => {});
    };

    const result = streamText({
      model: google(env().GEMINI_MODEL),
      instructions: systemPrompt(user, ticker, { marketDataAvailable: market.available }),
      messages: await convertToModelMessages(messages as unknown as UIMessage[], { tools }),
      tools,
      // Low thinking keeps each step fast enough for NFR-1/NFR-2 (acceptance run, 2026-12-15).
      providerOptions: { google: { thinkingConfig: { thinkingLevel: 'low' } } },
      // Step 0 is always the firm recall (M2, FR-MEM-1). Later steps choose freely.
      prepareStep: ({ stepNumber }) =>
        stepNumber === 0 ? { toolChoice: { type: 'tool' as const, toolName: RECALL_TOOL } } : undefined,
      stopWhen: isStepCount(8),
      abortSignal: req.signal,
      onEnd: closeMarket,
      onAbort: closeMarket,
      onError: ({ error }) => {
        console.error('[chat] stream error:', (error instanceof Error ? error.message : String(error)).slice(0, 200));
        closeMarket();
      },
    });
    // The client gets a generic message; details stay in the server log.
    return result.toUIMessageStreamResponse({ onError: () => 'The answer could not be completed. Try again.' });
  } catch (err) {
    if (market?.available) await market.close().catch(() => {});
    return toErrorResponse(err);
  }
}
