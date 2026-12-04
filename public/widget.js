// 今あるホームページに貼るチャットの部品。ページの </body> の前に次の1行を貼ると、右下に「チャットで聞く」が出る
//   <script src="/js/widget.js" data-api="https://chat.example.com" data-title="しろねこ内科クリニック" defer></script>
// ⚠️ この js はホームページの権限で動く。写しをホームページ側に置き、data-api でチャットのサーバーを指す
// 見た目は Shadow DOM の中に閉じ込めるので、ホームページの CSS とぶつからない
(() => {
  const me = document.currentScript;
  const MARK = Symbol.for('ai-chat-widget');
  if (!me || window[MARK]) return; // 2回読み込まれても1つだけ
  window[MARK] = true;
  const api = new URL(me.dataset.api || me.src, location.href).origin;
  const title = me.dataset.title || 'チャット';
  const color = /^#[0-9a-f]{3,8}$/i.test(me.dataset.color || '') ? me.dataset.color : '#2f6fb3';

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;z-index:2147483000;right:0;bottom:0';
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{all:initial}
*{box-sizing:border-box;font-family:'BIZ UDPGothic','Hiragino Sans','Noto Sans JP',sans-serif}
#open{position:fixed;right:16px;bottom:16px;background:${color};color:#fff;border:0;border-radius:999px;padding:14px 22px;font-size:16px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.2);cursor:pointer}
#panel{position:fixed;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));height:min(580px,calc(100vh - 32px));background:#f4f6f8;border-radius:18px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden}
#panel.on{display:flex}
.top{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:${color};color:#fff;font-weight:700}
.top button{border:0;background:none;font-size:22px;color:#fff;cursor:pointer}
#log{flex:1;overflow-y:auto;padding:14px 12px}
.msg{max-width:86%;padding:10px 14px;border-radius:16px;margin:8px 0;font-size:15px;line-height:1.7;white-space:pre-wrap;color:#1f2a37}
.me{background:#dbe9f7;margin-left:auto;border-bottom-right-radius:4px}
.ai{background:#fff;border-bottom-left-radius:4px}
.fixed{background:#fff4e5;border:1px solid #f3c98b}
.hint{font-size:12px;color:#5b6775;text-align:center;margin:4px 0 8px;line-height:1.6}
form{display:flex;gap:8px;padding:10px 12px 14px;border-top:1px solid #dde3ea;background:#fff}
input{flex:1;font-size:16px;padding:10px 12px;border:1px solid #cfd6de;border-radius:10px}
form button{background:${color};color:#fff;border:0;border-radius:10px;padding:0 16px;font-size:15px;cursor:pointer}
</style>
<button id="open" type="button">チャットで聞く</button>
<section id="panel" aria-label="チャット">
  <div class="top"><span id="ttl"></span><button id="close" type="button" aria-label="閉じる">×</button></div>
  <div id="log">
    <div class="msg ai">こんにちは。診療時間・予約・持ち物などをお答えします。</div>
    <p class="hint">お答えは案内をもとに AI が作っています。症状やお薬のご相談にはお答えできません。お名前や電話番号は書かないでください</p>
  </div>
  <form id="f"><input id="q" autocomplete="off" placeholder="質問を入れてください" maxlength="300"><button>送る</button></form>
</section>`;
  const $ = (id) => root.getElementById(id);
  $('ttl').textContent = title;
  $('open').onclick = () => { $('panel').classList.add('on'); $('open').style.display = 'none'; $('q').focus(); };
  $('close').onclick = () => { $('panel').classList.remove('on'); $('open').style.display = ''; };

  const log = $('log');
  const bubble = (cls, text) => {
    const d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text; // ⚠️ innerHTML にしない（AI の返事に HTML を混ぜられても、字として出す）
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  };

  // 日本語の変換を確定する Enter では送らない
  let composing = false;
  const q = $('q');
  q.addEventListener('compositionstart', () => { composing = true; });
  q.addEventListener('compositionend', () => { setTimeout(() => { composing = false; }, 0); });

  $('f').onsubmit = async (e) => {
    e.preventDefault();
    if (composing) return;
    const text = q.value.trim();
    if (!text) return;
    q.value = '';
    bubble('me', text);
    const a = bubble('ai', '…');
    try {
      const res = await fetch(api + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      a.textContent = String(data.reply || '');
      if (data.kind === 'fixed') a.classList.add('fixed');
    } catch {
      a.textContent = 'ただいまチャットが使えません。お手数ですが、お電話でおたずねください。';
    }
    log.scrollTop = log.scrollHeight;
  };
})();
