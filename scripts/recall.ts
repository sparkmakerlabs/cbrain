// npm run recall -- --firm <slug> "<question>"
// Prints the sanitized RecallResult (what the model and the UI get) for the firm's first analyst.
import { findAnalyst, getDb } from '../src/lib/db';
import { memory } from '../src/lib/harness/memory';

console.info = (...a: unknown[]) => console.error(...a); // logs on stderr; stdout is only the JSON

const USAGE = 'Usage: npm run recall -- --firm <slug> "<question>"';

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const i = args.indexOf('--firm');
  const firmSlug = i >= 0 ? args[i + 1] : undefined;
  const question = args.filter((_, j) => j !== i && j !== i + 1).join(' ').trim();
  if (!firmSlug || !/^[a-z0-9_]+$/.test(firmSlug) || question.length < 3 || question.length > 500) {
    console.error(USAGE);
    return 2;
  }
  const analyst = findAnalyst(getDb(), firmSlug);
  if (!analyst) {
    console.error(`No analyst found for firm "${firmSlug}". Run npm run seed:db first.`);
    return 2;
  }
  const result = await memory.recallFirmMemory(analyst, question); // no ticker: no ticker filter
  console.log(JSON.stringify(result, null, 2));
  return result.state === 'offline' ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error('recall failed:', err instanceof Error ? err.message.slice(0, 200) : String(err));
    process.exit(1);
  },
);
