// 沙沙與呼嚕：雙人合作規則（網頁版）。
// 必須跟 Unity 版 Assets/_Sasa/Scripts/Runtime/Coop/CoopSim.cs 逐格一致：
// 只用加減乘除、Math.floor/abs/min/max，運算順序兩邊照抄，CI（tools/coop/test_parity.mjs）重播比對。
// 座標：x 往右、y 往下，單位＝格；角色的 x＝腳底中心、y＝腳底。每秒 60 格（tick）。

export const DT = 1 / 60;
export const BTN = { L: 1, R: 2, J: 4, A: 8 };
const EPS = 1e-6;

// 沙瓶小舖的工作站種類
export const SHOP_STATIONS = ['pile', 'sieve', 'dye', 'shelf', 'table', 'press', 'counter', 'bin'];
// 放到桌上合成：空瓶＋細沙＝白沙瓶（未封），空瓶＋粉紅沙＝粉紅沙瓶（未封）
export function combine(a, b) {
  if ((a === 'bottle' && b === 'fine') || (a === 'fine' && b === 'bottle')) return 'wb';
  if ((a === 'bottle' && b === 'pink') || (a === 'pink' && b === 'bottle')) return 'pb';
  return '';
}

const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));

export class CoopSim {
  constructor(level, tuning) {
    this.lv = level; this.T = tuning;
    this.rows = level.map.length; this.cols = level.map[0].length;
    this.tiles = [];            // 每格一個字元，可變（裂磚會被壓碎）
    this.golds = []; this.bottles = []; this.crates = []; this.broken = [];
    let spawn = [[1.5, 1], [3, 1]];
    for (let r = 0; r < this.rows; r++) {
      const line = level.map[r];
      for (let c = 0; c < this.cols; c++) {
        const ch = c < line.length ? line[c] : '.';
        let t = '.';
        if (ch === '#' || ch === '-' || ch === 'x' || ch === 's' || ch === '~' || ch === 'w' || ch === 'i' || ch === 'u') t = ch;   // ~＝水（第三世界）；w＝雪堆、i＝冰（第四世界）；u＝上升氣流（第五世界，不擋人）
        else if (ch === 'o') this.golds.push({ x: c, y: r, got: false });
        else if (ch === '*') this.bottles.push({ x: c, y: r, got: false });
        else if (ch === 'S') spawn[0] = [c + 0.5, r + 1];
        else if (ch === 'H') spawn[1] = [c + 0.5, r + 1];
        else if (ch === 'B') this.crates.push({ x: c + 0.5, y: r + 1, w: 1, h: 1, vx: 0, vy: 0, dxLast: 0, grounded: false, sx: c + 0.5, sy: r + 1 });
        this.tiles.push(t);
      }
    }
    this.plates = []; this.gates = []; this.bridges = []; this.lifts = []; this.switches = []; this.wheels = []; this.flags = []; this.door = null;
    for (const o of level.objects || []) {
      if (o.type === 'plate') this.plates.push({ x: o.x, y: o.y, w: o.w || 1, heavy: !!o.heavy, ch: o.ch, down: false });
      else if (o.type === 'gate') this.gates.push({ x: o.x, y: o.y, h: o.h || 3, ch: o.ch, open: false });
      else if (o.type === 'bridge') this.bridges.push({ x: o.x, y: o.y, w: o.w || 3, ch: o.ch, on: false });
      else if (o.type === 'lift') this.lifts.push({ x: o.x, y: o.y, w: o.w || 3, rise: o.rise || 3, ch: o.ch, t: 0, top: o.y });
      else if (o.type === 'switch') this.switches.push({ x: o.x, y: o.y, ch: o.ch, need: o.need || '', on: false });
      else if (o.type === 'wheel') this.wheels.push({ x: o.x, y: o.y, ch: o.ch, charge: 0, on: false });
      else if (o.type === 'flag') this.flags.push({ x: o.x, y: o.y });
      else if (o.type === 'door') this.door = { x: o.x, y: o.y };
      else if (SHOP_STATIONS.includes(o.type)) (this.stations || (this.stations = [])).push({ type: o.type, x: o.x, y: o.y, item: '', prog: 0 });
    }
    if (!this.stations) this.stations = [];
    // 沙瓶小舖（煮過頭式的限時分工關）：level.shop 有設才啟用
    this.shop = level.shop || null;
    this.score = 0; this.served = 0; this.orders = []; this.orderNext = 0; this.orderTimer = 0; this.orderSeq = 0;
    this.timeLeft = this.shop ? Math.floor(this.shop.time * 60) : 0;
    this.channels = {};
    this.spawn = spawn;
    this.checkpoint = { x: (spawn[0][0] + spawn[1][0]) / 2, y: spawn[1][1] };
    this.cpIndex = -1;
    // 第二世界起 2P 換朋友：關卡寫 partner（例如 "mimi"）就用 tuning.partners 裡那位的數值
    this.softTotal = 0; for (const t of this.tiles) if (t === 's') this.softTotal++;
    this.snowTotal = 0; for (const t of this.tiles) if (t === 'w') this.snowTotal++;
    this.players = [];
    for (let i = 0; i < 2; i++) {
      let d = tuning.players[i];
      if (i === 1 && level.partner) for (const q of tuning.partners || []) if (q.id === level.partner) d = q;
      this.players.push({
        i, d, x: spawn[i][0], y: spawn[i][1], w: d.w, h: d.h, vx: 0, vy: 0, face: 1,
        grounded: false, groundRef: -1, coyote: 0, buf: 0, jumping: false, cut: false,
        prev: 0, state: 'play', timer: 0, dxLast: 0, dyLast: 0,
        roll: 0, rollReady: true, rollCd: 0, lock: 0, carrying: false, carried: false, pushing: false, item: '', wheel: -1, spin: false, swim: false, pull: 0, pullN: 0, pullD: 0, dash: 0, dashCd: 0, flaps: d.flaps || 0, glide: false, cling: 0,
        // 自己走到過的最近檢查點：掉坑後回這裡（不回夥伴身邊，不能靠掉坑跳過機關）
        cpi: -1, cpx: spawn[i][0], cpy: spawn[i][1], rx: spawn[i][0],
      });
    }
    this.tick = 0; this.goldCount = 0; this.bottleCount = 0; this.doorTimer = 0; this.cleared = false;
    this.events = [];
  }

