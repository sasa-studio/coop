// 進站計數（mini/visit.js）的檢查：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/visit_test.cjs
// 雲端用 fake_cloud.cjs 的假伺服器，不碰真資料。ONLY=2,3 可以只跑其中幾段：
//   1 一般訪客：收衣服、穿雨衣、拔河、小檢定首頁各記一筆 <頁>v；同一天重新整理、再開一次都不重複；隔天再來才再記
//   2 不該算的：自動測試、搜尋引擎與預覽機器人、拔河的假資料模式
//   3 自己人：?staff=1 開過以後進站和遊玩都不記，網址會清乾淨、有提示；?staff=0 取消
//   4 背景分頁：還沒被看到不記，切回來才記，而且只記一次
//   5 連不上雲端：頁面照常，不會記成「今天算過了」，下次進來補記
//   6 手快的人：進站後馬上按開始，只開一個匿名帳號，兩筆計數都在
const { chromium } = require('playwright');
const { fakeCloud } = require('./fake_cloud.cjs');
const BASE = 'http://localhost:8765/mini/';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const want = (n) => !ONLY.length || ONLY.includes(n);

const fails = [];
const ok = (cond, what) => { if (!cond) { fails.push(what); console.log('  ✗', what); } return cond; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 自動測試的瀏覽器會自稱 webdriver、名稱裡有 HeadlessChrome，計數本來就不算它；要演真人就把標記拿掉、換成手機的瀏覽器名稱
const HUMAN = () => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true }); };
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const PAGES = [
  { id: 'laundry', url: 'laundry/', ready: () => window.__laundry && window.__laundry.showResult },
  { id: 'raincoat', url: 'raincoat/', ready: () => window.__raincoat && window.__raincoat.showResult },
  { id: 'tug', url: 'tug/', ready: () => document.readyState === 'complete' },
  { id: 'hub', url: '', ready: () => document.readyState === 'complete' },
];
const T1 = '2026-12-24T04:00:00Z'; // 台北 12/24 中午

