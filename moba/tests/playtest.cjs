// 瀏覽器試玩：先在 coop 根目錄開 python3 -m http.server 8765，再跑 node moba/tests/playtest.cjs [截圖資料夾]
// 換埠：PORT=8772 node moba/tests/playtest.cjs（或 URL0=http://… 指定整個網址）
// 走過：標題 → 選英雄 → 開打 → 新手教學卡 → 用真人手速點商店買東西 → 右鍵快買 → 點背包吃果子 → 被沙堡盯上的提醒 → 快轉 3 分鐘 → 手機橫拿
//
// 「真人手速」＝滑鼠按下去 0.1 秒左右才放開。Playwright 的 click() 是瞬間按放，測不出
// 「畫面每 0.1 秒重畫、按鈕在按下和放開之間被換掉，所以怎麼點都沒反應」這種毛病（2026-12-22 商店就是這樣壞的）。
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/moba-shots';
require('fs').mkdirSync(out, { recursive: true });
const URL0 = process.env.URL0 || `http://localhost:${process.env.PORT || 8765}/moba/`;
let fails = 0;
const ok = (c, n, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' ' + x)); if (!c) fails++; };
const watch = (p, errs, tag = '') => { p.on('pageerror', (e) => errs.push(tag + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(tag + m.text()); }); };
const ready = (p) => p.waitForFunction(() => window.__moba && __moba.sess && __moba.sess.me && __moba.R, null, { timeout: 20000 });
// 按住 ms 毫秒再放開
async function humanClick(p, sel, ms = 120, button = 'left') {
  const r = await p.evaluate((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel);
  await p.mouse.move(r[0], r[1]); await p.mouse.down({ button }); await p.waitForTimeout(ms); await p.mouse.up({ button });
  await p.waitForTimeout(260);
}
const gold = (p) => p.evaluate(() => Math.floor(__moba.sess.me.gold));
// 快轉 sec 秒（直接跑規則）
const ff = (p, sec) => p.evaluate((sec) => { const s = __moba.sess; for (let i = 0; i < sec * 30 && !s.V.over; i++) { s.tick(1 / 30); s.takeEvents(); } }, sec);
// 教學卡有沒有蓋到自己的英雄（英雄腳下往上約 110）
const guideOverHero = (p) => p.evaluate(() => {
  const g = document.querySelector('#guide'); if (!g) return null;
  const r = g.getBoundingClientRect(), me = __moba.sess.me, [x, y] = __moba.R.toScreen(me.x, me.y);
  return !(x + 45 < r.left || x - 45 > r.right || y < r.top || y - 110 > r.bottom);
});

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---------- 電腦：第一次玩 ----------
  console.log('標題到開打');
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  watch(p, errs);
  await p.goto(URL0);
  await p.waitForSelector('#m-solo', { state: 'visible' });
  await p.waitForTimeout(600);
  ok(await p.isVisible('#m-solo') && await p.isVisible('#m-online') && await p.isVisible('#m-help'), '標題有「對電腦、連線、怎麼玩」');
  await p.screenshot({ path: out + '/01_標題.png' });
  await p.click('#m-solo');
  await p.waitForSelector('#pick', { state: 'visible' });
  await p.click('#heroes .hero[data-k="mimi"]');
  ok((await p.textContent('#hinfo')).includes('米米'), '選英雄會顯示介紹');
  await p.screenshot({ path: out + '/02_選英雄.png' });
  await p.click('#pick-go');
  await ready(p);
  await p.waitForTimeout(900);
  ok(await p.evaluate(() => __moba.sess.me.key) === 'mimi', '開打：我是米米');
  ok(await p.isVisible('#guide') && (await p.textContent('#guide small')).includes('1／7'), '第一次玩有新手教學卡');
  ok(await guideOverHero(p) === false, '教學卡沒有蓋住自己的英雄');
  await p.screenshot({ path: out + '/03_開場.png' });

  console.log('商店（真人手速）');
  await humanClick(p, '#b-shop');
  ok(await p.isVisible('#shop'), '點右上角「商店」打開');
  await humanClick(p, '#shop-list .it[data-id="fruit"]');
  ok(await p.isVisible('#shop-detail .buy') && !(await p.isDisabled('#shop-detail .buy')), '點清單出現「買下來」');
  await p.evaluate(() => { document.querySelector('#shop-detail .buy').__same = 1; });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('#shop-detail .buy').__same === 1), '「買下來」按鈕放著不動時不會被整顆換掉');
  let bought = 0; const holds = [70, 110, 150, 200];
  for (const ms of holds) { const g0 = await gold(p); await humanClick(p, '#shop-detail .buy', ms); if (await gold(p) < g0) bought++; }
  ok(bought === holds.length, `按住 0.07～0.2 秒再放開，${holds.length} 次都買得到`, `只買到 ${bought} 次`);
  { const g0 = await gold(p); await humanClick(p, '#shop-list .it[data-id="tea"]', 110, 'right'); ok(await gold(p) < g0, '清單上按右鍵直接買'); }
  // 連點：買完一杯馬上再點，按鈕不能在兩次點擊之間被換掉
  {
    await humanClick(p, '#shop-list .it[data-id="tea"]');
    const n0 = await p.evaluate(() => __moba.sess.me.items.find((i) => i.id === 'tea').n);
    const r = await p.evaluate(() => { const q = document.querySelector('#shop-detail .buy').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    await p.mouse.move(r[0], r[1]);
    for (let i = 0; i < 3; i++) { await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up(); await p.waitForTimeout(70); }
    await p.waitForTimeout(350);
    const n1 = await p.evaluate(() => __moba.sess.me.items.find((i) => i.id === 'tea').n);
    ok(n1 - n0 === 3, '連點 3 下買到 3 杯精力茶', `買到 ${n1 - n0} 杯`);
  }
  ok((await p.textContent('#guide small')).includes('2／7'), '買了東西，教學跳到第 2 步');
  await p.screenshot({ path: out + '/04_商店.png' });
  await p.keyboard.press('Escape');
  if (await p.isVisible('#shop')) await humanClick(p, '#b-shop');
  ok(!(await p.isVisible('#shop')), '商店關得掉');

  console.log('背包');
  await p.evaluate(() => { const me = __moba.sess.me; me.hp = me.maxHp * 0.4; });
  const n0 = await p.evaluate(() => __moba.sess.me.items.find((i) => i.id === 'fruit').n);
  await humanClick(p, '#items .slot:not(.empty)', 130);
  ok(await p.evaluate(() => (__moba.sess.me.items.find((i) => i.id === 'fruit') || { n: 0 }).n) === n0 - 1, '點背包的回血果子會吃掉一顆');

  console.log('沙堡提醒');
  await p.waitForTimeout(1200);
  await ff(p, 15);
  await p.evaluate(() => { const a = __moba, me = a.sess.me, tw = a.sess.V.ents.find((e) => e.kind === 'tower' && e.team === 1 && e.lane === 'mid' && e.tier === 't1'); me.hp = me.maxHp; me.x = tw.x - 240; me.y = tw.y + 240; me.order = null; me.path = []; a.R.cam.x = me.x; a.R.cam.y = me.y; });
  await p.waitForFunction(() => { const t = document.querySelector('.toastline'); return t && !t.hidden && t.textContent.includes('沙堡'); }, null, { timeout: 5000 }).catch(() => {});
  ok(await p.evaluate(() => { const t = document.querySelector('.toastline'); return !!t && !t.hidden && t.textContent.includes('沙堡'); }), '一個人闖進敵方沙堡的紅圈會跳提醒');
  await p.screenshot({ path: out + '/05_沙堡提醒.png' });

  console.log('快轉 3 分鐘');
  await ff(p, 180);
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => __moba.sess.V.heroes.every((h) => Number.isFinite(h.x) && Number.isFinite(h.hp))), '10 位英雄的位置和血量都正常');
  ok(await p.evaluate(() => __moba.sess.V.t) > 190, '時間有在走', String(await p.evaluate(() => __moba.sess.V.t)));
  await p.screenshot({ path: out + '/06_三分鐘後.png' });
  await p.close();

  // ---------- 手機橫拿 ----------
  console.log('手機橫拿');
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const m = await ctx.newPage();
  watch(m, errs, '手機：');
  await m.goto(URL0 + '?play&hero=sasa&touch');
  await ready(m);
  await m.waitForTimeout(900);
  ok(await m.isVisible('#joy') && await m.isVisible('#t-atk'), '有搖桿和「打」');
  ok(await guideOverHero(m) === false, '教學卡沒有蓋住自己的英雄');
  await m.tap('#b-shop');
  await m.waitForTimeout(300);
  await m.tap('#shop-list .it[data-id="fruit"]');
  await m.waitForTimeout(300);
  { const g0 = await gold(m); await m.tap('#shop-detail .buy'); await m.waitForTimeout(300); ok(await gold(m) < g0, '手指點「買下來」買得到'); }
  await m.screenshot({ path: out + '/07_手機商店.png' });
  await ctx.close();

  ok(!errs.length, '全程沒有錯誤訊息', errs.slice(0, 4).join(' ｜ '));
  await b.close();
  console.log(fails ? `\n${fails} 項沒過` : '\n全部通過');
  process.exit(fails ? 1 : 0);
})();