  // ---------- 地形查詢 ----------
  tileAt(c, r) {
    if (c < 0 || c >= this.cols) return '#';            // 左右兩側是牆
    if (r < 0 || r >= this.rows) return '.';            // 上方與下方是空的（下方掉出去）
    return this.tiles[r * this.cols + c];
  }
  // 水面：腳底那格是水，就往上找到最上面那一格水，回傳水面的 y；不在水裡回 -1
  waterTop(b) {
    const c = Math.floor(b.x);
    let r = Math.floor(b.y - 0.05);
    if (this.tileAt(c, r) !== '~') return -1;
    while (this.tileAt(c, r - 1) === '~') r--;
    return r;
  }
  // 把跟 (l,t,r,b) 重疊的實心方塊依序交給 fn(left, top, right, bottom, kind, ref)
  solids(l, t, r, b, self, fn) {
    // 左、上也留 EPS：被牆推回來剛好貼齊時，浮點誤差不能算成卡在牆裡（2-9 亂按測試抓到被往下推出地面）
    const c0 = Math.floor(l + EPS), c1 = Math.floor(r - EPS), r0 = Math.floor(t + EPS), r1 = Math.floor(b - EPS);
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      const k = this.tileAt(cc, rr);
      if (k === '#' || k === 'x' || k === 's' || k === 'w' || k === 'i') fn(cc, rr, cc + 1, rr + 1, k, rr * this.cols + cc);
    }
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (!g.open && l < g.x + 1 - EPS && r > g.x + EPS && t < g.y + g.h - EPS && b > g.y + EPS) fn(g.x, g.y, g.x + 1, g.y + g.h, 'gate', i);
    }
    for (let i = 0; i < this.crates.length; i++) {
      const k = this.crates[i];
      if (k === self) continue;
      const kl = k.x - 0.5, kt = k.y - 1;
      if (l < kl + 1 - EPS && r > kl + EPS && t < kt + 1 - EPS && b > kt + EPS) fn(kl, kt, kl + 1, kt + 1, 'crate', i);
    }
    for (let i = 0; i < this.lifts.length; i++) {
      const L = this.lifts[i];
      if (l < L.x + L.w - EPS && r > L.x + EPS && t < L.top + 1 - EPS && b > L.top + EPS) fn(L.x, L.top, L.x + L.w, L.top + 1, 'lift', i);
    }
  }

  // ---------- 移動與碰撞（先 x 後 y） ----------
  moveX(b, dx, self) {
    if (dx === 0) return null;
    b.x += dx;
    let hit = null, edge = dx > 0 ? 1e9 : -1e9;
    this.solids(b.x - b.w / 2, b.y - b.h, b.x + b.w / 2, b.y, self, (l, t, r, bt, kind, ref) => {
      if (dx > 0) { if (l < edge) { edge = l; hit = { kind, ref }; } }
      else if (r > edge) { edge = r; hit = { kind, ref }; }
    });
    if (hit) b.x = dx > 0 ? edge - b.w / 2 : edge + b.w / 2;
    return hit;
  }
  moveY(b, dy, self, other) {
    const prevB = b.y;
    b.y += dy;
    let hit = null, edge = dy > 0 ? 1e9 : -1e9;
    this.solids(b.x - b.w / 2, b.y - b.h, b.x + b.w / 2, b.y, self, (l, t, r, bt, kind, ref) => {
      if (dy > 0) { if (t < edge) { edge = t; hit = { kind, ref }; } }
      else if (bt > edge) { edge = bt; hit = { kind, ref }; }
    });
    if (dy > 0) {
      // 單向平台：只有從上面落下才站得住
      const l = b.x - b.w / 2, r = b.x + b.w / 2;
      const r0 = Math.floor(prevB - EPS) + 1, r1 = Math.floor(b.y - EPS);
      for (let rr = r0; rr <= r1; rr++) {
        if (rr >= edge) break;
        for (let cc = Math.floor(l); cc <= Math.floor(r - EPS); cc++) {
          if (this.tileAt(cc, rr) === '-' && rr < edge) { edge = rr; hit = { kind: 'oneway', ref: rr * this.cols + cc }; }
        }
      }
      // 機關放下的木板橋：單向平台
      for (let i = 0; i < this.bridges.length; i++) {
        const g = this.bridges[i];
        if (g.on && prevB <= g.y + EPS && b.y > g.y && g.y < edge && l < g.x + g.w - EPS && r > g.x + EPS) { edge = g.y; hit = { kind: 'bridge', ref: i }; }
      }
      // 夥伴的頭頂也是單向平台
      if (other && other.state === 'play' && !other.carried) {
        const top = other.y - other.h;
        if (prevB <= top + EPS && b.y > top && top < edge && l < other.x + other.w / 2 - EPS && r > other.x - other.w / 2 + EPS) { edge = top; hit = { kind: 'player', ref: other.i }; }
      }
    }
    if (hit) b.y = dy > 0 ? edge : edge + b.h;
    return hit;
  }

  // 曬曬身邊（dir 那一側）是不是牆：身體往旁邊挪一點點會不會碰到實心的東西（上下各留一點，站在地上的腳不算）
  wallAt(p, dir) { return this.overlapsSolid({ x: p.x + dir * 0.12, y: p.y - 0.2, w: p.w, h: Math.max(0.2, p.h - 0.4) }, null); }

  overlapsSolid(b, self) {
    let any = false;
    this.solids(b.x - b.w / 2, b.y - b.h, b.x + b.w / 2, b.y, self, () => { any = true; });
    return any;
  }

  emit(type, data) { this.events.push(Object.assign({ type, t: this.tick }, data)); }

  // ---------- 一格 ----------
  step(in0, in1) {
    this.events = [];
    const T = this.T, inputs = [in0 | 0, in1 | 0];
    if (this.cleared) { this.tick++; return; }
    // 1) 輸入與速度
    for (let i = 0; i < 2; i++) {
      const p = this.players[i], q = this.players[1 - i], d = p.d, b = inputs[i], prev = p.prev;
      p.prev = b;
      if (p.state !== 'play') continue;
      const press = (m) => (b & m) !== 0 && (prev & m) === 0;
      if (press(BTN.J)) p.buf = T.bufferTicks; else if (p.buf > 0) p.buf--;
      if (p.carried) {
        // 被抱著：跳鍵＝自己跳下來
        if (p.buf > 0) { p.carried = false; q.carrying = false; p.buf = 0; p.vy = -d.jump; p.vx = 0; p.jumping = true; p.cut = false; p.coyote = 0; this.emit('hop', { p: i }); }
        continue;
      }
      const dir = ((b & BTN.R) ? 1 : 0) - ((b & BTN.L) ? 1 : 0);
      if (dir !== 0 && p.roll === 0 && p.lock === 0 && p.dash === 0) p.face = dir;
      // 滾輪：米米站在滾輪裡按左右＝原地跑（不會走出去），跳一下才出得來
      p.wheel = -1; p.spin = false;
      if (d.dig && p.grounded) for (let k = 0; k < this.wheels.length; k++) { const w = this.wheels[k]; if (this.bodyOn(p, w.x + 0.3, w.x + 1.7, w.y + 1) && p.x > w.x + 0.3 && p.x < w.x + 1.7) p.wheel = k; }
      if (p.wheel >= 0 && dir !== 0) p.spin = true;
      // 特技（小舖裡：身邊有工作站就先跟工作站互動）
      const st = press(BTN.A) && !p.carrying ? this.stationNear(p) : -1;
      if (st >= 0) this.interact(p, st);
      else if (press(BTN.A)) {
        if (d.heavy && p.item !== '') this.emit('nope', { p: i });
        else if (d.heavy) {
          if (p.carrying) {
            q.carried = false; p.carrying = false;
            q.vx = p.face * d.throwX; q.vy = -d.throwY; q.lock = d.throwLockTicks; q.face = p.face;
            q.jumping = false; q.cut = true; q.rollReady = true; q.grounded = false; q.groundRef = -1;
            if (this.overlapsSolid(q, null)) { q.x = p.x; q.y = p.y; }
            this.emit('throw', { p: i });
          } else if (q.state === 'play' && q.roll === 0 && Math.abs(q.x - p.x) < d.grabRangeX && q.y > p.y - p.h - 0.35 && q.y - q.h < p.y + 0.1) {
            p.carrying = true; q.carried = true; q.vx = 0; q.vy = 0; q.lock = 0; q.grounded = false; q.groundRef = -1;
            this.emit('grab', { p: i });
          } else this.emit('nope', { p: i });
        } else if (d.fly) {
          // 嘎嘎：抓起沙沙放在背上一起飛（按住跳鍵滑翔）；再按一次輕輕放下（不是丟）
          if (p.carrying) {
            q.carried = false; p.carrying = false;
            q.vx = p.vx; q.vy = Math.max(0, p.vy); q.face = p.face;
            q.jumping = false; q.cut = true; q.rollReady = true; q.grounded = false; q.groundRef = -1;
            if (this.overlapsSolid(q, null)) { q.x = p.x; q.y = p.y; }
            this.emit('release', { p: i });
          } else if (q.state === 'play' && q.roll === 0 && Math.abs(q.x - p.x) < d.grabRangeX && q.y > p.y - p.h - 0.35 && q.y - q.h < p.y + 0.1) {
            p.carrying = true; q.carried = true; q.vx = 0; q.vy = 0; q.lock = 0; q.grounded = false; q.groundRef = -1;
            this.emit('grab', { p: i });
          } else this.emit('nope', { p: i });
        } else if (d.climb) {
          // 曬曬：貼在牆上時按 A 放手往下掉；沒貼牆就沒反應
          if (p.cling !== 0) { p.cling = 0; p.vx = -p.face * 1.5; this.emit('unstick', { p: i }); }
          else this.emit('nope', { p: i });
        } else if (d.tongue) {
          // 呱滴吐舌頭：往面向的方向黏住最近的夥伴／金沙／瓶子／開關
          this.tongue(p, q);
        } else if (d.dash) {
          // 棉棉衝刺：只能從地上起跑，貼著原本的高度直直衝（不受重力，坑也衝得過去），方向鎖住，撞到雪堆會撞開
          if ((p.grounded || p.coyote > 0) && p.dash === 0 && p.dashCd === 0) { p.dash = d.dashTicks; p.vx = p.face * d.dashSpeed; p.vy = 0; this.emit('dash', { p: i }); }
          else this.emit('nope', { p: i });
        } else if (d.dig) {
          // 米米挖軟沙：先挖面前（身體那幾層），面前沒有就挖腳下
          if (this.dig(p) > 0) { p.lock = d.digTicks; p.vx = 0; this.emit('dig', { p: i }); } else this.emit('nope', { p: i });
        } else if (p.rollReady && p.rollCd === 0 && p.roll === 0) {
          p.roll = d.rollTicks; p.rollReady = false; p.vx = p.face * d.rollSpeed; p.vy = 0; p.lock = 0;
          this.emit('roll', { p: i });
        }
      }
      // 呱滴在水裡：浮在水面上、用游的
      const wt = d.swim ? this.waterTop(p) : -1, wasSwim = p.swim;
      p.swim = wt >= 0;
      if (p.swim && !wasSwim && p.vy > 3) this.emit('splash', { p: i, x: p.x, y: wt });
      const onFoot = p.grounded || p.swim;
      // 水平
      if (p.roll > 0) {
        p.roll--; p.vx = p.face * d.rollSpeed;
        if (p.roll === 0) { p.rollCd = d.rollCooldownTicks; p.vx = p.face * d.run; }
      } else if (p.dash > 0) {
        // 衝完不會馬上停：保留速度，之後照棉棉自己（很小）的煞車慢慢停
        p.dash--; p.vx = p.face * d.dashSpeed; p.vy = 0;
        if (p.dash === 0) p.dashCd = d.dashCooldownTicks;
      } else if (p.lock > 0) {
        p.lock--;
      } else {
        const max = p.pushing ? d.pushRun : p.swim ? d.swimRun : d.run;
        // 冰上：起步和煞車都只剩一點點抓地力，會滑
        const grip = p.grounded && this.onIce(p) ? T.iceGrip : 1;
        if (dir !== 0) p.vx = approach(p.vx, dir * max, (onFoot ? d.accGround * grip : d.accAir) * DT);
        else p.vx = approach(p.vx, 0, (onFoot ? d.decGround * grip : d.accAir) * DT);
      }
      if (p.rollCd > 0) p.rollCd--;
      if (p.dashCd > 0) p.dashCd--;
      // 跳：土狼時間＋預輸入
      if (p.grounded || (p.swim && p.y > wt + d.floatDepth - 0.3)) p.coyote = T.coyoteTicks; else if (p.coyote > 0) p.coyote--;
      if (d.fly && p.grounded) p.flaps = d.flaps;
      // 曬曬（守宮）貼牆：在半空中按著方向鍵靠到牆就黏住（不會往下滑），按住跳鍵往上爬，爬到牆頂自動翻上去；
      // 按反方向或 A 放手。黏在牆上的曬曬頭頂可以給沙沙踩
      if (d.climb) {
        if (p.cling !== 0) {
          if (!this.wallAt(p, p.cling)) {
            if ((b & BTN.J) !== 0) {
              // 腳還卡在牆頂那一格裡：先把腳抬到牆頂高度，才翻得過去
              const ny = Math.floor(p.y - EPS), y1 = p.y; if (p.y - ny < 0.5) { p.y = ny; if (this.overlapsSolid(p, null)) p.y = y1; }
              p.vy = -d.climbHop; p.vx = p.cling * d.climbHopX; p.lock = d.climbHopTicks; this.emit('mantle', { p: i }); }
            p.cling = 0;
          } else if (dir === -p.cling) { p.cling = 0; this.emit('unstick', { p: i }); }
        } else if (!p.grounded && dir !== 0 && this.wallAt(p, dir)) { p.cling = dir; p.face = dir; p.jumping = false; this.emit('stick', { p: i }); }
        // 沙沙踩在頭上時曬曬爬不動（只能撐著當踏板）
        if (p.cling !== 0) { p.vx = 0; p.vy = (b & BTN.J) !== 0 && !(q.grounded && q.groundRef === p.i) ? -d.climbSpeed : 0; p.coyote = 0; p.buf = 0; p.jumping = false; }
      }
      if (p.buf > 0 && p.coyote > 0 && p.roll === 0 && p.dash === 0) {
        p.vy = -(p.carrying && d.fly ? d.jumpCarry : d.jump); p.buf = 0; p.coyote = 0; p.jumping = true; p.cut = false; p.grounded = false; p.groundRef = -1;
        this.emit('jump', { p: i });
      } else if (d.fly && p.buf > 0 && !p.grounded && p.flaps > 0 && !p.carrying) {
        // 嘎嘎空中拍翅膀：再往上飛一小段（背著沙沙太重拍不起來）
        p.vy = -d.flapV; p.buf = 0; p.flaps--; p.jumping = true; p.cut = true;
        this.emit('flap', { p: i });
      }
      if (p.jumping && !p.cut && (b & BTN.J) === 0 && p.vy < 0) { p.vy *= T.jumpCut; p.cut = true; }
      // 重力（翻滾中不受重力；最高點按住跳鍵會滯空一下）
      if (p.swim && p.vy >= 0) p.jumping = false;
      if (p.pull === 0 && p.pullN > 0) { p.vx = 0; p.pullN = 0; }   // 上一格拉到了：停住，不會飛過頭
      if (p.pull > 0) {   // 舌頭捲回來：位移照 outCubic 緩動（一開始快、到身邊慢慢停），拉到了就停住，不會飛過頭
        const n = p.pullN - p.pull, k0 = 1 - n / p.pullN, e0 = 1 - k0 * k0 * k0, k1 = 1 - (n + 1) / p.pullN, e1 = 1 - k1 * k1 * k1;
        p.vx = p.pullD * (e1 - e0) * 60; p.vy = 0; p.pull--;
      }
      else if (p.roll === 0 && p.swim && !(p.jumping && p.vy < 0)) {
        // 浮力：像彈簧一樣把腳拉回水面下 floatDepth，會輕輕上下晃
        p.vy = p.vy + ((wt + d.floatDepth - p.y) * d.buoy - p.vy * d.waterDrag) * DT;
      } else if (p.roll === 0 && p.dash === 0 && p.cling === 0) {
        let g = T.gravity;
        if ((b & BTN.J) !== 0 && p.vy > -T.apexBand && p.vy < T.apexBand) g = g * T.apexGravity;
        p.vy = Math.min(p.vy + g * DT, T.fallMax);
        // 嘎嘎按住跳鍵：往下掉時張開翅膀慢慢滑；碰到上升氣流（u）會被往上托
        p.glide = false;
        if (d.fly && (b & BTN.J) !== 0 && !p.grounded) {
          if (this.inWind(p)) { p.vy = approach(p.vy, -d.windRise, (d.windAcc + T.gravity) * DT); p.glide = true; }
          else if (p.vy > 0) { p.vy = Math.min(p.vy, p.carrying ? d.glideFallCarry : d.glideFall); p.glide = true; }
        }
      }
    }
    // 2) 移動：先動腳下沒站人的，再動站在別人頭上的
    const order = this.players[0].groundRef === 1 ? [1, 0] : [0, 1];
    for (const i of order) {
      const p = this.players[i], q = this.players[1 - i];
      if (p.state !== 'play' || p.carried) { p.dxLast = 0; p.dyLast = 0; continue; }
      const x0 = p.x, y0 = p.y;
      let ride = 0;
      if (p.grounded && p.groundRef === q.i) {
        ride = q.dxLast;
        // 站在水裡呱滴的頭上：跟著她上下浮（先移過去再落地，才不會穿過頭頂掉下去）
        // 站在棉棉背上：棉棉跳起來也會把沙沙一起背上去（一起跳遠過大坑）
        if (q.swim || q.d.dash || q.d.climb) { const y1 = p.y, top = q.y - q.h; if (Math.abs(top - p.y) < (q.swim ? 0.1 : 0.6)) { p.y = top; if (this.overlapsSolid(p, null)) p.y = y1; } }
      }
      p.pushing = false;
      // 在滾輪裡跑：不往前走，慢慢滑到滾輪正中間
      let dx = p.vx * DT + ride;
      if (p.spin) { p.vx = 0; const cx = this.wheels[p.wheel].x + 1 - p.x; dx = cx > 0.05 ? 0.05 : cx < -0.05 ? -0.05 : cx; }
      // 嘎嘎背著沙沙飛：碰撞高度把沙沙算進去，不會把沙沙塞進天花板
      const hCarry = p.carrying && p.d.fly ? q.h : 0;
      p.h += hCarry;
      let hx = this.moveX(p, dx, null);
      // 棉棉衝刺撞到雪堆：整欄雪堆崩掉，照原本的速度繼續衝
      if (hx && hx.kind === 'w' && p.dash > 0) {
        const cc = hx.ref % this.cols;
        for (let rr = 0; rr < this.rows; rr++) if (this.tiles[rr * this.cols + cc] === 'w' && Math.abs(rr - Math.floor(hx.ref / this.cols)) <= 3) { this.tiles[rr * this.cols + cc] = '.'; this.emit('smash', { x: cc, y: rr }); }
        p.x = x0; hx = this.moveX(p, dx, null);
      }
      if (hx && hx.kind === 'crate') {
        const k = this.crates[hx.ref];
        if (p.dash > 0) {
          // 棉棉衝刺撞到木箱：木箱被撞飛滑出去（冰上滑很遠），棉棉停下來
          k.vx = p.face * T.crateKick;
          p.dash = 0; p.dashCd = p.d.dashCooldownTicks; p.vx = 0;
          this.emit('kick', { p: i, x: k.x, y: k.y });
        } else if (p.d.heavy && p.grounded) {
          // 呼嚕推箱：箱子先走剩下的距離，呼嚕再重走一次
          const push = dx - (p.x - x0);
          this.moveX(k, push, k);
          p.x = x0; this.moveX(p, dx, null);
          p.pushing = true;
          this.emit('push', { p: i });
        } else if (!p.d.heavy) this.emit('strain', { p: i });
      }
      if (hx && p.dash > 0) { p.dash = 0; p.dashCd = p.d.dashCooldownTicks; p.vx = 0; this.emit('bonk', { p: i }); }
      if (hx && Math.abs(p.x - x0 - dx) > EPS && p.roll === 0 && p.lock === 0) p.vx = 0;
      if (hx && (p.roll > 0 || p.lock > 0)) { p.vx = 0; p.pull = 0; if (p.roll > 0) { p.roll = 0; p.rollCd = p.d.rollCooldownTicks; this.emit('bonk', { p: i }); } p.lock = 0; }
      const vyBefore = p.vy;
      p.grounded = false; p.groundRef = -1;
      const hy = this.moveY(p, p.vy * DT, null, q);
      if (hy) {
        if (p.vy > 0) {
          p.grounded = true; p.groundRef = hy.kind === 'player' ? hy.ref : -1;
          if (vyBefore > 3) this.emit('land', { p: i, v: vyBefore });
          p.jumping = false; p.rollReady = true; p.lock = 0;
          if (hy.kind === 'x' && p.d.heavy && vyBefore >= this.T.crackSpeed) this.crack(p);
        } else if (p.vy < 0) this.emit('bump', { p: i });
        p.vy = 0;
      }
      p.h -= hCarry;
      p.dxLast = p.x - x0; p.dyLast = p.y - y0;
      // 抱著的人跟著走
      if (p.carrying) { q.x = p.x; q.y = p.y - p.h; q.face = p.face; }
    }
    // 3) 木箱：被撞飛的往旁邊滑（地上很快停、冰上滑很遠；撞到牆或人就停），再算重力
    for (const k of this.crates) {
      if (k.vx !== 0) {
        const x0 = k.x;
        let hit = !!this.moveX(k, k.vx * DT, k);
        for (const p of this.players) {
          if (p.state !== 'play' || p.carried) continue;
          if (p.x + p.w / 2 > k.x - 0.5 + EPS && p.x - p.w / 2 < k.x + 0.5 - EPS && p.y > k.y - 1 + EPS && p.y - p.h < k.y - EPS) {
            let nx = k.vx > 0 ? p.x - p.w / 2 - 0.5 : p.x + p.w / 2 + 0.5;
            if ((k.vx > 0 && nx < x0) || (k.vx < 0 && nx > x0)) nx = x0;
            k.x = nx; hit = true;
          }
        }
        if (hit) { if (Math.abs(k.vx) > 2) this.emit('crateBump', { x: k.x, y: k.y }); k.vx = 0; }
        else if (k.grounded) {
          const dec = T.crateDec * (this.onIce(k) ? T.iceGrip : 1) * DT;
          k.vx = k.vx > 0 ? Math.max(0, k.vx - dec) : Math.min(0, k.vx + dec);
        }
      }
      k.vy = Math.min(k.vy + T.gravity * DT, T.fallMax);
      const h = this.moveY(k, k.vy * DT, k, null);
      if (h && k.vy > 0) { if (k.vy > 4) this.emit('crateLand', { x: k.x, y: k.y }); k.vy = 0; k.grounded = true; }
      else if (h) k.vy = 0;
      else k.grounded = false;
    }
    // 4) 兩人不能離太遠（共用鏡頭）；小舖整間店都在畫面裡，不用限制
    const a = this.players[0], b2 = this.players[1];
    if (a.state === 'play' && b2.state === 'play' && !this.shop) {
      for (const p of [a, b2]) {
        const q = p === a ? b2 : a, gap = p.x - q.x;
        const x0 = p.x;
        if (gap > T.maxSeparation && p.dxLast > 0) { p.x = q.x + T.maxSeparation; p.vx = 0; }
        else if (gap < -T.maxSeparation && p.dxLast < 0) { p.x = q.x - T.maxSeparation; p.vx = 0; }
        // 被拉回來時不能拉進牆或軟沙裡（2-7 亂按測試抓到）：會卡住就留在原地
        if (p.x !== x0 && this.overlapsSolid(p, null)) p.x = x0;
      }
    }
    // 5) 機關、收集、掉落、燈籠門
    this.updateSwitches();
    this.updateLifts();
    this.collect();
    this.updateFall();
    this.updateCheckpoint();
    this.updateDoor();
    if (this.shop) this.updateShop(inputs);
    this.tick++;
  }

  // ---------- 沙瓶小舖 ----------
  // 身邊（同一層、左右 range 格內）最近的工作站；沒有回 -1
  stationNear(p) {
    if (p.state !== 'play' || p.carried) return -1;
    let best = -1, bd = 1e9;
    for (let k = 0; k < this.stations.length; k++) {
      const s = this.stations[k], dx = Math.abs(p.x - (s.x + 0.5));
      if (dx < this.T.shop.range && p.y > s.y + 0.5 && p.y - p.h < s.y + 1 && dx < bd) { bd = dx; best = k; }
    }
    return best;
  }

  // 按一下 A：拿、放、合在一起、出貨、丟掉
  interact(p, k) {
    const s = this.stations[k], h = p.item, i = p.i, E = (type, extra) => this.emit(type, Object.assign({ p: i, x: s.x, y: s.y, s: k }, extra || {}));
    const take = (it) => { p.item = it; s.item = ''; s.prog = 0; E('pick', { item: it }); };
    if (s.type === 'pile') {
      if (h === '') { p.item = 'raw'; E('pick', { item: 'raw' }); } else if (h === 'raw') { p.item = ''; E('put', { item: 'raw' }); } else E('nope');
    } else if (s.type === 'shelf') {
      if (h === '') { p.item = 'bottle'; E('pick', { item: 'bottle' }); } else if (h === 'bottle') { p.item = ''; E('put', { item: 'bottle' }); } else E('nope');
    } else if (s.type === 'sieve') {
      // 篩子裡的生沙拿不出來：空手按住 A 就是篩（第一下也算在篩）
      if (h === '' && s.item === 'fine') take(s.item);
      else if (h === '' && s.item === 'raw') { /* 開始篩 */ }
      else if (h === 'raw' && s.item === '') { s.item = 'raw'; s.prog = 0; p.item = ''; E('put', { item: 'raw' }); } else E('nope');
    } else if (s.type === 'dye') {
      if (h === '' && s.item !== '') take(s.item);
      else if (h === 'fine' && s.item === '') { s.item = 'fine'; s.prog = 0; p.item = ''; E('put', { item: 'fine' }); } else E('nope');
    } else if (s.type === 'press') {
      // 壓蓋機上未封的瓶子拿不下來：呼嚕空手按住 A 就是壓
      if (h === '' && (s.item === 'ws' || s.item === 'ps')) take(s.item);
      else if (h === '' && s.item !== '') { if (!p.d.heavy) E('strain'); }
      else if ((h === 'wb' || h === 'pb') && s.item === '') { s.item = h; s.prog = 0; p.item = ''; E('put', { item: h }); } else E('nope');
    } else if (s.type === 'table') {
      if (h === '' && s.item !== '') take(s.item);
      else if (h !== '' && s.item === '') { s.item = h; s.prog = 0; p.item = ''; E('put', { item: h }); }
      else if (h !== '' && combine(h, s.item) !== '') { s.item = combine(h, s.item); p.item = ''; E('fill', { item: s.item }); }
      else E('nope');
    } else if (s.type === 'counter') {
      if (h === 'ws' || h === 'ps') {
        const want = h === 'ws' ? 'w' : 'p';
        let hit = -1;
        for (let j = 0; j < this.orders.length; j++) if (this.orders[j].kind === want) { hit = j; break; }
        if (hit >= 0) {
          const o = this.orders[hit], tip = o.left * 2 > o.full ? this.T.shop.tip : 0;
          this.orders.splice(hit, 1); p.item = ''; this.score += this.T.shop.serve + tip; this.served++; this.goldCount = this.served;
          E('serve', { kind: want, tip, n: this.score, id: o.id });
        } else E('wrong');
      } else E('nope');
    } else if (s.type === 'bin') {
      if (h !== '') { p.item = ''; E('trash', { item: h }); } else E('nope');
    }
  }

  updateShop(inputs) {
    const S = this.T.shop, sh = this.shop;
    // 按住 A 工作：篩沙（兩個都會，沙沙快）、壓瓶塞（只有呼嚕壓得動）
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      if ((inputs[i] & BTN.A) === 0 || p.state !== 'play' || p.carried || p.carrying || !p.grounded || p.item !== '') continue;
      const k = this.stationNear(p); if (k < 0) continue;
      const s = this.stations[k];
      if (s.type === 'sieve' && s.item === 'raw') {
        s.prog += p.d.heavy ? S.huluSieveRate : S.sasaSieveRate;
        if (s.prog >= S.sieveWork) { s.item = 'fine'; s.prog = 0; this.emit('sieved', { p: i, x: s.x, y: s.y, s: k }); }
        else if (this.tick % 8 === 0) this.emit('work', { p: i, x: s.x, y: s.y, s: k });
      } else if (s.type === 'press' && (s.item === 'wb' || s.item === 'pb')) {
        if (!p.d.heavy) { if (this.tick % 20 === 0) this.emit('strain', { p: i }); continue; }
        s.prog += 1;
        if (s.prog >= S.pressWork) { s.item = s.item === 'wb' ? 'ws' : 'ps'; s.prog = 0; this.emit('sealed', { p: i, x: s.x, y: s.y, s: k }); }
        else if (this.tick % 8 === 0) this.emit('work', { p: i, x: s.x, y: s.y, s: k });
      }
    }
    // 染色缸：自己會染，放太久會結塊（要丟掉）
    for (let k = 0; k < this.stations.length; k++) {
      const s = this.stations[k];
      if (s.type !== 'dye' || (s.item !== 'fine' && s.item !== 'pink')) continue;
      s.prog++;
      if (s.item === 'fine' && s.prog >= S.dyeTicks) { s.item = 'pink'; this.emit('dyed', { x: s.x, y: s.y, s: k }); }
      else if (s.item === 'pink' && s.prog >= S.dyeTicks + S.burnTicks) { s.item = 'lump'; this.emit('burn', { x: s.x, y: s.y, s: k }); }
    }
    // 訂單：照順序來、最多 maxOrders 張；等太久會走掉
    for (let j = this.orders.length - 1; j >= 0; j--) {
      const o = this.orders[j]; o.left--;
      if (o.left <= 0) { this.orders.splice(j, 1); this.score = Math.max(0, this.score - S.penalty); this.emit('expire', { kind: o.kind, id: o.id, n: this.score }); }
    }
    if (this.orderTimer > 0) this.orderTimer--;
    if (this.orderTimer === 0 && this.orders.length < sh.maxOrders && this.timeLeft > 0) {
      const kind = sh.orders[this.orderNext % sh.orders.length];
      this.orderNext++; this.orderSeq++;
      this.orders.push({ kind, left: sh.patience * 60, full: sh.patience * 60, id: this.orderSeq });
      this.orderTimer = sh.every * 60;
      this.emit('order', { kind, id: this.orderSeq });
    }
    // 倒數
    if (this.timeLeft > 0) {
      this.timeLeft--;
      if (this.timeLeft === 0) {
        let stars = 0; for (const t of sh.stars) if (this.score >= t) stars++;
        this.bottleCount = stars; this.cleared = true;
        this.emit('timeUp', { n: this.score, stars });
      }
    }
  }

  crack(p) {
    const r = Math.floor(p.y + EPS);
    let n = 0;
    for (let c = Math.floor(p.x - p.w / 2); c <= Math.floor(p.x + p.w / 2 - EPS); c++) {
      if (this.tileAt(c, r) === 'x') {
        // 連在一起的裂磚一起碎
        let c0 = c; while (this.tileAt(c0 - 1, r) === 'x') c0--;
        for (let cc = c0; this.tileAt(cc, r) === 'x'; cc++) { this.tiles[r * this.cols + cc] = '.'; n++; this.broken.push(r * this.cols + cc); this.emit('crack', { x: cc, y: r }); }
      }
    }
    if (n > 0) { p.grounded = false; p.groundRef = -1; }
  }

  // 挖掉一格軟沙：回傳挖了幾格
  // 腳下（身體底下那幾欄）有冰
  onIce(p) {
    const r = Math.floor(p.y + EPS);
    for (let c = Math.floor(p.x - p.w / 2 + EPS); c <= Math.floor(p.x + p.w / 2 - EPS); c++) if (this.tileAt(c, r) === 'i') return true;
    return false;
  }

  // 身體中間那格是上升氣流
  inWind(p) { return this.tileAt(Math.floor(p.x), Math.floor(p.y - p.h * 0.5)) === 'u'; }

  dig(p) {
    let n = 0;
    // 面前：身體前緣往前 0.3 格那欄，沒有就再往前 0.6 格（不用貼著牆也挖得到）
    for (let k = 0; k < 2 && n === 0; k++) {
      const c = Math.floor(p.x + p.face * (p.w / 2 + 0.3 + k * 0.6));
      for (let r = Math.floor(p.y - p.h + EPS); r <= Math.floor(p.y - EPS); r++) {
        if (this.tileAt(c, r) === 's') { this.tiles[r * this.cols + c] = '.'; n++; this.emit('dug', { x: c, y: r }); }
      }
    }
    if (n > 0) return n;
    // 往下挖：腳下那格＋面向那邊的下一格，挖出 2 格寬的洞，掉下去之後跳得回來
    const r = Math.floor(p.y + EPS), c0 = Math.floor(p.x);
    for (let k = 0; k < 2; k++) {
      const cc = c0 + k * p.face;
      if (this.tileAt(cc, r) === 's') { this.tiles[r * this.cols + cc] = '.'; n++; this.emit('dug', { x: cc, y: r }); }
    }
    if (n > 0) { p.grounded = false; p.groundRef = -1; }
    return n;
  }

  // 呱滴的舌頭：往面向的方向伸 tongueRange 格（碰到牆或關著的門就停），黏住最近的東西
  // 夥伴＝拉過來（拋物線飛到身邊）；金沙／瓶子＝直接吃到；開關＝打開。回傳黏到什麼（沒有回 ''）
  tongue(p, q) {
    const d = p.d, f = p.face, my = p.y - p.h * 0.5, r = Math.floor(my);
    let reach = d.tongueRange;
    const n = Math.floor(d.tongueRange * 4);
    for (let k = 1; k <= n; k++) {
      const c = Math.floor(p.x + f * (k * 0.25)), t = this.tileAt(c, r);
      let block = t === '#' || t === 'x' || t === 's' || t === 'w' || t === 'i';
      for (const g of this.gates) if (!g.open && c === g.x && r >= g.y && r < g.y + g.h) block = true;
      if (block) { reach = (k - 1) * 0.25; break; }
    }
    let best = '', bd = 1e9, ref = -1;
    const consider = (kind, i, tx, ty) => {
      const dist = (tx - p.x) * f;
      if (dist > 0.2 && dist <= reach + EPS && Math.abs(ty - my) < 0.9 && dist < bd) { best = kind; bd = dist; ref = i; }
    };
    if (q.state === 'play' && !q.carried) consider('partner', 0, q.x, q.y - q.h * 0.5);
    for (let i = 0; i < this.golds.length; i++) if (!this.golds[i].got) consider('gold', i, this.golds[i].x + 0.5, this.golds[i].y + 0.5);
    for (let i = 0; i < this.bottles.length; i++) if (!this.bottles[i].got) consider('bottle', i, this.bottles[i].x + 0.5, this.bottles[i].y + 0.5);
    for (let i = 0; i < this.switches.length; i++) { const s = this.switches[i]; if (!s.on && (!s.need || this.channels[s.need])) consider('switch', i, s.x + 0.5, s.y + 0.5); }
    p.lock = d.tongueTicks; p.vx = 0;
    if (best === 'partner') {
      const gap = bd;   // 拉到呱滴站的位置（兩人可以重疊），保證落在呱滴腳下的地面上
      // 舌頭捲回來：直直拉過來（不受重力，低矮的通道也拉得過），tongueLock 格內到身邊
      q.vx = 0; q.vy = 0; q.lock = d.tongueLock; q.pull = d.tongueLock; q.pullN = d.tongueLock; q.pullD = -f * gap; q.face = -f;
      q.roll = 0; q.rollReady = true; q.jumping = false; q.cut = true; q.grounded = false; q.groundRef = -1;
    } else if (best === 'gold') {
      const g = this.golds[ref]; g.got = true; this.goldCount++; this.emit('gold', { p: p.i, x: g.x, y: g.y, n: this.goldCount });
    } else if (best === 'bottle') {
      const g = this.bottles[ref]; g.got = true; this.bottleCount++; this.emit('bottle', { p: p.i, x: g.x, y: g.y, n: this.bottleCount });
    } else if (best === 'switch') {
      const s = this.switches[ref]; s.on = true; this.emit('switch', { x: s.x, y: s.y });
    }
    this.emit('tongue', { p: p.i, x: p.x + f * (best ? bd : reach), y: my, hit: best });
    return best;
  }

  bodyOn(b, x0, x1, floorY) {
    return b.y > floorY - 0.02 && b.y < floorY + 0.02 && b.x + b.w / 2 > x0 + EPS && b.x - b.w / 2 < x1 - EPS;
  }

  updateSwitches() {
    const ch = {};
    for (const pl of this.plates) {
      let down = false;
      for (const p of this.players) if (p.state === 'play' && !p.carried && (p.d.heavy || !pl.heavy) && this.bodyOn(p, pl.x, pl.x + pl.w, pl.y + 1)) down = true;
      // 木箱也壓得動任何踏板
      for (const k of this.crates) if (this.bodyOn(k, pl.x, pl.x + pl.w, pl.y + 1)) down = true;
      if (down !== pl.down) { pl.down = down; this.emit(down ? 'plateDown' : 'plateUp', { x: pl.x, y: pl.y, heavy: pl.heavy }); }
      if (down) ch[pl.ch] = true;
    }
    for (const s of this.switches) {
      // need：要另一個頻道（例如呼嚕踩住的重踏板）開著，這個開關才碰得動（#28 顧問：讓呼嚕參與跨坑）
      if (!s.on && (!s.need || ch[s.need])) {
        for (const p of this.players) {
          if (p.state === 'play' && p.x + p.w / 2 > s.x + 0.15 && p.x - p.w / 2 < s.x + 0.85 && p.y - p.h < s.y + 1 && p.y > s.y + 0.1) {
            s.on = true; this.emit('switch', { x: s.x, y: s.y });
          }
        }
      }
      if (s.on) ch[s.ch] = true;
    }
    // 滾輪：米米在裡面跑就充能，停下來慢慢掉；有電就開
    for (const w of this.wheels) {
      let run = false;
      for (const p of this.players) if (p.state === 'play' && p.spin && this.wheels[p.wheel] === w) run = true;
      w.charge = run ? Math.min(this.T.wheelMax, w.charge + this.T.wheelGain) : Math.max(0, w.charge - 1);
      const on = w.charge > 0;
      if (on !== w.on) { w.on = on; this.emit(on ? 'wheelOn' : 'wheelOff', { x: w.x, y: w.y }); }
      if (on) ch[w.ch] = true;
    }
    this.channels = ch;
    for (const g of this.gates) {
      const want = !!ch[g.ch];
      if (want && !g.open) { g.open = true; this.emit('gateOpen', { x: g.x, y: g.y }); }
      else if (!want && g.open) {
        // 有人或箱子卡在門裡就先不關
        let blocked = false;
        for (const p of this.players) if (p.state === 'play' && p.x + p.w / 2 > g.x + EPS && p.x - p.w / 2 < g.x + 1 - EPS && p.y > g.y + EPS && p.y - p.h < g.y + g.h - EPS) blocked = true;
        for (const k of this.crates) if (k.x + 0.5 > g.x + EPS && k.x - 0.5 < g.x + 1 - EPS && k.y > g.y + EPS && k.y - 1 < g.y + g.h - EPS) blocked = true;
        if (!blocked) { g.open = false; this.emit('gateClose', { x: g.x, y: g.y }); }
      }
    }
    for (const br of this.bridges) {
      const want = !!ch[br.ch];
      if (want !== br.on) { br.on = want; this.emit(want ? 'bridgeOn' : 'bridgeOff', { x: br.x, y: br.y }); }
    }
  }

  // ---------- 升降台：頻道有開就往 y - rise 走，沒開就回原位；用 smoothstep 緩動（不是線性） ----------
  liftTopAt(L, t) { const k = t / this.T.liftTicks; return L.y - L.rise * (k * k * (3 - 2 * k)); }
  updateLifts() {
    for (let i = 0; i < this.lifts.length; i++) {
      const L = this.lifts[i], want = !!this.channels[L.ch];
      const nt = want ? Math.min(this.T.liftTicks, L.t + 1) : Math.max(0, L.t - 1);
      if (nt === L.t) continue;
      const top = L.top, nTop = this.liftTopAt(L, nt), dy = nTop - top;
      // 站在台上的人與箱子跟著走（站在呼嚕頭上的沙沙也一起）
      const riders = [], crates = [];
      for (const p of this.players) if (p.state === 'play' && !p.carried && p.grounded && this.bodyOn(p, L.x, L.x + L.w, top)) riders.push(p);
      for (const p of this.players) if (riders.indexOf(p) < 0 && p.state === 'play' && !p.carried && p.grounded && p.groundRef >= 0 && riders.indexOf(this.players[p.groundRef]) >= 0) riders.push(p);
      for (const k of this.crates) if (this.bodyOn(k, L.x, L.x + L.w, top)) crates.push(k);
      // 不是乘客卻擋在新位置上：停住不動
      let blocked = false;
      for (const p of this.players) {
        if (riders.indexOf(p) >= 0 || p.state !== 'play' || p.carried) continue;
        if (p.x + p.w / 2 > L.x + EPS && p.x - p.w / 2 < L.x + L.w - EPS && p.y > nTop + EPS && p.y - p.h < nTop + 1 - EPS) blocked = true;
      }
      for (const k of this.crates) {
        if (crates.indexOf(k) >= 0) continue;
        if (k.x + 0.5 > L.x + EPS && k.x - 0.5 < L.x + L.w - EPS && k.y > nTop + EPS && k.y - 1 < nTop + 1 - EPS) blocked = true;
      }
      if (blocked) continue;
      const t0 = L.t; L.t = nt; L.top = nTop;
      for (const p of riders) p.y += dy;
      for (const k of crates) k.y += dy;
      // 乘客撞到天花板：整個退回
      let hit = false;
      for (const p of riders) if (this.overlapsSolid(p, null)) hit = true;
      for (const k of crates) if (this.overlapsSolid(k, k)) hit = true;
      if (hit) {
        L.t = t0; L.top = top;
        for (const p of riders) p.y -= dy;
        for (const k of crates) k.y -= dy;
        continue;
      }
      if (nt === 0 || nt === this.T.liftTicks) this.emit('liftEnd', { x: L.x, y: L.y, up: nt > 0 });
    }
  }

  collect() {
    for (const p of this.players) {
      if (p.state !== 'play') continue;
      const l = p.x - p.w / 2, r = p.x + p.w / 2, t = p.y - p.h, bt = p.y;
      for (const g of this.golds) if (!g.got && l < g.x + 0.8 && r > g.x + 0.2 && t < g.y + 0.8 && bt > g.y + 0.2) { g.got = true; this.goldCount++; this.emit('gold', { p: p.i, x: g.x, y: g.y, n: this.goldCount }); }
      for (const g of this.bottles) if (!g.got && l < g.x + 0.85 && r > g.x + 0.15 && t < g.y + 0.9 && bt > g.y + 0.1) { g.got = true; this.bottleCount++; this.emit('bottle', { p: p.i, x: g.x, y: g.y, n: this.bottleCount }); }
    }
  }

  updateFall() {
    const P = this.players;
    for (const p of P) {
      const q = P[1 - p.i];
      const drown = p.state === 'play' && !p.carried && !p.d.swim && this.tileAt(Math.floor(p.x), Math.floor(p.y - 0.3)) === '~';
      if (drown) this.emit('splash', { p: p.i, x: p.x, y: Math.floor(p.y - 0.3) });
      if (p.state === 'play' && (p.y - p.h > this.rows + 1 || drown)) {
        p.state = 'gone'; p.timer = this.T.bubbleDelayTicks; p.vx = 0; p.vy = 0; p.roll = 0; p.lock = 0; p.dash = 0;
        if (p.carrying) { p.carrying = false; q.carried = false; }
        if (p.item !== '') { p.item = ''; this.emit('drop', { p: p.i }); }
        this.emit('fall', { p: p.i });
      }
    }
    for (const p of P) if (p.state === 'gone' && p.timer > 0) p.timer--;
    // 掉下去的人變泡泡，飄回「自己」走到過的最近檢查點（12/7 老闆決定：不回夥伴身邊，不能拿掉坑跳過機關）
    for (const p of P) {
      if (p.state === 'gone') {
        if (p.timer === 0) { p.state = 'bubble'; p.rx = this.freeSpot(p, p.cpx, p.cpy); p.x = p.rx; p.y = p.cpy - 4; this.emit('bubble', { p: p.i }); }
      } else if (p.state === 'bubble') {
        const tx = p.rx, ty = p.cpy - 0.4;
        p.x += (tx - p.x) * this.T.bubbleSpeed; p.y += (ty - p.y) * this.T.bubbleSpeed; p.timer++;
        const dx = tx - p.x, dy = ty - p.y;
        if (dx * dx + dy * dy < 0.36 || p.timer > 150) {
          p.state = 'play'; p.x = p.rx; p.y = p.cpy; p.vx = 0; p.vy = -8; p.timer = 0; p.grounded = false; p.groundRef = -1; p.jumping = false; p.cut = true; p.rollReady = true;
          this.emit('pop', { p: p.i });
          this.regrowCracks();
        }
      }
    }
    // 木箱掉出地圖：回到原本的位置（原位有人或箱子就等一下）
    for (const k of this.crates) {
      if (k.y - 1 <= this.rows + 1) continue;
      const nx = k.sx, ny = k.sy;
      let busy = false;
      for (const p of P) if (p.state === 'play' && p.x + p.w / 2 > nx - 0.5 + EPS && p.x - p.w / 2 < nx + 0.5 - EPS && p.y > ny - 1 + EPS && p.y - p.h < ny - EPS) busy = true;
      for (const o of this.crates) if (o !== k && Math.abs(o.x - nx) < 1 - EPS && Math.abs(o.y - ny) < 1 - EPS) busy = true;
      if (!busy) { k.x = nx; k.y = ny; k.vx = 0; k.vy = 0; k.grounded = false; this.emit('crateBack', { x: nx, y: ny }); }
    }
  }

  // 有人掉坑回來時，坑上面碎掉的裂磚橋長回來（底下是無底坑的才長；溝裡有地板的是開路，不會長回去），免得卡死
  // 暫停選單「一起回燈柱」：兩人一起回到「兩個人都走到過」的最近燈柱（還沒有就回起點）。
  // 燈柱後面的木箱回原位、坑上的裂磚長回來，萬一卡住不用整關重來。
  regroup() {
    const k = Math.min(this.players[0].cpi, this.players[1].cpi);
    const f = k >= 0 ? this.flags[k] : null;
    for (const p of this.players) {
      if (f) { p.y = f.y + 1; p.x = this.freeSpot(p, f.x + 0.5 + (p.i === 0 ? -0.6 : 0.6), p.y); } else { p.x = this.spawn[p.i][0]; p.y = this.spawn[p.i][1]; }
      p.state = 'play'; p.vx = 0; p.vy = 0; p.timer = 0; p.carried = false; p.carrying = false; p.roll = 0; p.lock = 0; p.dash = 0; p.flaps = p.d.flaps || 0; p.glide = false; p.cling = 0;
      p.grounded = false; p.groundRef = -1; p.jumping = false; p.cut = true; p.rollReady = true; p.item = ''; p.pull = 0; p.pullN = 0;
    }
    const bx = f ? f.x : -1;
    for (const k2 of this.crates) {
      if (k2.sx < bx) continue;
      let busy = false;
      for (const p of this.players) if (p.x + p.w / 2 > k2.sx - 0.5 + EPS && p.x - p.w / 2 < k2.sx + 0.5 - EPS && p.y > k2.sy - 1 + EPS && p.y - p.h < k2.sy - EPS) busy = true;
      for (const o of this.crates) if (o !== k2 && o.sx < bx && Math.abs(o.x - k2.sx) < 1 - EPS && Math.abs(o.y - k2.sy) < 1 - EPS) busy = true;
      if (!busy) { k2.x = k2.sx; k2.y = k2.sy; k2.vx = 0; k2.vy = 0; k2.grounded = false; }
    }
    // 滾輪停下來（電量歸零），升降台會自己慢慢降回原位
    for (const w of this.wheels) w.charge = 0;
    this.regrowCracks();
    this.emit('respawn', {});
  }

  // 復活點：先試想要的位置，卡到牆或木箱就左右各挪 0.6 格找空位
  freeSpot(p, x0, y) {
    for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]) if (!this.overlapsSolid({ x: x0 + d, y, w: p.w, h: p.h }, null)) return x0 + d;
    return x0;
  }

  regrowCracks() {
    const keep = [];
    for (const idx of this.broken) {
      const c = idx % this.cols, r = Math.floor(idx / this.cols);
      let pit = true; for (let rr = r + 1; rr < this.rows; rr++) if (this.tiles[rr * this.cols + c] !== '.') { pit = false; break; }
      let busy = false;
      for (const p of this.players) if (p.state === 'play' && p.x + p.w / 2 > c + EPS && p.x - p.w / 2 < c + 1 - EPS && p.y > r + EPS && p.y - p.h < r + 1 - EPS) busy = true;
      for (const k of this.crates) if (k.x + 0.5 > c + EPS && k.x - 0.5 < c + 1 - EPS && k.y > r + EPS && k.y - 1 < r + 1 - EPS) busy = true;
      if (pit && !busy) { this.tiles[idx] = 'x'; this.emit('regrow', { x: c, y: r }); } else keep.push(idx);
    }
    this.broken = keep;
  }

  updateCheckpoint() {
    for (let i = this.cpIndex + 1; i < this.flags.length; i++) {
      const f = this.flags[i];
      for (const p of this.players) {
        if (p.state === 'play' && p.x >= f.x && i > this.cpIndex) { this.cpIndex = i; this.checkpoint = { x: f.x + 0.5, y: f.y + 1 }; this.emit('checkpoint', { x: f.x, y: f.y }); }
      }
    }
    // 每個人自己的檢查點：要自己走（或被丟）過燈柱才算
    for (const p of this.players) {
      if (p.state !== 'play' || p.carried) continue;
      for (let i = p.cpi + 1; i < this.flags.length; i++) {
        const f = this.flags[i];
        if (p.x >= f.x) { p.cpi = i; p.cpx = f.x + 0.5 + (p.i === 0 ? -0.6 : 0.6); p.cpy = f.y + 1; }
      }
    }
  }

  inDoor(p) {
    const d = this.door;
    return d && p.state === 'play' && !p.carried && p.grounded && p.x > d.x + 0.1 && p.x < d.x + 1.9 && p.y > d.y + 2.9 && p.y < d.y + 3.1;
  }
  // 燈籠門要等關卡裡所有開關都打開才會亮：不能靠泡泡或翻滾繞過必要的合作機關
  doorReady() { return this.switches.every((s) => s.on); }
  updateDoor() {
    if (!this.door) return;
    if (!this.doorReady()) { this.doorTimer = 0; return; }
    const a = this.inDoor(this.players[0]), b = this.inDoor(this.players[1]);
    if (a && b) { this.doorTimer++; if (this.doorTimer >= this.T.doorTicks) { this.cleared = true; this.emit('clear', {}); } }
    else this.doorTimer = 0;
  }

  // 逐格比對用：把狀態寫成固定小數位的字串
  digest() {
    const f = (v) => Math.floor(v * 1e6 + 0.5);   // 取到百萬分之一（兩邊都用 floor，不用各語言不同的四捨五入）
    const parts = [this.tick, this.goldCount, this.bottleCount, this.cleared ? 1 : 0, this.doorTimer, this.cpIndex];
    for (const p of this.players) parts.push(p.state, f(p.x), f(p.y), f(p.vx), f(p.vy), p.grounded ? 1 : 0, p.groundRef, p.face, p.roll, p.lock, p.carried ? 1 : 0, p.carrying ? 1 : 0, p.timer, p.cpi);
    for (const k of this.crates) parts.push(f(k.x), f(k.y));
    for (const g of this.gates) parts.push(g.open ? 1 : 0);
    for (const b of this.bridges) parts.push(b.on ? 1 : 0);
    for (const L of this.lifts) parts.push(L.t);
    for (const w of this.wheels) parts.push(w.charge);
    if (this.softTotal > 0) { let soft = 0; for (const t of this.tiles) if (t === 's') soft++; parts.push(soft); }
    if (this.snowTotal > 0) { let snow = 0; for (const t of this.tiles) if (t === 'w') snow++; parts.push(snow); for (const p of this.players) parts.push(p.dash); }
    if (this.players[1].d.fly) for (const p of this.players) parts.push(p.flaps);
    if (this.players[1].d.climb) for (const p of this.players) parts.push(p.cling);
    let broken = 0; for (const t of this.tiles) if (t === 'x') broken++;
    parts.push(broken);
    if (this.shop) {
      parts.push(this.score, this.served, this.timeLeft, this.orderNext, this.orderTimer, this.players[0].item || '-', this.players[1].item || '-');
      for (const s of this.stations) parts.push(s.item || '-', s.prog);
      for (const o of this.orders) parts.push(o.kind, o.left);
    }
    return parts.join(',');
  }
}

// 解法輸入：[[格數, 1P 按鍵, 2P 按鍵], …]（run-length）
export function expandInputs(rle) {
  const out = [];
  for (const [n, a, b] of rle) for (let i = 0; i < n; i++) out.push([a, b]);
  return out;
}
