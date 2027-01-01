// 尾牙小遊戲文章頁：node coldoor/tests/games_playtest.cjs [截圖資料夾]。查版面、目錄與連結、小抄印成一張 A4。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = process.argv[2];
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', json: 'application/json', txt: 'text/plain' };
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };
(async () => {
  const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': (T[f.split('.').pop()] || 'application/octet-stream') + ';charset=utf-8' }); s.end(b); }); });
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/coldoor/`, br = await chromium.launch(), errs = [];
  let p;
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1280, 860]]) {
    p = await br.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + 'games/'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await p.locator('.game').count() === 10, `${w} 版面正常，十個遊戲都在`);
    if (out) await p.screenshot({ path: `${out}/games-${w}.png`, fullPage: true });
  }
  const a = await p.$$eval('#pick a', (x) => x.map((e) => [e.textContent, document.querySelector(e.getAttribute('href'))?.querySelector('h2').textContent]));
  ok(a.length === 10 && a.every(([t, h]) => h && h.endsWith(t)), '目錄十個連結都跳到對的遊戲');
  for (const h of new Set(await p.$$eval('a[href]', (x) => x.map((e) => e.href.split('#')[0])))) { const r = await p.request.get(h); if (!r.ok()) ok(false, '連結壞掉 ' + h); }
  const pdf = await p.pdf({ preferCSSPageSize: true }), n = (pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length; ok(n === 1, `小抄印成 ${n} 張 A4`); if (out) fs.writeFileSync(`${out}/sheet.pdf`, pdf);
  await p.click('#try'); await p.waitForSelector('#start:visible'); ok(/尾牙包/.test(await p.textContent('#h-note')), '免費那包打得開');
  ok(!errs.length, '沒有程式錯誤 ' + errs.join(' ')); await br.close(); srv.close(); console.log(bad ? `\n${bad} 項沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);
})();
