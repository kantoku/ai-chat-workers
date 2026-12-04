# ai-chat-workers

ホームページに付ける「**案内の資料だけで答える AI チャット**」の見本です。AI は Google の Gemini API、サーバーは Cloudflare Workers ＋ D1。例は架空の「しろねこ内科クリニック」です。

- 症状・お薬・診断の相談は **AI に回さず**決まった返事。一刻を争う訴えには119番を案内する
- 答えられなかった質問は記録に残り、管理画面（`/admin`）で答えると、次から答える
- ホームページには `widget.js` を1行貼るだけ。Q&A は `faq.js` で出せる

解説の記事: https://www.webmulberry.com/blog/ai-chat-gemini/

> ⚠️ 見本です。手元では Gemini の**偽物**（`scripts/fake-gemini.mjs`）につないで確かめています。本物の Gemini での答え方は確かめていません。本番で使う前に、自分の案内で確かめてください。

## 要るもの

- Node.js 24 以上
- 本番に上げるなら: Cloudflare のアカウント、Google AI Studio の API キー（**有料の設定で**。無料枠は送った内容が Google の製品の改善に使われます）

## 手元で動かす

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:init        # 手元の D1 に表を作る
npm run fake-gemini    # 偽物の Gemini        http://127.0.0.1:8795
npm run demo-site      # 見本のホームページ    http://127.0.0.1:8796
npm run dev            # チャットのサーバー    http://127.0.0.1:8797 （管理画面は /admin）
npm run ask20          # 答えを先に決めた20問を流して数える
npm test               # テスト
```

3つのサーバーは別々のターミナルで立ち上げます。

## ファイル

| ファイル | 役割 |
|---|---|
| `src/index.ts` | 入口。`/api/chat`・`/api/faq`・`/admin` に振り分け、毎日古い記録を消す |
| `src/chat.ts` | 質問を受けて答えるまでの順番（断る → 伏せる → 症状は止める → 上限 → Gemini） |
| `src/rules.ts` | AI に渡す決まり、症状・お薬・診断の網 |
| `src/gemini.ts` | Gemini API を呼ぶ |
| `src/pii.ts` | 電話番号・メールなどを伏せる |
| `src/db.ts` | D1 の読み書き |
| `src/admin.ts` | 管理画面 |
| `src/price.ts` | 利用料の見込み |
| `material/clinic.md` | 案内の資料（ここを書き換える） |
| `migrations/0001_init.sql` | 表 |
| `public/widget.js`・`public/faq.js` | ホームページに貼る部品 |
| `demo/`・`scripts/` | 見本のホームページ、偽物の Gemini、20問 |

## 本番に上げる

```bash
npx wrangler d1 create ai-chat          # 出てきた database_id を wrangler.jsonc に書く
npx wrangler d1 migrations apply ai-chat --remote
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ADMIN_PASSWORD  # 12字以上
npx wrangler deploy
```

`wrangler.jsonc` の `ALLOWED_ORIGINS` に自分のホームページを書きます（`*` にしない）。`/admin` の前には Cloudflare Access を置いてください。

## ライセンス

MIT
