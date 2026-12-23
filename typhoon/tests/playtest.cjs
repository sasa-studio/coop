// 《颱風假》瀏覽器試玩檢查（Playwright）：跑單一輪、闖紅燈會被追、車流 3 分鐘不卡死
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node typhoon/tests/playtest.cjs
// 自訂角色：URL='http://127.0.0.1:8765/typhoon/?play&fixed&vrm=你的.vrm' node typhoon/tests/playtest.cjs
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8765/typhoon/?play&fixed';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  let fail = 0; const check = (name, ok, info) => { console.log(ok ? '✓' : '✗', name, info ?? ''); if (!ok) fail++; };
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
  await p.evaluate(() => {
    const g = __game, it = g.city.inters.find((q) => q.i === 2 && q.j === 2);
    const gr = g.T.traffic.green, ye = g.T.traffic.yellow, C = 2 * (gr + ye);
    for (let k = 0; k < 60; k += 0.25) { const kk = (((g.G.t + k + it.offset) % C) + C) % C; if (kk >= gr + ye + 1 && kk < C - 4) { g.G.t += k; break; } }
    g.T.police.noticeChance = 1; g.G.chase = null; g.player.reset(it.x - 13, it.z + 4.5, Math.PI / 2); g.player.vx = 12;
  });
  await p.keyboard.down('KeyW');
  await p.waitForFunction(() => __game.G.chase, null, { timeout: 30000 }).catch(() => {});
  await p.keyboard.up('KeyW');
  check('紅燈直衝路口會被警察追', await p.evaluate(() => !!__game.G.chase));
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
  if (URL.includes('vrm=')) check('自訂角色（.vrm）有坐上機車', await p.evaluate(() => !!(__game.vrm && __game.player.custom && __game.player.custom.parent)));
  check('沒有程式錯誤', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(fail ? 1 : 0);
})();
