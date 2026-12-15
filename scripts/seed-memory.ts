// npm run seed:memory [-- --force]
// Loads data/notes/<firmSlug>/*.md into that firm's dataset and data/financials/*.md into the
// public dataset. Writes one flags row per note. Skips files whose path and sha256 are in seed_log.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  findLoginUser, getAnalystById, getDb, getFlag, getSeedLog, insertFlag, listFirms, putSeedLog,
} from '../src/lib/db';
import { datasetFor, memory, nodeSetTags, type ScriptDataset } from '../src/lib/harness/memory';
import { ASPECTS, STANCES, type Aspect, type Stance } from '../src/lib/harness/types';
import { normalizeTicker } from '../src/lib/tickers';

const DATA = path.join(process.cwd(), 'data');
const HEADER_RE = /^(\w+):\s*(.+)$/;

type Note = {
  firmId: number; userId: number; recordId: string; ticker: string; companyName: string;
  aspect: Aspect; stance: Stance; date: string; body: string;
};
type Job = { rel: string; text: string; target: ScriptDataset; nodeSet: string[]; note?: Note };

function parseRecordFile(rel: string, text: string) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('cbrain_record:'));
  const sep = lines.indexOf('---', start);
  if (start < 0 || sep < 0) throw new Error(`${rel}: needs a cbrain_record header block ending in ---`);
  const headers: Record<string, string> = {};
  for (const l of lines.slice(start, sep)) {
    const m = HEADER_RE.exec(l.trim());
    if (m) headers[m[1]] = m[2].trim();
  }
  return { headers, body: lines.slice(sep + 1).join('\n').trim() };
}

const mdFiles = (dir: string) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => path.join(dir, f)) : [];

// Check every file before the first remember, so a bad header costs no Cognee time.
function planJobs(): Job[] {
  const db = getDb();
  const firms = new Set(listFirms(db).map((f) => f.slug));
  const jobs: Job[] = [];

  const notesDir = path.join(DATA, 'notes');
  const firmDirs = existsSync(notesDir) ? readdirSync(notesDir).sort() : [];
  for (const firmSlug of firmDirs) {
    if (!firms.has(firmSlug)) throw new Error(`data/notes/${firmSlug}: no such firm (run npm run seed:db)`);
    const target = { firmSlug };
    for (const file of mdFiles(path.join(notesDir, firmSlug))) {
      const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
      const text = readFileSync(file, 'utf8');
      const { headers: h, body } = parseRecordFile(rel, text);
      const ticker = normalizeTicker(h.ticker ?? '');
      if (h.cbrain_record !== 'note') throw new Error(`${rel}: cbrain_record must be note`);
      if (!h.record_id || !ticker || !h.analyst || !h.date) throw new Error(`${rel}: needs record_id, ticker, analyst, date`);
      if (!(ASPECTS as readonly string[]).includes(h.aspect)) throw new Error(`${rel}: unknown aspect`);
      if (!(STANCES as readonly string[]).includes(h.stance)) throw new Error(`${rel}: unknown stance`);
      const login = findLoginUser(db, firmSlug, h.analyst);
      const analyst = login && getAnalystById(db, login.id);
      if (!analyst) throw new Error(`${rel}: analyst ${h.analyst} is not a ${firmSlug} user`);
      if (analyst.firm.dataset !== datasetFor(target)) throw new Error(`${rel}: firm dataset in SQLite does not match`);
      jobs.push({
        rel, text, target,
        nodeSet: nodeSetTags({ firmSlug, username: analyst.username, ticker, aspect: h.aspect, stance: h.stance, kind: 'note' }),
        note: {
          firmId: analyst.firm.id, userId: analyst.id, recordId: h.record_id, ticker,
          companyName: h.company ?? ticker, aspect: h.aspect as Aspect, stance: h.stance as Stance,
          date: h.date, body,
        },
      });
    }
  }

  for (const file of mdFiles(path.join(DATA, 'financials'))) {
    const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
    const text = readFileSync(file, 'utf8');
    const { headers: h } = parseRecordFile(rel, text);
    const ticker = normalizeTicker(h.ticker ?? '');
    if (h.cbrain_record !== 'financial_snapshot' || !ticker) throw new Error(`${rel}: needs cbrain_record financial_snapshot and a ticker`);
    jobs.push({ rel, text, target: 'public_financials', nodeSet: [`ticker:${ticker}`, 'kind:financial_snapshot'] });
  }
  return jobs;
}

async function main() {
  const force = process.argv.includes('--force');
  const db = getDb();
  const jobs = planJobs();
  let stored = 0;
  for (const job of jobs) {
    const dataset = datasetFor(job.target);
    const sha256 = createHash('sha256').update(job.text).digest('hex');
    const logged = getSeedLog(db, job.rel);
    if (!force && logged?.sha256 === sha256) {
      console.log(`${job.rel} → ${dataset} skipped`);
      continue;
    }
    const t0 = Date.now();
    const out = await memory.rememberText(job.target, job.text, job.nodeSet);
    // Cognee can report a failed ingestion as plain text (seen in the smoke test).
    if (/error|failed/i.test(out)) throw new Error(`${job.rel}: remember reported: ${out.slice(0, 200)}`);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);

    const n = job.note;
    if (n && !getFlag(db, n.firmId, n.recordId)) {
      insertFlag(db, {
        id: n.recordId, firmId: n.firmId, userId: n.userId, ticker: n.ticker, companyName: n.companyName,
        aspect: n.aspect, stance: n.stance, excerpt: n.body, dataset, kind: 'note', status: 'stored',
        createdAt: n.date,
      });
    }
    putSeedLog(db, { path: job.rel, dataset, sha256, storedAt: new Date().toISOString() });
    console.log(`${job.rel} → ${dataset} stored (${secs}s)`);
    stored++;
  }
  console.log(`done: ${stored} stored, ${jobs.length - stored} skipped`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error('seed:memory failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