(async () => {
  const browser = await chromium.launch();
  // human：要不要演真人；ua：自訂瀏覽器名稱；init：額外先跑的程式
  async function newCtx({ human = true, ua = PHONE, cloud = fakeCloud(), init } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, userAgent: ua });
    await cloud.attach(ctx);
    if (human) await ctx.addInitScript(HUMAN);
    if (init) await ctx.addInitScript(init);
    return { ctx, cloud };
  }
  // 開一頁、等它好、再等計數那支檔載入並寫完。拔河沒用假資料模式時會去讀真資料庫的拔河資料，假雲端不給讀，那些錯誤不算。
  async function visit(ctx, page, { at, query = '', wait = 900 } = {}) {
    const p = await ctx.newPage();
    if (at) await p.clock.setFixedTime(new Date(at));
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + page.url + query);
    await p.waitForFunction(page.ready, null, { timeout: 10000 });
    await p.waitForTimeout(wait);
    return { p, errs };
  }
  const seen = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('sasa-mini-seen') || '{}'));

  if (want(1)) {
    console.log('1 一般訪客');
    for (const page of PAGES) {
      const { ctx, cloud } = await newCtx();
      const key = `${page.id}v`;
      const a = await visit(ctx, page, { at: T1 });
      ok(cloud.plays[key] === 1, `${page.id} 第一次來記一筆 ${key}（${JSON.stringify(cloud.plays)}）`);
      ok((await seen(a.p))[page.id] === '20261224', `${page.id} 記下今天算過了`);
      await a.p.reload(); await a.p.waitForFunction(page.ready); await a.p.waitForTimeout(700);
      ok(cloud.plays[key] === 1, `${page.id} 重新整理不重複算`);
      const b = await visit(ctx, page, { at: '2026-12-24T15:30:00Z' }); // 台北同一天 23:30
      ok(cloud.plays[key] === 1, `${page.id} 同一天再開一次不重複算`);
      const c = await visit(ctx, page, { at: '2026-12-24T16:30:00Z' }); // 台北 12/25 00:30
      ok(cloud.plays[key] === 2, `${page.id} 隔天再來再記一筆（${cloud.plays[key]}）`);
      ok(Object.keys(cloud.plays).length === 1, `${page.id} 只是進站，沒有多記別的（${JSON.stringify(cloud.plays)}）`);
      if (page.id !== 'tug') ok(!cloud.denied.length, `${page.id} 沒有被規則擋：${cloud.denied}`);
      for (const x of [a, b, c]) ok(!x.errs.length, `${page.id} 沒有錯誤：${x.errs}`);
      await ctx.close();
    }
    // 四頁互不相干：同一支手機逛了首頁再進收衣服，兩邊各算一次
    const { ctx, cloud } = await newCtx();
    await visit(ctx, PAGES[3], { at: T1 });
    await visit(ctx, PAGES[0], { at: T1 });
    ok(cloud.plays.hubv === 1 && cloud.plays.laundryv === 1, `首頁和收衣服各算各的（${JSON.stringify(cloud.plays)}）`);
    await ctx.close();
  }

  if (want(2)) {
    console.log('2 不該算的');
    {
      // 瀏覽器名稱跟真手機一樣，只差自稱 webdriver
      const { ctx, cloud } = await newCtx({ human: false });
      for (const page of PAGES) await visit(ctx, page, { at: T1, wait: 600 });
      ok(!Object.keys(cloud.plays).length, `自動測試的瀏覽器不算（${JSON.stringify(cloud.plays)}）`);
      await ctx.close();
    }
    for (const [name, ua] of [
      ['Googlebot', 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
      ['連結預覽', 'facebookexternalhit/1.1;line-poker/1.0'],
    ]) {
      const { ctx, cloud } = await newCtx({ ua });
      await visit(ctx, PAGES[0], { at: T1, wait: 600 });
      await visit(ctx, PAGES[3], { at: T1, wait: 600 });
      ok(!Object.keys(cloud.plays).length, `${name} 不算（${JSON.stringify(cloud.plays)}）`);
      ok(cloud.signUps === 0, `${name} 不會被開匿名帳號`);
      await ctx.close();
    }
    {
      const { ctx, cloud } = await newCtx();
      const a = await visit(ctx, PAGES[2], { at: T1, query: '?mock=solo', wait: 700 });
      ok(!cloud.plays.tugv, `拔河假資料模式不算（${JSON.stringify(cloud.plays)}）`);
      ok(!a.errs.length, `拔河假資料模式沒有錯誤：${a.errs}`);
      await ctx.close();
    }
  }

  if (want(3)) {
    console.log('3 自己人');
    const { ctx, cloud } = await newCtx();
    const a = await visit(ctx, PAGES[0], { at: T1, query: '?staff=1' });
    const st = await a.p.evaluate(() => ({ flag: localStorage.getItem('sasa-mini-staff'), search: location.search, toast: (document.querySelector('[role=status]') || {}).textContent || '' }));
    ok(st.flag === '1', '開過 ?staff=1 這支裝置就記成自己人');
    ok(st.search === '', `網址上的 staff 參數會拿掉（${st.search}）`);
    ok(/不列入統計/.test(st.toast), `有提示：${st.toast}`);
    await a.p.click('#btn-start');
    await a.p.waitForSelector('#scr-round:not([hidden])');
    await a.p.evaluate(() => { const G = window.__laundry; G.results = [{ score: 90, dry: 5, total: 5, time: 4, beatRain: true }, { score: 80, dry: 4, total: 5, time: 5, beatRain: true }, { score: 85, dry: 4, total: 5, time: 5, beatRain: true }]; G.showResult(); });
    await a.p.waitForTimeout(600);
    const b = await visit(ctx, PAGES[3], { at: T1 });
    const c = await visit(ctx, PAGES[2], { at: T1 });
    ok(!Object.keys(cloud.plays).length, `自己人進站、按開始、玩完都不記（${JSON.stringify(cloud.plays)}）`);
    // 帶著別的參數一起來：別的參數要留著
    const d = await visit(ctx, PAGES[0], { at: T1, query: '?from=a&s=83&staff=1' });
    ok((await d.p.evaluate(() => location.search)) === '?from=a&s=83', '只拿掉 staff，朋友戰帖的參數留著');
    ok((await d.p.evaluate(() => { const e = document.getElementById('dare'); return e && !e.hidden; })), '戰帖照樣顯示');
    // 取消
    const e = await visit(ctx, PAGES[3], { at: T1, query: '?staff=0#rally' });
    const st2 = await e.p.evaluate(() => ({ flag: localStorage.getItem('sasa-mini-staff'), url: location.pathname + location.search + location.hash, toast: (document.querySelector('[role=status]') || {}).textContent || '' }));
    ok(st2.flag === null && st2.url === '/mini/#rally', `?staff=0 取消，網址清乾淨、# 後面留著（${st2.flag} ${st2.url}）`);
    ok(/會列入統計/.test(st2.toast), `取消也有提示：${st2.toast}`);
    ok(cloud.plays.hubv === 1, `取消以後就照一般訪客算（${JSON.stringify(cloud.plays)}）`);
    for (const x of [a, b, c, d, e]) ok(!x.errs.length, `沒有錯誤：${x.errs}`);
    await ctx.close();
  }

  if (want(4)) {
    console.log('4 背景分頁');
    const { ctx, cloud } = await newCtx({ init: () => {
      let vis = 'hidden';
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => vis, configurable: true });
      window.__show = (v) => { vis = v; document.dispatchEvent(new Event('visibilitychange')); };
    } });
    const a = await visit(ctx, PAGES[3], { at: T1 });
    ok(!cloud.plays.hubv, '分頁在背景還沒被看到，不記');
    await a.p.evaluate(() => window.__show('hidden')); await a.p.waitForTimeout(300);
    ok(!cloud.plays.hubv, '還是背景，不記');
    await a.p.evaluate(() => window.__show('visible')); await a.p.waitForTimeout(600);
    ok(cloud.plays.hubv === 1, `切回來才記（${cloud.plays.hubv}）`);
    await a.p.evaluate(() => { window.__show('hidden'); window.__show('visible'); }); await a.p.waitForTimeout(500);
    ok(cloud.plays.hubv === 1, '之後切來切去不重複記');
    ok(!a.errs.length, `沒有錯誤：${a.errs}`);
    await ctx.close();
  }

  if (want(5)) {
    console.log('5 連不上雲端');
    const cloud = fakeCloud(); cloud.down = true;
    const { ctx } = await newCtx({ cloud });
    const a = await visit(ctx, PAGES[0], { at: T1, wait: 1200 });
    ok(!cloud.plays.laundryv && !(await seen(a.p)).laundry, '連不上就沒記到，也不會當成今天算過了');
    ok(await a.p.evaluate(() => !document.getElementById('scr-title').hidden && !!document.getElementById('btn-start')), '頁面照常，開始鍵在');
    ok(!a.errs.length, `沒有錯誤：${a.errs}`);
    cloud.down = false;
    const b = await visit(ctx, PAGES[0], { at: T1 });
    ok(cloud.plays.laundryv === 1 && (await seen(b.p)).laundry === '20261224', `雲端回來後下次進站補記（${JSON.stringify(cloud.plays)}）`);
    await ctx.close();
  }

  if (want(6)) {
    console.log('6 手快的人');
    const { ctx, cloud } = await newCtx();
    // 匿名登入故意拖到 2.5 秒（比開場動畫久），按開始的時候進站計數那一次登入一定還沒回來，兩邊就會同時在等身分證明
    await ctx.route(/identitytoolkit\.googleapis\.com/, async (route) => { await sleep(2500); await route.fallback(); });
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date(T1));
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(`${BASE}laundry/`);
    await p.waitForFunction(PAGES[0].ready);
    await p.click('#btn-start');
    ok(cloud.signUps === 0, '按開始的時候登入還沒回來（這段才驗得到東西）');
    await p.waitForTimeout(3800);
    ok(cloud.plays.laundryv === 1 && cloud.plays.laundry === 1, `進站和開始各一筆（${JSON.stringify(cloud.plays)}）`);
    ok(cloud.signUps === 1, `只開一個匿名帳號（${cloud.signUps}）`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `\n有 ${fails.length} 項沒過：\n- ${fails.join('\n- ')}` : '\n全部通過');
  process.exit(fails.length ? 1 : 0);
})();
