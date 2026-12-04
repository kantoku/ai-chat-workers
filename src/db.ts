// D1 の読み書き（答えられなかった質問・よくある質問・1日の利用量）

export interface FaqRow { readonly id: number; readonly question: string; readonly answer: string }
export interface QuestionRow { readonly id: number; readonly text: string; readonly count: number; readonly last_at: string }
export interface UsageTotal { readonly requests: number; readonly in_tokens: number; readonly out_tokens: number }

const MAX_FAQ = 100;

/** 日本時間の日付（YYYY-MM-DD）。⚠️ toISOString() は UTC なので使わない */
export function jstDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(now);
}

export async function listFaq(db: D1Database): Promise<FaqRow[]> {
  const { results } = await db.prepare('SELECT id, question, answer FROM faq ORDER BY id LIMIT ?').bind(MAX_FAQ).all<FaqRow>();
  return results;
}

/** 答えられなかった質問を残す。同じ質問なら回数を足す（行は増やさない） */
export async function logQuestion(db: D1Database, norm: string, text: string, now: Date = new Date()): Promise<void> {
  const at = now.toISOString();
  await db.prepare(
    `INSERT INTO questions (norm, text, first_at, last_at) VALUES (?1, ?2, ?3, ?3)
     ON CONFLICT(norm) DO UPDATE SET count = count + 1, last_at = excluded.last_at`,
  ).bind(norm, text.slice(0, 300), at).run();
}

export async function openQuestions(db: D1Database): Promise<QuestionRow[]> {
  const { results } = await db.prepare(
    "SELECT id, text, count, last_at FROM questions WHERE status = 'open' ORDER BY count DESC, last_at DESC LIMIT 50",
  ).all<QuestionRow>();
  return results;
}

/** 質問に答える: よくある質問に足して、元の質問を「答えた」にする（1回でまとめて書く） */
export async function answerQuestion(db: D1Database, id: number, question: string, answer: string, now: Date = new Date()): Promise<void> {
  await db.batch([
    db.prepare('INSERT INTO faq (question, answer, created_at) VALUES (?, ?, ?)').bind(question, answer, now.toISOString()),
    db.prepare("UPDATE questions SET status = 'answered' WHERE id = ?").bind(id),
  ]);
}

export async function dismissQuestion(db: D1Database, id: number): Promise<void> {
  await db.prepare("UPDATE questions SET status = 'dismissed' WHERE id = ?").bind(id).run();
}

export async function deleteFaq(db: D1Database, id: number): Promise<void> {
  await db.prepare('DELETE FROM faq WHERE id = ?').bind(id).run();
}

/** 今日の回数を1つ足して、足したあとの回数を返す（1日の上限に使う） */
export async function bumpToday(db: D1Database, day: string): Promise<number> {
  const row = await db.prepare(
    `INSERT INTO usage (day, requests) VALUES (?, 1)
     ON CONFLICT(day) DO UPDATE SET requests = requests + 1 RETURNING requests`,
  ).bind(day).first<{ requests: number }>();
  return row?.requests ?? 0;
}

export async function addTokens(db: D1Database, day: string, inTokens: number, outTokens: number): Promise<void> {
  await db.prepare('UPDATE usage SET in_tokens = in_tokens + ?, out_tokens = out_tokens + ? WHERE day = ?')
    .bind(inTokens, outTokens, day).run();
}

/** 月の合計（month は YYYY-MM） */
export async function monthUsage(db: D1Database, month: string): Promise<UsageTotal> {
  const row = await db.prepare(
    `SELECT COALESCE(SUM(requests), 0) AS requests, COALESCE(SUM(in_tokens), 0) AS in_tokens,
            COALESCE(SUM(out_tokens), 0) AS out_tokens FROM usage WHERE day LIKE ?`,
  ).bind(`${month}-%`).first<UsageTotal>();
  return row ?? { requests: 0, in_tokens: 0, out_tokens: 0 };
}

/** 30日より古い質問の記録を消す（毎日の Cron から）。病院の問い合わせなので長く持たない */
export const KEEP_DAYS = 30;
export async function purgeOld(db: D1Database, now: Date = new Date()): Promise<void> {
  const cut = new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.prepare('DELETE FROM questions WHERE last_at < ?').bind(cut).run();
}
