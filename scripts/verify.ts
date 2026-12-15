// npm run verify — PRD acceptance checks AT-2, AT-4 and AT-6 against live Cognee memory.
// Prints one PASS or FAIL line per check and exits 1 on any failure.
import { ACCEPTANCE, judge } from '../src/lib/acceptance';
import { findAnalyst, getDb } from '../src/lib/db';
import { memory } from '../src/lib/harness/memory';

console.info = (...a: unknown[]) => console.error(...a); // keep stdout to the result lines

async function main(): Promise<number> {
  const db = getDb();
  let failed = 0;
  for (const check of ACCEPTANCE) {
    const analyst = findAnalyst(db, check.firmSlug, check.username);
    if (!analyst) {
      console.log(`${check.id} FAIL  (no analyst ${check.username} in ${check.firmSlug}; run npm run seed:db)`);
      failed++;
      continue;
    }
    const started = Date.now();
    const result = await memory.recallFirmMemory(analyst, check.question);
    const ok = judge(check, JSON.stringify(result));
    if (!ok) failed++;
    console.log(
      `${check.id} ${ok ? 'PASS' : 'FAIL'}  (${analyst.username} @ ${analyst.firm.name}: "${check.question}" → ${result.state}, ${result.items.length} items, ${Date.now() - started}ms)`,
    );
  }
  console.log(failed === 0 ? 'verify: all checks passed' : `verify: ${failed} check(s) failed`);
  return failed === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error('verify failed:', err instanceof Error ? err.message.slice(0, 200) : String(err));
    process.exit(1);
  },
);
