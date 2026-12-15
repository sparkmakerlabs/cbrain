import { z } from 'zod';

// 'true' | 'false' only; a missing or empty value gives the default.
const flag = (def: boolean) =>
  z
    .enum(['true', 'false'])
    .default(def ? 'true' : 'false')
    .transform((v) => v === 'true');

const EnvSchema = z.object({
  SESSION_SECRET: z.string().min(32, 'must be 32 characters or more'),
  DATABASE_PATH: z.string().default('./db/cbrain.sqlite'),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  COGNEE_MCP_URL: z.url().default('http://localhost:8000/mcp'),
  FMP_MCP_URL: z.url().default('https://financialmodelingprep.com/mcp'),
  FMP_API_KEY: z.string().optional(),
  MARKET_DATA: z.enum(['fmp', 'edgar']).default('fmp'),
  EDGAR_MCP_URL: z.url().default('http://localhost:8100/mcp'),
  COGNEE_USE_NODE_SET: flag(true),
  COGNEE_RECALL_ONLY_CONTEXT: flag(true),
  COGNEE_RECALL_SEARCH_TYPE: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  // An empty value counts as unset, so it falls back to the default.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ''),
  );
  const result = EnvSchema.safeParse(cleaned);
  if (!result.success) {
    // Names and rules only. Never put a value in the message: some are secrets.
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
