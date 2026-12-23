// 《颱風假》六種玩家個性自動試騎：電腦照著導航真的騎（走遊戲本身的鍵盤輸入與物理），量每種人玩起來怎樣。
// 用法：在 coop 根目錄開 python3 -m http.server 8765，然後
//   node typhoon/tests/riders.cjs            六種人各騎 3 局、每局 10 分鐘（遊戲時間），印對照表
//   node typhoon/tests/riders.cjs 新手 5 600  只跑新手、5 局、每局 600 秒
//   node typhoon/tests/riders.cjs 逃跑 4      量警察追人：被追就逃的鍵盤玩家（手機逃跑＝沒有催到底的觸控玩家）
// 不畫畫面、直接往前算（__game.step），一局大約幾秒。數字會隨種子浮動，要看趨勢不要看單局。
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:8765/typhoon/?play&fixed';

// cruise 平常騎多快（公尺／秒）、corner 轉彎前降到多少、obey 等不等紅燈、react 反應慢幾秒、lane 離中線幾公尺（負的＝逆向）
const PERSONAS = {
  新手: { cruise: 9, corner: 4.5, obey: true, react: 0.45, lane: 4.6, boost: false, patient: true },
  手機休閒: { cruise: 11, corner: 5.5, obey: true, react: 0.35, lane: 4.6, boost: false, patient: true },
  急躁: { cruise: 21, corner: 9, obey: false, react: 0.15, lane: 3.2, boost: true, patient: false },
  硬核: { cruise: 21, corner: 8.5, obey: true, react: 0.1, lane: 4.2, boost: true, patient: false },
  搗蛋: { cruise: 15, corner: 8, obey: false, react: 0.2, lane: -4.6, boost: true, patient: false, honk: true },
  收集控: { cruise: 12, corner: 6, obey: true, react: 0.3, lane: 4.6, boost: false, patient: true, collect: true },
};
// 另外量「警察追人公不公平」用的兩種人（要指名才跑）：不等紅燈，被追就丟下訂單、往離警車最遠的路口逃。
// 逃跑＝鍵盤玩家（可以按 Shift 催到底）；手機逃跑＝觸控玩家（沒有催到底的按鈕）
const EXTRA = {
  逃跑: { cruise: 21, corner: 9, obey: false, react: 0.15, lane: 3.2, boost: true, patient: false, flee: true },
  手機逃跑: { cruise: 17, corner: 8, obey: false, react: 0.25, lane: 3.6, boost: false, patient: false, flee: true },
};

