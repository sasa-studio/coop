// 作品總站自動檢查：主打依日期切換、縮圖真的出來、每一格連得到、中英文、手機長度。
// 用法：repo 根目錄開 python3 -m http.server 8765，再跑 NODE_PATH=/opt/node-tools/node_modules node store/tests/store_playtest.cjs
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), B = 'http://localhost:8765/store/';
const CJK = /[\u3400-\u9fff]/;
(async () => {
  const b = await chromium.launch(); let fail = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fail++; };
  const open = async (w, url = '', at = '') => {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/Los_Angeles' });
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('response', (r) => { if (r.status() >= 400 && r.url().includes('localhost')) p.errs.push(r.status() + ' ' + r.url()); });
    if (at) await p.clock.setFixedTime(new Date(at));
    await p.goto(B + url); await p.waitForTimeout(500); return p;
  };
  // 1. 假日期：瀏覽器時區故意設美國，仍然要照台灣日期換
  const days = [['2027-01-01T00:00:00+08:00', 'newyear'], ['2027-01-07T23:59:00+08:00', 'newyear'], ['2027-01-08T00:01:00+08:00', 'bday'], ['2027-01-09T12:00:00+08:00', 'bday'], ['2027-01-17T12:00:00+08:00', 'bday'], ['2027-01-24T23:59:00+08:00', 'bday'],
    ['2027-01-25T00:01:00+08:00', 'cny'], ['2027-02-06T23:59:00+08:00', 'cny'], ['2027-02-07T00:01:00+08:00', 'valentine'], ['2027-02-14T23:59:00+08:00', 'valentine'], ['2027-02-15T00:01:00+08:00', 'default'], ['2028-06-01T12:00:00+08:00', 'default']];
  let p = await open(390);
  const got = await p.evaluate((ds) => ds.map(([t]) => { const real = Date.now; Date.now = () => +new Date(t); const r = StoreHero.pick(StoreHero.today()).id; Date.now = real; return r; }), days);
  days.forEach(([t, want], i) => ok(got[i] === want, `${t.slice(0, 16)} 主打是 ${want}${got[i] === want ? '' : '，卻挑到 ' + got[i]}`));
  const list = await p.evaluate(() => StoreHero.list);
  const dated = list.filter((h) => h.from).sort((x, y) => (x.from < y.from ? -1 : 1));
  ok(dated.every((h, i) => h.from <= h.to && (!i || dated[i - 1].to < h.from)), '檔期頭尾正確、沒有重疊');
  ok(!list[list.length - 1].from && list.every((h) => h.href !== h.strip.href), '最後一筆是預設；橫條不跟主打重複');
  await p.context().close();
  p = await open(390, '', '2027-01-08T00:01:00+08:00'); ok(await p.getAttribute('#hero', 'data-hero') === 'bday', '真的用 1/8 的時鐘開頁，畫面是生日氣象台'); await p.context().close();
  // 2. 每一檔的中英文畫面：首屏圖有出來、英文不冒中文、手機第一個畫面看得到價格
  for (const h of list) for (const lang of ['zh', 'en']) {
    p = await open(390, `?day=${h.from || '2030-01-01'}&lang=${lang}`);
    const r = await p.evaluate(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(); const art = document.querySelector('.hero-art');
      return { id: document.getElementById('hero').dataset.hero, text: document.getElementById('hero').innerText + document.getElementById('strip').innerText + art.getAttribute('aria-label'), price: box('.price-tag').bottom, grid: box('.grid .pic').top,
        art: art.querySelector('img') ? art.querySelector('img').naturalWidth : art.querySelectorAll('svg').length }; });
    ok(r.id === h.id && r.art >= 3 && r.price < 844 && (lang === 'zh' || !CJK.test(r.text)) && !p.errs.length, `${h.id}/${lang}：首屏完整（價格在 ${Math.round(r.price)}、第一個商品圖從 ${Math.round(r.grid)} 開始）${p.errs.join(' ')}`);
    await p.context().close();
  }
  // 3. 版面、縮圖、展開與篩選
  for (const w of [390, 1280]) {
    p = await open(w, '?lang=zh');
    const scroll = () => p.evaluate(async () => { document.documentElement.style.scrollBehavior = 'auto'; for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
    const m = await p.evaluate(() => ({ how: document.getElementById('how').getBoundingClientRect().top + scrollY, over: document.documentElement.scrollWidth - innerWidth }));
    ok(m.over <= 0, `[${w}] 沒有橫向捲動`); if (w < 500) ok(m.how / 844 <= 6, `[${w}] 滑 ${(m.how / 844).toFixed(1)} 個畫面到「怎麼買」`);
    const n = () => p.locator('a.item:visible').count();
    const before = await n(), total = await p.locator('a.item').count(); await p.click('#more'); ok(await n() === total && before < total && !(await p.locator('#more').isVisible()), `[${w}] 「再看」展開：${before} → ${total}`);
    await scroll(); await p.waitForTimeout(400);
    const blank = await p.evaluate(() => [...document.querySelectorAll('.pic')].filter((e) => e.offsetParent).filter((e) => { const i = [...e.querySelectorAll('img')]; return i.length ? i.some((x) => !x.naturalWidth) : !e.querySelector('svg'); }).map((e) => e.parentElement.innerText));
    ok(!blank.length, `[${w}] 捲到的每一格都有圖 ${blank.join('、')}`);
    const noTag = await p.evaluate(() => [...document.querySelectorAll('a.item')].filter((e) => !/^(免費|訂做|NT\$[\d,]+( 起)?)$/.test(e.querySelector('.tag').textContent)).map((e) => e.innerText)); ok(!noTag.length, `[${w}] 每一格都有價格標示`);
    for (const f of ['gift', 'shop', 'made', 'sasa', 'play']) { await p.click(`[data-f="${f}"]`); const k = await n(), want = await p.locator(`a.item[data-c~="${f}"]`).count(); ok(k === want && k > 0, `[${w}] 篩選 ${f}：${k} 格`); }
    ok(!p.errs.length, `[${w}] 沒有錯誤 ${p.errs.join(' ')}`); await p.context().close();
  }
  // 4. 連結與結構化資料
  p = await open(1280, '?lang=zh');
  const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href)); const all = new Set(hrefs.concat(list.flatMap((h) => [h.href, h.main[1], h.more[1], h.strip.href].map((x) => new URL(x, B).href))));
  const bad = []; for (const u of all) { if (!u.startsWith('http://localhost')) continue; const url = new URL(u); const r = await p.request.get(u); const id = url.hash.slice(1); if (!r.ok()) bad.push(u); else if (id && !(await r.text()).includes(`id="${id}"`)) bad.push(u + '（沒有這個段落）'); }
  ok(!bad.length, `站內 ${[...all].filter((u) => u.startsWith('http://localhost')).length} 個連結都打得開 ${bad.join(' ')}`);
  const ld = await p.evaluate(() => JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).itemListElement.map(({ item }) => ({ name: item.name, price: item.offers.price, image: item.image, tile: [...document.querySelectorAll('a.item')].find((a) => a.querySelector('b').textContent === item.name)?.querySelector('.tag').textContent })));
  ok(ld.every((x) => x.tile && x.tile.replace(/[^\d]/g, '') === x.price && fs.existsSync(path.join(ROOT, new URL(x.image).pathname))), `搜尋資料 ${ld.length} 項的名稱、價格、圖片都跟畫面一致`);
  // 5. 網站地圖：每個網址都有檔案
  const locs = [...fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/sasa-games\.web\.app\/([^<]*)<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/g)].map((m) => m[1]);
  const gone = locs.filter((l) => !fs.existsSync(path.join(ROOT, l, l.endsWith('.html') ? '' : 'index.html'))); ok(locs.length >= 36 && !gone.length, `網站地圖 ${locs.length} 個網址都在 ${gone.join(' ')}`);
  await b.close(); console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
