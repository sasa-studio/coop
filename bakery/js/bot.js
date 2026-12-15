// 電腦玩家（測試與標題畫面示範用）：每位電腦看整個廚房，挑一件「最急又沒人做」的事去做。
// 用途：CI 驗證每關做得出來、星星門檻拿得到；也用來調數值。不是給玩家看的 AI。
import { BakerySim, packInput, BTN, DT } from './sim.js';
import { ITEMS, RECIPES, CRATE_ITEM } from './rules.js';

const BASE = { roll: 'roll', bean_bun: 'bean_bun', pineapple_bun: 'pineapple_bun', berry_roll: 'roll', pineapple_butter: 'pineapple_bun' };
const EXTRA_CRATE = { berry: 'S', cream: 'Y' };
// 單獨放著沒用的原料（要跟麵團或盤子合才有用）
const CLOG_JUNK = new Set(['bean', 'crust']);
// 盤子上的東西是不是這個配方的一部分（還沒齊也算）
const partOf = (c, r) => { const need = [...RECIPES[r].parts]; for (const x of c) { const i = need.indexOf(x); if (i < 0) return false; need.splice(i, 1); } return true; };
const RAW_OF = { roll: 'dough', bean_bun: 'dough_bean', pineapple_bun: 'dough_crust' };
const FILL = { bean_bun: 'R', pineapple_bun: 'C' };

export class Bots {
  constructor(sim, ids) {
    this.sim = sim; this.ids = ids;
    this.state = ids.map(() => ({ goal: null, press: 0, stuck: 0, lastX: 0, lastY: 0, hold: 0, wait: 0 }));
    this.claims = new Map();
  }

