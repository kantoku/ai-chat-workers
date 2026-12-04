// 「今あるホームページ」の見本を出す（別のポート＝別のサイトとして、チャットを貼った様子を見る）
//   node scripts/demo-site.mjs   → http://127.0.0.1:8796
// demo/ の中身と、/js/ に public/ の widget.js・faq.js の写しを出す（ホームページ側に写して置く形）
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const root = path.resolve(here, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const p = (req.url ?? '/').split('?')[0];
  const file = p.startsWith('/js/')
    ? path.join(root, 'public', path.basename(p))
    : path.join(root, 'demo', p === '/' ? 'index.html' : path.basename(p));
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(8796, '127.0.0.1', () => console.log('見本のホームページ: http://127.0.0.1:8796'));
