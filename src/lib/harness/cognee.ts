import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { env } from '@/lib/env';

// The only module that talks to the Cognee MCP server. memory.ts builds the arguments
// (and is the only place that sets dataset names); this file just moves them.

export type McpToolClient = {
  callTool(
    p: { name: string; arguments: Record<string, unknown> },
    schema?: unknown,
    opts?: { timeout?: number },
  ): Promise<{ content: unknown; isError?: boolean }>;
  close?(): Promise<void>;
};

export type CallCognee = (name: string, args: Record<string, unknown>, timeoutMs: number) => Promise<string>;

export class CogneeToolError extends Error {
  readonly tool: string;
  readonly detail: string;
  constructor(tool: string, detail: string) {
    super(`cognee ${tool}: ${detail}`);
    this.name = 'CogneeToolError';
    this.tool = tool;
    this.detail = detail;
  }
}

type Holder<C> = { conn?: Promise<C> };

// Forget a broken connection so the next call reconnects (NFR-12). Only clear it if no
// other call has already replaced it, and close the old one quietly.
function drop<C extends McpToolClient>(holder: Holder<C>, used: Promise<C>) {
  if (holder.conn === used) holder.conn = undefined;
  used.then((c) => c.close?.()).catch(() => {});
}

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .filter((c): c is { type: 'text'; text?: string } => !!c && typeof c === 'object' && c.type === 'text')
    .map((c) => c.text ?? '')
    .join('\n');
}

// Dataset label for the log line. Cognee names it dataset_name (remember, improve) or datasets (recall).
function datasetLabel(args: Record<string, unknown>): string {
  const d = args.dataset_name ?? args.dataset ?? args.datasets;
  return typeof d === 'string' && d ? d : '-';
}

export function createCogneeCaller<C extends McpToolClient>(
  connect: () => Promise<C>,
  holder: Holder<C> = {},
): CallCognee {
  return async (name, args, timeoutMs) => {
    const started = Date.now();
    // Only recall is retried. Retrying remember or improve could store a record twice.
    const maxAttempts = name === 'recall' ? 2 : 1;
    try {
      for (let attempt = 1; ; attempt++) {
        const conn = (holder.conn ??= connect());
        try {
          const client = await conn;
          const res = await client.callTool({ name, arguments: args }, undefined, { timeout: timeoutMs });
          const text = textOf(res.content);
          if (res.isError) throw new CogneeToolError(name, text);
          return text;
        } catch (err) {
          if (err instanceof CogneeToolError) throw err; // tool errors are answers, not outages
          drop(holder, conn);
          if (attempt >= maxAttempts) throw err;
        }
      }
    } finally {
      // Never log data, query or keys: name, dataset and time only (AT-3 reads this line).
      console.info('[cognee]', name, datasetLabel(args), `${Date.now() - started}ms`);
    }
  };
}

type ToolInfo = { name: string; inputSchema: unknown };
type DefaultClient = McpToolClient & {
  listTools(cursor?: string): Promise<{ tools: ToolInfo[]; nextCursor?: string }>;
};

async function connectDefault(): Promise<DefaultClient> {
  const client = new Client({ name: 'cbrain-harness', version: '0.1.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(env().COGNEE_MCP_URL)));
  return {
    callTool: (p, _schema, opts) =>
      client.callTool(p, undefined, opts) as Promise<{ content: unknown; isError?: boolean }>,
    listTools: (cursor) => client.listTools(cursor ? { cursor } : undefined),
    close: () => client.close(),
  };
}

// On globalThis so Next.js hot reload reuses one connection instead of opening many.
const g = globalThis as unknown as { __cognee?: Holder<DefaultClient> };
const holder: Holder<DefaultClient> = (g.__cognee ??= {});

export const callCognee: CallCognee = createCogneeCaller(connectDefault, holder);

// Read-only, so one retry on a fresh connection is safe.
export async function listCogneeTools(): Promise<ToolInfo[]> {
  for (let attempt = 1; ; attempt++) {
    const conn = (holder.conn ??= connectDefault());
    try {
      const client = await conn;
      const out: ToolInfo[] = [];
      let cursor: string | undefined;
      do {
        const page = await client.listTools(cursor);
        out.push(...page.tools.map((t) => ({ name: t.name, inputSchema: t.inputSchema })));
        cursor = page.nextCursor;
      } while (cursor);
      return out;
    } catch (err) {
      drop(holder, conn);
      if (attempt >= 2) throw err;
    }
  }
}