// 這個函式整段丟進瀏覽器裡跑
async function ride(cfg) {
  const { navRoute } = await import(new URL('js/sim.js', location.href).href);   // 跟遊戲用同一個導航
  const g = window.__game, G = g.G, T = g.T, pl = g.player, c = g.city;
  const S = c.S, HALF = c.R / 2, DT = 1 / 30;
  G.paused = true;                                    // 停掉畫面那邊的自動前進，改由這裡一步一步算
  let a = cfg.seed >>> 0;
  G.rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = cfg.p;
  // 實驗用：換紅綠燈的排法再量（WAVE=每個路口晚幾秒、GREEN／YELLOW=秒數）
  if (cfg.green) T.traffic.green = cfg.green;
  if (cfg.yellow) T.traffic.yellow = cfg.yellow;
  if (cfg.wave) { const C = 2 * (T.traffic.green + T.traffic.yellow); for (const it of c.inters) it.offset = ((-(it.i + it.j) * cfg.wave) % C + C) % C; }
  const held = new Set();
  const key = (code, on) => { if (on === held.has(code)) return; if (on) held.add(code); else held.delete(code); window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code })); };
  const adiff = (x, y) => { let d = y - x; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  const light = (it, t) => { const gr = T.traffic.green, ye = T.traffic.yellow, C = 2 * (gr + ye), k = (((t + it.offset) % C) + C) % C; return { x: k < gr ? 'g' : k < gr + ye ? 'y' : 'r', z: k < gr + ye ? 'r' : k < 2 * gr + ye ? 'g' : 'y' }; };

  // 量測
  const M = { jobs: [], wallHits: 0, carHits: 0, redRuns: 0, chases: 0, caught: 0, escaped: 0, stuck: 0, redWait: 0, wrongWay: 0, moving: 0, arcade: 0, fines: 0, topSpeed: 0, cats: 0, fortunes: 0, phases: {} };
  const step0 = pl.step.bind(pl);
  pl.step = (...args) => { const r = step0(...args); if (r.impact > 3.5) M.wallHits++; return r; };
  const col0 = g.traffic.collidePlayer.bind(g.traffic); let carCd = 0;
  g.traffic.collidePlayer = (p) => {
    const h = col0(p);
    if (h && carCd <= 0) {
      M.carHits++; carCd = 1;
      const v = h.v, fx = Math.sin(pl.h), fz = Math.cos(pl.h), rx = v.x - pl.x, rz = v.z - pl.z;
      // 撞到的那一刻：對方在我前面還是後面、是不是正在轉彎、兩邊多快
      (M.hits = M.hits || []).push({ t: +G.t.toFixed(1), kind: v.kind, turning: !!v.turn, ahead: +(rx * fx + rz * fz).toFixed(1), side: +(rx * fz - rz * fx).toFixed(1), me: +pl.speed.toFixed(1), it: +v.v.toFixed(1), sameDir: +(Math.sin(v.h) * fx + Math.cos(v.h) * fz).toFixed(1), stage: G.job ? G.job.stage : '-' });
    }
    return h;
  };

  let cur = null, prevJob = null, prevStage = null, prevDelivered = G.delivered, prevOff = G.offenses, prevChase = false, prevMoney = G.money;
  let slow = 0, backT = 0, backSteer = 0, avoidT = 0, steerAcc = 0, fleeTgt = null, fleeT = 0;
  const queue = [];                                   // 反應延遲：決定要晚幾格才生效
  const delay = Math.round(P.react / DT);
  const cats0 = g.extras.catCount, fort0 = g.save.fortunes;

  const steps = Math.round(cfg.seconds / DT);
  for (let n = 0; n < steps; n++) {
    const t = G.t, j = G.job;
    // ---- 這一格的目標 ----
    let tgt = j ? (j.stage === 'pickup' ? j.shop : j.to) : null, tgtKind = j ? 'job' : null;
    if (P.collect) {                                  // 收集控：沒單、或手上的單還沒取貨時，先去摸最近的貓；摸完去求籤
      const cat = g.extras.cats.filter((q) => !q.got).sort((u, v) => Math.hypot(u.x - pl.x, u.z - pl.z) - Math.hypot(v.x - pl.x, v.z - pl.z))[0];
      if (cat && (!j || j.stage === 'pickup')) { tgt = cat; tgtKind = 'cat'; }
      else if (!cat && g.save.fortunes === fort0 && c.special.burner && (!j || j.stage === 'pickup')) { tgt = { x: c.special.burner.x, z: c.special.burner.z + 2.6 }; tgtKind = 'burner'; }
    }
    const fx = Math.sin(pl.h), fz = Math.cos(pl.h), sp = pl.speed;
    if (P.flee && G.chase) {                          // 被追：先不管單，往離警車最遠、又不用回頭的路口騎，到了再換下一個
      fleeT -= DT;
      if (!fleeTgt || fleeT <= 0 || Math.hypot(fleeTgt.x - pl.x, fleeTgt.z - pl.z) < 22) {
        const cx = G.chase.x, cz = G.chase.z, dC = Math.hypot(cx - pl.x, cz - pl.z) || 1; let bs = -1e9;
        for (const it of c.inters) {
          const dM = Math.hypot(it.x - pl.x, it.z - pl.z); if (dM < 40) continue;
          const toward = ((it.x - pl.x) * (cx - pl.x) + (it.z - pl.z) * (cz - pl.z)) / (dM * dC), ahead = ((it.x - pl.x) * fx + (it.z - pl.z) * fz) / dM;
          const sc = Math.hypot(it.x - cx, it.z - cz) - dM * 0.3 - toward * 80 + ahead * 40;
          if (sc > bs) { bs = sc; fleeTgt = it; }
        }
        fleeT = 6;
      }
      tgt = fleeTgt; tgtKind = 'flee';
    } else fleeTgt = null;
    let aim = null, vDes = 0, err = 0;
    if (tgt) {
      const dT = Math.hypot(tgt.x - pl.x, tgt.z - pl.z);
      // 路線：跟遊戲的導航一樣沿道路格線走（收集目標自己算一條簡單的）
      const route = tgtKind === 'job' && G.route ? G.route : navRoute(c, pl.x, pl.z, tgt.x, tgt.z);
      const stopFull = tgtKind === 'burner' || (j && tgtKind === 'job' && j.stage === 'pickup' && j.oneStop && j.hold);
      if (dT < 16) {                                  // 最後一段：直接對著門口
        aim = tgt;
        vDes = Math.min(P.cruise, tgtKind === 'cat' ? Math.max(1.6, dT * 0.5) : stopFull ? (dT < 2.6 ? 0 : Math.max(1.2, dT * 0.45)) : Math.max(3, dT * 0.6));
      } else {
        // 找出目前這一段與下一段（跳過太短的）
        const pts = [route[0]]; for (let k = 1; k < route.length; k++) { const q = route[k], l = pts[pts.length - 1]; if (Math.hypot(q.x - l.x, q.z - l.z) > 1.5 || k === route.length - 1) pts.push(q); }
        const w0 = pts[0], w1 = pts[1], w2 = pts[2] || null;
        const len = Math.hypot(w1.x - w0.x, w1.z - w0.z) || 1, dx = (w1.x - w0.x) / len, dz = (w1.z - w0.z) / len;
        const lane = P.lane + (avoidT > 0 ? -2.6 * Math.sign(P.lane) : 0);
        const onLane = (bx, bz, ux, uz, s) => ({ x: bx + ux * s + (-uz) * lane, z: bz + uz * s + ux * lane });   // 行進方向 (ux,uz) 的右手邊是 (-uz, ux)
        const L = Math.max(6, Math.min(14, Math.abs(sp) * 0.8));
        let turn = false, cut = 0;
        if (w2) { const l2 = Math.hypot(w2.x - w1.x, w2.z - w1.z) || 1, ex = (w2.x - w1.x) / l2, ez = (w2.z - w1.z) / l2; turn = Math.abs(dx * ex + dz * ez) < 0.7; cut = turn ? 7.5 : 0;
          if (len + 0 < L + cut) aim = onLane(w1.x, w1.z, ex, ez, Math.max(2, L + cut - len));
        }
        if (!aim) aim = onLane(w0.x, w0.z, dx, dz, Math.min(len, L));
        vDes = P.cruise;
        if (turn && len < 16) vDes = Math.min(vDes, P.corner + Math.max(0, len - 8) * 0.6);
      }
      err = adiff(pl.h, Math.atan2(aim.x - pl.x, aim.z - pl.z));
      vDes *= 1 - 0.65 * Math.min(1, Math.abs(err) / 0.9);
      if (Math.abs(err) > 1.6) vDes = Math.min(vDes, 3.5);  // 要迴轉：慢慢轉
      // 紅燈：沿目前行進方向找下一個路口
      const alongX = Math.abs(fx) > Math.abs(fz), dir = alongX ? Math.sign(fx) : Math.sign(fz);
      const pos = alongX ? pl.x : pl.z, line = Math.round((alongX ? pl.z : pl.x) / S);
      const onRoad = Math.abs((alongX ? pl.z : pl.x) - line * S) < HALF + 3.4;
      let k = dir > 0 ? Math.ceil((pos + HALF) / S) : Math.floor((pos - HALF) / S);
      const edge = (k * S - dir * HALF - pos) * dir;   // 到路口框的距離
      if (onRoad && k >= 0 && k <= c.G && line >= 0 && line <= c.G && edge > 0 && edge < 40) {
        const it = c.inters[alongX ? line * (c.G + 1) + k : k * (c.G + 1) + line];
        const st = it ? light(it, t)[alongX ? 'x' : 'z'] : 'g';
        const stopD = edge - 3.4;
        if (P.obey && st !== 'g' && !(st === 'y' && stopD < Math.abs(sp) * 0.5)) {
          vDes = Math.min(vDes, Math.sqrt(2 * 9 * Math.max(0, stopD - 0.4)));
          if (Math.abs(sp) < 0.5) M.redWait += DT;
        }
      }
      // 前面有車
      if (avoidT > 0) avoidT -= DT;
      for (const v of g.traffic.all) {
        const rx = v.x - pl.x, rz = v.z - pl.z, ahead = rx * fx + rz * fz, side = rx * fz - rz * fx;
        if (ahead > 0.5 && ahead < 5 + Math.abs(sp) * 0.7 && Math.abs(side) < 1.5) {
          const vf = Math.sin(v.h) * fx * v.v + Math.cos(v.h) * fz * v.v;
          if (P.patient) vDes = Math.min(vDes, Math.max(0, vf) + Math.max(0, ahead - 4) * 0.8);
          else { avoidT = 1.6; vDes = Math.min(vDes, Math.max(4, vf + ahead)); }
        }
      }
    }
    // ---- 卡住就倒車 ----
    if (tgt && vDes > 1.5 && Math.abs(sp) < 0.4 && backT <= 0) { slow += DT; if (slow > 1.6) { M.stuck++; backT = 1.3; backSteer = err > 0 ? -1 : 1; slow = 0; } } else if (backT <= 0) slow = 0;
    // 油門煞車的決定晚 react 秒才生效（看到紅燈、前車要反應時間）；轉彎是手的直覺，不延遲
    queue.push(vDes); const vLate = queue.length > delay ? queue.shift() : 0, vGo = Math.min(vLate, vDes + 3);
    // 轉向：鍵盤只有開跟關，用「點按」模擬轉多轉少（差越多按越久），並看目前轉速提前收手
    const e = err - pl.yawRate * 0.16;
    let st = 0; steerAcc += Math.min(1, Math.abs(e) / 0.32); if (steerAcc >= 1) { steerAcc -= 1; st = e > 0 ? 1 : -1; } if (Math.abs(e) < 0.02) { st = 0; steerAcc = 0; }
    let d;
    if (backT > 0) { backT -= DT; d = { w: false, s: true, st: backSteer, sh: false }; }
    else d = { w: sp < vGo - 0.4, s: sp > vGo + 1.6 || (vGo < 0.3 && sp > 0.15), st, sh: !!P.boost && vGo > 17.5 && Math.abs(err) < 0.2 };
    if (G.chase && !P.patient) d.sh = true;                 // 被追：急躁的人催到底
    key('KeyW', d.w); key('KeyS', d.s); key('KeyA', d.st > 0); key('KeyD', d.st < 0); key('ShiftLeft', d.sh);
    if (P.honk && n % 150 === 0) { key('KeyH', true); key('KeyH', false); }

    // ---- 往前算一格 ----
    const ox = pl.x, oz = pl.z;
    g.step(DT);
    carCd -= DT;
    // ---- 記錄 ----
    const nj = G.job;
    if (nj && nj !== prevJob) { cur = { task: nj.task || null, dist: Math.round(nj.dist), limit: nj.time, pay: nj.pay, t0: t, toShop: Math.round(Math.hypot(nj.shop.x - pl.x, nj.shop.z - pl.z)), wx: G.lastWx }; }
    if (nj && cur && nj.stage === 'drop' && prevStage === 'pickup') cur.pickT = +(t - cur.t0).toFixed(1);
    if (nj && cur) { cur.left = nj.left; cur.bumps = nj.bumps; }
    if (G.delivered > prevDelivered && cur) { cur.done = true; cur.stars = G.ratings[G.ratings.length - 1]; cur.onTime = cur.left > 0; cur.rideT = +(cur.limit - cur.left).toFixed(1); cur.margin = +(cur.left / cur.limit).toFixed(2); M.jobs.push(cur); cur = null; }
    else if (!nj && prevJob && cur) { cur.done = true; cur.oneStop = true; cur.pickT = +(t - cur.t0).toFixed(1); M.jobs.push(cur); cur = null; }
    prevJob = nj; prevStage = nj ? nj.stage : null; prevDelivered = G.delivered;
    if (G.chase && !prevChase) M.chases++;
    if (!G.chase && prevChase) { if (G.offenses > prevOff) M.caught++; else M.escaped++; }
    if (G.offenses > prevOff) M.fines += Math.max(0, prevMoney - G.money);
    prevChase = !!G.chase; prevOff = G.offenses; prevMoney = G.money;
    // 闖紅燈（跟遊戲同一個判定）
    for (const it of c.inters) {
      const inNow = Math.abs(pl.x - it.x) < HALF && Math.abs(pl.z - it.z) < HALF, inBefore = Math.abs(ox - it.x) < HALF && Math.abs(oz - it.z) < HALF;
      if (inNow && !inBefore && Math.abs(pl.speed) > T.police.redLightMinSpeed) { const st = light(it, G.t); if ((Math.abs(ox - it.x) >= HALF ? st.x : st.z) === 'r') M.redRuns++; }
    }
    // 逆向：在路段上、騎在行進方向的左半邊
    if (Math.abs(pl.speed) > 3) {
      M.moving += DT; M.topSpeed = Math.max(M.topSpeed, Math.abs(pl.speed));
      const ax = Math.abs(fx) > Math.abs(fz), ln = Math.round((ax ? pl.z : pl.x) / S), off = (ax ? pl.z : pl.x) - ln * S, along = ax ? pl.x : pl.z;
      const mid = Math.abs(along - Math.round(along / S) * S) > HALF + 2;
      if (mid && Math.abs(off) < HALF && off * (ax ? Math.sign(fx) : -Math.sign(fz)) < -0.8) M.wrongWay += DT;
    }
    M.phases[G.lastWx] = (M.phases[G.lastWx] || 0) + DT;
    if (cfg.trace && n % 15 === 0 && G.t < cfg.trace) (M.trace = M.trace || []).push([+G.t.toFixed(1), +pl.x.toFixed(1), +pl.z.toFixed(1), +pl.h.toFixed(2), +pl.speed.toFixed(1), +vDes.toFixed(1), +err.toFixed(2), aim ? +aim.x.toFixed(1) : null, aim ? +aim.z.toFixed(1) : null, tgt ? +tgt.x.toFixed(1) : null, tgt ? +tgt.z.toFixed(1) : null, nj ? nj.stage : '-', (d.w ? 'W' : '') + (d.s ? 'S' : '') + (d.st > 0 ? 'A' : d.st < 0 ? 'D' : '')]);
  }
  for (const k of [...held]) key(k, false);
  M.money = G.money; M.delivered = G.delivered; M.offenses = G.offenses; M.cats = g.extras.catCount - cats0; M.fortunes = g.save.fortunes - fort0;
  M.unfinished = cur ? { ...cur, age: +(G.t - cur.t0).toFixed(0) } : null;
  M.end = { x: +pl.x.toFixed(1), z: +pl.z.toFixed(1) };
  return M;
}

