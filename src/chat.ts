// POST /api/chat … お客さんの質問に答える
//
// 流れ: よそのサイトを断る → 回数の上限 → 電話番号などを伏せる → 症状・お薬の質問は決まった返事
//      → 1日の上限 → 案内とよくある質問を付けて Gemini に聞く → 答えられなかったら記録に残す
import { addTokens, bumpToday, jstDay, listFaq, logQuestion } from './db.ts';
import { askGemini } from './gemini.ts';
import { foreignContacts, maskPersonal } from './pii.ts';
import { UNKNOWN_REPLY, buildSystemPrompt, classifyQuestion, emergencyReply, fixedReply, isUnknownAnswer, normalizeQuestion } from './rules.ts';

export interface ChatEnv {
  readonly DB: D1Database;
  readonly CHAT_LIMIT: RateLimit;
  readonly GEMINI_API_KEY: string;
  readonly GEMINI_MODEL: string;
  readonly GEMINI_BASE_URL: string;
  readonly CLINIC_NAME: string;
  readonly CLINIC_PHONE: string;
  readonly ALLOWED_ORIGINS: string;
  readonly DAILY_LIMIT: string;
}

/** 返事の種類。answer=AI の答え／unknown=案内に無い／fixed=決まった返事／busy=上限 */
export type ReplyKind = 'answer' | 'unknown' | 'fixed' | 'busy' | 'error';

const MAX_LEN = 300;

/** チャットを呼んでよいサイトか（ALLOWED_ORIGINS にあるものだけ） */
export function allowedOrigin(request: Request, env: Pick<ChatEnv, 'ALLOWED_ORIGINS'>): string | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const list = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

function reply(origin: string, kind: ReplyKind, text: string, status = 200): Response {
  return Response.json({ kind, reply: text }, { status, headers: { ...corsHeaders(origin), 'cache-control': 'no-store' } });
}

export async function handleChat(
  request: Request,
  env: ChatEnv,
  material: string,
  fetcher: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<Response> {
  // 1. よそのサイトからは断る（よそに勝手に付けられて、こちらの料金で使われないように）
  const origin = allowedOrigin(request, env);
  if (!origin) return new Response('forbidden', { status: 403 });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

  // 2. 1人あたりの回数の上限（IP は数えるだけで、どこにも残さない）
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await env.CHAT_LIMIT.limit({ key: ip })).success) {
    return reply(origin, 'busy', '続けて送られたため、少し時間をおいてからお試しください。', 429);
  }

  // 3. 質問を受け取る
  const body = (await request.json().catch(() => null)) as { message?: unknown } | null;
  const raw = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!raw || raw.length > MAX_LEN) return reply(origin, 'error', `質問は${MAX_LEN}字までで入れてください。`, 400);

  // 4. 電話番号・メールを伏せる（Gemini にも記録にも、伏せたものしか渡さない）。
  //    囲みのタグを閉じられないよう、< > も全角にする
  const question = maskPersonal(raw).replace(/</g, '＜').replace(/>/g, '＞');

  // 5. 一刻を争う訴えは119番、症状・お薬・診断の相談は決まった返事。どちらも AI に回さず、記録にも残さない
  const sort = classifyQuestion(question);
  if (sort === 'emergency') return reply(origin, 'fixed', emergencyReply(question));
  if (sort === 'medical') return reply(origin, 'fixed', fixedReply(env.CLINIC_PHONE));

  // 6. 1日の上限（いたずらで料金が膨らまないように）
  // ⚠️ 上限が読めない（書き忘れ・数字でない）ときは、呼ばない側に倒す（NaN だと上限が効かなくなる）
  const limit = Number.parseInt(env.DAILY_LIMIT, 10);
  const day = jstDay(now);
  if (!Number.isFinite(limit) || limit <= 0 || (await bumpToday(env.DB, day)) > limit) {
    return reply(origin, 'busy', `ただいま混み合っています。お手数ですが、お電話（${env.CLINIC_PHONE}）でおたずねください。`, 503);
  }

  // 7. 案内とよくある質問を付けて、Gemini に聞く
  const faq = await listFaq(env.DB);
  let answer: string;
  try {
    const r = await askGemini({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      baseUrl: env.GEMINI_BASE_URL,
      system: buildSystemPrompt(env.CLINIC_NAME, material, faq),
      question,
    }, fetcher);
    await addTokens(env.DB, day, r.inTokens, r.outTokens);
    answer = r.text;
  } catch (err) {
    console.error('[chat] Gemini に聞けませんでした:', err instanceof Error ? err.message : String(err));
    return reply(origin, 'error', `ただいまお答えできません。お手数ですが、お電話（${env.CLINIC_PHONE}）でおたずねください。`, 503);
  }

  // 8. 答えられなかった・案内に無い電話番号や URL を言った → 決まった返事にして、記録に残す
  const allowed = material + faq.map((f) => f.answer).join('\n') + env.CLINIC_PHONE;
  if (!answer || isUnknownAnswer(answer) || foreignContacts(answer, allowed).length > 0) {
    await logQuestion(env.DB, normalizeQuestion(question), question, now);
    return reply(origin, 'unknown', UNKNOWN_REPLY);
  }
  return reply(origin, 'answer', answer);
}
