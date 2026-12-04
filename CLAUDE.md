# CLAUDE.md — ai-chat-workers

問い合わせの多い業種（例: 架空の「しろねこ内科クリニック」）のホームページに付ける、資料だけで答える AI チャット。AI は Gemini API、サーバーは Cloudflare Workers ＋ D1。答えられなかった質問は管理画面に並び、人が答えると「よくある質問」に入って次から答える。webmulberry.com のブログ記事（mulberry2026 の t-037）のために作った（2026-12-04）。元は `~/dev/shop-ai-chat`（手元の AI 版）。

## 技術スタック

Cloudflare Workers（Static Assets）＋ D1 ＋ Rate Limiting ／ TypeScript 7.0.2 ／ wrangler 4.171.0 ／ テストは `node --test`（Node 24 が .ts をそのまま読む）。**ライブラリを足さない。**

## よく使うコマンド

```bash
npm run db:init        # 手元の D1 に表を作る
npm run fake-gemini    # 偽物の Gemini（127.0.0.1:8795）。手元ではこれにつなぐ
npm run demo-site      # 見本のホームページ（127.0.0.1:8796）
npm run dev            # チャットのサーバー（127.0.0.1:8797）。管理画面は /admin
npm run ask20          # 20問を流して数える（6.5秒ずつ空ける）
npm test               # テスト
bash scripts/check-done.sh   # 完了の前に必ず（exit 0 で完了）
```

手元の設定は `.dev.vars`（git に入れない）: `GEMINI_API_KEY`（偽物なら何でもよい）・`GEMINI_BASE_URL=http://127.0.0.1:8795`・`ADMIN_PASSWORD`（12字以上）・`ALLOWED_ORIGINS=http://127.0.0.1:8796`。

## ファイル構成

- `src/index.ts` 入口（/api/chat・/api/faq・/admin・Cron）／`src/chat.ts` 答える流れ／`src/gemini.ts` Gemini を呼ぶ／`src/rules.ts` 決まり・症状の網／`src/pii.ts` 電話番号などを伏せる／`src/db.ts` D1／`src/admin.ts` 管理画面／`src/price.ts` 料金の見込み
- `material/clinic.md` 案内の資料（AI が読む）／`public/` widget.js・faq.js／`demo/` 見本のホームページ／`scripts/` 偽物の Gemini・見本のサイト・20問

## 重要なルール

- **本物の Gemini にはつないでいない**（2026-12-04 本人「実際はつなげない」）。手元は偽物で確かめた。本物につなぐときは、有料枠のキーを使う（無料枠は送った中身が Google の改善に使われる）
- **症状・お薬・診断の相談は AI に回さない**（`needsFixedReply`）。網は言葉で見るので完ぺきではない。当たりすぎ（「健康診断」が「診断」で止まった）と、すり抜けの両方を `src/rules.test.ts` に足していく
- **チャット・管理画面・回数の上限・資料に触るコードを変えたら security-reviewer を通す**
- `ALLOWED_ORIGINS` を `*` にしない（よそのサイトに付けられ、こちらの料金で使われる）。`DAILY_LIMIT` で1日の呼び出しに上限
- 管理画面は Basic 認証＋ POST の Origin 確認。本番では Cloudflare Access も前に置く
- 管理画面の「質問」の欄にお客さんの文を最初から入れない（中に AI への指示を書かれることがある）
