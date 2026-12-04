// Worker の入口。/api/chat・/api/faq・/admin を振り分ける。widget.js などの静的なファイルは assets が配る
import material from '../material/clinic.md';
import { handleAdmin } from './admin.ts';
import { type ChatEnv, handleChat } from './chat.ts';
import { listFaq, purgeOld } from './db.ts';

interface Env extends ChatEnv {
  readonly ADMIN_PASSWORD: string;
  readonly ADMIN_LIMIT: RateLimit;
  readonly ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/chat' && (request.method === 'POST' || request.method === 'OPTIONS')) {
      return handleChat(request, env, material);
    }

    // よくある質問の一覧。公開してよい中身だけなので、どのサイトからも読める
    // ⚠️ 60秒はエッジのキャッシュから返す（何度も読まれて D1 の読み取りを使い切られないように）
    if (pathname === '/api/faq' && request.method === 'GET') {
      const key = new Request(new URL('/api/faq', request.url).toString());
      const hit = await caches.default.match(key);
      if (hit) return hit;
      const faq = await listFaq(env.DB);
      const res = Response.json(faq.map((f) => ({ question: f.question, answer: f.answer })), {
        headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' },
      });
      ctx.waitUntil(caches.default.put(key, res.clone()));
      return res;
    }

    if (pathname === '/admin' || pathname.startsWith('/admin/')) return handleAdmin(request, env);

    return env.ASSETS.fetch(request);
  },

  // 毎日、30日より古い質問の記録を消す
  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    await purgeOld(env.DB);
  },
} satisfies ExportedHandler<Env>;
