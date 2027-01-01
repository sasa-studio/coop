// 派對題目盒試玩：node coldoor/tests/box_playtest.cjs [鑰匙檔.json] [截圖資料夾]（要有 playwright）
// 沒有鑰匙檔只查銷售頁和「沒鑰匙打不開」；有鑰匙檔再查買家頁、8 包都玩得完、桌卡印兩張 A4。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), keys = process.argv[2] && JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = process.argv[3];
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', json: 'application/json', txt: 'text/plain' };
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };
(async () => {
  const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': (T[f.split('.').pop()] || 'application/octet-stream') + ';charset=utf-8' }); s.end(b); }); });
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/coldoor/`, br = await chromium.launch(), errs = [];
  const page = async (w, h, o = {}) => { const c = await br.newContext({ viewport: { width: w, height: h }, ...o }); await c.route(/firebasedatabase|identitytoolkit/, (r) => r.abort()); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); return p; };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1280, 860]]) {
    const p = await page(w, h); await p.goto(base + 'box/'); await p.waitForTimeout(500);
    ok(await fits(p) && await p.locator('.d').count() === 5 && await p.locator('.box li').count() === 8, `銷售頁 ${w} 版面正常`);
    if (out) await p.screenshot({ path: `${out}/box-${w}.png`, fullPage: true });
  }
  // ?for=代號：標題換掉、對應的包排第一、免費試玩打得開；沒帶或亂帶就是原本的樣子
  const plain = await page(390, 844); await plain.goto(base + 'box/?for=__proto__'); ok(/人到齊了/.test(await plain.textContent('h1')) && await plain.textContent('.box h3') === '婚禮包', '亂帶代號就是原本的樣子');
  const NAME = { wedding: '婚禮包', weiya: '春酒包', spring: '春酒包', newyear: '守歲包', reunion: '同學會包', valentine: '情人節包', kids: '親子包', latenight: '宵夜包', retro: '回憶包' }, keysOf = await plain.evaluate(() => boxFor.keys);
  ok(keysOf.join() === Object.keys(NAME).join(), '九個代號都有測到');
  await Promise.all(keysOf.map(async (k) => { const q = await page(320, 568); await q.goto(base + 'box/?for=' + k); ok(!/人到齊了/.test(await q.textContent('h1')) && await q.textContent('.box li:first-child h3') === NAME[k] && await q.locator('.box li').count() === 8 && await fits(q), `?for=${k} 換成${NAME[k]}：${(await q.innerText('h1')).replace('\n', '')}`); await q.context().close(); }));
  const ny = await page(390, 844); await ny.goto(base + 'box/?for=newyear'); await ny.click('#try'); await ny.waitForSelector('#start:visible'); ok(/圍爐包/.test(await ny.textContent('#h-note')), '守歲來的人，免費試玩是圍爐包');
  const demo = await page(390, 844); await demo.goto(base + 'box/'); await demo.waitForFunction(() => /中間三扇/.test(document.getElementById('street-hint').textContent), null, { timeout: 9000 }); ok(await demo.locator('.way.open').count() === 2, '不用點，會自己開兩扇門示範'); await demo.locator('.d').nth(2).click(); ok(await demo.locator('.way.open').count() === 3, '示範完還點得動');
  const st = ['party', 'box'].map((d) => fs.readFileSync(path.join(root, 'coldoor', d, 'index.html'), 'utf8').match(/data-orders="(wait|open)"/)[1]); ok(st[0] === st[1], `題目包與題目盒頁的接單開關一致（${st}）`);
  let p = await page(390, 844); await p.goto(base + 'box/'); await p.click('#try'); await p.waitForSelector('#start:visible'); ok(/尾牙包/.test(await p.textContent('#h-note')), '免費那包打得開');
  p = await page(390, 844); await p.goto(base + 'box/my/'); await p.waitForTimeout(400); ok(/買家專用/.test(await p.textContent('#lead')) && await p.isHidden('#box'), '沒鑰匙看不到內容');
  p = await page(390, 844); await p.goto(base + 'box/my/#bad'); await p.waitForTimeout(500); ok(/少了一段/.test(await p.textContent('#lead')) && await p.isHidden('#box'), '錯的鑰匙會說明');
  p = await page(390, 844); await p.goto(base + '?pack=wedding&k=bad'); await p.waitForSelector('#start:visible'); ok(/完整連結/.test(await p.textContent('#h-note')), '錯的題目包鑰匙會說明，還能玩今天的');
  if (keys) {
    let links;
    for (const [w, h] of [[320, 568], [390, 844], [1280, 860]]) {
      p = await page(w, h, { permissions: ['clipboard-read', 'clipboard-write'] }); await p.goto(base + 'box/my/#' + keys.my); await p.waitForSelector('#box:visible'); await p.waitForTimeout(500);
      links = await p.$$eval('.rows a', (a) => a.map((x) => x.href)); ok(await fits(p) && links.length === 8 && await p.locator('.card svg').count() === 8, `買家頁 ${w} 版面正常`);
      if (out) await p.screenshot({ path: `${out}/my-${w}.png`, fullPage: true });
    }
    await p.click('.rows button >> nth=0'); await p.waitForTimeout(200); ok((await p.evaluate(() => navigator.clipboard.readText())).endsWith(links[0]), '電腦按「傳給朋友」會複製連結');
    const pdf = await p.pdf({ preferCSSPageSize: true }), n = (pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length; ok(n === 2, `桌卡印成 ${n} 張 A4`); if (out) fs.writeFileSync(`${out}/cards.pdf`, pdf);
    await Promise.all(links.map(async (u) => {
      const p = await page(390, 700); await p.goto(u.replace(/^.*\/coldoor\//, base)); await p.waitForSelector('#start:visible'); const t = await p.textContent('#h-note'); await p.click('#start');
      const q = new Set(); for (let i = 0; i < 5; i++) { q.add(await p.textContent('#p-q')); await p.click('#skip'); await p.click('#next'); }
      ok(q.size === 5 && /k%3D/.test(await p.getAttribute('#sh-line', 'href')), `${t} 五題玩得完，分享帶鑰匙`);
    }));
  }
  ok(!errs.length, '沒有程式錯誤 ' + errs.join(' ')); await br.close(); srv.close(); console.log(bad ? `\n${bad} 項沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);
})();
