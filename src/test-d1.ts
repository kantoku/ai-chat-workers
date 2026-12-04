// テスト用。Node 24 の SQLite（node:sqlite）を D1 と同じ呼び方で使う。
// ⚠️ 本番のコードから import しない（Workers に node:sqlite は無い）
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

type Val = string | number | null;

export function createTestD1(): D1Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations', '0001_init.sql'), 'utf8'));
  const stmt = (sql: string, args: readonly Val[] = []) => ({
    bind: (...a: Val[]) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    run: async () => { raw.prepare(sql).run(...args); return { success: true }; },
  });
  const db = {
    raw,
    prepare: (sql: string) => stmt(sql),
    batch: async (list: readonly { run: () => Promise<unknown> }[]) => {
      for (const s of list) await s.run();
      return [];
    },
  };
  return db as unknown as D1Database & { raw: DatabaseSync };
}
