// 尾牙題目包銷售頁＋範例包試玩：node coldoor/tests/party_playtest.cjs [截圖資料夾]（要有 playwright）。訂單用假回應，不會真的寫入。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = process.argv[2];
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg', json: 'application/json', txt: 'text/plain' };
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };
(async () => {
  const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': (T[f.split('.').pop()] || 'application/octet-stream') + ';charset=utf-8' }); s.end(b); }); });
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/`, br = await chromium.launch();
  const C = await import('file://' + path.join(root, 'coldoor/js/core.js')), pack = JSON.parse(fs.readFileSync(path.join(root, 'coldoor/packs/weiya.json'), 'utf8')), bank = C.parseBank(pack.bank);
  const page = async (w, h, down = false) => {
    const c = await br.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.errs = []; p.orders = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await c.route(/googleapis\.com\/v1|firebasedatabase|firebaseio/, (r) => {
      const u = r.request().url(), h2 = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (down) return r.abort();
      if (/orders\//.test(u) && r.request().method() === 'PUT') p.orders.push(r.request().postDataJSON());
      return r.fulfill({ headers: h2, json: /signUp/.test(u) ? { idToken: 't', localId: 'u', refreshToken: 'r' } : 1 });
    });
    return p;
  };
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1280, 860]]) {
    const p = await page(w, h); await p.goto(base + 'coldoor/party/'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} 沒有左右捲動`);
    ok(await p.locator('.d').count() === 5, `${w} 五扇門都在`);
    if (out) await p.screenshot({ path: `${out}/party-${w}.png`, fullPage: true });
    for (const d of await p.locator('.d').all()) await d.click();
    await p.waitForTimeout(1000); ok(/只剩冷氣/.test(await p.textContent('#street-hint')) && await p.locator('.way.open').count() === 5, `${w} 門都打得開`);
    if (out) await p.screenshot({ path: `${out}/party-${w}-open.png` });
    ok(!p.errs.length, `${w} 沒有程式錯誤 ${p.errs}`); await p.context().close();
  }
  let p = await page(390, 844); await p.goto(base + 'coldoor/party/');
  await p.click('#a-send'); ok(/稱呼/.test(await p.textContent('#a-msg')), '沒填稱呼會提醒');
  await p.fill('#a-name', '<b>小美</b>'); await p.fill('#a-email', 'abc'); await p.click('#a-send'); ok(/信箱/.test(await p.textContent('#a-msg')) && !p.orders.length, '信箱打錯不會送出');
  await p.fill('#a-email', 'test@example.com'); await p.fill('#a-date', '2027-01-22'); await p.fill('#a-note', '長'.repeat(700));
  await p.evaluate(() => { const b = document.getElementById('a-send'); b.click(); b.click(); }); await p.waitForSelector('text=收到了');
  const o = p.orders[0]; ok(p.orders.length === 1 && o.plan === '開冷門尾牙題目包 NT$299' && o.src === 'studio' && /2027-01-22/.test(o.note) && o.note.length <= 600, '連點只送一筆，方案、日期正確，字數在限制內');
  if (out) await p.screenshot({ path: out + '/party-done.png' });
  p = await page(390, 844, true); await p.goto(base + 'coldoor/party/'); await p.fill('#a-name', '小美'); await p.fill('#a-email', 'test@example.com'); await p.click('#a-send'); await p.waitForFunction(() => /email/.test(document.getElementById('a-msg').textContent)); ok(await p.isEnabled('#a-send'), '網路斷掉會改用 email，還能再按');
  p = await page(390, 700); await p.goto(base + 'coldoor/party/'); await p.click('#try'); await p.waitForSelector('#start:visible'); ok(/尾牙包/.test(await p.textContent('#h-note')), '範例打得開');
  await p.click('#start');
  for (let i = 0; i < 5; i++) {
    const d = bank.find((x) => x.id === pack.doors[i]); ok((await p.textContent('#p-q')) === d.q, `第 ${i + 1} 扇：${d.q}`);
    if (out) await p.screenshot({ path: `${out}/weiya-${i + 1}.png` });
    await p.fill('#inp', d.items.find((x) => x.t === i + 1).names[0]); await p.click('#push'); await p.waitForSelector('#verdict:not([hidden])'); await p.waitForTimeout(500); await p.click('#next');
  }
  await p.waitForFunction(() => document.getElementById('e-score').textContent === '260'); ok(!p.errs.length, '熱門到冷門各一題，總分 260'); if (out) await p.screenshot({ path: out + '/weiya-end.png' });
  await br.close(); srv.close(); console.log(bad ? `\n${bad} 項沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
