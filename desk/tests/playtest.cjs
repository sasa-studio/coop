// 桌寵「沙沙陪你專注」自動試玩：用假時鐘把整套互動走一遍。
// 用法：先在 coop 根目錄開 python3 -m http.server 8765，再
//   NODE_PATH=$(npm root -g) node desk/tests/playtest.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/desk/';
let pass = 0, fail = 0;
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(String(n));
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  ✗ ' + msg); } };

const APP_STUB = () => {
  window.__app = { hits: [], menu: 0, drag: [] };
  window.sasaApp = {
    getWeather: () => 'clear', onWeather: () => {}, unlockAchievement: () => {},
    setHit: (v) => window.__app.hits.push(v), showMenu: () => { window.__app.menu++; },
    dragStart: () => window.__app.drag.push('start'), dragMove: () => window.__app.drag.push('move'), dragEnd: () => window.__app.drag.push('end'),
    onSummon: (f) => { window.__app.summon = f; },
  };
};
async function open(browser, { vp = { width: 600, height: 900 }, store = null, app = false, calm = false, clock = true, init = null, still = true, wx = { temperature_2m: 22, weather_code: 2, is_day: 1 } } = {}) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: calm ? 'reduce' : 'no-preference' });
  if (app) await ctx.addInitScript(APP_STUB);
  if (store) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k of Object.keys(s)) localStorage.setItem(k, JSON.stringify(s[k])); } }, store);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  // 天氣用假資料。wx 給 null 就改在頁面裡頂掉 fetch：只要有攔網路，Playwright 會讓小窗裡的圖卡住載不出來
  if (wx) await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { current: wx } }));
  else await ctx.addInitScript(() => { window.fetch = () => Promise.resolve(new Response(JSON.stringify({ current: { temperature_2m: 22, weather_code: 2, is_day: 1 } }), { headers: { 'Content-Type': 'application/json' } })); });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  if (clock) await page.clock.install({ time: new Date('2026-12-22T10:00:00+08:00') });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__desk && [...document.querySelectorAll('#sasa .actor-body img')].every((i) => i.complete && i.naturalWidth));
  const run = (ms) => page.clock.runFor(ms);
  if (still) await page.evaluate(() => window.__desk.still(true));   // 測互動時先不要自己做小動作，結果才穩定
  const st = () => page.evaluate(() => { const d = window.__desk, s = d.sasa; return { base: s.base, frame: s.frame, y: s.y, x: s.ox.x, air: s.air, acting: d.acting, napping: d.napping, held: d.held, bubble: d.bubble(), fx: d.fx(), sand: d.S.sand, running: d.T.running, mode: d.T.mode, friends: d.friends.length }; });
  const rect = () => page.evaluate(() => { const r = document.querySelector('#sasa .actor-body img:not([hidden])').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const tapAt = async (fy) => { const r = await rect(); await page.mouse.click(r.x + r.w / 2, r.y + r.h * fy); };
  // 一小步一小步跑，沿途記下出現過的格子與最高離地高度
  const watch = async (ms, step = 50) => {
    const frames = new Set(), fx = new Set(); let top = 0, minX = 0, maxX = 0;
    for (let t = 0; t < ms; t += step) { await run(step); const s = await st(); frames.add(s.frame); s.fx.forEach((k) => fx.add(k)); top = Math.max(top, s.y); minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); }
    return { frames, fx, top, minX, maxX };
  };
  return { ctx, page, errs, run, st, rect, tapAt, watch };
}

