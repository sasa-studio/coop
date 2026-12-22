// 瀏覽器試玩：先在 coop 根目錄開 python3 -m http.server 8765，再跑 node rts/tests/playtest.cjs [截圖資料夾]
// 換埠：PORT=8772 node rts/tests/playtest.cjs（或 URL0=http://… 指定整個網址）
// 走過：標題 → 對戰電腦設定 → 開打 → 滑鼠框選、右鍵採集、點資源看卡片、英雄技能 → 圖鑑 → 劇情第 1 章 → 兩個分頁連線對戰 → 手機直向
const { chromium, devices } = require('playwright');
const out = process.argv[2] || '/tmp/rts-shots';
require('fs').mkdirSync(out, { recursive: true });
const URL0 = process.env.URL0 || `http://localhost:${process.env.PORT || 8765}/rts/`;
let fails = 0;
const ok = (c, n, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' ' + x)); if (!c) fails++; };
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
  await B.screenshot({ path: out + '/08_連線朋友畫面.png' });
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
  await m.screenshot({ path: out + '/09_手機直向.png' });
  await m.setViewportSize({ width: 844, height: 390 });
  await m.waitForTimeout(400);
  await m.evaluate(() => { const G = __rts.G; __rts.sel([G.players[0].heroId]); });
  await m.waitForTimeout(300);
  await m.screenshot({ path: out + '/10_手機橫向.png' });
  ok((await m.textContent('#t-hero')) === '呱滴', '手機：英雄按鈕寫呱滴');
  await m.close();

  ok(!errs.length, '沒有錯誤訊息', errs.join('\n'));
  await b.close();
  console.log(fails ? `\n${fails} 項沒過` : '\n全部過');
  process.exit(fails ? 1 : 0);
})();
