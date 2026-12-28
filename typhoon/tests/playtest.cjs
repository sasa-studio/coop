// 《颱風假》瀏覽器試玩檢查（Playwright）：畫面負擔、輪子貼地、樹都有畫、跑單一輪、闖紅燈會被追、車流 3 分鐘不卡死、標題畫面、手機版面、大字報與提示不互壓
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node typhoon/tests/playtest.cjs
// 自訂角色：URL='http://127.0.0.1:8765/typhoon/?play&fixed&vrm=你的.vrm' node typhoon/tests/playtest.cjs
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8765/typhoon/?play&fixed';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // 數每一格送去畫的次數與三角形（手機負擔）：包住 WebGL 的畫圖函式
  await p.addInitScript(() => {
    window.__dc = 0; window.__tri = 0;
    for (const P of [window.WebGL2RenderingContext && WebGL2RenderingContext.prototype, window.WebGLRenderingContext && WebGLRenderingContext.prototype]) {
      if (!P) continue;
      for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const o = P[fn]; if (!o) continue;
        P[fn] = function (...a) { window.__dc++; window.__tri += (fn.startsWith('drawElements') ? a[1] : a[2]) / 3 * (fn.endsWith('Instanced') ? a[a.length - 1] : 1); return o.apply(this, a); };
      }
    }
  });
  await p.goto(URL); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  let fail = 0; const check = (name, ok, info) => { console.log(ok ? '✓' : '✗', name, info ?? ''); if (!ok) fail++; };
  // 叫出最長的大字報（九個字）和三則長提示，看它們跟訂單卡、小地圖等有沒有互相壓到、有沒有超出畫面；同一句連發兩次只留一則
  const bannerClash = async (t) => {
    const r = await t.evaluate(async () => {
      const g = __game; g.G.paused = true; document.getElementById('toasts').innerHTML = '';
      g.banner('氣象署發布海上陸上颱風警報', '把沙包留給最後一家', 6);
      g.toast('手機推播　颱風警報：下午三點起全市停班停課，外送照常嗎？', 'push', 6); g.toast('跟著頭上的黃箭頭和地圖上的橘點去取餐', 'info', 6);
      g.toast('送達　+$100　小費 $20', 'good', 6); g.toast('送達　+$100　小費 $20', 'good', 6);
      await new Promise((res) => setTimeout(res, 900));
      const rect = (el) => { const q = el.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const fixed = [['訂單卡', '#job'], ['錢', '.money'], ['天氣', '#wx'], ['小地圖', '#minimap'], ['地址', '#where'], ['暫停', '#btn-pause']].map(([n, q]) => [n, rect(document.querySelector(q)), 0]);
      const moving = [['大字', '#banner-big'], ['大字上面的小字', '#banner-small']].map(([n, q]) => [n, rect(document.querySelector(q)), 1]);
      const texts = [...document.getElementById('toasts').children].map((c) => c.textContent);
      [...document.getElementById('toasts').children].forEach((c, i) => moving.push(['提示' + (i + 1), rect(c), 2]));
      const all = fixed.concat(moving), bad = [];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const [na, a, ka] = all[i], [nb, c, kb] = all[j];
        if (!(ka || kb) || (ka === 1 && kb === 1)) continue;   // 只看大字報、提示跟別人；大字報的兩行本來就貼在一起
        if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) bad.push(na + ' 壓到 ' + nb);
      }
      for (const [n, a, k] of all) if (k && (a.l < 0 || a.r > innerWidth || a.t < 0 || a.b > innerHeight)) bad.push(n + ' 超出畫面');
      const cap = innerHeight < 520 || innerWidth < 480 ? 1 : 2;
      if (texts.length > cap) bad.push('大字報在的時候提示留了 ' + texts.length + ' 則');
      if (!texts.some((x) => x.startsWith('送達')) || texts.filter((x) => x.startsWith('送達')).length !== 1) bad.push('送達那則應該剛好一則');
      g.G.paused = false;
      return bad;
    });
    return [r.length === 0, r.join('、')];
  };
  // 0. 手機負擔：一格畫面的三角形與繪圖次數有上限（2026-12-23 換新騎士、路人時一度多了四成，壓回來後立這條）
  await p.waitForTimeout(1200);
  const load = await p.evaluate(() => new Promise((res) => { let n = 0; window.__dc = 0; window.__tri = 0; const f = () => { if (++n >= 20) res({ 繪圖次數: Math.round(window.__dc / 20), 三角形: Math.round(window.__tri / 20) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  check('一格畫面不超過 50 萬個三角形、400 次繪圖（手機跑得動）', load.三角形 < 500000 && load.繪圖次數 < 400, JSON.stringify(load));
  // 0a. 街屋的立體零件（窗框、招牌、遮陽棚）附近一定有畫，遠的要收起來；窗戶與招牌少了就會變回一片平牆
  const kit = await p.evaluate(() => { const c = __game.kit.chunks; return { 全部: c.length, 畫出來: c.filter((q) => q.mesh.visible).length, 最近那塊的面數: Math.max(...c.filter((q) => q.mesh.visible).map((q) => q.mesh.geometry.index.count / 3)) }; });
  check('街屋零件：附近的有畫、遠的收起來', kit.畫出來 > 0 && kit.畫出來 < kit.全部 && kit.最近那塊的面數 > 3000, JSON.stringify(kit));
  // 0b. 輪子貼地：馬路高度 0、人行道 0.16、碼頭 0.5（以前所有車一律畫在 0.16，在馬路上等於浮在半空）
  const gnd = await p.evaluate(() => {
    const g = __game, pl = g.player, city = g.city, m = pl.root.matrix.clone(), out = {};
    out.路上 = +pl.root.position.y.toFixed(3);
    g.traffic.carMesh.getMatrixAt(0, m); out.汽車 = m.elements[13]; g.traffic.scootMesh.getMatrixAt(0, m); out.機車 = m.elements[13];
    const at = (x, z) => { pl.reset(x, z, 0); pl.sync(g.G.t, { wind: 0, night: 0, rain: 0 }); return +pl.root.position.y.toFixed(3); };
    const s = { x: pl.x, z: pl.z, h: pl.h };
    out.人行道 = at(86, city.P(2) + city.R / 2 + 1.6); out.碼頭 = at(150, city.shoreZ - 1); out.回到路上 = at(s.x, s.z); pl.reset(s.x, s.z, s.h);
    return out;
  });
  check('輪子貼地：馬路 0、人行道 0.16、碼頭 0.5，路上的車也是 0', gnd.路上 === 0 && gnd.汽車 === 0 && gnd.機車 === 0 && gnd.人行道 === 0.16 && gnd.碼頭 === 0.5 && gnd.回到路上 === 0, JSON.stringify(gnd));
  // 0c. 會擋路的樹都有畫出來（以前資料裡有 139 棵樹、會撞到，畫面上卻一棵都沒有）
  const tr = await p.evaluate(() => {
    const g = __game, cols = g.city.colliders.filter((c) => c.tag === 'tree'), m = g.player.root.matrix.clone(), drawn = [];
    for (const grp of g.trees.groups) for (let k = 0; k < grp.mesh.count; k++) { grp.mesh.getMatrixAt(k, m); drawn.push([m.elements[12], m.elements[14]]); }
    const missing = cols.filter((c) => !drawn.some(([x, z]) => Math.abs(x - (c.x0 + c.x1) / 2) < 0.3 && Math.abs(z - (c.z0 + c.z1) / 2) < 0.3)).length;
    return { 擋路的樹: cols.length, 畫出來的樹: drawn.length, 沒畫到: missing };
  });
  check('會擋路的樹每一棵都有畫出來', tr.擋路的樹 > 100 && tr.沒畫到 === 0 && tr.畫出來的樹 === tr.擋路的樹, JSON.stringify(tr));
  // 1. 跑單：取貨→送達→拿到錢與星星
  await p.evaluate(() => { __game.G.jobCooldown = 0; });
  await p.waitForFunction(() => __game.G.job, null, { timeout: 20000 });
  await p.evaluate(() => { const g = __game, j = g.G.job; g.player.reset(j.shop.x, j.shop.z, 0); });
  await p.waitForFunction(() => __game.G.job && __game.G.job.stage === 'drop', null, { timeout: 20000 });
  await p.evaluate(() => { const g = __game, j = g.G.job; g.player.reset(j.to.x, j.to.z, 0); });
  await p.waitForFunction(() => __game.G.delivered === 1, null, { timeout: 20000 });
  const r1 = await p.evaluate(() => [__game.G.money, __game.G.ratings[0]]);
  check('跑完一單有錢有星星', r1[0] > 0 && r1[1] >= 1, r1);
  // 2. 車流：模擬 3 分鐘
  const r2 = await p.evaluate(() => {
    const tr = __game.traffic, start = tr.all.map((v) => [v.x, v.z]), stuck = tr.all.map(() => 0), mx = tr.all.map(() => 0);
    const gr = __game.T.traffic.green, ye = __game.T.traffic.yellow, C = 2 * (gr + ye);   // 跟 sim.lightState 同一套秒數
    let t = 0; const lf = (it) => { const k = (((t + it.offset) % C) + C) % C; return { x: k < gr ? 'g' : k < gr + ye ? 'y' : 'r', z: k < gr + ye ? 'r' : k < 2 * gr + ye ? 'g' : 'y' }; };
    for (let f = 0; f < 5400; f++) { t += 1 / 30; tr.update(1 / 30, t, lf, { x: -999, z: -999 }, { rain: 0, wind: 0 }); tr.all.forEach((v, i) => { stuck[i] = v.v < 0.2 ? stuck[i] + 1 / 30 : 0; mx[i] = Math.max(mx[i], stuck[i]); }); }
    return { moved: tr.all.filter((v, i) => Math.hypot(v.x - start[i][0], v.z - start[i][1]) > 30).length, n: tr.all.length, maxStuck: Math.max(...mx) };
  });
  check('車流 3 分鐘：九成以上的車跑超過 30 公尺、沒有車卡超過 40 秒', r2.moved >= r2.n * 0.9 && r2.maxStuck < 40, r2);
  // 3. 闖紅燈被追
  const runRed = async () => {
    await p.evaluate(() => {
      const g = __game, it = g.city.inters.find((q) => q.i === 2 && q.j === 2);
      const gr = g.T.traffic.green, ye = g.T.traffic.yellow, C = 2 * (gr + ye);
      for (let k = 0; k < 60; k += 0.25) { const kk = (((g.G.t + k + it.offset) % C) + C) % C; if (kk >= gr + ye + 1 && kk < C - 4) { g.G.t += k; break; } }
      g.T.police.noticeChance = 1; g.G.chase = null; g.player.reset(it.x - 13, it.z + 4.5, Math.PI / 2); g.player.vx = 12;
    });
    await p.keyboard.down('KeyW');
    await p.waitForFunction(() => __game.G.chase, null, { timeout: 30000 }).catch(() => {});
    await p.keyboard.up('KeyW');
    return p.evaluate(() => !!__game.G.chase);
  };
  check('紅燈直衝路口會被警察追', await runRed());
  // 3b. 被攔下：第一次只勸導不扣錢，第二次才開單；欠錢時錢包顯示負號
  const caught = async () => {   // 警察已經貼上來：直接算攔到
    await p.evaluate(() => { const g = __game; g.G.chase.x = g.player.x + 1; g.G.chase.z = g.player.z; g.G.chase.caught = 99; });
    await p.waitForFunction(() => !__game.G.chase, null, { timeout: 10000 }).catch(() => {});
    return p.evaluate(() => ({ money: __game.G.money, n: __game.G.offenses, banner: document.getElementById('banner-big').textContent }));
  };
  await p.evaluate(() => { __game.G.money = 200; __game.G.offenses = 0; });
  const c1 = await caught();
  const again = await runRed(), c2 = again ? await caught() : {};
  check('第一次被攔只勸導、第二次才開單', c1.money === 200 && c1.n === 1 && /勸導/.test(c1.banner) && c2.n === 2 && c2.money === 200 - 300 && /罰款/.test(c2.banner), JSON.stringify([c1, c2]));
  await p.waitForTimeout(1500);
  const debt = await p.evaluate(() => ({ cls: document.querySelector('.money').classList.contains('debt'), text: document.getElementById('money').textContent }));
  check('欠錢時錢包變紅、有負號（不是印出 -100 這種看不出來的數字）', debt.cls && /^\d+$/.test(debt.text), JSON.stringify(debt));
  // 3c. 切到別的分頁：自動停在路邊，回來按繼續
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const hid = await p.evaluate(() => ({ paused: __game.G.paused, shown: !document.getElementById('scr-pause').classList.contains('hidden') }));
  await p.evaluate(() => { delete document.hidden; });
  await p.click('#btn-resume');
  check('切到別的分頁會自動暫停，回來可以繼續', hid.paused && hid.shown && await p.evaluate(() => !__game.G.paused), JSON.stringify(hid));
  // 4. 摸貓、廟口求籤（停在旁邊）
  await p.evaluate(() => { const g = __game; g.G.chase = null; const c = g.extras.cats.find((q) => !q.got); g.player.reset(c.x + 1.2, c.z, 0); });
  await p.waitForFunction(() => __game.extras.catCount >= 1, null, { timeout: 20000 }).catch(() => {});
  check('慢慢靠近貓就能摸到', await p.evaluate(() => __game.extras.catCount >= 1));
  await p.evaluate(() => { const g = __game, B = g.city.special.burner; g.player.reset(B.x, B.z + 2.6, 0); });
  await p.waitForFunction(() => __game.save.fortunes >= 1, null, { timeout: 20000 }).catch(() => {});
  check('停在廟口香爐前會求籤', await p.evaluate(() => __game.save.fortunes >= 1));
  // 5. 稽查 P0-1：全速撞牆後按住油門，0.8 秒（遊戲時間）內不再倒退、退後不超過 3 公尺
  const res5 = [];
  for (let k = 0; k < 6; k++) {
    await p.evaluate((k) => {
      const g = __game, l = g.city.lots.filter((q) => !q.big)[k * 17 + 3];
      g.G.chase = null; g.G.wall = l;
      g.player.reset(l.fx + l.dir[0] * 7, l.fz + l.dir[1] * 7, Math.atan2(-l.dir[0], -l.dir[1]));
      g.player.vx = -l.dir[0] * 16; g.player.vz = -l.dir[1] * 16; g.G.t0 = g.G.t;
    }, k);
    await p.keyboard.down('KeyW');
    const smp = [];
    while (true) {
      await p.waitForTimeout(40);
      const s = await p.evaluate(() => { const g = __game, l = g.G.wall; return [g.G.t - g.G.t0, (g.player.x - l.fx) * l.dir[0] + (g.player.z - l.fz) * l.dir[1], g.player.speed]; });
      smp.push(s); if (s[0] > 3) break;
    }
    await p.keyboard.up('KeyW');
    const hi = smp.findIndex((q) => q[2] < -0.5);
    if (hi < 0) { res5.push({ hit: false }); continue; }
    const after = smp.slice(hi), base = Math.min(...after.map((q) => q[1]));
    const rec = after.find((q) => q[2] > -0.5);
    res5.push({ back: +(Math.max(...after.map((q) => q[1])) - base).toFixed(2), rec: rec ? +(rec[0] - smp[hi][0]).toFixed(2) : 99 });
  }
  check('撞牆後按住油門：0.8 秒內不再倒退、退不到 3 公尺', res5.every((r) => r.hit !== false && r.back < 3 && r.rec < 0.8), JSON.stringify(res5));
  // 6. 颱風互助任務會出現
  await p.evaluate(() => { const g = __game; g.G.t = 100; g.G.rnd0 = g.G.rnd; g.G.rnd = () => 0.1; g.G.job = null; g.G.jobCooldown = 0; });
  await p.waitForFunction(() => __game.G.job, null, { timeout: 20000 }).catch(() => {});
  const tk = await p.evaluate(() => { const g = __game; g.G.rnd = g.G.rnd0; return g.G.job && g.G.job.task; });
  check('颱風天會接到互助任務', !!tk, tk);
  // 7. 颱風前夜「扶住招牌」：停穩 3 秒才算完成；騎著經過不算
  await p.evaluate(() => {
    const g = __game; g.G.chase = null; g.G.t = 80; g.G.rnd0 = g.G.rnd; g.G.rnd = () => 0.1; g.G.job = null; g.G.jobCooldown = 0;
  });
  await p.waitForFunction(() => __game.G.job, null, { timeout: 20000 }).catch(() => {});
  const hold = await p.evaluate(() => { const g = __game, j = g.G.job; g.G.rnd = g.G.rnd0; if (!j || !j.hold) return { task: j && j.task }; g.player.reset(j.shop.x, j.shop.z, 0); g.G.money0 = g.G.money; return { task: j.task }; });
  await p.waitForFunction(() => !__game.G.job || __game.G.job.held > 0.5, null, { timeout: 20000 }).catch(() => {});
  const mid = await p.evaluate(() => !!__game.G.job);
  await p.waitForFunction(() => !__game.G.job, null, { timeout: 30000 }).catch(() => {});
  const fin = await p.evaluate(() => ({ done: !__game.G.job, paid: __game.G.money - __game.G.money0 }));
  check('颱風前夜扶住招牌：停穩一陣子才完成', hold.task === '幫阿寬收雞排招牌' && mid && fin.done && fin.paid > 0, JSON.stringify({ ...hold, mid, ...fin }));
  // 8. 標題畫面：每種螢幕都看得到整個騎士，沒有被字蓋住；放到下雨再按出發，會回到晴朗早晨的順向車道。
  //    手機瀏覽器扣掉網址列以後比螢幕矮很多（直拿 390×664、橫拿 844×340 才是實際大小），所以矮的也要量
  const BASE = URL.split('?')[0];
  for (const [name, w, h] of [['電腦', 1280, 720], ['手機橫拿', 844, 390], ['手機直拿', 390, 844], ['手機橫拿扣掉網址列', 844, 340], ['小手機橫拿', 568, 320], ['手機直拿扣掉網址列', 390, 664], ['小手機直拿', 360, 640]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: name !== '電腦', isMobile: name !== '電腦' });
    const t = await ctx.newPage(); t.on('pageerror', (e) => errs.push(name + '：' + e.message));
    await t.goto(BASE + '?fixed'); await t.waitForFunction(() => window.__game && !document.getElementById('scr-title').classList.contains('hidden'), null, { timeout: 60000 });
    await t.waitForTimeout(600);
    const face = await t.evaluate(() => {
      const g = __game, at = (obj) => { const v = obj.position.clone().set(0, 0, 0); obj.localToWorld(v); v.project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; };
      const out = {};
      for (const [k, obj] of [['臉', g.player.rider.userData.head], ['車', g.player.model]]) {
        const [x, y] = at(obj), el = document.elementFromPoint(x, y);
        out[k] = { x: Math.round(x), y: Math.round(y), 在畫面內: x > 16 && x < innerWidth - 16 && y > 16 && y < innerHeight - 16, 被字蓋住: !!(el && el.closest('.title')) };
      }
      // 標題那一欄（每一行的外框合起來，歪歪的標題字也算）
      const rows = [...document.querySelector('.title').children].filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect());
      const r = { left: Math.min(...rows.map((q) => q.left)), top: Math.min(...rows.map((q) => q.top)), right: Math.max(...rows.map((q) => q.right)), bottom: Math.max(...rows.map((q) => q.bottom)) };
      out.字 = { 在畫面內: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, 出發鈕: !!document.getElementById('btn-start').offsetParent, 範圍: [r.left, r.top, r.right, r.bottom].map(Math.round) };
      // 騎士連車在畫面上的範圍：看得到的模型頂點全部投影
      const v = g.camera.position.clone(), shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
      let l = 1e9, rr = -1e9, tp = 1e9, bt = -1e9;
      g.player.root.updateMatrixWorld(true); g.camera.updateMatrixWorld();
      g.player.root.traverse((o) => {
        const pos = o.isMesh && shown(o) && o.geometry.attributes.position; if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).project(g.camera);
          const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
          l = Math.min(l, x); rr = Math.max(rr, x); tp = Math.min(tp, y); bt = Math.max(bt, y);
        }
      });
      const ox = Math.min(rr, r.right) - Math.max(l, r.left), oy = Math.min(bt, r.bottom) - Math.max(tp, r.top);
      out.騎士 = { 範圍: [l, tp, rr, bt].map(Math.round), 整個在畫面內: l >= 0 && tp >= 0 && rr <= innerWidth && bt <= innerHeight, 被字蓋到: ox > 2 && oy > 2 ? [Math.round(ox), Math.round(oy)] : 0, 佔畫面高: +((bt - tp) / innerHeight).toFixed(2) };
      // 騎士這一側的路緣：後面 10 公尺、前面 6.5 公尺內不能有行道樹或路燈（樹會擋在標題字後面、路燈會貼在鏡頭前）
      const pl = g.player, city = g.city, kerb = pl.z + 0.7;
      out.擋鏡頭的樹或路燈 = [...city.props.trees, ...city.props.lamps].filter((q) => Math.abs(q.z - (kerb + 0.9)) < 0.5 && q.x > pl.x - 10 && q.x < pl.x + 6.5).length;
      out.輪子貼地 = Math.abs(pl.root.position.y) < 0.001;
      return out;
    });
    check(`標題畫面（${name}）：整個騎士都看得到、沒被字蓋住，字都在畫面裡，沒有樹或路燈擋鏡頭`, face.臉.在畫面內 && !face.臉.被字蓋住 && face.車.在畫面內 && face.騎士.整個在畫面內 && !face.騎士.被字蓋到 && face.騎士.佔畫面高 > 0.22 &&
      face.字.在畫面內 && face.字.出發鈕 && face.擋鏡頭的樹或路燈 === 0 && face.輪子貼地, JSON.stringify(face));
    if (name === '電腦') {
      await t.evaluate(() => { const g = __game; g.G.paused = true; for (let i = 0; i < 60 * 30; i++) g.step(1 / 30); g.G.paused = false; });
      const wet = await t.evaluate(() => __game.player.coatS.value > 0.5);
      await t.click('#btn-start'); await t.waitForTimeout(300);
      const st = await t.evaluate(() => ({ t: __game.G.t, wx: document.getElementById('wx-name').textContent, x: __game.player.x, z: __game.player.z, lane: __game.player.z - __game.city.P(2), view: !!__game.camera.view && __game.camera.view.enabled }));
      check('標題放到下雨再按出發：回到晴朗早晨、人在順向機車道、鏡頭回到車後', wet && st.t < 10 && st.wx === '晴朗早晨' && Math.abs(st.lane - 4.6) < 0.2 && !st.view, JSON.stringify(st));
    }
    await ctx.close();
  }
  // 9. 手機版面：左上、右上、搖桿、按鈕互相不壓到；提示最多兩則，送達結果一定留著
  for (const [name, w, h] of [['手機橫拿', 844, 390], ['小手機橫拿', 667, 375], ['手機直拿', 390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const t = await ctx.newPage(); t.on('pageerror', (e) => errs.push(name + '：' + e.message));
    await t.goto(BASE + '?play&fixed'); await t.waitForFunction(() => window.__game && __game.G.state === 'play', null, { timeout: 60000 });
    if (h > w) { await t.waitForTimeout(300); await t.tap('#btn-rotate-ok'); }
    await t.evaluate(() => { __game.G.jobCooldown = 0; __game.G.money = 2364; });
    await t.waitForFunction(() => __game.G.job, null, { timeout: 20000 });
    await t.waitForTimeout(1200);
    const lay = await t.evaluate(() => {
      const sel = ['.money', '#rating', '#collect', '#job', '#wx', '#minimap', '#where', '#btn-pause', '#stick', '.tb.small', '.tb.gas', '.tb:not(.small):not(.gas)'];
      const rc = sel.map((q) => { const el = document.querySelector(q), r = el.getBoundingClientRect(); return { q, show: r.width > 0 && getComputedStyle(el).display !== 'none', l: r.left, t: r.top, r: r.right, b: r.bottom }; }).filter((o) => o.show);
      const bad = [];
      for (let i = 0; i < rc.length; i++) for (let j = i + 1; j < rc.length; j++) { const a = rc[i], c = rc[j]; if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) bad.push(a.q + ' 壓到 ' + c.q); }
      const out = rc.filter((o) => o.l < 0 || o.t < 0 || o.r > innerWidth || o.b > innerHeight).map((o) => o.q + ' 超出畫面');
      return bad.concat(out);
    });
    check(`手機版面（${name}）：介面互相不壓到、都在畫面內`, lay.length === 0, lay.join('、'));
    // 一口氣來四則提示：最多留兩則，而且「送達」那則一定在（先等開場的大字報收掉：大字報在的時候會少留一則）
    await t.waitForFunction(() => document.getElementById('banner').classList.contains('hidden'), null, { timeout: 10000 }); await t.waitForTimeout(500);
    const ts = await t.evaluate(async () => {
      const g = __game; document.getElementById('toasts').innerHTML = '';
      g.toast('店家｜慢慢騎', 'say', 3); g.toast('送達　+$100', 'good', 3); g.toast('手機推播　今天有雨', 'push', 3); g.toast('玩法提示', 'info', 3);
      await new Promise((r) => setTimeout(r, 300));
      return [...document.getElementById('toasts').children].map((c) => c.textContent);
    });
    check(`手機提示（${name}）：最多疊兩則，送達結果不會被擠掉`, ts.length === 2 && ts.some((x) => x.startsWith('送達')), JSON.stringify(ts));
    check(`大字報與提示（${name}）：長字也不壓到訂單卡、小地圖，彼此不重疊`, ...(await bannerClash(t)));
    await ctx.close();
  }
  // 10. 電腦的矮視窗（筆電）：大字報、兩則提示、訂單卡互相不壓到
  for (const [name, w, h] of [['電腦', 1280, 720], ['筆電矮視窗', 1366, 650]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    const t = await ctx.newPage(); t.on('pageerror', (e) => errs.push(name + '：' + e.message));
    await t.goto(BASE + '?play&fixed'); await t.waitForFunction(() => window.__game && __game.G.state === 'play', null, { timeout: 60000 });
    await t.evaluate(() => { __game.G.jobCooldown = 0; });
    await t.waitForFunction(() => __game.G.job, null, { timeout: 20000 });
    await t.waitForFunction(() => document.getElementById('banner').classList.contains('hidden'), null, { timeout: 10000 }); await t.waitForTimeout(500);
    check(`大字報與提示（${name}）：長字也不壓到訂單卡、小地圖，彼此不重疊`, ...(await bannerClash(t)));
    await ctx.close();
  }
  if (URL.includes('vrm=')) check('自訂角色（.vrm）有坐上機車', await p.evaluate(() => !!(__game.vrm && __game.player.custom && __game.player.custom.parent)));
  check('沒有程式錯誤', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(fail ? 1 : 0);
})();
