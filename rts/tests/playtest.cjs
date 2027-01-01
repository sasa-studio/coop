// 瀏覽器試玩：先在 coop 根目錄開 python3 -m http.server 8765，再跑 node rts/tests/playtest.cjs [截圖資料夾]
// 換埠：PORT=8772 node rts/tests/playtest.cjs（或 URL0=http://… 指定整個網址）
// 走過：標題 → 對戰電腦設定 → 開打 → 滑鼠框選、右鍵採集、點資源看卡片、英雄技能 → 圖鑑 → 劇情第 1 章
//       → 介面（真人手速按按鈕、基地總覽）→ 鏡頭、點選、暫停選單 → 兩個分頁連線對戰（含版本不同）→ 手機直向與橫向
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
  // 玩到一半回標題：先問一次，按「確定離開」才走
  await p.click('#p-title'); await p.waitForTimeout(750);
  ok(await p.isVisible('#ask') && (await p.textContent('#ask')).includes('要回標題嗎'), '玩到一半按「回標題」：先問一次');
  await p.click('#ask-yes'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __rts.state) === 'title' && await p.isVisible('#m-camp'), '按「確定離開」：回到標題');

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

  // ---------- 鏡頭、點選、暫停選單（GPT 12/22 稽查找到的三項）----------
  console.log('鏡頭、點選、暫停選單');
  const playing = () => window.__rts && __rts.G && __rts.state === 'play';
  // (1) 畫面很慢的電腦：把畫面更新壓到每秒 8 格再按「+」。以前縮放的彈簧一步太大會越彈越遠，戰場整個不見、救不回來
  const slow = await b.newPage({ viewport: { width: 1363, height: 936 } });
  watch(slow, errs, '慢電腦 ');
  await slow.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window); let last = 0;
    window.requestAnimationFrame = (cb) => real(function wait(t) { if (t - last >= 123) { last = t; cb(t); } else real(wait); });
  });
  await slow.goto(URL0 + '?play');
  await slow.waitForFunction(playing); await slow.waitForTimeout(1500);
  const cam = (pg) => pg.evaluate(() => { const V = __rts.V, G = __rts.G, W = G.N * G.T; return { z: V.zoom, tz: V.tz, x: V.x, y: V.y, ok: [V.zoom, V.x, V.y].every(Number.isFinite), cx: V.x + V.w / V.zoom / 2, cy: V.y + V.h / V.zoom / 2, W }; });
  const z8 = (await cam(slow)).tz; // 開場的鏡頭比例會跟著螢幕大小變，放大要跟它比
  await slow.keyboard.press('+'); await slow.waitForTimeout(2500);
  let c8 = await cam(slow);
  ok(c8.ok && Math.abs(c8.z - z8 * 1.15) < 0.02 && c8.cx > 0 && c8.cx < c8.W && c8.cy > 0 && c8.cy < c8.W, '每秒只有 8 格的慢電腦按一次「+」：放大成開場的 1.15 倍就停，戰場還在', JSON.stringify(c8));
  for (let i = 0; i < 10; i++) { await slow.keyboard.press('+'); await slow.waitForTimeout(70); }
  for (let i = 0; i < 10; i++) { await slow.keyboard.press('-'); await slow.waitForTimeout(70); }
  await slow.waitForTimeout(2500);
  c8 = await cam(slow);
  ok(c8.ok && c8.z > 0.5 && c8.z < 1.55 && Math.abs(c8.z - c8.tz) < 0.02 && c8.cx > 0 && c8.cx < c8.W, '慢電腦連按加、減各 10 次：比例還在正常範圍，鏡頭還在地圖上', JSON.stringify(c8));
  await slow.close();

  const k = await b.newPage({ viewport: { width: 1363, height: 936 } });
  watch(k, errs, '點選 ');
  await k.goto(URL0 + '?play');
  await k.waitForFunction(playing); await k.waitForTimeout(700);
  // Ctrl／⌘ 加減是瀏覽器縮放網頁，遊戲不跟著縮；觸控板捏合（帶 Ctrl 的小滾動量）要跟得上手指
  const tzOf = () => k.evaluate(() => __rts.V.tz);
  let tz0 = await tzOf();
  await k.keyboard.down('Control'); await k.keyboard.press('='); await k.keyboard.press('-'); await k.keyboard.up('Control');
  ok(await tzOf() === tz0, 'Ctrl 加「+」「-」留給瀏覽器，遊戲自己不縮放');
  const wheel = (dy, ctrl) => k.evaluate(([dy, ctrl]) => { const V = __rts.V, a = V.tz; document.querySelector('#cv').dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: ctrl, clientX: 600, clientY: 400, bubbles: true, cancelable: true })); const r = V.tz / a; V.tz = a; return r; }, [dy, ctrl]);
  const w1 = await wheel(-10, false), w2 = await wheel(-10, true), w3 = await wheel(-100, true);
  ok(Math.abs(w1 - 1.0151) < 0.002 && Math.abs(w2 - 1.0779) < 0.003 && Math.abs(w3 - 1.2525) < 0.004, '觸控板捏合放大 5 倍跟上手指，按著 Ctrl 滾滑鼠不會暴衝', [w1, w2, w3].map((x) => x.toFixed(4)).join(' '));
  await k.waitForTimeout(400);

  // (2) 點選：營房蓋在主堡正下方，工人站在兩棟中間。第 1 章的基地在地圖下半部，以前這裡建築會搶在角色前面
  const setup = (pg) => pg.evaluate(async () => {
    const sim = await import(new URL('js/sim.js', location.href).href);
    const { G } = __rts, T = G.T;
    __rts.setSpeed(0);
    const tw = G.list.find((e) => e.type === 'tower' && e.team === G.me);
    let br = null;
    for (let gap = 2; gap <= 4 && !br; gap++) for (const dx of [0, -1, 1, -2, 2]) if (sim.canPlace(G, G.me, 'barracks', tw.tx + dx, tw.ty + tw.h + gap)) { br = sim.addBuilding(G, 'barracks', G.me, tw.tx + dx, tw.ty + tw.h + gap, 1); break; }
    const w = G.list.find((e) => e.kind === 'unit' && e.team === G.me && G.tuning.units[e.type].role === 'worker');
    return br && w ? { T, tw: { id: tw.id, x: tw.x, y: tw.y, top: tw.ty * T, bottom: (tw.ty + tw.h) * T }, br: { id: br.id, x: br.x, left: br.tx * T, top: br.ty * T, h: br.h * T }, wid: w.id, wname: G.tuning.units[w.type].name } : null;
  });
  // 把工人放到某個位置、鏡頭對準主堡，回傳工人身體、帽子在畫面上的座標
  const place = async (pg, wid, x, y) => {
    await pg.evaluate(([wid, x, y]) => { const { G, V } = __rts, w = G.ents.get(wid); w.x = x; w.y = y; w.order = null; w.path = []; V.sel.clear(); const tw = G.list.find((e) => e.type === 'tower' && e.team === G.me); V.x = tw.x - V.w / V.zoom / 2; V.y = tw.y + 80 - V.h / V.zoom / 2; }, [wid, x, y]);
    await pg.waitForTimeout(200);
    return pg.evaluate(([wid]) => { const { G, V, app } = __rts, w = G.ents.get(wid), sp = app.R.getSpr(w.type, w.team), h = sp ? (sp.top || sp.h) : 30; const sc = (wx, wy) => [(wx - V.x) * V.zoom, (wy - V.y) * V.zoom]; return { body: sc(w.x, w.y - h * 0.45), hat: sc(w.x, w.y - h * 0.85) }; }, [wid]);
  };
  const scr = (pg, wx, wy) => pg.evaluate(([wx, wy]) => { const V = __rts.V; return [(wx - V.x) * V.zoom, (wy - V.y) * V.zoom]; }, [wx, wy]);
  const hitAt = (pg, id, wx, wy) => pg.evaluate(([id, wx, wy]) => (__rts.app.R.hitBuilding ? __rts.app.R.hitBuilding(__rts.G.ents.get(id), wx, wy) : -1), [id, wx, wy]);
  // 滑鼠移過去、按住一下放開，回傳「游標提示的是誰／選到誰／下面資訊卡寫誰」
  const clickAt = async (pg, x, y) => {
    await pg.evaluate(() => __rts.V.sel.clear());
    await pg.mouse.move(x, y); await pg.waitForTimeout(90);
    const hov = await pg.evaluate(() => { const e = __rts.G.ents.get(__rts.V.hover); return e ? e.type : ''; });
    await pg.mouse.down(); await pg.waitForTimeout(70); await pg.mouse.up(); await pg.waitForTimeout(160);
    return pg.evaluate((hov) => ({ hov, sel: [...__rts.V.sel].map((id) => __rts.G.ents.get(id).type).join(), card: document.querySelector('#info').textContent }), hov);
  };
  const scene = await setup(k);
  ok(!!scene, '測試場景：營房蓋在主堡正下方');
  if (scene) {
    const { T, tw, br, wid, wname } = scene;
    let pos = await place(k, wid, br.x, br.top - T * 0.5);
    await k.screenshot({ path: out + '/09_點選_工人站在兩棟中間.png', clip: { x: Math.max(0, pos.body[0] - 190), y: Math.max(0, pos.body[1] - 200), width: 380, height: 360 } });
    const got = [];
    for (let i = 0; i < 5; i++) { got.push(await clickAt(k, ...pos.body)); got.push(await clickAt(k, ...pos.hat)); }
    ok(got.every((g) => g.sel.endsWith('_worker') && g.hov === g.sel && g.card.includes(wname)), '工人站在主堡和營房中間：點身體、點帽子各 5 次都選到工人（游標提示、資訊卡也是工人）', JSON.stringify(got.find((g) => !g.sel.endsWith('_worker') || g.hov !== g.sel) || got[0]).slice(0, 200));
    pos = await place(k, wid, br.x, br.top + br.h + 10);
    const front = [await clickAt(k, ...pos.body), await clickAt(k, ...pos.hat)];
    ok(front.every((g) => g.sel.endsWith('_worker')), '工人站在營房門口（擋在前面）：點身體、點帽子都選到工人', JSON.stringify(front.map((g) => g.sel)));
    // 營房屋頂：實心的地方點 5 次都是營房
    await place(k, wid, tw.x + 200, tw.y);
    const roof = [br.x, br.top + 30];
    ok(await hitAt(k, br.id, ...roof) === 2, '測試點在營房屋頂的實心部分');
    const rs = [];
    for (let i = 0; i < 5; i++) rs.push(await clickAt(k, ...(await scr(k, ...roof))));
    ok(rs.every((g) => g.sel === 'barracks' && g.hov === 'barracks' && g.card.includes('營房')), '點營房屋頂 5 次都選到營房', JSON.stringify(rs[0]).slice(0, 160));
    // 營房上面那塊空地（以前營房的判定框往上多出快一棟高，全是空氣）：點下去是空地
    const air = [br.left + 5, br.top - 30];
    ok(await hitAt(k, br.id, ...air) === 0, '營房上面的空地不算營房');
    ok((await clickAt(k, ...(await scr(k, ...air)))).sel === '', '點營房上面的空地：不會選到營房');
    // 角色整個被建築的圖蓋住時（測試才擺得出來：把工人塞進塔身裡），看到的是塔，點到的就是塔
    const behind = [tw.x, tw.top + 30];
    await place(k, wid, behind[0], behind[1]);
    const hb = await k.evaluate(([id, wid]) => { const { G, app } = __rts, w = G.ents.get(wid), sp = app.R.getSpr(w.type, w.team), h = sp ? (sp.top || sp.h) : 30; return [app.R.hitBuilding ? app.R.hitBuilding(G.ents.get(id), w.x, w.y - h * 0.45) : -1, w.x, w.y - h * 0.45]; }, [tw.id, wid]);
    ok(hb[0] === 2, '測試點：工人的身體被主堡的塔身蓋住');
    ok((await clickAt(k, ...(await scr(k, hb[1], hb[2])))).sel === 'tower', '工人被主堡擋住時，點那裡選到的是看得到的主堡');
  }

  // (3) 暫停選單：「重新開始」「回標題」會清掉這一局，玩到一半要先問；快點兩下不能直接重來
  await k.evaluate(() => { __rts.setSpeed(1); __rts.V.sel.clear(); });
  await k.waitForTimeout(300);
  await humanClick(k, '#info [data-quick="tower"]'); await k.waitForTimeout(250);
  await humanClick(k, '#cmds .cb[aria-label^="訓練"]'); await k.waitForTimeout(300);
  const game = () => k.evaluate(() => { const G = __rts.G, P = G.players[G.me]; return { t: G.t, res: JSON.stringify(P.res), pop: P.pop, goal: document.querySelector('#goal-n').textContent, state: __rts.state, ask: !document.querySelector('#ask').hidden, pause: !document.querySelector('#pause').hidden, q: G.list.find((e) => e.type === 'tower' && e.team === G.me).queue.length }; });
  await k.keyboard.press('p'); await k.waitForTimeout(200);
  const g0 = await game();
  const rb = await k.evaluate(() => { const r = document.querySelector('#p-restart').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await k.mouse.click(rb[0], rb[1]); await k.waitForTimeout(90); await k.mouse.click(rb[0], rb[1]); await k.waitForTimeout(250);
  let g1 = await game();
  ok(g0.q === 1 && g1.state === 'pause' && g1.ask && !g1.pause && g1.t === g0.t && g1.q === 1, '暫停選單快點兩下「重新開始」：沒有重來，先問「要從頭開始嗎？」', JSON.stringify(g1));
  ok((await k.textContent('#ask')).includes('進度會清掉') && await k.evaluate(() => document.querySelector('#ask-yes').classList.contains('arming')), '問的畫面寫清楚進度會清掉，「確定重開」先淡著不能按');
  await k.screenshot({ path: out + '/09_重新開始先問.png' });
  await k.waitForTimeout(450);
  ok(await k.evaluate(() => document.activeElement && document.activeElement.id === 'ask-no'), '預設停在「繼續這局」（按 Enter 也是繼續）');
  await humanClick(k, '#ask-no'); await k.waitForTimeout(300);
  g1 = await game();
  ok(g1.state === 'play' && !g1.ask && g1.t >= g0.t && g1.t < g0.t + 2 && g1.res === g0.res && g1.pop === g0.pop && g1.goal === g0.goal && g1.q === 1, '按「繼續這局」：時間、資源、人口、任務都沒變', JSON.stringify(g1));
  // 回標題也先問；慢慢點兩下（隔 0.45 秒）也不會離開；Esc 回到遊戲
  await k.keyboard.press('p'); await k.waitForTimeout(200);
  const tb = await k.evaluate(() => { const r = document.querySelector('#p-title').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await k.mouse.click(tb[0], tb[1]); await k.waitForTimeout(450);
  const askText = await k.textContent('#ask');
  await k.mouse.click(tb[0], tb[1]); await k.waitForTimeout(250);
  g1 = await game();
  ok(askText.includes('要回標題嗎') && g1.state !== 'title' && g1.q === 1, '「回標題」也先問；慢慢點兩下也不會直接離開', JSON.stringify(g1));
  if (g1.state === 'play') { await k.keyboard.press('p'); await k.waitForTimeout(150); await k.mouse.click(tb[0], tb[1]); await k.waitForTimeout(200); }
  await k.keyboard.press('Escape'); await k.waitForTimeout(250);
  g1 = await game();
  ok(g1.state === 'play' && !g1.ask && !g1.pause && g1.q === 1, '問的時候按 Esc：回到遊戲，什麼都沒變', JSON.stringify(g1));
  // 選著東西時暫停再按 Esc：關掉的是暫停選單（以前會變成偷偷取消選取，選單還在）；圖鑑開著時 Esc 只關圖鑑
  const nSel = await k.evaluate(() => __rts.V.sel.size);
  await k.keyboard.press('p'); await k.waitForTimeout(150);
  await k.click('#p-codex'); await k.waitForTimeout(200);
  await k.keyboard.press('Escape'); await k.waitForTimeout(150);
  const e1 = await k.evaluate(() => ({ codex: !document.querySelector('#codex').hidden, pause: !document.querySelector('#pause').hidden, state: __rts.state }));
  await k.keyboard.press('Escape'); await k.waitForTimeout(150);
  g1 = await game();
  ok(nSel > 0 && !e1.codex && e1.pause && e1.state === 'pause' && g1.state === 'play' && !g1.pause && await k.evaluate(() => __rts.V.sel.size) === nSel, 'Esc 一次關一層：先關圖鑑，再關暫停選單，選取的東西還在', JSON.stringify([nSel, e1, g1.state]));
  // 確定重開：真的從頭來；剛開局還沒動過，重新開始不用問
  await k.keyboard.press('p'); await k.waitForTimeout(200);
  await humanClick(k, '#p-restart'); await k.waitForTimeout(750);
  await humanClick(k, '#ask-yes'); await k.waitForTimeout(400);
  g1 = await game();
  ok(g1.state === 'play' && g1.t < 2 && g1.q === 0 && !g1.ask, '按「確定重開」：從頭開始', JSON.stringify(g1));
  await k.keyboard.press('p'); await k.waitForTimeout(200);
  await humanClick(k, '#p-restart'); await k.waitForTimeout(350);
  g1 = await game();
  ok(g1.state === 'play' && !g1.ask && !g1.pause && g1.t < 2, '剛開局還沒動過就重新開始：不用問，直接重來', JSON.stringify(g1));
  await k.close();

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
  // 版本不一樣（有一邊還開著更新前的頁面）：不開打，請兩邊重新整理
  const ctx2 = await b.newContext({ viewport: { width: 1100, height: 700 } });
  const A2 = await ctx2.newPage(), B2 = await ctx2.newPage();
  watch(A2, errs, 'A2 '); watch(B2, errs, 'B2 ');
  await A2.goto(URL0 + '?local'); await B2.goto(URL0 + '?local&ver=old');
  await A2.waitForTimeout(1200);
  await A2.click('#m-online'); await A2.click('#net-host'); await A2.waitForTimeout(400);
  const code2 = (await A2.textContent('#net-code')).trim();
  await B2.click('#m-online'); await B2.fill('#net-in', code2); await B2.click('#net-go');
  await A2.waitForTimeout(2600);
  const vm = await Promise.all([A2, B2].map((x) => x.evaluate(() => ({ s: __rts.state, m: document.querySelector('#net-msg').textContent }))));
  ok(vm.every((x) => x.s !== 'play' && x.m.includes('版本不一樣')), '連線：兩邊版本不一樣就不開打，提示重新整理', JSON.stringify(vm));
  await ctx2.close();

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
  // 手機橫拿：手指點站在主堡和營房中間的工人，也要選到工人（第 1 章，基地在地圖下半部）
  const mt = await b.newPage({ ...devices['iPhone 13 landscape'] });
  watch(mt, errs, '手機點選 ');
  await mt.goto(URL0 + '?play');
  await mt.waitForFunction(playing); await mt.waitForTimeout(600);
  const stm = await setup(mt);
  if (stm) {
    const pos = await place(mt, stm.wid, stm.br.x, stm.br.top - stm.T * 0.5);
    await mt.touchscreen.tap(pos.body[0], pos.body[1]); await mt.waitForTimeout(250);
    const tsel = await mt.evaluate(() => [...__rts.V.sel].map((id) => __rts.G.ents.get(id).type).join());
    ok(tsel.endsWith('_worker'), '手機橫拿：手指點站在兩棟中間的工人，選到工人', tsel);
  } else ok(false, '手機橫拿：測試場景沒擺好');
  await mt.close();
  // 任務卡在小螢幕過幾秒自己收起來，不擋畫面
  await m.waitForTimeout(6500);
  ok(await m.evaluate(() => document.querySelector('#goal').classList.contains('min') || document.querySelector('#goal').hidden), '手機：任務卡幾秒後自己收起來');
  await m.close();

  ok(!errs.length, '沒有錯誤訊息', errs.join('\n'));
  await b.close();
  console.log(fails ? `\n${fails} 項沒過` : '\n全部過');
  process.exit(fails ? 1 : 0);
})();
