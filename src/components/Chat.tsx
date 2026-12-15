'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RecallResult } from '@/lib/harness/types';
import { chatErrorMessage, NEW_CHAT_EVENT } from '@/lib/ui';
import { Markdown } from './Markdown';
import { MemoryCard } from './MemoryCard';
import { ToolChip } from './ToolChip';

const MAX_MESSAGES = 40; // the server rejects more (ChatBody)
const MAX_INPUT = 2000;
const RECALL_PART = 'tool-recall_firm_memory';
const OFFLINE: RecallResult = { state: 'offline', items: [], message: 'MEMORY_OFFLINE' };

type Props = { ticker: string; companyName: string; onFlag?: (excerpt: string) => void };

export function Chat({ ticker, companyName, onFlag }: Props) {
  // Send exactly { messages, ticker }: the default body adds id/trigger/messageId, which the
  // strict ChatBody on the server rejects. The firm is never sent; the server takes it from the session.
  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: '/api/chat',
        prepareSendMessagesRequest: ({ messages }) => ({ body: { messages, ticker } }),
      }),
    [ticker],
  );
  const { messages, sendMessage, status, stop, setMessages, error, clearError } = useChat({ transport });
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const busy = status === 'submitted' || status === 'streaming';
  const full = messages.length >= MAX_MESSAGES - 1;

  useEffect(() => {
    const onNewChat = () => {
      void stop();
      setMessages([]);
      clearError();
      setInput('');
    };
    window.addEventListener(NEW_CHAT_EVENT, onNewChat);
    return () => window.removeEventListener(NEW_CHAT_EVENT, onNewChat);
  }, [stop, setMessages, clearError]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, status]);

  function ask(text: string) {
    const q = text.trim().slice(0, MAX_INPUT);
    if (!q || busy || full) return;
    clearError();
    void sendMessage({ text: q });
    setInput('');
  }

  const suggestions = [
    `What is our desk's view on ${companyName}?`,
    `How have ${companyName}'s gross margin and free cash flow moved over the last 3 years?`,
    `Does the latest data support or contradict our desk notes on ${ticker}?`,
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="mx-auto mt-8 max-w-xl text-sm">
            <p className="mb-3 text-neutral-600 dark:text-neutral-400">
              Ask about {companyName} ({ticker}). Answers start from your desk&apos;s memory.
            </p>
            <ul className="space-y-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => ask(s)}
                    className="w-full rounded-md border border-neutral-200 px-3 py-2 text-left hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((m, idx) => {
          const finished = !(busy && idx === messages.length - 1);
          const text = m.parts
            .filter((p): p is Extract<typeof p, { type: 'text' }> => p.type === 'text')
            .map((p) => p.text)
            .join('\n\n')
            .trim();
          return (
            <div key={m.id} className="mb-4">
              <div className="mb-1 text-xs font-semibold text-neutral-500">{m.role === 'user' ? 'You' : 'cBrain'}</div>
              {m.parts.map((part, i) => {
                if (part.type === 'text') {
                  return m.role === 'user' ? (
                    <p key={i} className="whitespace-pre-wrap text-sm">
                      {part.text}
                    </p>
                  ) : (
                    <Markdown key={i} text={part.text} />
                  );
                }
                if (part.type === RECALL_PART) {
                  const p = part as { state: string; output?: unknown };
                  const result =
                    p.state === 'output-available' ? (p.output as RecallResult) : p.state === 'output-error' ? OFFLINE : undefined;
                  return <MemoryCard key={i} result={result} />;
                }
                if (part.type === 'dynamic-tool') {
                  return <ToolChip key={i} name={part.toolName} input={part.input} state={part.state} />;
                }
                if (part.type.startsWith('tool-')) {
                  const p = part as { state: string; input?: unknown };
                  return <ToolChip key={i} name={part.type.slice(5)} input={p.input} state={p.state} />;
                }
                return null; // step-start, reasoning, sources: not shown
              })}
              {m.role === 'assistant' && finished && onFlag && text && (
                <div className="mt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onFlag(text)}
                    className="rounded border border-neutral-300 px-2 py-0.5 text-xs hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                  >
                    Flag
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {status === 'submitted' && <p className="text-xs text-neutral-500">Thinking…</p>}
        {error && (
          <div role="alert" className="my-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
            {chatErrorMessage(error)}
            {(error as { statusCode?: number }).statusCode === 401 && (
              <a href="/login" className="ml-2 underline">
                Sign in
              </a>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex gap-2 border-t border-neutral-200 p-3 dark:border-neutral-800"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={MAX_INPUT}
          disabled={full}
          placeholder={full ? 'This chat is full. Start a new chat.' : `Ask about ${ticker}…`}
          aria-label={`Ask about ${ticker}`}
          className="flex-1 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950"
        />
        {busy ? (
          <button type="button" onClick={() => void stop()} className="rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700">
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim() || full}
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}
