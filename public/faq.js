// 今あるホームページに貼る Q&A の部品。管理画面で答えた「よくある質問」を並べる
//   <div id="ai-chat-faq"></div>
//   <script src="/js/faq.js" data-api="https://chat.example.com" defer></script>
// 中身は /api/faq から読むので、管理画面で答えを足すと、ホームページの Q&A にもすぐ出る
(() => {
  const me = document.currentScript;
  if (!me) return;
  const api = new URL(me.dataset.api || me.src, location.href).origin;
  const box = document.getElementById(me.dataset.target || 'ai-chat-faq');
  if (!box) return;
  fetch(api + '/api/faq')
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      if (!Array.isArray(list) || !list.length) { box.replaceChildren(); return; }
      const dl = document.createElement('dl');
      dl.className = 'ai-chat-faq';
      for (const f of list) {
        const dt = document.createElement('dt');
        dt.textContent = 'Q. ' + String(f.question); // 字は全部 textContent で入れる
        const dd = document.createElement('dd');
        dd.textContent = 'A. ' + String(f.answer);
        dl.append(dt, dd);
      }
      box.replaceChildren(dl);
    })
    .catch(() => { box.replaceChildren(); /* 読めないときは何も出さない（ホームページの表示を壊さない） */ });
})();
