// /admin … クリニックの人が、答えられなかった質問に答える画面（JS を使わない、フォームだけの画面）
//
// ⚠️ 守り: パスワード（Basic 認証）＋ POST はこのサイトから来たものだけ（よそのページから押させない）。
//    本番では Cloudflare Access も前に置く（メールの確認コードでしか開けないようにする）
import { answerQuestion, deleteFaq, dismissQuestion, jstDay, listFaq, monthUsage, openQuestions } from './db.ts';
import { estimateYen } from './price.ts';

export interface AdminEnv {
  readonly DB: D1Database;
  /** パスワードを何度も試させない（IP ごと） */
  readonly ADMIN_LIMIT: RateLimit;
  readonly ADMIN_PASSWORD: string;
  readonly CLINIC_NAME: string;
}

const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
};

/** 同じ長さの時間で比べる（パスワードを1字ずつ当てられないように） */
async function sameText(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  // どちらも32バイトなので、全部のバイトを最後まで比べる（途中で抜けない）
  const a8 = new Uint8Array(x);
  const b8 = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < a8.length; i += 1) diff |= (a8[i] ?? 0) ^ (b8[i] ?? 0);
  return diff === 0;
}

async function authorized(request: Request, password: string): Promise<boolean> {
  // ⚠️ パスワードが短い・入っていないときは、誰も入れない（開けっぱなしにしない）
  if (!password || password.length < 12) return false;
  const h = request.headers.get('authorization') ?? '';
  if (!h.startsWith('Basic ')) return false;
  try {
    // UTF-8 として読む（atob だけだと日本語のパスワードが一致しない）。壊れた値は「入れない」にする
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(h.slice(6)), (c) => c.charCodeAt(0)));
    const given = decoded.slice(decoded.indexOf(':') + 1);
    return await sameText(given, password);
  } catch {
    return false;
  }
}

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export async function handleAdmin(request: Request, env: AdminEnv, now: Date = new Date()): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await env.ADMIN_LIMIT.limit({ key: ip })).success) return new Response('少し時間をおいてください', { status: 429 });
  if (!(await authorized(request, env.ADMIN_PASSWORD))) {
    return new Response('パスワードが必要です', { status: 401, headers: { 'www-authenticate': 'Basic realm="admin", charset="UTF-8"' } });
  }
  const url = new URL(request.url);

  if (request.method === 'POST') {
    // よそのページのフォームから押させない
    if (request.headers.get('origin') !== url.origin) return new Response('forbidden', { status: 403 });
    const form = await request.formData();
    const id = Number(form.get('id'));
    if (!Number.isInteger(id) || id <= 0) return new Response('bad request', { status: 400 });
    if (url.pathname === '/admin/answer') {
      const q = String(form.get('question') ?? '').trim().slice(0, 200);
      const a = String(form.get('answer') ?? '').trim().slice(0, 500);
      if (!q || !a) return new Response('質問と答えの両方を入れてください', { status: 400 });
      await answerQuestion(env.DB, id, q, a, now);
    } else if (url.pathname === '/admin/dismiss') {
      await dismissQuestion(env.DB, id);
    } else if (url.pathname === '/admin/faq/delete') {
      await deleteFaq(env.DB, id);
    } else {
      return new Response('not found', { status: 404 });
    }
    return new Response(null, { status: 303, headers: { location: '/admin' } });
  }

  const [questions, faq, usage] = await Promise.all([openQuestions(env.DB), listFaq(env.DB), monthUsage(env.DB, jstDay(now).slice(0, 7))]);
  const yen = estimateYen(usage.in_tokens, usage.out_tokens);
  return new Response(page(env.CLINIC_NAME, questions, faq, usage, yen), { headers: HEADERS });
}

function page(
  name: string,
  questions: Awaited<ReturnType<typeof openQuestions>>,
  faq: Awaited<ReturnType<typeof listFaq>>,
  usage: Awaited<ReturnType<typeof monthUsage>>,
  yen: number,
): string {
  // ⚠️ 「質問」の欄は空で始める。お客さんの文をそのまま入れると、中に AI への指示を書かれたときに通ってしまう
  const qs = questions.map((q) => `
    <li class="q">
      <p class="ask">「${esc(q.text)}」<span class="n">${q.count}回</span></p>
      <form method="post" action="/admin/answer">
        <input type="hidden" name="id" value="${q.id}">
        <label>よくある質問として載せる質問<input name="question" maxlength="200" required placeholder="例: 診察券を忘れたら？"></label>
        <label>答え<textarea name="answer" maxlength="500" required rows="2"></textarea></label>
        <button>答えを載せる</button>
      </form>
      <form method="post" action="/admin/dismiss"><input type="hidden" name="id" value="${q.id}"><button class="sub">答えない</button></form>
    </li>`).join('') || '<li class="none">いまは答えられなかった質問はありません</li>';
  const fs = faq.map((f) => `
    <li><b>Q. ${esc(f.question)}</b><br>A. ${esc(f.answer)}
      <form method="post" action="/admin/faq/delete"><input type="hidden" name="id" value="${f.id}"><button class="sub">消す</button></form></li>`).join('');
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>チャットの管理｜${esc(name)}</title>
<style>
body{font-family:'BIZ UDPGothic','Hiragino Sans','Noto Sans JP',sans-serif;background:#f4f6f8;color:#1f2a37;margin:0;padding:24px;line-height:1.7}
main{max-width:860px;margin:0 auto}h1{font-size:22px;margin:0 0 16px}h2{font-size:17px;margin:28px 0 10px}
.card{background:#fff;border-radius:12px;padding:16px 20px;box-shadow:0 2px 4px rgba(0,0,0,.06)}
.use{display:flex;gap:32px;flex-wrap:wrap}.use b{display:block;font-size:24px}.use small{color:#5b6775}
ul{list-style:none;padding:0;margin:0}li{background:#fff;border-radius:12px;padding:14px 18px;margin:0 0 10px;box-shadow:0 2px 4px rgba(0,0,0,.06)}
.ask{margin:0 0 8px;font-weight:700}.n{margin-left:8px;font-size:13px;color:#fff;background:#2f6fb3;border-radius:999px;padding:1px 10px}
label{display:block;font-size:13px;color:#5b6775;margin:6px 0}input,textarea{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:8px 10px;border:1px solid #cfd6de;border-radius:8px;margin-top:2px}
button{font:inherit;font-size:15px;background:#2f6fb3;color:#fff;border:0;border-radius:8px;padding:8px 16px;margin-top:6px;cursor:pointer}
button.sub{background:#e8edf2;color:#1f2a37}form{display:inline-block;width:100%}li form+form{width:auto}.none{color:#5b6775}
</style>
<main>
<h1>チャットの管理｜${esc(name)}</h1>
<div class="card use">
  <div><small>今月 AI に聞いた回数</small><b>${usage.requests.toLocaleString('ja-JP')} 回</b></div>
  <div><small>今月の利用料の見込み</small><b>約 ${Math.ceil(yen).toLocaleString('ja-JP')} 円</b></div>
  <div><small>使ったトークン（送った分／返事の分）</small><b>${usage.in_tokens.toLocaleString('ja-JP')}／${usage.out_tokens.toLocaleString('ja-JP')}</b></div>
</div>
<h2>答えられなかった質問（多い順）</h2>
<ul>${qs}</ul>
<h2>よくある質問（チャットとサイトの Q&amp;A に出ています）</h2>
<ul>${fs || '<li class="none">まだありません</li>'}</ul>
</main></html>`;
}
