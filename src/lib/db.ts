import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { env } from '@/lib/env';
import type { Analyst, Aspect, Stance } from '@/lib/harness/types';

export type DB = import('better-sqlite3').Database;

export type FlagKind = 'note' | 'flag' | 'correction';
export type FlagStatus = 'indexing' | 'stored' | 'failed';

export type NewFlag = {
  firmId: number; userId: number; ticker: string; companyName?: string;
  aspect: Aspect; stance: Stance; comment?: string; excerpt: string; dataset: string;
  kind?: FlagKind; status: 'indexing' | 'stored'; id?: string; createdAt?: string; correctsRecordId?: string;
};

export type FlagRow = {
  id: string; firmId: number; userId: number; ticker: string; companyName: string | null;
  aspect: Aspect; stance: Stance; comment: string | null; excerpt: string; dataset: string;
  kind: FlagKind; status: FlagStatus; error: string | null; createdAt: string; correctsRecordId: string | null;
};

export type FlagView = FlagRow & { username: string; displayName: string };

const SCHEMA_PATH = path.join(process.cwd(), 'db', 'schema.sql');

export function openDb(file: string): DB {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  if (file !== ':memory:') db.pragma('journal_mode = WAL');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  return db;
}

const store = globalThis as unknown as { __cbrainDb?: DB };

export function getDb(): DB {
  store.__cbrainDb ??= openDb(env().DATABASE_PATH);
  return store.__cbrainDb;
}

export function listFirms(db: DB): { slug: string; name: string }[] {
  return db.prepare('SELECT slug, name FROM firms ORDER BY id').all() as { slug: string; name: string }[];
}

export function findLoginUser(db: DB, firmSlug: string, username: string): { id: number; passwordHash: string } | null {
  const row = db
    .prepare(
      `SELECT u.id AS id, u.password_hash AS passwordHash
         FROM users u JOIN firms f ON f.id = u.firm_id
        WHERE f.slug = ? AND u.username = ?`,
    )
    .get(firmSlug, username) as { id: number; passwordHash: string } | undefined;
  return row ?? null;
}

export function getAnalystById(db: DB, id: number): Analyst | null {
  const row = db
    .prepare(
      `SELECT u.id AS id, u.username AS username, u.display_name AS displayName,
              f.id AS firmId, f.slug AS slug, f.name AS name, f.cognee_dataset AS dataset
         FROM users u JOIN firms f ON f.id = u.firm_id
        WHERE u.id = ?`,
    )
    .get(id) as
    | { id: number; username: string; displayName: string; firmId: number; slug: string; name: string; dataset: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    firm: { id: row.firmId, slug: row.slug, name: row.name, dataset: row.dataset },
  };
}

// For scripts (recall CLI, verify): the named analyst of a firm, or its first analyst.
export function findAnalyst(db: DB, firmSlug: string, username?: string): Analyst | null {
  const row = (
    username
      ? db.prepare('SELECT u.id AS id FROM users u JOIN firms f ON f.id = u.firm_id WHERE f.slug = ? AND u.username = ?').get(firmSlug, username)
      : db.prepare('SELECT u.id AS id FROM users u JOIN firms f ON f.id = u.firm_id WHERE f.slug = ? ORDER BY u.id LIMIT 1').get(firmSlug)
  ) as { id: number } | undefined;
  return row ? getAnalystById(db, row.id) : null;
}

const FLAG_COLUMNS = `f.id AS id, f.firm_id AS firmId, f.user_id AS userId, f.ticker AS ticker,
  f.company_name AS companyName, f.aspect AS aspect, f.stance AS stance, f.comment AS comment,
  f.excerpt AS excerpt, f.cognee_dataset AS dataset, f.kind AS kind, f.status AS status,
  f.error AS error, f.created_at AS createdAt, f.corrects_record_id AS correctsRecordId`;

const VIEW_COLUMNS = `${FLAG_COLUMNS}, u.username AS username, u.display_name AS displayName`;

export function insertFlag(db: DB, input: NewFlag): FlagRow {
  const id = input.id ?? randomUUID();
  db.prepare(
    `INSERT INTO flags (id, firm_id, user_id, ticker, company_name, aspect, stance, comment, excerpt,
                        cognee_dataset, kind, status, created_at, corrects_record_id)
     VALUES (@id, @firmId, @userId, @ticker, @companyName, @aspect, @stance, @comment, @excerpt,
             @dataset, @kind, @status, COALESCE(@createdAt, strftime('%Y-%m-%dT%H:%M:%SZ','now')), @correctsRecordId)`,
  ).run({
    id,
    firmId: input.firmId,
    userId: input.userId,
    ticker: input.ticker,
    companyName: input.companyName ?? null,
    aspect: input.aspect,
    stance: input.stance,
    comment: input.comment ?? null,
    excerpt: input.excerpt,
    dataset: input.dataset,
    kind: input.kind ?? 'flag',
    status: input.status,
    createdAt: input.createdAt ?? null,
    correctsRecordId: input.correctsRecordId ?? null,
  });
  return getFlag(db, input.firmId, id)!;
}

export function setFlagStatus(db: DB, id: string, status: 'stored' | 'failed', error?: string): void {
  db.prepare('UPDATE flags SET status = ?, error = ? WHERE id = ?').run(status, error ?? null, id);
}

export function listFlags(db: DB, firmId: number, ticker: string, limit = 50): FlagView[] {
  return db
    .prepare(
      `SELECT ${VIEW_COLUMNS}
         FROM flags f JOIN users u ON u.id = f.user_id
        WHERE f.firm_id = ? AND f.ticker = ?
        ORDER BY f.created_at DESC, f.rowid DESC
        LIMIT ?`,
    )
    .all(firmId, ticker, limit) as FlagView[];
}

export function recentFlags(db: DB, firmId: number, limit = 10): FlagView[] {
  return db
    .prepare(
      `SELECT ${VIEW_COLUMNS}
         FROM flags f JOIN users u ON u.id = f.user_id
        WHERE f.firm_id = ?
        ORDER BY f.created_at DESC, f.rowid DESC
        LIMIT ?`,
    )
    .all(firmId, limit) as FlagView[];
}

export function getFlag(db: DB, firmId: number, id: string): FlagRow | null {
  const row = db.prepare(`SELECT ${FLAG_COLUMNS} FROM flags f WHERE f.firm_id = ? AND f.id = ?`).get(firmId, id) as
    | FlagRow
    | undefined;
  return row ?? null;
}

// seed:memory bookkeeping: one row per seeded file, so a rerun skips files with the same hash.
export type SeedLogRow = { path: string; dataset: string; sha256: string; storedAt: string };

export function getSeedLog(db: DB, filePath: string): SeedLogRow | null {
  const row = db
    .prepare('SELECT path, dataset, sha256, stored_at AS storedAt FROM seed_log WHERE path = ?')
    .get(filePath) as SeedLogRow | undefined;
  return row ?? null;
}

export function putSeedLog(db: DB, row: SeedLogRow): void {
  db.prepare(
    `INSERT INTO seed_log (path, dataset, sha256, stored_at) VALUES (@path, @dataset, @sha256, @storedAt)
     ON CONFLICT(path) DO UPDATE SET dataset = excluded.dataset, sha256 = excluded.sha256, stored_at = excluded.stored_at`,
  ).run(row);
}
