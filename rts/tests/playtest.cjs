// 瀏覽器試玩：先在 coop 根目錄開 python3 -m http.server 8765，再跑 node rts/tests/playtest.cjs [截圖資料夾]
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/rts-shots';
require('fs').mkdirSync(out, { recursive: true });
let fails = 0;
const ok = (c, n, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' ' + x)); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1366, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/rts/?play');
  await p.waitForFunction(() => window.__rts && window.__rts.G);
  await p.waitForTimeout(600);
  // 共用：快轉模擬
  await p.evaluate(async () => {
    const S = await import('/rts/js/sim.js');
    window.__S = S;
    window.ff = (sec) => { const G = __rts.G; for (let i = 0; i < sec * 30 && !G.over; i++) S.step(G, 1 / 30); };
    window.mine = (t) => __rts.G.list.filter((e) => !e.dead && e.team === 0 && e.type === t);
    window.nearest = (t, x, y) => __rts.G.list.filter((e) => !e.dead && e.type === t).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  });
  // 1. 用滑鼠：框選工人，右鍵點果叢
  const tw = await p.evaluate(() => { const t = mine('tower')[0]; return { x: t.x, y: t.y }; });
  const toScreen = (wx, wy) => p.evaluate(([wx, wy]) => { const V = __rts.V; return [(wx - V.x) * V.zoom, (wy - V.y) * V.zoom]; }, [wx, wy]);
  const ws = await p.evaluate(() => mine('worker').map((w) => [w.x, w.y]));
  const xs = ws.map((w) => w[0]), ys = ws.map((w) => w[1]);
  const [ax, ay] = await toScreen(Math.min(...xs) - 30, Math.min(...ys) - 50);
  const [bx, by] = await toScreen(Math.max(...xs) + 30, Math.max(...ys) + 20);
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(bx, by, { steps: 6 }); await p.mouse.up();
  await p.waitForTimeout(200);
  const nsel = await p.evaluate(() => __rts.V.sel.size);
  ok(nsel >= 3, '框選到倉鼠工（和旁邊的沙沙）', nsel);
  const bush = await p.evaluate(() => { const c = nearest('cactus', mine('tower')[0].x, mine('tower')[0].y); return [c.x, c.y - 10]; });
  const [cx, cy] = await toScreen(...bush);
  await p.mouse.click(cx, cy, { button: 'right' });
  await p.waitForTimeout(3500);
  ok(await p.evaluate(() => mine('worker').every((w) => w.order && w.order.type === 'gather')), '右鍵點果叢＝去採集');
  await p.screenshot({ path: out + '/01_採集.png' });
  // 2. 按 Q 蓋小窩（用按鍵＋點地面）
  await p.keyboard.press('q');
  const [hx, hy] = await toScreen(tw.x + 220, tw.y + 40);
  await p.mouse.move(hx, hy); await p.waitForTimeout(250);
  await p.screenshot({ path: out + '/02_放建築.png' });
  await p.mouse.click(hx, hy);
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => __rts.G.list.some((e) => !e.dead && e.type === 'house')), '按 Q 後點地面放了小窩');
  await p.waitForTimeout(4000);
  await p.screenshot({ path: out + '/03_施工.png' });
  // 3. 快轉：給資源、蓋營房練兵
  await p.evaluate(() => {
    const G = __rts.G, S = __S; G.res.food += 2000; G.res.wood += 2000; G.res.sand += 1500;
    ff(25);
    const t = mine('tower')[0];
    const w = mine('worker');
    let placed = 0;
    for (let dy = 5; dy < 12 && !placed; dy++) for (let dx = -2; dx < 8 && !placed; dx++) if (S.canPlace(G, 'barracks', t.tx + dx, t.ty + dy)) placed = S.cmdBuild(G, 'barracks', t.tx + dx, t.ty + dy, [w[0].id, w[1].id]);
    for (let dy = -6; dy < 2 && placed && !window.c2; dy++) for (let dx = 6; dx < 12 && !window.c2; dx++) if (S.canPlace(G, 'storage', t.tx + dx, t.ty + dy)) window.c2 = S.cmdBuild(G, 'storage', t.tx + dx, t.ty + dy, [w[2].id]);
    let nh = 0;
    for (let dy = -8; dy < 0 && nh < 4; dy += 2) for (let dx = -6; dx < 4 && nh < 4; dx += 2) if (S.canPlace(G, 'house', t.tx + dx, t.ty + dy)) { S.cmdBuild(G, 'house', t.tx + dx, t.ty + dy, [w[3 + (nh % 2)] ? w[3 + nh % 2].id : w[2].id]); nh++; }
    S.cmdResearch(G, t.id, 'age2');
    for (let i = 0; i < 4; i++) S.cmdTrain(G, t.id, 'worker');
    ff(40);
    const bk = mine('barracks')[0];
    if (bk) { for (let i = 0; i < 3; i++) { S.cmdTrain(G, bk.id, 'spiky'); S.cmdTrain(G, bk.id, 'frog'); } S.cmdRally(G, bk.id, t.x + 200, t.y - 160); }
    ff(45);
  });
  const st = await p.evaluate(() => ({ bk: mine('barracks').filter((b) => b.built >= 1).length, army: mine('spiky').length + mine('frog').length, age: __rts.G.age, pop: __rts.G.pop }));
  ok(st.bk === 1 && st.army >= 3, '營房蓋好、練出兵', JSON.stringify(st));
  ok(st.age === 2, '升到琉璃紀', st.age);
  await p.evaluate(() => { const t = mine('tower')[0]; __rts.V.x = t.x - 500; __rts.V.y = t.y - 330; __rts.sel(mine('spiky').concat(mine('frog')).map((u) => u.id)); });
  await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/04_基地與隊伍.png' });
  // 選營房看指令面板
  await p.evaluate(() => __rts.sel([mine('barracks')[0].id]));
  await p.waitForTimeout(400);
  await p.hover('#cmds .cb[data-i="2"]');
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + '/05_營房面板.png' });
  // 4. 等第一波
  await p.evaluate(() => { const G = __rts.G; G.ai.nextWave = G.t + 3; ff(4); });
  await p.evaluate(() => { const G = __rts.G; const en = G.list.filter((e) => !e.dead && e.team === 1 && e.role === 'wave'); if (en.length) { const c = en[0]; } ff(28); const en2 = G.list.filter((e) => !e.dead && e.team === 1 && e.role === 'wave'); const c = en2[0] || mine('tower')[0]; __rts.V.x = c.x - 600; __rts.V.y = c.y - 360; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: out + '/06_第一波.png' });
  await p.evaluate(() => ff(40));
  const after = await p.evaluate(() => ({ killed: __rts.G.stats.killed, tower: mine('tower').length }));
  ok(after.killed >= 3 && after.tower === 1, '擋住第一波', JSON.stringify(after));
  // 5. 打霉霉大巢
  await p.evaluate(() => {
    const G = __rts.G, S = __S; G.res.food += 3000; G.res.sand += 2000; G.res.wood += 1000;
    const bk = mine('barracks')[0];
    for (let k = 0; k < 2; k++) { S.cmdTrain(G, bk.id, 'bear'); S.cmdTrain(G, bk.id, 'magpie'); S.cmdTrain(G, bk.id, 'frog'); }
    for (const h of mine('house')) void h;
    ff(70);
    const nest = G.list.find((e) => e.type === 'nest');
    const army = G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && e.type !== 'worker').map((u) => u.id);
    S.cmdMove(G, army, nest.x - 300, nest.y + 260, true);
    ff(50);
    __rts.V.x = nest.x - 700; __rts.V.y = nest.y - 260;
  });
  await p.waitForTimeout(700);
  await p.screenshot({ path: out + '/07_進攻霧沼.png' });
  await p.evaluate(() => { const G = __rts.G, S = __S; const nest = G.list.find((e) => e.type === 'nest'); const army = G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && e.type !== 'worker').map((u) => u.id); S.cmdSmart(G, army, nest.x, nest.y, nest.id); S.cmdSkill(G); ff(8); });
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + '/08_打老巢.png' });
  await p.evaluate(() => { const G = __rts.G; const nest = G.list.find((e) => e.type === 'nest'); if (!nest.dead) nest.hp = Math.min(nest.hp, 40); ff(20); });
  await p.waitForTimeout(3200);
  const over = await p.evaluate(() => __rts.G.over);
  ok(over && over.win, '打倒老巢勝利', JSON.stringify(over));
  await p.screenshot({ path: out + '/09_勝利.png' });
  ok(errs.length === 0, '沒有錯誤訊息', errs.join(' | '));
  // 手機直拿
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  m.on('pageerror', (e) => errs.push(e.message));
  await m.goto('http://localhost:8765/rts/'); await m.waitForTimeout(1500);
  await m.screenshot({ path: out + '/10_手機標題.png' });
  await m.goto('http://localhost:8765/rts/?play'); await m.waitForTimeout(1500);
  await m.screenshot({ path: out + '/11_手機遊戲.png' });
  const lm = await b.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await lm.goto('http://localhost:8765/rts/?play'); await lm.waitForTimeout(1500);
  await lm.evaluate(() => __rts.sel(__rts.G.list.filter((e) => e.type === 'worker').map((e) => e.id)));
  await lm.waitForTimeout(400);
  await lm.screenshot({ path: out + '/12_手機橫拿.png' });
  ok(errs.length === 0, '手機也沒有錯誤', errs.join(' | '));
  await b.close();
  console.log(fails ? `${fails} 項失敗` : '全部通過');
  process.exit(fails ? 1 : 0);
})();
