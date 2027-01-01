// 商品頁計數測試：node js/tests/shop_count_test.cjs [截圖資料夾]。雲端用假回應，不會真的寫入。
// 查三件事：十三個頁面都記得到進站；購買與試用記得到、同一天不重複；自己人不記。順便看兩篇教學頁的版面和連結。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = process.argv[2] || '';
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg', json: 'application/json' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); s.end(e ? '' : b); }); });
let bad = 0; const ok = (c, t) => { console.log((c ? '通過 ' : '失敗 ') + t); if (!c) bad++; };
const PAGES = { print: 'print/', printguide: 'print/guide/', printlogo: 'print/logo/', store: 'store/', shop: 'shop/', studio: 'studio/', card: 'card/', bday: 'bday/', stream: 'stream/', gift: 'gift/', coldoorpack: 'coldoor/party/', coldoorbox: 'coldoor/box/', coldoorgames: 'coldoor/games/' };
(async () => {
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/`, br = await chromium.launch();
  const open = async (vp) => {
    const ctx = await br.newContext({ viewport: vp, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/605' }), hits = [];
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    await ctx.route((u) => u.hostname !== 'localhost', (r) => {
      const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const m = u.match(/mini\/plays\/([a-z0-9]+)\//); if (m && /PUT|PATCH|POST/.test(r.request().method())) hits.push(m[1]);
      if (/identitytoolkit/.test(u)) return r.fulfill({ headers: h, json: { idToken: 't', localId: 'u', refreshToken: 'r', expiresIn: '3600' } });
      if (/securetoken/.test(u)) return r.fulfill({ headers: h, json: { id_token: 't', user_id: 'u', refresh_token: 'r', expires_in: '3600' } });
      if (/firebasedatabase|firebaseio/.test(u)) return r.fulfill({ headers: h, json: 1 });
      return r.abort();
    });
    return { ctx, hits, p: await ctx.newPage() };
  };
  const a = await open({ width: 1280, height: 860 });
  for (const [k, u] of Object.entries(PAGES)) { await a.p.goto(base + u); await a.p.waitForTimeout(700); ok(a.hits.includes(k + 'v'), `${u} 記得到進站`); }
  await a.p.goto(base + 'print/'); await a.p.click('[data-sample=card]'); await a.p.waitForFunction(() => document.querySelector('#checks li')); await a.p.click('#get'); await a.p.click('#payBuy', { modifiers: [] }); await a.p.waitForTimeout(600);
  for (const k of ['printtry', 'printget', 'printbuy']) ok(a.hits.filter((x) => x === k).length === 1, `${k} 記到一次`);
  const b = await open({ width: 390, height: 844 }); await b.p.goto(base + 'bday/'); await b.p.click('a[href="view.html"]'); await b.p.waitForTimeout(600);
  ok(b.hits.filter((x) => x === 'bdaytry').length === 1 && !b.hits.includes('bdaybuy') && !b.hits.includes('bdayget'), '生日氣象台看範例記到一次試看');
  await b.p.bringToFront(); await b.p.click('#make-link'); await b.p.waitForTimeout(500); ok(b.hits.includes('bdayget'), '生日氣象台按產生連結記得到');
  await a.p.reload(); await a.p.click('[data-sample=card]'); await a.p.waitForTimeout(600);
  ok(a.hits.filter((x) => x === 'printv').length === 1 && a.hits.filter((x) => x === 'printtry').length === 1, '同一天重開不重複記');
  // 開冷門首頁的題目盒入口：點了馬上換頁也要記到一次，連身分證明很慢的時候也一樣
  for (const slow of [0, 1500]) {
    const c = await open({ width: 390, height: 844 });
    if (slow) await c.ctx.route(/identitytoolkit|securetoken/, async (r) => { await new Promise((t) => setTimeout(t, slow)); await r.fallback().catch(() => {}); });
    await c.p.goto(base + 'coldoor/'); await c.p.waitForSelector('#h-offer a'); if (!slow) await c.p.waitForTimeout(700); await c.p.click('#h-offer a'); await c.p.waitForURL(/box\//); await c.p.waitForTimeout(700 + slow * 2);
    ok(c.hits.filter((x) => x === 'cdhomego').length === 1 && c.hits.includes('coldoorboxv'), `開冷門首頁點題目盒記到一次（${slow ? '身分慢' : '一般'}）${c.hits}`);
    await c.p.goto(base + 'coldoor/'); await c.p.click('#h-offer a'); await c.p.waitForURL(/box\//); await c.p.waitForTimeout(700); ok(c.hits.filter((x) => x === 'cdhomego').length === 1, '同一天再點不重複記');
  }
  const s = await open({ width: 390, height: 844 }); await s.p.goto(base + 'print/?staff=1'); await s.p.click('[data-sample=card]'); await s.p.waitForTimeout(700); ok(!s.hits.length, '自己人不記');
  for (const u of ['print/guide/', 'print/logo/', 'store/', 'print/']) for (const w of [390, 1280]) {
    await s.p.setViewportSize({ width: w, height: 860 }); await s.p.goto(base + u); await s.p.waitForTimeout(400);
    ok(await s.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u} ${w} 沒有左右捲動`);
    if (out) { fs.mkdirSync(out, { recursive: true }); await s.p.screenshot({ path: `${out}/${u.replace(/\//g, '_')}${w}.png`, fullPage: u.includes('guide') || u.includes('logo') }); }
    if (w === 390 && /guide|logo/.test(u)) for (const h of await s.p.$$eval('a[href]', (e) => e.map((x) => x.href).filter((x) => x.startsWith('http://localhost')))) { const r = await s.ctx.request.get(h); if (!r.ok()) ok(false, `${u} 連結壞掉 ${h}`); }
  }
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
