// 英文模式：製作頁、隱私權說明、10 款看卡頁都不能殘留中文介面字；英文模式產生的連結與下載檔也要是英文。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node card/tests/en_playtest.cjs
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const os = require('os');
const BASE = process.env.BASE || 'http://localhost:8765/card/';
const CJK = /[\u4e00-\u9fff]/;
(async () => {
  const lib = await import('../lib.js');
  const b = await chromium.launch(); let fail = 0;
  const check = (ok, name) => { if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', name); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // 頁面上殘留的中文（切換鈕本身的「中」與使用者內容除外）
  const leftovers = () => p.evaluate((src) => {
    const re = new RegExp(src); const out = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (re.test(t) && !n.parentElement.closest('script,style,noscript,[data-no-i18n]')) out.add(t.slice(0, 50)); }
    document.querySelectorAll('[placeholder],[alt],[title]').forEach((e) => ['placeholder', 'alt', 'title'].forEach((a) => { const v = e.getAttribute(a); if (v && re.test(v)) out.add(`@${a} ${v.slice(0, 40)}`); }));
    if (re.test(document.title)) out.add('title');
    return [...out];
  }, CJK.source);

  for (const u of ['index.html?lang=en', 'privacy.html?lang=en']) {
    await p.goto(BASE + u); await p.waitForTimeout(800);
    const l = await leftovers(); check(!l.length, `${u} 沒有中文 ${l.join(' / ')}`);
  }
  for (const t of lib.TEMPLATES) {
    const c = { t: t.id, o: t.id === 'bouquet' ? 'valentine' : 'bday', to: 'Anne', m: 'One\n\nTwo\n\nThree', f: 'Jay', n: 3, at: '2020-01-01T00:00' };
    const d = lib.encode({ ...c, p: lib.stamp(c) });
    await p.goto('about:blank'); await p.goto(`${BASE}view.html?lang=en#d=${d}`); await p.waitForTimeout(1200);
    const l = await leftovers(); check(!l.length, `看卡頁 ${t.id} 沒有中文 ${l.join(' / ')}`);
  }

  // 英文模式做一張：連結帶 ?lang=en、下載檔預設英文
  await p.goto('about:blank'); await p.goto(BASE + 'index.html?lang=en'); await p.waitForTimeout(600);
  await p.fill('#f-to', 'Anne'); await p.fill('#f-m', 'Happy birthday!'); await p.fill('#f-f', 'Jay');
  await p.click('#make-link'); await p.waitForTimeout(1200);
  const link = await p.inputValue('#r-link');
  check(link.includes('view.html?lang=en#d='), '英文模式的連結帶 ?lang=en');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dl')]);
  check(dl.suggestedFilename() === 'card-for-Anne.html', `英文檔名 ${dl.suggestedFilename()}`);
  const file = path.join(os.tmpdir(), 'card_dl_en.html'); await dl.saveAs(file);
  // 新的瀏覽器環境（沒有 sasa-lang 記錄）打開檔案，也要是英文
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, offline: true }); const q = await c2.newPage();
  q.on('pageerror', (e) => errs.push('file: ' + e.message));
  await q.goto('file://' + file); await q.waitForTimeout(1200);
  const hint = await q.evaluate(() => document.body.innerText);
  check(/Tap the seal/.test(hint) && !/點/.test(hint), '下載檔預設英文介面');
  await c2.close();
  fs.unlinkSync(file);
  check(!errs.length, `沒有錯誤 ${errs.join(' | ')}`);
  await b.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
