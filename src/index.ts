// Worker の入口。/api/chat・/api/faq・/admin を振り分ける。widget.js などの静的なファイルは assets が配る
import material from '../material/clinic.md';
import { handleAdmin } from './admin.ts';
import { type ChatEnv, handleChat } from './chat.ts';
import { listFaq, purgeOld } from './db.ts';

interface Env extends ChatEnv {
  readonly ADMIN_PASSWORD: string;
  readonly ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/chat' && (request.method === 'POST' || request.method === 'OPTIONS')) {
      return handleChat(request, env, material);
    }

    // よくある質問の一覧。公開してよい中身だけなので、どのサイトからも読める
    if (pathname === '/api/faq' && request.method === 'GET') {
      const faq = await listFaq(env.DB);
      return Response.json(faq.map((f) => ({ question: f.question, answer: f.answer })), {
        headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' },
      });
    }

    if (pathname === '/admin' || pathname.startsWith('/admin/')) return handleAdmin(request, env);

    return env.ASSETS.fetch(request);
  },

  // 毎日、90日より古い質問の記録を消す
  async scheduled(_c: ScheduledController, env: Env): Promise<void> {
    await purgeOld(env.DB);
  },
} satisfies ExportedHandler<Env>;
