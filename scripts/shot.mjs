// 記事の画像を撮る。ヘッドレスの Chrome を DevTools の仕組みで動かし、2〜3倍の画素で撮る
//   node scripts/shot.mjs <手順の JSON> <出力のフォルダ>
// 手順の JSON は [{ "url", "w", "h", "scale", "mobile", "auth", "js", "wait", "out", "full" }, …] を上から順に流す
//   js   … 撮る前にページで流す式（Promise を返してよい）
//   auth … "ユーザー:パスワード"。管理画面の Basic 認証に使う（ヘッダーで送る）
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [planFile, outDir] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planFile, 'utf8'));
mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9337;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shot-'))}`, 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 40 && !target; i += 1) {
  await sleep(250);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* 起動中 */ }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const waiting = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
});
const send = (method, params = {}) => new Promise((r) => { id += 1; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};

try {
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  for (const s of plan) {
    await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: s.scale ?? 2, mobile: Boolean(s.mobile) });
    await send('Network.setExtraHTTPHeaders', { headers: s.auth ? { Authorization: 'Basic ' + Buffer.from(s.auth).toString('base64') } : {} });
    if (s.url) { await send('Page.navigate', { url: s.url }); await sleep(s.load ?? 1500); }
    if (s.js) console.log(`[${s.out ?? '-'}]`, await js(s.js));
    await sleep(s.wait ?? 500);
    if (s.out) {
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: Boolean(s.full) });
      writeFileSync(join(outDir, s.out), Buffer.from(shot.result.data, 'base64'));
      console.log('撮った:', s.out);
    }
  }
} finally {
  ws.close();
  chrome.kill();
}
