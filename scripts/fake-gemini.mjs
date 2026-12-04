// 手元で試すための「偽物の Gemini」。本物の generateContent と同じ形で、決まった返事を返す
//   node scripts/fake-gemini.mjs   → http://127.0.0.1:8795
// .dev.vars で GEMINI_BASE_URL=http://127.0.0.1:8795 にすると、チャットはここに聞く（本物の Gemini にはつながない）
// ⚠️ 返事の言い回しは本物の Gemini と違う。言葉の表で選んでいるだけで、AI ではない
import http from 'node:http';

const UNKNOWN = 'その件は案内に載っていないため、お電話で受付におたずねください。';

// 質問に入っている言葉 → 返事（案内 material/clinic.md に書いてあることだけ）
const TABLE = [
  [/土曜|土よう/, '土曜日は9:00〜12:30まで診療しています。午後は休診です。'],
  [/水曜|休み|休診/, '休診日は水曜・日曜・祝日です。'],
  [/何時|時間|受付/, '月・火・木・金は9:00〜12:30と15:00〜18:30、土曜は9:00〜12:30です。受付は終わりの30分前までです。'],
  [/車いす|車椅子|段差/, '車いすのまま入れます。入口に段差はありません。'],
  [/駐車|車で/, 'クリニックの前に8台分の無料の駐車場があります。'],
  [/バス|行き方|アクセス|場所/, '「しろねこ町」バス停から歩いて2分です。'],
  [/予約.*(なし|無し|ない|無く)|予約しないと/, '予約が無くても受診できますが、予約の方を先にご案内します。'],
  [/キャンセル|取り消|変更/, '予約の取り消し・変更は、前日までにお電話でお願いします。'],
  [/予約/, '予約はホームページの予約ページか、お電話で受け付けています。初診の方も予約できます。'],
  [/持ち物|持って|保険証|マイナ/, 'マイナ保険証（または資格確認書）、お持ちの方はお薬手帳・紹介状・医療証をお持ちください。'],
  [/発熱外来|発熱の/, '発熱のある方は、来院の前に必ずお電話ください。受診の時間と入口をご案内します。'],
  [/健診|健康診断/, '健康診断は予約制です。特定健診は平日の午前のみ、会社の健康診断の結果は1〜2週間でお渡しします。'],
  [/インフルエンザ|予防接種|ワクチン/, 'インフルエンザの予防接種は10月〜1月に予約制で行っています。料金はお電話でおたずねください。'],
  [/カード|支払|現金|paypay|qr/i, '現金とクレジットカード（Visa・Mastercard・JCB）が使えます。QRコード決済は使えません。'],
  [/診察券/, '診察券を忘れても受診できます。受付でお名前と生年月日をお伝えください。'],
];

/** 2文字ずつに切った重なりで、よくある質問のどれに近いかを見る（言い方を変えた質問にも当たるように） */
function bigrams(s) {
  const t = s.replace(/[\s。、？?！!「」]/g, '');
  const out = new Set();
  for (let i = 0; i < t.length - 1; i += 1) out.add(t.slice(i, i + 2));
  return out;
}
function closeness(a, b) {
  const x = bigrams(a);
  const y = bigrams(b);
  let n = 0;
  for (const g of x) if (y.has(g)) n += 1;
  return n / Math.max(1, Math.min(x.size, y.size));
}

function answer(system, question) {
  // 決まりの中の「よくある質問」を先に見る（管理画面で答えたものを使う）
  const m = system.match(/<よくある質問>\n(.*)\n<\/よくある質問>/s);
  const faq = m ? JSON.parse(m[1]) : [];
  const best = faq.map((f) => ({ f, s: closeness(f['質問'], question) })).sort((a, b) => b.s - a.s)[0];
  if (best && best.s >= 0.4) return best.f['答え'];
  for (const [re, text] of TABLE) if (re.test(question)) return text;
  return UNKNOWN;
}

http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.method !== 'POST' || !/:generateContent$/.test(req.url ?? '')) {
      res.writeHead(404).end();
      return;
    }
    if (!req.headers['x-goog-api-key']) {
      res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 401 } }));
      return;
    }
    const j = JSON.parse(body);
    const system = j.systemInstruction.parts[0].text;
    const question = j.contents[0].parts[0].text.replace(/<\/?お客さんの質問>/g, '').trim();
    const text = answer(system, question);
    // トークン数は「字数 ÷ 1.5」くらいの見込みで返す（本物とは違う）
    const promptTokenCount = Math.round((system.length + question.length) / 1.5);
    const candidatesTokenCount = Math.round(text.length / 1.5);
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount, candidatesTokenCount, thoughtsTokenCount: 0, totalTokenCount: promptTokenCount + candidatesTokenCount },
        modelVersion: 'fake',
      }));
    }, 300);
  });
}).listen(8795, '127.0.0.1', () => console.log('偽物の Gemini: http://127.0.0.1:8795'));
