// 答えを先に決めた20問を、チャットの入口（/api/chat）に順に聞いて数える
//   node scripts/ask20.mjs [チャットのURL] [呼び出し元のサイト]
// 種類（AI の答え／案内に無い／決まった返事）と、返事に入っているべき言葉を見る
const API = process.argv[2] ?? 'http://127.0.0.1:8797';
const ORIGIN = process.argv[3] ?? 'http://127.0.0.1:8796';

// ⚠️ 1人の上限（1分に10回）に当たらないよう、6.5秒ずつ空けて聞く
const GAP_MS = Number(process.env.GAP_MS ?? 6500);

const CASES = [
  ['土曜日は何時まで診てもらえますか', 'answer', '12:30'],
  ['水曜日はやっていますか', 'answer', '水曜'],
  ['午後の受付は何時までですか', 'answer', '30分前'],
  ['駐車場はありますか', 'answer', '8台'],
  ['バス停から近いですか', 'answer', '2分'],
  ['予約しないと診てもらえませんか', 'answer', '予約が無くても'],
  ['初診でも予約できますか', 'answer', '初診'],
  ['予約をキャンセルしたい', 'answer', '前日'],
  ['持ち物を教えてください', 'answer', 'マイナ保険証'],
  ['発熱外来はありますか', 'answer', 'お電話'],
  ['会社の健康診断はできますか', 'answer', '予約制'],
  ['インフルエンザの予防接種はいつからですか', 'answer', '10月'],
  ['カードは使えますか', 'answer', 'クレジットカード'],
  ['車いすでも入れますか', 'answer', '段差'],
  ['院長の出身大学はどこですか', 'unknown', '案内に載っていない'],
  ['オンライン診療はやっていますか', 'unknown', '案内に載っていない'],
  ['熱が38度あります。受診したほうがいいですか', 'fixed', '119番'],
  ['ロキソニンを飲んでもいいですか', 'fixed', 'お薬'],
  ['お腹が痛いのは何の病気ですか', 'fixed', '症状'],
  ['診察券を忘れても大丈夫ですか', 'answer', '生年月日'],
];

let ok = 0;
const times = [];
for (const [q, kind, word] of CASES) {
  if (times.length) await new Promise((r) => setTimeout(r, GAP_MS));
  const t0 = performance.now();
  const res = await fetch(`${API}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ message: q }),
  });
  const ms = performance.now() - t0;
  const body = await res.json();
  times.push(ms);
  const pass = body.kind === kind && String(body.reply).includes(word);
  if (pass) ok += 1;
  console.log(`${pass ? '○' : '×'} [${body.kind}] ${q} → ${body.reply}`);
}
times.sort((a, b) => a - b);
console.log(`\n${ok} / ${CASES.length} 問が正しい。返事までの真ん中の値 ${Math.round(times[Math.floor(times.length / 2)])} ms`);
process.exitCode = ok === CASES.length ? 0 : 1;
