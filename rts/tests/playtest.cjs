// 瀏覽器試玩：先在 coop 根目錄開 python3 -m http.server 8765，再跑 node rts/tests/playtest.cjs [截圖資料夾]
// 換埠：PORT=8772 node rts/tests/playtest.cjs（或 URL0=http://… 指定整個網址）
// 走過：標題 → 對戰電腦設定 → 開打 → 滑鼠框選、右鍵採集、點資源看卡片、英雄技能 → 圖鑑 → 劇情第 1 章
//       → 介面（真人手速按按鈕、基地總覽）→ 兩個分頁連線對戰 → 手機直向與橫向
const { chromium, devices } = require('playwright');
const out = process.argv[2] || '/tmp/rts-shots';
require('fs').mkdirSync(out, { recursive: true });
const URL0 = process.env.URL0 || `http://localhost:${process.env.PORT || 8765}/rts/`;
let fails = 0;
const ok = (c, n, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' ' + x)); if (!c) fails++; };
// 真人按滑鼠：按下去大約 0.1 秒才放開。Playwright 的 click() 是瞬間按放，
// 「按住的那一下按鈕被換成新的一顆，所以沒點到」這種毛病它測不出來，所以介面一律用這個點
const humanClick = async (pg, sel, hold = 130, during = null) => {
  const r = await pg.evaluate((q) => { const el = document.querySelector(q); if (!el) return null; const b = el.getBoundingClientRect(); return b.width ? [b.left + b.width / 2, b.top + b.height / 2] : null; }, sel);
  if (!r) return false;
  await pg.mouse.move(r[0], r[1]); await pg.waitForTimeout(60);
  await pg.mouse.down();
  if (during) await during();
  await pg.waitForTimeout(hold);
  await pg.mouse.up();
  return true;
};
const watch = (p, errs, tag = '') => { p.on('pageerror', (e) => errs.push(tag + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(tag + m.text()); }); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---------- 對戰電腦 ----------
  console.log('對戰電腦');
  const p = await b.newPage({ viewport: { width: 1366, height: 800 } });
  watch(p, errs);
  await p.goto(URL0);
  await p.waitForTimeout(1500);
  ok(await p.isVisible('#m-skirm') && await p.isVisible('#m-camp') && await p.isVisible('#m-online'), '標題有四個模式');
  await p.screenshot({ path: out + '/01_標題.png' });
  await p.click('#m-skirm');
  await p.click('#su-me .fc[data-f="forest"]');
  await p.click('#su-opp .fc[data-f="wind"]');
  ok((await p.textContent('#su-me-d')).includes('黑熊森林'), '選陣營會顯示特長');
  await p.screenshot({ path: out + '/02_選陣營.png' });
  await p.click('#su-go');
  await p.waitForFunction(() => window.__rts && __rts.state === 'play');
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => __rts.G.players.map((P) => P.faction).join()) === 'forest,wind', '開打：我是黑熊森林、對手風之山谷');
  const toScreen = (wx, wy) => p.evaluate(([wx, wy]) => { const V = __rts.V; return [(wx - V.x) * V.zoom, (wy - V.y) * V.zoom]; }, [wx, wy]);
  const ws = await p.evaluate(() => { const G = __rts.G; return G.list.filter((e) => e.team === 0 && e.type === 'forest_worker').map((w) => [w.x, w.y]); });
  const xs = ws.map((w) => w[0]), ys = ws.map((w) => w[1]);
  const [ax, ay] = await toScreen(Math.min(...xs) - 30, Math.min(...ys) - 50);
  const [bx, by] = await toScreen(Math.max(...xs) + 30, Math.max(...ys) + 20);
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(bx, by, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => __rts.V.sel.size) === 3, '滑鼠框選 3 個炭丸工');
  const bush = await p.evaluate(() => { const G = __rts.G; const w = G.list.find((e) => e.team === 0 && e.type === 'forest_worker'); const r = G.list.filter((e) => e.type === 'cactus').sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0]; return [r.x, r.y - 6]; });
  const [cx, cy] = await toScreen(...bush);
  await p.mouse.click(cx, cy, { button: 'right' });
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => __rts.G.list.filter((e) => e.team === 0 && e.order && e.order.res === 'food').length) === 3, '右鍵點果叢：三個都去採果子');
  // 滑鼠停在資源上有名牌、點下去有資訊卡
  await p.mouse.move(cx, cy); await p.waitForTimeout(250);
  ok(await p.isVisible('#hovertag') && (await p.textContent('#hovertag')).includes('果'), '滑鼠停在果叢上顯示名牌', await p.textContent('#hovertag'));
  await p.mouse.click(cx, cy); await p.waitForTimeout(250);
  const info = await p.textContent('#info');
  ok(info.includes('採了得到') && info.includes('果子'), '點果叢：卡片寫採了得到果子', info.slice(0, 60));
  await p.screenshot({ path: out + '/03_點資源.png' });
  // 英雄
  await p.keyboard.press('h'); await p.waitForTimeout(250);
  ok((await p.textContent('#info')).includes('呼嚕'), 'H 選到英雄呼嚕');
  await p.keyboard.press('q'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __rts.G.players[0].skillReadyAt > __rts.G.t), 'Q 放出英雄技能、進入冷卻');
  await p.screenshot({ path: out + '/04_英雄.png' });
  // 敵方也能點開看
  await p.evaluate(() => { const G = __rts.G; const e = G.list.find((x) => x.team === 1 && x.type === 'tower'); G.players[0].explored.fill(1); __rts.sel([e.id]); });
  await p.waitForTimeout(250);
  ok((await p.textContent('#info')).includes('對手'), '點對手的建築會標示「對手」');
  // 圖鑑
  await p.keyboard.press('p');
  await p.click('#p-codex'); await p.waitForTimeout(300);
  await p.click('#codex [data-f="pond"]'); await p.waitForTimeout(200);
  const cx2 = await p.textContent('#codex .cx-body');
  ok(cx2.includes('呱滴') && cx2.includes('科技樹') && cx2.includes('蝌蚪'), '圖鑑：荷花池的英雄、小兵、科技樹');
  await p.screenshot({ path: out + '/05_圖鑑.png' });
  await p.click('#codex [data-close]');
  await p.click('#p-title'); await p.waitForTimeout(300);

  // ---------- 劇情 ----------
  console.log('劇情闖關');
  await p.click('#m-camp');
  ok(await p.evaluate(() => document.querySelectorAll('#camp-list .ch:not(.lock)').length) >= 1, '劇情章節列表');
  await p.click('.ch[data-id="1"]');
  await p.waitForTimeout(300);
  ok(await p.isVisible('#story'), '開場對話');
  await p.screenshot({ path: out + '/06_劇情對話.png' });
  for (let i = 0; i < 6 && await p.isVisible('#story'); i++) { await p.click('#st-next'); await p.waitForTimeout(120); }
  await p.waitForFunction(() => __rts.state === 'play');
  ok((await p.textContent('#goal-t')).includes('果'), '第 1 章教學任務 1');
  await p.evaluate(() => { const G = __rts.G; const w = G.list.find((e) => e.team === 0 && e.type === 'sand_worker'); const r = G.list.filter((e) => e.type === 'cactus').sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0]; __rts.issue({ c: 'smart', ids: [w.id], x: r.x, y: r.y, t: r.id }); });
  await p.waitForTimeout(600);
  ok((await p.textContent('#goal-n')).includes('2'), '完成任務 1 跳到任務 2');
  await p.screenshot({ path: out + '/07_第1章.png' });
  await p.close();

  // ---------- 介面：真人手速 ----------
  console.log('介面（真人手速：按住一下才放開）');
  const q = await b.newPage({ viewport: { width: 1366, height: 768 } });
  watch(q, errs, '介面 ');
  await q.goto(URL0 + '?mode=skirmish&f=sand&opp=forest&diff=easy');
  await q.waitForFunction(() => window.__rts && __rts.state === 'play');
  await q.waitForTimeout(700);
  const selInfo = () => q.evaluate(() => { const G = __rts.G; return [...__rts.V.sel].map((id) => { const e = G.list.find((x) => x.id === id); return e ? e.type : '?'; }); });
  const ov = await q.evaluate(() => ({ ov: document.querySelector('#info').classList.contains('ov'), n: [...document.querySelectorAll('#info .qk')].filter((x) => !x.hidden).length, hid: getComputedStyle(document.querySelector('#cmds')).visibility === 'hidden', text: document.querySelector('#info').textContent }));
  ok(ov.ov && ov.n >= 4 && ov.text.includes('工人 3') && ov.text.includes('隊伍 0'), '沒選東西時，下面是基地總覽（主堡、工人、隊伍、英雄）', JSON.stringify(ov));
  ok(ov.hid, '沒有指令可按的時候，不留一個空盒子');
  await q.screenshot({ path: out + '/08_基地總覽.png' });
  await humanClick(q, '#info [data-quick="tower"]'); await q.waitForTimeout(250);
  ok((await selInfo()).join() === 'tower', '總覽點主堡：選到沙漏塔', (await selInfo()).join());
  ok(await q.evaluate(() => getComputedStyle(document.querySelector('#cmds')).visibility !== 'hidden' && !!document.querySelector('#cmds .cb[aria-label^="訓練"]')), '選到主堡，指令鈕出現');
  // 連按 4 下訓練工人（每下都按住 0.14 秒）
  const queueLen = () => q.evaluate(() => { const G = __rts.G; return G.list.find((e) => e.team === 0 && e.type === 'tower').queue.length; });
  await q.evaluate(() => { __rts.G.players[0].res.food = 2000; });
  await q.waitForTimeout(150);
  for (let i = 0; i < 4; i++) { await humanClick(q, '#cmds .cb[aria-label^="訓練"]', 140); await q.waitForTimeout(220); }
  ok(await queueLen() === 4, '用真人手速連按 4 下訓練：排了 4 個', '排了 ' + await queueLen());
  // 按住的那一下，按鈕內容剛好換掉（果子不夠又夠了），放開還是要算點到
  const sameEl = await q.evaluate(() => { window.__cb0 = document.querySelector('#cmds .cb[aria-label^="訓練"]'); return true; });
  await humanClick(q, '#cmds .cb[aria-label^="訓練"]', 60, async () => {
    await q.evaluate(() => { __rts.G.players[0].res.food = 0; }); await q.waitForTimeout(220);
    await q.evaluate(() => { __rts.G.players[0].res.food = 2000; }); await q.waitForTimeout(220);
  });
  await q.waitForTimeout(200);
  ok(sameEl && await q.evaluate(() => window.__cb0 === document.querySelector('#cmds .cb[aria-label^="訓練"]')), '按鈕是同一顆，內容變了也不會被換掉');
  ok(await queueLen() === 5, '按住時按鈕內容剛好更新，放開還是算點到', '排了 ' + await queueLen());
  // 總覽的其他快捷鈕
  await q.evaluate(() => __rts.sel([])); await q.waitForTimeout(200);
  await humanClick(q, '#info [data-quick="workers"]'); await q.waitForTimeout(250);
  ok((await selInfo()).join() === 'sand_worker,sand_worker,sand_worker', '總覽點「工人」：三個工人都選到', (await selInfo()).join());
  // 多選時下面的小頭像：按下去就只選那一個
  await humanClick(q, '#info .gi'); await q.waitForTimeout(250);
  ok((await selInfo()).join() === 'sand_worker', '多選時點小頭像：只選那一個', (await selInfo()).join());
  await q.evaluate(() => __rts.sel([])); await q.waitForTimeout(200);
  await humanClick(q, '#info [data-quick="army"]'); await q.waitForTimeout(250);
  ok((await selInfo()).length === 0 && (await q.textContent('#toasts')).includes('還沒有小兵'), '還沒有小兵時點「隊伍」：提示先蓋營房，不會亂選', (await selInfo()).join() + ' / ' + await q.textContent('#toasts'));
  await humanClick(q, '#info [data-quick="hero"]'); await q.waitForTimeout(250);
  ok((await selInfo()).join() === 'hero_sasa', '總覽點「沙沙」：選到英雄', (await selInfo()).join());
  // 頭像要整個在框裡（以前建築頭像被裁掉一半）
  await q.evaluate(() => { const G = __rts.G; __rts.sel([G.list.find((e) => e.team === 0 && e.type === 'tower').id]); }); await q.waitForTimeout(250);
  const pf = await q.evaluate(() => { const f = document.querySelector('#info .pf'), im = f && f.querySelector('img,canvas'); if (!im) return null; const a = f.getBoundingClientRect(), c = im.getBoundingClientRect(); return { in: c.left >= a.left - 1 && c.right <= a.right + 1 && c.top >= a.top - 1 && c.bottom <= a.bottom + 1, w: Math.round(c.width), h: Math.round(c.height) }; });
  ok(pf && pf.in && pf.w > 30, '資訊卡的頭像整個在框裡', JSON.stringify(pf));
  await q.close();

  // ---------- 連線 ----------
  console.log('連線對戰（同一台電腦兩個分頁）');
  const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } });
  const A = await ctx.newPage(), B = await ctx.newPage();
  watch(A, errs, 'A '); watch(B, errs, 'B ');
  await A.goto(URL0 + '?local'); await B.goto(URL0 + '?local');
  await A.waitForTimeout(1200);
  await A.click('#m-online'); await A.click('#on-me .fc[data-f="sand"]'); await A.click('#net-host'); await A.waitForTimeout(400);
  const code = (await A.textContent('#net-code')).trim();
  ok(/^[A-Z0-9]{4}$/.test(code), '開房間拿到 4 碼房號', code);
  await B.click('#m-online'); await B.click('#on-me .fc[data-f="wind"]'); await B.fill('#net-in', code); await B.click('#net-go');
  await A.waitForFunction(() => __rts.state === 'play', null, { timeout: 10000 });
  await B.waitForFunction(() => __rts.state === 'play', null, { timeout: 10000 });
  for (const q of [A, B]) await q.evaluate(() => { const G = __rts.G; const tw = G.list.find((e) => e.team === G.me && e.type === 'tower'); __rts.issue({ c: 'train', bid: tw.id, u: 'worker' }); });
  await A.waitForTimeout(5000);
  const st = await Promise.all([A, B].map((q) => q.evaluate(() => ({ me: __rts.G.me, k: __rts.NET.ls.tick, f: __rts.G.players.map((P) => P.res.food).join(), d: __rts.NET.ls.desync }))));
  ok(st[0].me === 0 && st[1].me === 1, '房主是第 1 方、朋友是第 2 方');
  ok(st[0].f === '150,150' && st[1].f === '150,150' && !st[0].d && !st[1].d, '兩邊各練一個工人，兩邊畫面同步', JSON.stringify(st));
  await B.screenshot({ path: out + '/09_連線朋友畫面.png' });
  await B.close();
  await A.waitForTimeout(13500);
  ok(await A.evaluate(() => __rts.G.players[1].ctrl === 'ai' && __rts.state === 'play'), '朋友斷線：電腦接手，房主可以繼續玩');
  await ctx.close();

  // ---------- 手機 ----------
  console.log('手機');
  const m = await b.newPage({ ...devices['iPhone 13'] });
  watch(m, errs, '手機 ');
  await m.goto(URL0 + '?mode=skirmish&f=pond&opp=sand&diff=easy');
  await m.waitForFunction(() => window.__rts && __rts.state === 'play');
  await m.waitForTimeout(600);
  const box = (sel) => m.evaluate((q) => { const el = document.querySelector(q); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none' }; }, sel);
  const vw = () => m.evaluate(() => [innerWidth, innerHeight]);
  // 直拿會先建議轉橫，按「直著玩也可以」就繼續
  ok(await m.isVisible('#rotate'), '手機直拿：先建議轉橫');
  await m.screenshot({ path: out + '/10_手機直向_提示.png' });
  const rk = await box('#rotate-ok');
  await m.touchscreen.tap(rk.x + rk.w / 2, rk.y + rk.h / 2); await m.waitForTimeout(250);
  ok(!(await m.isVisible('#rotate')), '手機直拿：按「直著玩也可以」就能繼續');
  // 直拿：資訊卡要有寬度（以前被擠到剩 24 px，字全部看不到）
  let ib = await box('#info'), [W, H] = await vw();
  ok(ib && ib.w > W * 0.6 && ib.vis, '手機直拿：資訊卡看得到', JSON.stringify(ib));
  ok((await m.textContent('#info')).includes('工人 3'), '手機直拿：沒選東西時有基地總覽');
  await m.screenshot({ path: out + '/10_手機直向.png' });
  await m.evaluate(() => { const G = __rts.G; __rts.sel([G.list.find((e) => e.team === 0 && e.type === 'tower').id]); });
  await m.waitForTimeout(300);
  const cb = await box('#cmds .cb[aria-label^="訓練"]'); ib = await box('#info');
  ok(cb && cb.vis && cb.w >= 40 && cb.h >= 36 && cb.x >= 0 && cb.x + cb.w <= W && cb.y + cb.h <= H, '手機直拿：指令鈕在畫面裡、手指按得到（40 px 以上）', JSON.stringify(cb));
  ok(ib && ib.w > W * 0.6, '手機直拿：選了東西資訊卡還是看得到', JSON.stringify(ib));
  await m.touchscreen.tap(cb.x + cb.w / 2, cb.y + cb.h / 2); await m.waitForTimeout(300);
  ok(await m.evaluate(() => { const G = __rts.G; return G.list.find((e) => e.team === 0 && e.type === 'tower').queue.length; }) === 1, '手機直拿：手指點訓練，排進去 1 個');
  await m.screenshot({ path: out + '/10_手機直向_選主堡.png' });
  // 橫拿：下面的面板不能吃掉太多畫面
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForTimeout(400);
  const hud = await box('#hud'); [W, H] = await vw();
  ok(hud && hud.h <= H * 0.3, '手機橫拿：下面的面板不超過畫面三成', JSON.stringify(hud));
  const cb2 = await box('#cmds .cb[aria-label^="訓練"]');
  ok(cb2 && cb2.vis && cb2.w >= 40 && cb2.x + cb2.w <= W && cb2.y + cb2.h <= H, '手機橫拿：指令鈕在畫面裡', JSON.stringify(cb2));
  await m.evaluate(() => { const G = __rts.G; __rts.sel([G.players[0].heroId]); });
  await m.waitForTimeout(300);
  await m.screenshot({ path: out + '/11_手機橫向.png' });
  ok((await m.textContent('#t-hero')) === '呱滴', '手機：英雄按鈕寫呱滴');
  // 任務卡在小螢幕過幾秒自己收起來，不擋畫面
  await m.waitForTimeout(6500);
  ok(await m.evaluate(() => document.querySelector('#goal').classList.contains('min') || document.querySelector('#goal').hidden), '手機：任務卡幾秒後自己收起來');
  await m.close();

  ok(!errs.length, '沒有錯誤訊息', errs.join('\n'));
  await b.close();
  console.log(fails ? `\n${fails} 項沒過` : '\n全部過');
  process.exit(fails ? 1 : 0);
})();