(async () => {
  Object.assign(PERSONAS, process.argv[2] && EXTRA[process.argv[2]] ? { [process.argv[2]]: EXTRA[process.argv[2]] } : {});
  const only = process.argv[2] && PERSONAS[process.argv[2]] ? process.argv[2] : null;
  const runs = +(process.argv[3] || 3), seconds = +(process.argv[4] || 600);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const rows = [], detail = {};
  for (const name of only ? [only] : Object.keys(PERSONAS)) {
    const all = [];
    for (let r = 0; r < runs; r++) {
      const p = await b.newPage({ viewport: { width: 640, height: 360 } });
      const errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.goto(URL); await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', null, { timeout: 90000 });
      const m = await p.evaluate(ride, { p: PERSONAS[name], seconds, seed: 1000 + r * 77, trace: +(process.env.TRACE || 0), wave: +(process.env.WAVE || 0), green: +(process.env.GREEN || 0), yellow: +(process.env.YELLOW || 0) });
      if (m.trace) { for (const q of m.trace) console.log(q.join('\t')); delete m.trace; }
      if (errs.length) console.log('頁面錯誤', name, errs.slice(0, 3));
      all.push(m); await p.close();
    }
    detail[name] = all;
    const sum = (f) => all.reduce((s, m) => s + f(m), 0), jobs = all.flatMap((m) => m.jobs.filter((j) => !j.oneStop));
    const avg = (arr) => arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
    rows.push({
      個性: name, 送達每局: +(sum((m) => m.delivered) / runs).toFixed(1), 準時: jobs.length ? Math.round(jobs.filter((j) => j.onTime).length / jobs.length * 100) + '%' : '-',
      平均星: +avg(jobs.map((j) => j.stars)).toFixed(2), 剩餘時間比: +avg(jobs.map((j) => j.margin)).toFixed(2), 取貨秒: +avg(jobs.map((j) => j.pickT || 0)).toFixed(1),
      收入每局: Math.round(sum((m) => m.money) / runs), 撞牆: +(sum((m) => m.wallHits) / runs).toFixed(1), 撞車: +(sum((m) => m.carHits) / runs).toFixed(1),
      闖紅燈: +(sum((m) => m.redRuns) / runs).toFixed(1), 被追: +(sum((m) => m.chases) / runs).toFixed(1), 被開單: +(sum((m) => m.caught) / runs).toFixed(1), 甩掉: +(sum((m) => m.escaped) / runs).toFixed(1), 罰款: Math.round(sum((m) => m.fines) / runs),
      等紅燈秒: Math.round(sum((m) => m.redWait) / runs), 逆向比: Math.round(sum((m) => m.wrongWay) / Math.max(1, sum((m) => m.moving)) * 100) + '%', 卡住: +(sum((m) => m.stuck) / runs).toFixed(1),
      貓: +(sum((m) => m.cats) / runs).toFixed(1), 求籤: +(sum((m) => m.fortunes) / runs).toFixed(1),
    });
  }
  console.table(rows);
  if (process.env.DETAIL) for (const [name, all] of Object.entries(detail)) for (const m of all) { console.log(name, JSON.stringify({ ...m, jobs: undefined, hits: undefined })); for (const j of m.jobs) console.log('   ', JSON.stringify(j)); }
  if (process.env.HITS) for (const [name, all] of Object.entries(detail)) for (const m of all) for (const h of m.hits || []) console.log(name, JSON.stringify(h));
  await b.close();
})();