  // 靜態區域：把遊行大街當成通的，算每格屬於哪一塊
  regionOf(x, y) {
    const s = this.sim, W = s.W;
    if (!this.regions) {
      this.regions = new Int32Array(W * s.H).fill(-1); let id = 0;
      const open = (c) => c && (c.type === 'floor' || c.type === 'parade');
      for (const c0 of s.cells) {
        if (!open(c0) || this.regions[c0.y * W + c0.x] >= 0) continue;
        const q = [c0];
        this.regions[c0.y * W + c0.x] = id;
        while (q.length) {
          const c = q.pop();
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = s.cell(c.x + dx, c.y + dy);
            if (open(n) && this.regions[n.y * W + n.x] < 0) { this.regions[n.y * W + n.x] = id; q.push(n); }
          }
        }
        id++;
      }
    }
    return this.regions[y * W + x];
  }
  // 這個站台旁邊有哪些區域可以碰到
  reachRegions(c) {
    const out = new Set();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.sim.cell(c.x + dx, c.y + dy);
      if (n && (n.type === 'floor' || n.type === 'parade')) out.add(this.regionOf(n.x, n.y));
    }
    return out;
  }
  // 輸送帶的盡頭：一路往前走到最後一格輸送帶；再前面若是檯子就算那格
  beltEnd(c) {
    const s = this.sim; let cur = c, guard = 0;
    while (guard++ < 64) {
      const n = s.cell(cur.x + cur.dir[0], cur.y + cur.dir[1]);
      if (n && n.type === 'belt') { cur = n; continue; }
      if (n && (n.type === 'counter' || n.type === 'knead')) return n;
      return cur;
    }
    return cur;
  }
  beltStopped(c) { const n = this.sim.cell(c.x + c.dir[0], c.y + c.dir[1]); return !(n && (n.type === 'counter' || n.type === 'knead' || n.type === 'belt') && !n.item && n.fire <= 0); }
  canReach(p, c) { return this.reachRegions(c).has(this.regionOf(Math.floor(p.x), Math.floor(p.y))); }

  // 找路：從玩家格子到「站台旁邊的空地」的下一步
  path(p, c) {
    const s = this.sim, W = s.W, start = Math.floor(p.y) * W + Math.floor(p.x);
    const goals = new Set();
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const n = s.cell(c.x + dx, c.y + dy);
      if (n && s.walkable(n.x, n.y)) goals.add(n.y * W + n.x);
    }
    if (c.type === 'floor' || c.type === 'parade') goals.add(c.y * W + c.x);
    const prev = new Map([[start, -1]]); const q = [start];
    while (q.length) {
      const k = q.shift();
      if (goals.has(k)) { let cur = k, steps = []; while (cur !== -1) { steps.unshift(cur); cur = prev.get(cur); } return steps; }
      const x = k % W, y = (k / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = ny * W + nx;
        if (!prev.has(nk) && s.walkable(nx, ny)) { prev.set(nk, k); q.push(nk); }
      }
    }
    return null;
  }

  cellsOf(type, ch) { return this.sim.cells.filter((c) => c.type === type && (!ch || c.ch === ch)); }
  nearest(p, list) {
    let best = null, bd = 1e9;
    const st = this.state[this.ids.indexOf(p.i)], now = this.sim.time;
    for (const c of list) { if (!this.canReach(p, c)) continue; if (st && st.avoid && (st.avoid.get(c.y * this.sim.W + c.x) || 0) > now) continue; const d = Math.abs(c.x + 0.5 - p.x) + Math.abs(c.y + 0.5 - p.y); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // 現在廚房裡各種「基底」（餐包、紅豆、菠蘿）在流程中有幾個
  pipeline() {
    const s = this.sim, cnt = { roll: 0, bean_bun: 0, pineapple_bun: 0, flour: 0, dough: 0 };
    const add = (it) => {
      if (!it) return;
      if (it.k === 'plate') { for (const x of it.c) if (cnt[x] !== undefined) cnt[x]++; return; }
      for (const [b, raw] of Object.entries(RAW_OF)) if (it.k === raw && b !== 'roll') cnt[b]++;
      if (it.k === 'dough') cnt.dough++;
      if (it.k === 'flour') cnt.flour++;
      if (cnt[it.k] !== undefined && it.k !== 'flour' && it.k !== 'dough') cnt[it.k]++;
    };
    for (const c of s.cells) { add(c.item); if (c.oven) add({ k: c.ovenT >= s.T.oven.bake ? ITEMS[c.oven.k].raw || c.oven.k : c.oven.k }); }
    for (const p of s.players) add(p.held);
    for (const it of s.floorItems.values()) add(it);
    for (const f of s.flying) add(f.it);
    return cnt;
  }
  demand() {
    const d = { roll: 0, bean_bun: 0, pineapple_bun: 0 };
    for (const o of this.sim.orders) d[BASE[o.r]]++;
    return d;
  }

  // 拿著的東西要去哪裡
  destFor(p, it) {
    const s = this.sim;
    const freeCounter = (pred) => this.nearest(p, s.cells.filter((c) => (c.type === 'counter' || c.type === 'knead') && !c.item && c.fire <= 0 && (!pred || pred(c))));
    // 送不到：放到「兩邊都碰得到」的櫃檯，交給別人
    const handoff = (target) => {
      if (!target) return null;
      const myR = this.regionOf(Math.floor(p.x), Math.floor(p.y));
      const tr = this.reachRegions(target);
      const shared = freeCounter((c) => { const r = this.reachRegions(c); return r.has(myR) && [...tr].some((x) => r.has(x)) && c.type === 'counter'; });
      if (shared) return shared;
      // 沒有兩邊都碰得到的檯子：找一條「起點在我這邊、終點在對面」的輸送帶
      const belts = s.cells.filter((c) => c.type === 'belt' && !c.item && c.fire <= 0 && this.reachRegions(c).has(myR) && [...tr].some((x) => this.reachRegions(this.beltEnd(c)).has(x)));
      return this.nearest(p, belts);
    };
    const anyOf = (list) => list.find(Boolean);
    const route = (list) => { const n = this.nearest(p, list); if (n) return { c: n }; const far = list[0]; const h = handoff(far); return h ? { c: h } : null; };
    const need = this.demand(), have = this.pipeline();
    // 送進烤箱；這邊的烤箱全滿（常常是焦掉沒人拿）就先把麵團放旁邊，空出手去清烤箱
    const toOven = () => {
      const r = route(s.cells.filter((c) => c.type === 'oven' && !c.oven && c.fire <= 0));
      if (r) return r;
      if (!this.nearest(p, this.cellsOf('oven'))) { const h = handoff(this.cellsOf('oven')[0]); return h ? { c: h } : null; }
      const fc = freeCounter((c) => c.type === 'counter'); return fc ? { c: fc } : null;
    };
    if (it.k === 'bucket') { const fire = this.nearest(p, s.cells.filter((c) => c.fire > 0)); if (fire) return { c: fire, act: 'hold' }; return route(s.cells.filter((c) => c.type === 'counter' && !c.item)); }
    if (it.k === 'flour') return route(s.cells.filter((c) => c.type === 'knead' && !c.item && c.fire <= 0));
    if (it.k === 'dough') {
      // 先補缺最多的有餡麵包
      for (const r of ['bean_bun', 'pineapple_bun']) if (need[r] > have[r] && s.level.recipes[r]) { const g = route(this.cellsOf('crate', FILL[r])); if (g) return g; }
      return toOven();
    }
    if (ITEMS[it.k].raw) return toOven();
    if (it.k === 'burnt') return route(this.cellsOf('trash'));
    if (it.k === 'plate') {
      if (it.dirty) return route(this.cellsOf('sink'));
      const recipes = s.orders.map((o) => o.r);
      const done = recipes.find((r) => RECIPES[r].parts.length === it.c.length && [...RECIPES[r].parts].sort().join() === [...it.c].sort().join());
      if (done) return route(this.cellsOf('serve'));
      if (it.c.length) {
        // 有加料的配方（草莓奶油餐包、菠蘿油）：缺什麼去拿什麼
        for (const r of recipes) {
          if (!s.level.recipes[r] || !partOf(it.c, r)) continue;
          const miss = RECIPES[r].parts.filter((x) => EXTRA_CRATE[x] && !it.c.includes(x));
          if (miss.length && it.c.some((x) => !EXTRA_CRATE[x])) return route(this.cellsOf('crate', EXTRA_CRATE[miss[0]]));
        }
        // 沒人點（還）：先放在出餐口附近的檯子等
        if (it.c.length >= 1) { const sv = this.cellsOf('serve')[0]; const spot = this.nearest(p, s.cells.filter((c) => c.type === 'counter' && !c.item).sort((a, b) => Math.abs(a.x - sv.x) + Math.abs(a.y - sv.y) - Math.abs(b.x - sv.x) - Math.abs(b.y - sv.y)).slice(0, 3)); if (spot) return { c: spot }; }
        return route(this.cellsOf('trash'));
      }
      // 空盤：去接烤好的麵包
      const ready = s.cells.filter((c) => c.type === 'oven' && c.oven && c.oven.k !== 'burnt' && c.fire <= 0 && c.ovenT >= s.T.oven.bake - 1.2 && !this.claimedBy(c, p));
      const lying = s.cells.filter((c) => c.item && ['roll', 'bean_bun', 'pineapple_bun'].includes(c.item.k) && !this.claimedBy(c, p));
      const t = this.nearest(p, [...ready, ...lying]);
      if (t) { this.claims.set(t.y * s.W + t.x, p.i); return { c: t, waitBaked: t.type === 'oven' }; }
      const anyOven = s.cells.filter((c) => c.type === 'oven' && c.oven && c.oven.k !== 'burnt' && c.fire <= 0 && !this.claimedBy(c, p));
      const ov = this.nearest(p, anyOven);
      if (ov) { this.claims.set(ov.y * s.W + ov.x, p.i); return { c: ov, waitBaked: true }; }
      // 這邊沒有烤箱：把盤子放到靠烤箱那邊的櫃檯
      const ovens = this.cellsOf('oven');
      if (!this.nearest(p, ovens)) { const h = handoff(ovens[0]); if (h) return { c: h }; }
      return route(s.cells.filter((c) => c.type === 'counter' && !c.item));
    }
    if (['roll', 'bean_bun', 'pineapple_bun', 'berry', 'cream'].includes(it.k)) return route(s.cells.filter((c) => c.type === 'counter' && !c.item));
    return route(this.cellsOf('trash'));
  }
  claimedBy(c, p) { const v = this.claims.get(c.y * this.sim.W + c.x); return v !== undefined && v !== p.i; }

  // 空手時挑一件事
  pickJob(p) {
    const s = this.sim, need = this.demand(), have = this.pipeline();
    const free = (c) => !this.claimedBy(c, p);
    const claim = (c, extra = {}) => { this.claims.set(c.y * s.W + c.x, p.i); return { c, ...extra }; };
    // 火：拿沙桶
    if (s.cells.some((c) => c.fire > 0)) {
      const b = this.nearest(p, s.cells.filter((c) => c.item && c.item.k === 'bucket'));
      if (b && this.nearest(p, s.cells.filter((c) => c.fire > 0))) return claim(b);
    }
    // 火只救碰得到的
    // 烤好了但沒盤子：先拿出來（免得焦掉）
    const doneOven = this.nearest(p, s.cells.filter((c) => c.type === 'oven' && c.oven && c.fire <= 0 && (c.oven.k === 'burnt' || c.ovenT >= s.T.oven.bake + 1.0) && free(c)));
    if (doneOven) return claim(doneOven);
    // 檯上有麵粉 → 揉
    const kn = this.nearest(p, s.cells.filter((c) => c.type === 'knead' && c.item && c.item.k === 'flour' && free(c)));
    if (kn) return claim(kn, { act: 'hold' });
    // 烤好的麵包 → 拿盤子（盤子架或水槽乾淨的）
    const totalNeed = need.roll + need.bean_bun + need.pineapple_bun;
    const platesOut = s.players.filter((q) => q.held && q.held.k === 'plate' && !q.held.dirty && q.held.c.length === 0).length
      + this.state.filter((st) => st.goal && !st.goal.done && (st.goal.c.type === 'plates' || (st.goal.c.type === 'sink' && !st.goal.act) || (st.goal.c.item && st.goal.c.item.k === 'plate' && !st.goal.c.item.c.length))).length;
    const bakedOrBaking = s.cells.filter((c) => (c.type === 'oven' && c.oven) || (c.item && ['roll', 'bean_bun', 'pineapple_bun'].includes(c.item.k))).length;
    if (bakedOrBaking > platesOut) {
      const pl = this.nearest(p, s.cells.filter((c) => (c.type === 'plates' && c.plates > 0) || (c.type === 'sink' && c.clean > 0) || (c.item && c.item.k === 'plate' && !c.item.dirty && c.item.c.length === 0 && free(c))));
      if (pl) return pl.item ? claim(pl) : { c: pl };
    }
    // 檯面／地上放著的東西（不是麵粉、不是沙桶）→ 撿起來送
    const lying = s.cells.filter((c) => (c.type === 'counter' || c.type === 'knead' || (c.type === 'belt' && this.beltStopped(c))) && c.item && c.item.k !== 'bucket' && c.item.k !== 'flour' && free(c) && (c.item.k !== 'plate' || c.item.c.length || c.item.dirty));
    for (const c of lying) {
      if (!this.canReach(p, c)) continue;
      const k = c.item.k;
      if (['roll', 'bean_bun', 'pineapple_bun'].includes(k)) continue; // 等拿盤子的人來
      if (k === 'plate' && !c.item.dirty && c.item.c.length) {
        const ok = s.orders.some((o) => partOf(c.item.c, o.r));
        if (ok) return claim(c);
        continue;
      }
      if (k === 'plate' || ITEMS[k].raw || k === 'burnt' || k === 'dough') return claim(c);
    }
    // 窗口（兩邊都碰得到的檯子）被用不到的原料佔住（多半是隊友按錯放的）→ 清掉：麵粉拿去揉，其他丟掉，窗口才傳得了東西
    const kneadFree = this.nearest(p, s.cells.filter((c) => c.type === 'knead' && !c.item && c.fire <= 0));
    const clog = this.nearest(p, s.cells.filter((c) => c.type === 'counter' && c.item && free(c) && this.reachRegions(c).size > 1
      && (CLOG_JUNK.has(c.item.k) || (c.item.k === 'flour' && kneadFree))));
    if (clog) return claim(clog);
    for (const [idx] of s.floorItems) { const c = s.cells[idx]; if (this.canReach(p, c) || true) { const st = this.path(p, c); if (st) return claim(c); } }
    // 髒盤子
    const ret = this.nearest(p, s.cells.filter((c) => c.type === 'return' && c.dirty > 0 && free(c)));
    if (ret) return claim(ret);
    const sink = this.nearest(p, s.cells.filter((c) => c.type === 'sink' && c.dirty > 0 && free(c)));
    const cleanNeeded = s.cells.filter((c) => c.type === 'plates').reduce((a, c) => a + c.plates, 0) + s.cells.filter((c) => c.type === 'sink').reduce((a, c) => a + c.clean, 0) < 2;
    if (sink && cleanNeeded) return claim(sink, { act: 'hold' });
    // 新的麵粉：流程裡的數量比訂單少才開新的
    const going = this.state.filter((st) => st.goal && !st.goal.done && st.goal.c.type === 'crate' && st.goal.c.ch === 'F').length;
    const inFlow = have.roll + have.bean_bun + have.pineapple_bun + have.flour + have.dough + going;
    if (inFlow < totalNeed + (s.orders.length < s.T.orders.max ? 1 : 0)) {
      const f = this.nearest(p, this.cellsOf('crate', 'F'));
      const kfree = s.cells.some((c) => c.type === 'knead' && !c.item);
      if (f && kfree) return { c: f };
    }
    if (sink) return claim(sink, { act: 'hold' });
    return null;
  }

  // 每格：回傳每位電腦的輸入
  inputs() {
    const s = this.sim;
    return this.ids.map((pid, k) => {
      const p = s.players[pid], st = this.state[k];
      if (st.press) { st.press = 0; return packInput(0, 0, 0); }
      if (!st.goal || st.goal.done) {
        this.releaseClaims(p);
        st.goal = p.held ? this.destFor(p, p.held) : this.pickJob(p);
        st.holdT = 0; st.near = 0;
        if (!st.goal) {
          // 沒事做：有人靠很近（多半是要借過）就往反方向讓開，不要擋路
          const o = s.players.find((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 1.1);
          if (o) { const dx = p.x - o.x, dy = p.y - o.y, l = Math.hypot(dx, dy) || 1; return packInput(dx / l, dy / l, 0); }
          return packInput(0, 0, 0);
        }
      }
      const g = st.goal, c = g.c;
      // 目標站台已經不適合了（例如揉麵台被人放東西）→ 重想
      if (st.age === undefined) st.age = 0;
      st.age += DT; if (st.age > 12) { st.age = 0; st.goal = null; return packInput(0, 0, 0); }
      const steps = this.path(p, c);
      if (!steps) { st.wait += DT; if (st.wait > 1.5) { st.wait = 0; st.goal = null; } return packInput(0, 0, 0); }
      st.wait = 0;
      const W = s.W;
      if (steps.length > 1) {
        st.near = 0;
        const nk = steps[1], nx = nk % W + 0.5, ny = ((nk / W) | 0) + 0.5;
        let dx = nx - p.x, dy = ny - p.y; const l = Math.hypot(dx, dy) || 1;
        // 卡住（撞人）時往旁邊閃
        const moved = Math.hypot(p.x - st.lastX, p.y - st.lastY); st.lastX = p.x; st.lastY = p.y;
        st.stuck = moved < 0.004 ? st.stuck + DT : 0;
        // 目的地前面被人佔著：先換別的事做
        if (st.stuck > 1.0 && steps.length <= 3) { (st.avoid ||= new Map()).set(c.y * W + c.x, s.time + 2.5); st.goal = null; st.stuck = 0; return packInput(0, 0, 0); }
        if (st.stuck > 0.5) { const j = (pid % 2 ? 1 : -1); [dx, dy] = [dx - dy * j * 1.5, dy + dx * j * 1.5]; if (st.stuck > 1.2) st.stuck = 0; }
        const L = Math.hypot(dx, dy) || 1;
        return packInput(dx / L, dy / L, 0);
      }
      // 到了：站到格子中間、面向站台（太久沒辦成＝被人擠住，換事做）
      st.near = (st.near || 0) + DT;
      if (st.near > 2.5 && g.act !== 'hold' && !g.waitBaked) { st.near = 0; (st.avoid ||= new Map()).set(c.y * W + c.x, s.time + 2.5); st.goal = null; return packInput(0, 0, 0); }
      const cx = Math.floor(p.x) + 0.5, cy = Math.floor(p.y) + 0.5;
      let tx = c.x + 0.5 - p.x, ty = c.y + 0.5 - p.y;
      if (c.type === 'floor' || c.type === 'parade') { tx = c.x + 0.5 - p.x; ty = c.y + 0.5 - p.y; }
      // 拿沙桶滅火：腳邊有火就直接撒
      if (g.act === 'hold' && p.held && p.held.k === 'bucket' && s.neighbors(Math.floor(p.x), Math.floor(p.y)).some((n) => n.fire > 0)) {
        const f = s.neighbors(Math.floor(p.x), Math.floor(p.y)).find((n) => n.fire > 0);
        st.holdT += DT; if (st.holdT > 10) { g.done = true; }
        return packInput((f.x - Math.floor(p.x)) * 0.2, (f.y - Math.floor(p.y)) * 0.2, BTN.ACT);
      }
      if (g.waitBaked && (c.fire > 0 || (c.oven && c.oven.k === 'burnt') || !c.oven)) { g.done = true; return packInput(0, 0, 0); }
      const off = Math.hypot(cx - p.x, cy - p.y);
      if (off > 0.18 && !(c.type === 'floor')) { const l = off; return packInput((cx - p.x) / l * 0.6, (cy - p.y) / l * 0.6, 0); }
      const tl = Math.hypot(tx, ty) || 1;
      const facing = (p.fx * tx + p.fy * ty) / tl > 0.92;
      if (!facing || (c.type === 'floor' && tl > 0.3 && false)) return packInput(tx / tl * 0.3, ty / tl * 0.3, 0);
      const tgt = s.target(p);
      if (tgt !== c && !(c.type === 'floor')) return packInput(tx / tl * 0.3, ty / tl * 0.3, 0);
      // 等烤好
      if (g.waitBaked && c.oven && c.ovenT < s.T.oven.bake) return packInput(tx / tl * 0.05, ty / tl * 0.05, 0);
      if (g.act === 'hold') {
        st.holdT += DT;
        const working = (c.type === 'knead' && c.item && c.item.k === 'flour') || (c.type === 'sink' && c.dirty > 0) || (p.held && p.held.k === 'bucket' && s.cells.some((x) => x.fire > 0));
        if (!working || st.holdT > 8) { g.done = true; return packInput(0, 0, 0); }
        return packInput(0, 0, BTN.ACT);
      }
      g.done = true; st.press = 1;
      return packInput(0, 0, BTN.GRAB);
    });
  }
  releaseClaims(p) { for (const [k, v] of [...this.claims]) if (v === p.i) this.claims.delete(k); }
}

// 跑完一整關，回傳結果
export function runLevel(level, tuning, nPlayers, seed = 7, opts = {}) {
  const chars = Array.from({ length: nPlayers }, (_, i) => ['sasa', 'mimi', 'hulu', 'gaga'][i]);
  const sim = new BakerySim(level, tuning, chars, seed);
  const bots = new Bots(sim, chars.map((_, i) => i));
  const maxTicks = Math.ceil(level.time / DT) + 5;
  for (let i = 0; i < maxTicks && !sim.over; i++) { sim.events.length = 0; sim.step(bots.inputs()); if (opts.onTick) opts.onTick(sim); }
  return { score: sim.score, served: sim.served, failed: sim.failed, stars: sim.stars() };
}