(async () => {
  const browser = await chromium.launch();

  // ---- 1. 第一次來：從上面跳進場、分三句教怎麼玩、會眨眼 ----
  if (want(1)) {
    console.log('1. 第一次進場');
    const t = await open(browser, { still: false });
    const s0 = await t.st();
    ok(s0.y > 100 && s0.air, '一開始在半空中（從上面跳進來）');
    const w = await t.watch(1500);
    const s1 = await t.st();
    ok(s1.y === 0 && !s1.air, '落地了');
    ok(w.fx.has('dust'), '落地有揚起灰塵');
    ok(s1.bubble.shown && s1.bubble.text === '我是沙沙，陪你專注的', '第一句說自己是誰：' + s1.bubble.text);
    ok(s1.bubble.queue === 2, '後面還排著兩句');
    const w2 = await t.watch(2500);
    ok(w2.frames.has('wave') && w2.frames.has('hero'), '揮手是兩張圖輪流換（手真的在動）');
    const seen = [];
    for (let i = 0; i < 28; i++) { await t.run(500); const b = (await t.st()).bubble; if (b.shown && seen[seen.length - 1] !== b.text) seen.push(b.text); }
    ok(seen.includes('按開始專注，我就安靜陪你 25 分鐘') && seen.includes('做完一次給你一顆金沙'), '三句說明都講到了：' + seen.join('｜'));
    ok(await t.page.evaluate(() => JSON.parse(localStorage.getItem('sasa-desk-v1')).met === true), '記得見過面，下次不再教');
    const w3 = await t.watch(9000, 30);
    ok(w3.frames.has('blink'), '待機會眨眼');
    ok(await t.page.evaluate(() => { const g = document.querySelector('#weather-tag'); return !g.classList.contains('hidden') && g.textContent === '台北　晴時多雲　22°C'; }), '抓到天氣就掛牌子');
    ok(await t.page.evaluate(() => ['#btn-sound', '#btn-rain'].every((q) => document.querySelector(q + ' .lbl').offsetWidth > 0)), '提示音、雨聲兩顆鈕都看得到字');
    ok(await t.page.evaluate(() => document.title === '沙沙陪你專注' && !document.body.textContent.includes('試作')), '標題沒有「試作」');
    ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '沒有橫向捲軸');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  const MET = { 'sasa-desk-v1': { met: true } };

  // ---- 1b. 天氣抓不到：不掛牌子、沙沙也不提；手機寬三句話都不出界 ----
  if (want(1)) {
    console.log('1b. 天氣抓不到（手機寬）');
    const t = await open(browser, { vp: { width: 390, height: 844 }, still: false, init: () => { window.fetch = () => Promise.reject(new Error('沒網路')); } });
    const seen = new Set(); let inside = true;
    for (let k = 0; k < 40; k++) {
      await t.run(700); const b = (await t.st()).bubble; if (!b.shown) continue;
      seen.add(b.text); inside = inside && await t.page.evaluate(() => { const a = document.querySelector('#bubble').getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(); return a.left >= s.left && a.right <= s.right && a.top >= s.top; });
    }
    ok(seen.has('做完一次給你一顆金沙') && inside, '三句都講完、泡泡沒超出場景');
    ok(await t.page.evaluate(() => document.querySelector('#weather-tag').offsetParent === null) && ![...seen].some((x) => x.includes('天氣')), '沒有「抓不到」的牌子，沙沙也不提：' + [...seen].join('｜'));
    ok(await t.page.evaluate(() => document.querySelector('#city').offsetWidth > 0 && document.documentElement.scrollWidth <= innerWidth), '縣市還在、沒有橫向捲軸');
    await t.ctx.close();
  }

  // ---- 2. 摸頭、戳肚子、連戳會生氣 ----
  if (want(2)) {
    console.log('2. 摸頭與戳肚子');
    const t = await open(browser, { store: MET });
    await t.run(5200);
    ok((await t.st()).base === 'idle' && !(await t.st()).acting, '進場演完回到待機');
    await t.tapAt(0.2);
    let s = await t.st();
    const PAT = ['喜歡你來陪我', '嘿嘿，再摸一下', '被摸頭會想睡…', '頭毛剛梳好，輕一點喔'];
    ok(PAT.includes(s.bubble.text), '摸頭有摸頭的台詞：' + s.bubble.text);
    let w = await t.watch(1200);
    ok(w.fx.has('heart'), '摸頭冒愛心');
    ok(w.frames.has('love') || w.frames.has('blink'), '摸頭會瞇眼或愛心眼');
    await t.run(3000);
    await t.tapAt(0.78);
    s = await t.st();
    const POKE = ['嗚哇，嚇我一跳', '哈哈，好癢', '肚子不可以戳啦', '剛沙浴完，毛很乾淨喔'];
    ok(POKE.includes(s.bubble.text), '戳肚子有戳肚子的台詞：' + s.bubble.text);
    await t.run(4000);
    for (let i = 0; i < 5; i++) { await t.tapAt(0.78); await t.run(150); }
    s = await t.st();
    ok(['不要一直戳啦', '再戳我要躲去沙浴了'].includes(s.bubble.text), '連戳五下會抗議：' + s.bubble.text);
    w = await t.watch(1500);
    ok(w.frames.has('angry'), '連戳五下會鼓臉生氣');
    await t.run(4000);
    ok((await t.st()).base === 'idle', '氣完回到待機');
    // 鍵盤也能互動
    await t.page.focus('#sasa'); await t.page.keyboard.press('Enter');
    ok(PAT.includes((await t.st()).bubble.text), '鍵盤 Enter 也能摸頭');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 3. 拎起來、放下、自己跳回中間 ----
  if (want(3)) {
    console.log('3. 拎起來');
    const t = await open(browser, { store: MET });
    await t.run(5200);
    const r = await t.rect(), x = r.x + r.w / 2, y = r.y + r.h * 0.3;
    await t.page.mouse.move(x, y); await t.page.mouse.down();
    await t.page.mouse.move(x + 60, y - 50, { steps: 4 }); await t.run(100);
    let s = await t.st();
    ok(s.held && s.frame === 'wow', '按住拖動就被拎起來（嚇一跳的臉）');
    ok(s.y > 30, '離地了：' + s.y.toFixed(0));
    await t.page.mouse.move(x + 170, y - 90, { steps: 6 }); await t.run(300);
    s = await t.st();
    ok(s.x > 100, '跟著手往右移：' + s.x.toFixed(0));
    ok(!s.bubble.shown, '被拎著的時候不講話');
    await t.page.mouse.up();
    const w = await t.watch(900);
    s = await t.st();
    ok(!s.held && s.y === 0, '放開後掉回桌上');
    ok(w.fx.has('dust'), '落地揚灰塵');
    ok(['呼…落地', '嚇我一跳', '這裡也不錯'].includes(s.bubble.text), '落地會講一句：' + s.bubble.text);
    const w2 = await t.watch(4000);
    s = await t.st();
    ok(Math.abs(s.x) < 6 && s.base === 'idle', '自己跳回中間：' + s.x.toFixed(1) + ' ' + s.base + ' acting=' + s.acting);
    ok(w2.top > 8, '是用跳的回來（不是滑的）');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 4. 專注：坐下打電腦；完成：蓄力跳、金沙、朋友搬來 ----
  if (want(4)) {
    console.log('4. 專注與完成');
    const t = await open(browser, { store: { 'sasa-desk-v1': { met: true, sand: 1, earned: 1, focusSessions: 1, focusMinTotal: 25, ach: ['FIRST_FOCUS'], breaks: 0, focusDays: [], weatherChanged: false } } });
    await t.run(5200);
    await t.page.click('#btn-go');
    let w = await t.watch(1600);
    let s = await t.st();
    ok(s.running && s.base === 'work', '按開始後坐下來打電腦');
    ok(w.top > 10, '開工前先開心跳一下');
    w = await t.watch(6000);
    ok(w.fx.has('key'), '打字時鍵盤冒小火花');
    ok(await t.page.evaluate(() => /^24:5\d・專注｜沙沙陪你專注$/.test(document.title)), '分頁標題在倒數');
    await t.tapAt(0.3);
    ok(['我在，繼續加油', '專心專心', '你做得很好'].includes((await t.st()).bubble.text), '專注中點他會幫你打氣');
    await t.run(3000);
    await t.page.evaluate(() => window.__desk.finish());
    s = await t.st();
    ok(s.sand === 2 && s.bubble.text === '完成！得到第 2 顆金沙', '完成得到金沙：' + s.bubble.text);
    w = await t.watch(2600);
    ok(w.frames.has('cheer') && w.top > 35, '慶祝會舉手高高跳起來：' + w.top.toFixed(0));
    ok(w.fx.has('sand') && w.fx.has('spark'), '噴金沙和小星星');
    w = await t.watch(1800);
    ok(w.frames.has('love') && w.fx.has('heart'), '最後愛心眼冒愛心');
    s = await t.st();
    ok(s.friends === 1, '集到 2 顆金沙，第一位朋友搬來');
    ok(await t.page.evaluate(() => { const el = document.querySelector('#toast'); return !el.classList.contains('hidden') && el.textContent.includes('米米搬來陪你了'); }), '跳出朋友搬來的提示');
    ok(s.mode === 'short' && !s.running, '自動切到小休息');
    await t.run(4000);
    ok(await t.page.evaluate(() => document.querySelector('#toast').textContent.includes('成就')), '成就提示排在後面出現');
    // 點朋友：朋友自己跳一下、泡泡在朋友頭上
    await t.run(4000);
    const fb = await t.page.locator('.friend').first().boundingBox();
    await t.page.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2);
    s = await t.st();
    ok(s.bubble.text.startsWith('米米：'), '點朋友，朋友會講話：' + s.bubble.text);
    const bx = await t.page.evaluate(() => { const b = document.querySelector('#bubble').getBoundingClientRect(), f = document.querySelector('.friend').getBoundingClientRect(); return { b: b.left + b.width / 2, f: f.left + f.width / 2, sw: innerWidth }; });
    ok(Math.abs(bx.b - bx.f) < 140 && bx.b < bx.sw / 2, '泡泡出現在朋友那一側');
    let fy = 0;
    for (let i = 0; i < 10; i++) { await t.run(40); fy = Math.max(fy, await t.page.evaluate(() => window.__desk.friends[0].core.y)); }
    ok(fy > 5, '朋友被點會跳一下：' + fy.toFixed(1));
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 5. 打瞌睡：太久沒理他會睡，點他會醒 ----
  if (want(5)) {
    console.log('5. 打瞌睡');
    const t = await open(browser, { store: MET });
    await t.run(5200);
    await t.page.evaluate(() => window.__desk.nap());
    let w = await t.watch(2500);
    let s = await t.st();
    ok(s.napping && s.base === 'sleep', '太久沒人理會趴下睡覺');
    w = await t.watch(4000);
    ok(w.fx.has('zzz'), '睡覺冒 Z');
    await t.tapAt(0.5);
    s = await t.st();
    ok(!s.napping && ['嗯？我醒了我醒了', '剛剛只是閉目養神'].includes(s.bubble.text), '點他會醒：' + s.bubble.text);
    await t.run(3500);
    ok((await t.st()).base === 'idle', '醒來回到待機');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 6. 分頁在背景（畫面更新停掉）時間到也要準時結算 ----
  if (want(6)) {
    console.log('6. 背景計時');
    const t = await open(browser, {
      clock: false,
      store: { 'sasa-desk-v1': { met: true }, 'sasa-desk-timer-v1': { mode: 'focus', running: true, endAt: 0, left: 1500, total: 1500000, focusDone: 0 } },
      init: () => {
        window.requestAnimationFrame = () => 0;   // 模擬分頁在背景：畫面更新完全不跑
        const o = JSON.parse(localStorage.getItem('sasa-desk-timer-v1') || 'null'); if (o && !o.endAt) { o.endAt = Date.now() + 1500; localStorage.setItem('sasa-desk-timer-v1', JSON.stringify(o)); }
      },
    });
    await t.page.waitForTimeout(3600);
    const s = await t.st();
    ok(s.sand === 1 && !s.running, '畫面沒在更新，時間到還是結算了（金沙 ' + s.sand + '）');
    ok(await t.page.evaluate(() => document.querySelector('#time').textContent === '00:00' || document.querySelector('#time').textContent === '05:00'), '時間顯示有更新');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 7. 重新整理：計時接著跑，沙沙直接坐下工作 ----
  if (want(7)) {
    console.log('7. 重新整理接著算');
    const t = await open(browser, { store: MET });
    await t.run(5200);
    await t.page.click('#btn-go'); await t.run(3000);
    await t.page.reload();
    await t.page.waitForFunction(() => window.__desk && [...document.querySelectorAll('#sasa .actor-body img')].every((i) => i.complete && i.naturalWidth));
    await t.run(2500);
    const s = await t.st();
    ok(s.running && s.base === 'work', '重新整理後計時還在跑、沙沙在工作');
    ok(s.bubble.text === '歡迎回來，計時還在跑喔', '會說歡迎回來：' + s.bubble.text);
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 8. 桌面版：透明處滑鼠穿透、右鍵選單、拖動小窗 ----
  if (want(8)) {
    console.log('8. 桌面版');
    const t = await open(browser, { app: true, vp: { width: 440, height: 360 } });
    ok(await t.page.evaluate(() => document.body.classList.contains('app')), '進入桌面模式');
    // 小窗的排版：計時器整塊（含下面的陰影）在視窗裡、開始鈕和重來鈕排同一列、不會出現捲軸
    const lay = await t.page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), c = q('.timer-card'), g = q('#btn-go'), o = [...document.querySelectorAll('.ctrl .btn')].map((b) => b.getBoundingClientRect()).filter((r) => r.width); return { bottom: c.bottom, h: c.height, vh: innerHeight, rows: new Set(o.map((r) => Math.round((r.top + r.bottom) / 2 / 6))).size, sh: document.documentElement.scrollHeight, scene: q('#scene').height, goW: g.width }; });
    ok(lay.bottom + 16 <= lay.vh && lay.h < 100, `計時器沒被小窗切掉：底 ${Math.round(lay.bottom)}＋陰影 16／${lay.vh}，高 ${Math.round(lay.h)}`);
    ok(lay.rows === 1 && lay.sh <= lay.vh && lay.scene > 200, `按鈕排同一列、沒有捲軸、場景夠高（${Math.round(lay.scene)}）`);
    await t.run(1500);
    ok((await t.st()).bubble.text === '嗨，我搬來你的桌面了', '第一次開會自我介紹：' + (await t.st()).bubble.text);
    await t.run(14000);
    const r = await t.rect();
    await t.page.mouse.move(5, 5); await t.page.mouse.move(8, 8);
    await t.page.mouse.move(r.x + r.w / 2, r.y + r.h / 2);
    await t.page.mouse.move(6, 6);
    const card = await t.page.locator('.timer-card').boundingBox();
    await t.page.mouse.move(card.x + 30, card.y + card.height / 2);
    let a = await t.page.evaluate(() => window.__app);
    ok(JSON.stringify(a.hits) === '[false,true,false,true]', '空白處穿透、沙沙與計時器擋得到滑鼠：' + JSON.stringify(a.hits));
    await t.page.mouse.click(r.x + r.w / 2, r.y + r.h / 2, { button: 'right' });
    a = await t.page.evaluate(() => window.__app);
    ok(a.menu === 1, '右鍵會開選單');
    // 拖沙沙＝拖整個小窗
    await t.page.mouse.move(r.x + r.w / 2, r.y + r.h * 0.3); await t.page.mouse.down();
    await t.page.mouse.move(r.x + r.w / 2 + 40, r.y + r.h * 0.3 - 20, { steps: 4 }); await t.run(200);
    let s = await t.st();
    ok(s.held && s.y > 0 && Math.abs(s.x) < 1, '拖沙沙時他被拎離地、但留在小窗中間');
    await t.page.mouse.up(); await t.run(1500);
    a = await t.page.evaluate(() => window.__app);
    ok(a.drag[0] === 'start' && a.drag.includes('move') && a.drag[a.drag.length - 1] === 'end', '有通知外殼移動視窗：' + a.drag.join(','));
    // 拖計時器空白處
    await t.page.evaluate(() => { window.__app.drag = []; });
    await t.page.mouse.move(card.x + 30, card.y + card.height / 2); await t.page.mouse.down();
    await t.page.mouse.move(card.x + 80, card.y + card.height / 2 - 10, { steps: 3 }); await t.page.mouse.up();
    a = await t.page.evaluate(() => window.__app);
    ok(a.drag[0] === 'start' && a.drag.includes('move') && a.drag[a.drag.length - 1] === 'end', '拖計時器空白處也能移動視窗');
    ok(await t.page.evaluate(() => getComputedStyle(document.querySelector('#weather-tag')).display === 'none' && getComputedStyle(document.querySelector('.stats-card')).display === 'none'), '桌面版只留沙沙和計時器');
    ok(await t.page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor === 'rgba(0, 0, 0, 0)'), '背景是透明的');
    // 沙沙已經開著時又點了一次程式：外殼會通知頁面，沙沙揮手說她在這裡（使用者才知道已經開著了）；打瞌睡時是被叫醒
    await t.run(5000);
    await t.page.evaluate(() => window.__app.summon()); await t.run(300);
    s = await t.st();
    ok(s.acting && ['我在這裡喔', '找我嗎，我在這', '嗨，我一直都在'].includes(s.bubble.text) && (await t.page.evaluate(() => window.__desk.summons)) === 1, `再點一次程式：沙沙揮手說她在這裡（${s.bubble.text}）`);
    await t.run(8000);
    await t.page.evaluate(() => window.__desk.nap()); await t.run(4000);
    const dozing = (await t.st()).napping;
    await t.page.evaluate(() => window.__app.summon()); await t.run(500);
    ok(dozing && !(await t.st()).napping, `打瞌睡時被叫出來：會醒（叫之前${dozing ? '睡著了' : '沒睡著'}）`);
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 9. 手機：不超出畫面、九位朋友都在畫面內、開始鈕不用捲就看得到 ----
  if (want(9)) {
    console.log('9. 手機');
    const ids = ['mimi', 'hulu', 'guadi', 'shaishai', 'gaga', 'shishi', 'dangdang', 'lili', 'mianmian'];
    const t = await open(browser, { vp: { width: 390, height: 844 }, store: { 'sasa-desk-v1': { met: true, sand: 30, unlocked: ids } } });
    await t.run(5200);
    ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '沒有橫向捲軸');
    ok((await t.st()).friends === 9, '九位朋友都出現');
    ok(await t.page.evaluate(() => { const s = document.querySelector('#scene').getBoundingClientRect(); return [...document.querySelectorAll('.friend')].every((f) => { const r = f.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1; }); }), '朋友都在場景裡');
    ok(await t.page.evaluate(() => { const r = document.querySelector('#btn-go').getBoundingClientRect(); return r.bottom <= innerHeight; }), '開始鈕不用捲就看得到');
    await t.tapAt(0.2);
    ok(await t.page.evaluate(() => { const b = document.querySelector('#bubble').getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(); return b.left >= s.left && b.right <= s.right && b.height < 50; }), '泡泡在場景內而且是一行');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 10. 系統設定「減少動態效果」：不跳、不從天而降 ----
  if (want(10)) {
    console.log('10. 減少動態');
    const t = await open(browser, { calm: true, store: MET });
    ok((await t.st()).y === 0, '不從上面掉下來');
    await t.run(5200);
    await t.page.click('#btn-go'); await t.run(2500);
    await t.page.evaluate(() => window.__desk.finish());
    const w = await t.watch(4000);
    ok(w.top === 0, '慶祝也不跳');
    ok(w.frames.has('cheer') && w.frames.has('love'), '但表情照樣會換');
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  // ---- 11. 各種天氣：場景和沙沙都要在（以前下雨天整個場景會消失） ----
  if (want(11)) {
    console.log('11. 各種天氣');
    const KINDS = [['下雨的晚上', { temperature_2m: 18, weather_code: 61, is_day: 0 }, 'rain'], ['雷雨', { temperature_2m: 27, weather_code: 95, is_day: 1 }, 'rain'],
      ['陰天', { temperature_2m: 20, weather_code: 3, is_day: 1 }, 'cloudy'], ['大熱天', { temperature_2m: 34, weather_code: 0, is_day: 1 }, 'hot'], ['下雪', { temperature_2m: 1, weather_code: 73, is_day: 0 }, 'cloudy']];
    for (const [label, wx, cls] of KINDS) {
      const t = await open(browser, { store: MET, wx });
      await t.run(2500);
      const v = await t.page.evaluate(() => { const sc = document.querySelector('#scene'), r = sc.getBoundingClientRect(), im = document.querySelector('#sasa .actor-body img:not([hidden])').getBoundingClientRect(); return { cls: sc.className, h: r.height, sasa: im.height, rain: getComputedStyle(document.querySelector('.rainfall')).display }; });
      ok(v.cls.includes(cls) && v.h > 250 && v.sasa > 100, `${label}：場景和沙沙都在（${v.cls}，場景高 ${Math.round(v.h)}）`);
      if (cls === 'rain') ok(v.rain === 'block', `${label}：窗外有雨絲`);
      ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
      await t.ctx.close();
    }
    // 桌面版選「下雨」
    const t = await open(browser, { app: true, vp: { width: 440, height: 360 }, store: MET, init: () => { window.sasaApp.getWeather = () => 'rain'; } });
    await t.run(2500);
    ok(await t.page.evaluate(() => document.querySelector('#scene').getBoundingClientRect().height > 200 && document.querySelector('#sasa .actor-body img:not([hidden])').getBoundingClientRect().height > 100), '桌面版選下雨，沙沙也還在');
    await t.ctx.close();
  }

  // ---- 12. 小窗：同一隻沙沙多畫一份，主頁被蓋住也照樣動；關掉後主頁繼續 ----
  if (want(12)) {
    console.log('12. 小窗');
    const t = await open(browser, { store: MET, clock: false, wx: null, vp: { width: 1000, height: 800 } });
    if (!(await t.page.evaluate(() => 'documentPictureInPicture' in window))) console.log('  （這個瀏覽器沒有小窗功能，略過）');
    else {
      await t.page.waitForTimeout(1200);
      await t.page.click('#btn-pip'); await t.page.waitForTimeout(1500);
      const a = await t.page.evaluate(() => { const w = documentPictureInPicture.window; if (!w) return null; const im = w.document.querySelector('.mini-sasa img:not([hidden])'); return { n: w.document.querySelectorAll('.mini-sasa img').length, ok: im && im.naturalWidth > 0, time: w.document.querySelector('.mini-time').textContent, label: document.querySelector('#btn-pip').textContent, t: window.__desk.sasa.t }; });
      ok(a && a.n === 20 && a.ok, '小窗裡有沙沙（圖有載到）');
      ok(a && a.time === '25:00' && a.label === '收回', '小窗顯示時間、按鈕變成「收回」');
      await t.page.waitForTimeout(700);
      const t2 = await t.page.evaluate(() => window.__desk.sasa.t);
      ok(a && t2 - a.t > 0.4, '開著小窗時動畫照常在跑：' + (t2 - (a ? a.t : 0)).toFixed(2));
      await t.page.evaluate(() => documentPictureInPicture.window.document.querySelector('.mini-go').click());
      await t.page.waitForTimeout(600);
      ok((await t.st()).running, '小窗裡按開始，計時就開始');
      await t.page.evaluate(() => documentPictureInPicture.window.close());
      await t.page.waitForTimeout(600);
      const t3 = await t.page.evaluate(() => window.__desk.sasa.t);
      await t.page.waitForTimeout(600);
      const t4 = await t.page.evaluate(() => window.__desk.sasa.t);
      ok(t4 - t3 > 0.3 && await t.page.evaluate(() => document.querySelector('#btn-pip').textContent === '小窗'), '關掉小窗後主頁繼續動、按鈕變回「小窗」');
    }
    ok(t.errs.length === 0, '沒有錯誤：' + t.errs.join(' / '));
    await t.ctx.close();
  }

  await browser.close();
  console.log(`\n桌寵試玩：通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
