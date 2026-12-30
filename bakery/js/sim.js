// 沙沙麵包坊：遊戲規則（固定 60 格／秒，不碰畫面、不碰網路；主機跑這份，連線的人看快照）
// 座標：格子 x 往右、y 往下；格子 (i,j) 的中心是 (i+0.5, j+0.5)。
import { ITEMS, RECIPES, TILE, CRATE_ITEM, HOLDS_ITEM, FLAMMABLE, BELT_DIR, combine, plateCanHold, plateMatches } from './rules.js';

export const DT = 1 / 60;
export const BTN = { GRAB: 1, ACT: 2, DASH: 4 };

// 一個玩家這一格的輸入 → 一個整數（網路只傳這個）：搖桿 x、y 各 -7..7，按鍵 3 個位元
export function packInput(mx, my, b) {
  const q = (v) => Math.max(-7, Math.min(7, Math.round(v * 7)));
  return ((q(mx) + 7) & 15) | (((q(my) + 7) & 15) << 4) | ((b & 7) << 8);
}
export function unpackInput(v) {
  if (!v) return { mx: 0, my: 0, b: 0 }; // 沒有人操作（單人時的另一位廚師、斷線的客人）就站著。以前 0 會被解讀成「一直往左上走」，跑去擋在麵粉前面
  return { mx: ((v & 15) - 7) / 7, my: (((v >> 4) & 15) - 7) / 7, b: (v >> 8) & 7 };
}

// 可重現的亂數（同一個種子、同樣的輸入 → 同樣結果，測試與重播用）
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let nextItemId = 1;
const mkItem = (k, extra = {}) => ({ id: nextItemId++, k, ...extra });

export class BakerySim {
  // level：data/levels.json 的一關；tuning：data/tuning.json；chars：每位玩家的角色 id；seed：亂數種子
  // opts.assist＝輕鬆模式（12/11 稽查 P1-04：新手在 1-4 比完全不動的隊友還拖分）：客人耐心 ×1.5、火不會蔓延、烤焦起火慢一倍、錯過訂單不扣分
  // 12/12 第二期：新手最常見的浪費是「按錯鍵把做好的東西丟進垃圾桶」和「忘了顧烤箱」→ 輕鬆模式垃圾桶不收做過的東西（麵團、麵包；原料和烤焦的照丟）、烤好後保溫時間 ×2
  // 12/15 第三期：1-4 改成兩邊分工；輕鬆模式揉麵、洗盤 ×0.75 秒（新手最常卡在「按住揉麵」被打斷）
  constructor(level, tuning, chars, seed = 1, opts = {}) {
    this.level = level; this.T = tuning; this.rand = rng(seed);
    this.assist = !!opts.assist;
    if (this.assist) {
      const T = JSON.parse(JSON.stringify(tuning));
      T.fire.spreadEvery = 1e9; T.oven.ignite *= 2; T.oven.warn *= 2; T.orders.expirePenalty = 0;
      T.knead.time *= 0.75; T.wash.time *= 0.75;
      this.T = T; this.patienceMul = 1.5;
    } else this.patienceMul = 1;
    this.W = level.map[0].length; this.H = level.map.length;
    this.tick = 0; this.time = 0; this.timeLeft = level.time; this.over = false;
    this.score = 0; this.combo = 0; this.served = 0; this.failed = 0;
    this.events = [];
    this.cells = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const ch = level.map[y][x];
      const type = TILE[ch] || 'floor';
      const c = { x, y, ch, type, item: null, prog: 0, fire: 0, fireT: 0, plates: 0, dirty: 0, clean: 0, oven: null, ovenT: 0, flash: 0 };
      if (ch === 'b') c.item = mkItem('bucket');
      if (type === 'plates') c.plates = level.plates;
      if (type === 'belt') { c.dir = BELT_DIR[ch]; c.beltT = 0; }
      this.cells.push(c);
    }
    this.floorItems = new Map(); // 地上的東西：格子 index → item
    this.flying = [];            // 丟出去還在飛的東西
    this.pending = [];           // 出餐後要回來的盤子 { t, dirty }
    this.orders = []; this.orderId = 1;
    this.nextOrderAt = tuning.orders.firstAt;
    const n = chars.length;
    this.scale = tuning.playerScale[String(Math.min(4, Math.max(1, n)))] || 1;
    this.players = chars.map((ch, i) => {
      const s = level.spawns[i % level.spawns.length];
      return { i, ch, x: s[0] + 0.5, y: s[1] + 0.5, vx: 0, vy: 0, fx: 0, fy: 1, held: null, prev: 0,
        dashT: 0, dashCd: 0, stun: 0, act: null, actT: 0, bump: 0, walk: 0 };
    });
    // 教學（老闆 12/30：「畢竟是教學 如果太難就沒人要玩了 先讓大家熟練」）：先不計時、不催單，做出 level.lesson 份才正式開店
    this.jam = {}; // 哪兩個人擠在一起多久了
    this.lesson = opts.lesson && level.lesson ? level.lesson : 0; this.openAt = 0;
    this.sayQueue = (level.say || []).map((s) => ({ ...s }));
    this.paradeOn = false; this.paradeWarn = false;
  }

  cell(x, y) { return (x < 0 || y < 0 || x >= this.W || y >= this.H) ? null : this.cells[y * this.W + x]; }
  emit(t, data = {}) { this.events.push({ t, ...data }); }

  // 走得過去的格子
  walkable(x, y) {
    const c = this.cell(x, y);
    if (!c) return false;
    if (c.type === 'floor') return true;
    if (c.type === 'parade') return !this.paradeOn;
    return false;
  }

  // ---------- 一格 ----------
  step(inputs) {
    if (this.over) return;
    this.tick++; this.time += DT;
    this.timeLeft = this.lesson ? this.level.time : Math.max(0, this.level.time - (this.time - this.openAt));
    this.updateParade();
    for (const p of this.players) this.stepPlayer(p, unpackInput(inputs[p.i] || 0));
    this.collidePlayers();
    this.updateFlying();
    this.updateStations();
    this.updateOrders();
    while (this.sayQueue.length && this.sayQueue[0].at <= this.time) {
      const s = this.sayQueue.shift();
      if (s.who < this.players.length) this.emit('say', { p: s.who, text: s.text });
    }
    if (this.timeLeft <= 0) { this.over = true; this.emit('end', { score: this.score, stars: this.stars() }); }
  }

  // 教學結束，正式開店：從這一刻開始計時（做滿了自動呼叫，按「跳過教學」也是）
  endLesson() {
    if (!this.lesson) return;
    this.lesson = 0; this.openAt = this.time; this.orders = []; this.nextOrderAt = this.time + this.T.orders.firstAt;
    this.emit('lessonDone');
  }

  stars() { const s = this.level.stars; return this.score >= s[2] ? 3 : this.score >= s[1] ? 2 : this.score >= s[0] ? 1 : 0; }

  updateParade() {
    const pd = this.level.parade;
    if (!pd) return;
    const t = (this.time + (pd.period - pd.offset)) % pd.period;
    const on = t < pd.duration;
    const warn = !on && t > pd.period - this.T.parade.warn;
    if (on && !this.paradeOn) {
      this.emit('parade', { on: 1 });
      // 站在大街上的人被擠回最近的一邊
      for (const p of this.players) {
        const c = this.cell(Math.floor(p.x), Math.floor(p.y));
        if (c && c.type === 'parade') {
          const up = this.walkable(Math.floor(p.x), c.y - 1), dn = this.walkable(Math.floor(p.x), c.y + 1);
          const goUp = up && (!dn || p.y - c.y < 0.5);
          p.y = goUp ? c.y - (this.T.move.gap || 0.46) - 0.02 : c.y + 1 + (this.T.move.gap || 0.46) + 0.02;
          p.vy = goUp ? -4 : 4; p.bump = 0.4;
          this.emit('bump', { p: p.i });
        }
      }
      // 大街上的東西被遊行掃到旁邊
      for (const [idx, it] of [...this.floorItems]) {
        const c = this.cells[idx];
        if (c.type === 'parade') { this.floorItems.delete(idx); this.dropNear(c.x, c.y - 1, it); }
      }
    }
    if (!on && this.paradeOn) this.emit('parade', { on: 0 });
    this.paradeOn = on; this.paradeWarn = warn;
  }

  // ---------- 玩家 ----------
  stepPlayer(p, inp) {
    const M = this.T.move, D = this.T.dash;
    const pressed = inp.b & ~p.prev; p.prev = inp.b;
    p.dashCd = Math.max(0, p.dashCd - DT); p.stun = Math.max(0, p.stun - DT); p.bump = Math.max(0, p.bump - DT);
    let mx = inp.mx, my = inp.my;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (p.stun > 0) { mx = 0; my = 0; }
    if (len > 0.2 && p.stun <= 0) { const l = Math.hypot(mx, my); p.fx = mx / l; p.fy = my / l; }
    // 衝刺：往面向的方向衝一小段
    if ((pressed & BTN.DASH) && p.dashCd <= 0 && p.stun <= 0) {
      p.dashT = D.time; p.dashCd = D.cooldown;
      p.vx = p.fx * D.speed; p.vy = p.fy * D.speed;
      this.emit('dash', { p: p.i });
    }
    if (p.dashT > 0) {
      p.dashT -= DT;
    } else {
      const tx = mx * M.speed, ty = my * M.speed;
      const a = (len > 0.2 ? M.accel : M.decel) * DT;
      const dx = tx - p.vx, dy = ty - p.vy, dl = Math.hypot(dx, dy);
      if (dl <= a) { p.vx = tx; p.vy = ty; } else { p.vx += dx / dl * a; p.vy += dy / dl * a; }
    }
    this.moveCircle(p, p.vx * DT, p.vy * DT);
    p.walk += Math.hypot(p.vx, p.vy) * DT;

    // 動作：拿著能丟的東西就丟；不然是「按住」揉麵、洗盤子、撒沙滅火
    if (pressed & BTN.GRAB) this.grab(p);
    if ((pressed & BTN.ACT) && p.held && ITEMS[p.held.k].throw) { this.throwItem(p); p.act = null; }
    else if (inp.b & BTN.ACT) this.work(p); else p.act = null;
  }

  // 圓形角色對格子碰撞：分開 x、y 兩軸。離檯子的距離（gap）比人跟人的半徑大：模型的肚子和前腳有 0.35～0.55 格，
  // 原本用 0.32 會整塊陷進櫃子（老闆 12/30 試玩：「角色跟桌子會重疊」）
  moveCircle(p, dx, dy) {
    const r = this.T.move.gap || 0.46;
    const blocked = (x, y) => {
      for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
        if (this.walkable(cx, cy)) continue;
        const nx = clamp(x, cx, cx + 1), ny = clamp(y, cy, cy + 1);
        if ((x - nx) ** 2 + (y - ny) ** 2 < r * r - 1e-9) return true;
      }
      return false;
    };
    // 只差一點點就過得去的轉角：順著往旁邊滑，不要卡在桌角（直直走才幫，斜走本來就會滑）
    const slip = (sx, sy) => {
      const k = Math.hypot(sx, sy);
      for (const o of [0.12, -0.12, 0.24, -0.24, 0.34, -0.34]) {
        const ox = sy ? o : 0, oy = sx ? o : 0;
        if (blocked(p.x + ox + sx, p.y + oy + sy) || blocked(p.x + ox, p.y + oy)) continue;
        const m = Math.sign(o) * Math.min(k, Math.abs(o));
        if (blocked(p.x + (sy ? m : 0), p.y + (sx ? m : 0))) return false;
        if (sy) p.x += m; else p.y += m;
        return true;
      }
      return false;
    };
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
    for (let s = 0; s < steps; s++) {
      const sx = dx / steps, sy = dy / steps;
      if (!blocked(p.x + sx, p.y)) p.x += sx; else if (sx && !sy && slip(sx, 0)) { /* 滑過轉角 */ } else { if (p.dashT > 0) this.emit('thud', { p: p.i }); p.vx = 0; p.dashT = 0; }
      if (!blocked(p.x, p.y + sy)) p.y += sy; else if (sy && !sx && slip(0, sy)) { /* 滑過轉角 */ } else { if (p.dashT > 0) this.emit('thud', { p: p.i }); p.vy = 0; p.dashT = 0; }
    }
    // 被推進牆裡（遊行、互推）時往外擠
    if (blocked(p.x, p.y)) {
      for (const [ox, oy] of [[0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) {
        if (!blocked(p.x + ox * 4, p.y + oy * 4)) { p.x += ox * 4; p.y += oy * 4; break; }
      }
    }
  }

  collidePlayers() {
    const r = this.T.move.radius, D = this.T.dash;
    for (let i = 0; i < this.players.length; i++) for (let j = i + 1; j < this.players.length; j++) {
      const a = this.players[i], b = this.players[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      // 擠在一起卡住超過 squeeze 秒：讓他們側身擠過去（桌子邊變寬以後，兩個人對撞會一直卡在轉角）
      const jk = i * 8 + j, touching = d < r * 2 + 0.03;
      const jam = Math.max(0, Math.min(9, (this.jam[jk] || 0) + (touching ? DT : -DT * 3)));
      this.jam[jk] = jam > (this.T.move.squeeze || 0.4) && touching ? 9 : jam > 1 && !touching ? 0 : jam;
      if (d >= r * 2 || d < 1e-6) continue;
      if (this.jam[jk] >= 9 && a.dashT <= 0 && b.dashT <= 0) continue;
      const nx = dx / d, ny = dy / d, push = (r * 2 - d) / 2;
      // 衝刺撞到人：把對方撞飛一點、暈一下（會吵架的地方）
      for (const [s, t, sg] of [[a, b, 1], [b, a, -1]]) {
        if (s.dashT > 0 && t.bump <= 0) {
          t.vx = nx * sg * D.bumpSpeed; t.vy = ny * sg * D.bumpSpeed; t.stun = D.bumpStun; t.bump = 0.6;
          s.dashT = 0; s.vx *= 0.2; s.vy *= 0.2;
          this.emit('bump', { p: t.i, by: s.i });
        }
      }
      this.moveCircle(a, -nx * push, -ny * push);
      this.moveCircle(b, nx * push, ny * push);
    }
  }

  // 面前的格子：先看正前方，正前方是空地沒東西時再看稍微偏的位置
  target(p) {
    const R = this.T.move.reach || 0.92;
    const tx = Math.floor(p.x + p.fx * R), ty = Math.floor(p.y + p.fy * R);
    const c = this.cell(tx, ty);
    if (c && (c.type !== 'floor' && c.type !== 'parade' && c.type !== 'void' && c.type !== 'wall')) return c;
    if (c && this.floorItems.has(c.y * this.W + c.x)) return c;
    // 腳下的東西
    const u = this.cell(Math.floor(p.x), Math.floor(p.y));
    if (u && this.floorItems.has(u.y * this.W + u.x)) return u;
    // 斜前方（貼著檯面走時方便）
    for (const ang of [0.6, -0.6]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const fx = p.fx * ca - p.fy * sa, fy = p.fx * sa + p.fy * ca;
      const d = this.cell(Math.floor(p.x + fx * R), Math.floor(p.y + fy * R));
      if (d && d.type !== 'floor' && d.type !== 'parade' && d.type !== 'void' && d.type !== 'wall') return d;
    }
    return c && (c.type === 'floor' || c.type === 'parade') ? c : null;
  }

  // ---------- 拿／放 ----------
  grab(p) {
    const c = this.target(p);
    if (!c) return;
    const idx = c.y * this.W + c.x;
    if (c.fire > 0) { this.emit('nope', { p: p.i, text: '著火了，先撒沙。' }); return; }
    const before = p.held;
    if (c.type === 'floor' || c.type === 'parade') {
      const it = this.floorItems.get(idx);
      if (!p.held && it) { p.held = it; this.floorItems.delete(idx); }
      else if (p.held && !it) { this.floorItems.set(idx, p.held); p.held = null; }
      else if (p.held && it) { const r = this.merge(p.held, it); if (r) { this.floorItems.set(idx, r.keep); p.held = r.hand; } }
    } else if (HOLDS_ITEM.has(c.type)) {
      // 揉到一半的麵粉被拿起來，進度跟著麵粉走（放回任何揉麵台接著揉）：新手按錯拿起來不會白揉（12/15 P1-04）
      if (!p.held && c.item) { p.held = c.item; if (c.prog > 0 && c.item.k === 'flour') p.held.kp = c.prog; c.item = null; c.prog = 0; }
      else if (p.held && !c.item) { c.item = p.held; p.held = null; c.prog = c.type === 'knead' && c.item.kp ? c.item.kp : 0; delete c.item.kp; }
      else if (p.held && c.item) { const r = this.merge(p.held, c.item); if (r) { c.item = r.keep; p.held = r.hand; c.prog = 0; } }
    } else if (c.type === 'crate') {
      const k = CRATE_ITEM[c.ch];
      if (!p.held) { p.held = mkItem(k); c.flash = 1; }
      else { const r = this.merge(p.held, mkItem(k)); if (r && r.hand === null) { p.held = r.keep; c.flash = 1; } }
    } else if (c.type === 'oven') this.grabOven(p, c);
    else if (c.type === 'plates') {
      if (!p.held && c.plates > 0) { c.plates--; p.held = mkItem('plate', { c: [] }); }
      else if (p.held && p.held.k === 'plate' && !p.held.dirty && p.held.c.length === 0) { c.plates++; p.held = null; }
      else if (p.held && ITEMS[p.held.k].plate && c.plates > 0) {
        // 拿著麵包對盤子架：直接裝盤
        const pl = mkItem('plate', { c: [] });
        if (plateCanHold([], p.held.k, Object.keys(this.level.recipes))) { pl.c.push(p.held.k); p.held = pl; c.plates--; }
      }
    } else if (c.type === 'sink') {
      if (p.held && p.held.k === 'plate' && p.held.dirty) { c.dirty += p.held.n || 1; p.held = null; }
      else if (!p.held && c.clean > 0) { c.clean--; p.held = mkItem('plate', { c: [] }); }
    } else if (c.type === 'return') {
      if (!p.held && c.dirty > 0) { p.held = mkItem('plate', { c: [], dirty: true, n: c.dirty }); c.dirty = 0; }
    } else if (c.type === 'trash') {
      if (p.held && p.held.k === 'plate') { if (!p.held.dirty && p.held.c.length) { p.held.c = []; this.emit('trash', { x: c.x, y: c.y }); } }
      else if (p.held && p.held.k !== 'bucket') {
        // 輕鬆模式：箱子拿的原料和烤焦的可以丟，做過的東西（麵團、麵包）不丟
        if (this.assist && p.held.k !== 'burnt' && !Object.values(CRATE_ITEM).includes(p.held.k)) { this.emit('nope', { p: p.i, text: '好好的，不丟喔。' }); return; }
        p.held = null; this.emit('trash', { x: c.x, y: c.y });
      }
    } else if (c.type === 'serve') this.serve(p, c);
    if (p.held !== before) this.emit(p.held ? 'pick' : 'drop', { p: p.i, x: c.x, y: c.y, k: (p.held || before).k });
  }

  // 手上的 hand 跟檯上的 keep 合在一起：回傳 { keep（留在檯上）, hand（手上剩的）}，不能合就 null
  merge(hand, keep) {
    const recipes = Object.keys(this.level.recipes);
    const asPlate = (pl, it) => {
      if (pl.dirty || !ITEMS[it.k].plate) return false;
      if (!plateCanHold(pl.c, it.k, recipes)) return false;
      pl.c.push(it.k); return true;
    };
    if (keep.k === 'plate' && hand.k !== 'plate') { if (asPlate(keep, hand)) return { keep, hand: null }; return null; }
    if (hand.k === 'plate' && keep.k !== 'plate') { if (asPlate(hand, keep)) return { keep: hand, hand: null }; return null; }
    if (hand.k === 'plate' && keep.k === 'plate') {
      // 盤子疊盤子：空盤上的東西倒到另一盤
      if (!hand.dirty && !keep.dirty && keep.c.length === 0 && hand.c.length) { keep.c = hand.c; hand.c = []; return { keep, hand }; }
      if (!hand.dirty && !keep.dirty && hand.c.length === 0 && keep.c.length) { hand.c = keep.c; keep.c = []; return { keep, hand }; }
      return null;
    }
    const r = combine(hand.k, keep.k);
    if (r) { keep.k = r; return { keep, hand: null }; }
    return null;
  }

  grabOven(p, c) {
    const O = this.T.oven;
    if (!c.oven) {
      if (p.held && ITEMS[p.held.k].raw) { c.oven = p.held; c.ovenT = 0; p.held = null; this.emit('ovenIn', { x: c.x, y: c.y }); }
      return;
    }
    const burnt = c.oven.k === 'burnt' || c.ovenT >= O.bake + O.warn;
    if (!burnt && c.ovenT < O.bake) { this.emit('nope', { p: p.i, text: '還沒烤好。' }); return; }
    const out = burnt ? 'burnt' : ITEMS[c.oven.k].raw;
    if (burnt && p.held && p.held.k === 'plate') return;
    const it = mkItem(out);
    if (!p.held) { p.held = it; }
    else if (p.held.k === 'plate') { const r = this.merge(p.held, it); if (!r) return; }
    else return;
    c.oven = null; c.ovenT = 0;
    this.emit('ovenOut', { x: c.x, y: c.y, k: out });
  }

  serve(p, c) {
    if (!p.held || p.held.k !== 'plate' || p.held.dirty || p.held.c.length === 0) return;
    const pl = p.held;
    // 最早下單、而且做得出來的那張
    const o = this.orders.find((o) => plateMatches(pl.c, o.r));
    if (!o) { this.emit('nope', { p: p.i, text: '沒有人點這個。' }); return; }
    const R = RECIPES[o.r], OT = this.T.orders;
    const f = o.t / o.max;
    this.combo = Math.min(OT.comboMax, this.combo + 1);
    const tip = (f > OT.tipFast ? 8 : f > OT.tipMid ? 4 : 0) * this.combo;
    this.score += R.base + tip; this.served++;
    this.orders.splice(this.orders.indexOf(o), 1);
    p.held = null;
    this.pending.push({ t: this.T.plates.returnDelay, dirty: !!this.level.dirtyPlates });
    if (this.lesson && this.served >= this.lesson) this.endLesson();
    this.emit('served', { p: p.i, r: o.r, pts: R.base, tip, combo: this.combo, oid: o.id, x: c.x, y: c.y });
  }

  // ---------- 丟 ----------
  throwItem(p) {
    const it = p.held; p.held = null;
    const S = this.T.throw;
    this.flying.push({ it, x: p.x + p.fx * 0.4, y: p.y + p.fy * 0.4, vx: p.fx * S.speed, vy: p.fy * S.speed, d: 0, by: p.i, h: 0 });
    this.emit('throw', { p: p.i, k: it.k });
  }

  updateFlying() {
    const S = this.T.throw;
    for (const f of [...this.flying]) {
      f.x += f.vx * DT; f.y += f.vy * DT; f.d += S.speed * DT;
      const t = f.d / S.range; f.h = 4 * t * (1 - t); // 拋物線高度（畫面用）
      // 空手的隊友接住
      const catcher = this.players.find((q) => q.i !== f.by && !q.held && Math.hypot(q.x - f.x, q.y - f.y) < S.catchRadius);
      if (catcher) { catcher.held = f.it; this.flying.splice(this.flying.indexOf(f), 1); this.emit('catch', { p: catcher.i, k: f.it.k }); continue; }
      const c = this.cell(Math.floor(f.x), Math.floor(f.y));
      const tall = !c || c.type === 'wall' || c.type === 'void' || c.type === 'crate' || c.type === 'oven' || c.type === 'sink' || c.type === 'plates' || c.type === 'serve' || c.type === 'return' || c.type === 'trash';
      if (tall && f.d > 0.5) { this.land(f, Math.floor(f.x - f.vx / S.speed * 0.5), Math.floor(f.y - f.vy / S.speed * 0.5)); continue; }
      if (f.d >= S.range) this.land(f, Math.floor(f.x), Math.floor(f.y));
    }
  }

  land(f, x, y) {
    this.flying.splice(this.flying.indexOf(f), 1);
    const c = this.cell(x, y);
    if (c && HOLDS_ITEM.has(c.type) && c.fire <= 0) {
      if (!c.item) { c.item = f.it; c.prog = 0; this.emit('land', { x, y }); return; }
      const r = this.merge(f.it, c.item); if (r && !r.hand) { c.item = r.keep; this.emit('land', { x, y }); return; }
    }
    this.dropNear(x, y, f.it);
  }

  // 放到最近的空地上（地上一格只放一樣）
  dropNear(x, y, it) {
    const seen = new Set(); const q = [[x, y]];
    while (q.length) {
      const [cx, cy] = q.shift(); const k = cy * this.W + cx;
      if (seen.has(k) || cx < 0 || cy < 0 || cx >= this.W || cy >= this.H) continue; seen.add(k);
      const c = this.cell(cx, cy);
      if ((c.type === 'floor' || (c.type === 'parade' && !this.paradeOn)) && !this.floorItems.has(k)) { this.floorItems.set(k, it); this.emit('land', { x: cx, y: cy, floor: 1 }); return; }
      if (seen.size > 200) break;
      q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }

  // ---------- 按住的動作 ----------
  work(p) {
    const c = this.target(p);
    if (!c) { p.act = null; return; }
    if (p.held && p.held.k === 'bucket') {
      // 撒沙滅火：面前或旁邊有火的格子
      const fireCell = c.fire > 0 ? c : this.neighbors(Math.floor(p.x), Math.floor(p.y)).find((n) => n.fire > 0);
      if (fireCell) {
        p.act = 'sand';
        fireCell.fire = Math.max(0, fireCell.fire - DT / this.T.fire.extinguish);
        if (this.tick % 6 === 0) this.emit('sand', { x: fireCell.x, y: fireCell.y });
        if (fireCell.fire <= 0) { fireCell.fireT = 0; this.emit('fireOut', { x: fireCell.x, y: fireCell.y }); }
      } else p.act = null;
      return;
    }
    if (p.held) { p.act = null; return; }
    if (c.type === 'knead' && c.item && c.item.k === 'flour' && c.fire <= 0) {
      p.act = 'knead';
      c.prog += DT / this.T.knead.time;
      if (this.tick % 12 === 0) this.emit('knead', { x: c.x, y: c.y, p: p.i });
      if (c.prog >= 1) { c.item.k = 'dough'; c.prog = 0; this.emit('kneaded', { x: c.x, y: c.y }); }
      return;
    }
    if (c.type === 'sink' && c.dirty > 0) {
      p.act = 'wash';
      c.prog += DT / this.T.wash.time;
      if (this.tick % 10 === 0) this.emit('wash', { x: c.x, y: c.y });
      if (c.prog >= 1) { c.prog = 0; c.dirty--; c.clean++; this.emit('washed', { x: c.x, y: c.y }); }
      return;
    }
    p.act = null;
  }

  neighbors(x, y) {
    return [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dy]) => this.cell(x + dx, y + dy)).filter(Boolean);
  }

  // ---------- 烤箱、火、盤子回收 ----------
  updateStations() {
    const O = this.T.oven, F = this.T.fire;
    for (const c of this.cells) {
      c.flash = Math.max(0, c.flash - DT * 4);
      if (c.type === 'oven' && c.oven && c.oven.k !== 'burnt' && c.fire <= 0) {
        const before = c.ovenT;
        c.ovenT += DT;
        if (this.level.noBurn) c.ovenT = Math.min(c.ovenT, O.bake + 0.01); // 剛學的關卡：烤好就等著，不會焦、不會起火
        if (before < O.bake && c.ovenT >= O.bake) this.emit('baked', { x: c.x, y: c.y });
        if (before < O.bake + O.warn && c.ovenT >= O.bake + O.warn) this.emit('burnt', { x: c.x, y: c.y });
        if (c.ovenT >= O.bake + O.warn + O.ignite) { c.fire = 1; c.fireT = 0; c.oven = { id: c.oven.id, k: 'burnt' }; this.emit('fire', { x: c.x, y: c.y }); }
      }
      if (c.fire > 0) {
        c.fire = Math.min(1, c.fire + DT * 0.15); // 沒人管會越燒越旺
        c.fireT += DT;
        if (c.fireT >= F.spreadEvery) {
          c.fireT = 0;
          const ns = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => this.cell(c.x + dx, c.y + dy)).filter((n) => n && FLAMMABLE.has(n.type) && n.fire <= 0);
          if (ns.length) {
            const n = ns[Math.floor(this.rand() * ns.length)];
            n.fire = 0.5; n.fireT = 0;
            if (n.item && n.item.k !== 'plate' && n.item.k !== 'bucket') n.item = { id: n.item.id, k: 'burnt' };
            this.emit('fire', { x: n.x, y: n.y });
          }
        }
      }
    }
    this.updateBelts();
    for (const pd of [...this.pending]) {
      pd.t -= DT;
      if (pd.t > 0) continue;
      this.pending.splice(this.pending.indexOf(pd), 1);
      if (pd.dirty) { const u = this.cells.find((c) => c.type === 'return'); if (u) { u.dirty++; this.emit('plateBack', { x: u.x, y: u.y, dirty: 1 }); continue; } }
      const pc = this.cells.find((c) => c.type === 'plates'); if (pc) { pc.plates++; this.emit('plateBack', { x: pc.x, y: pc.y }); }
    }
  }

  // 輸送帶：東西每 belt.step 秒往前一格；前面有東西或到了盡頭就停著等人拿（沙桶不上輸送帶也照送）
  updateBelts() {
    const step = (this.T.belt && this.T.belt.step) || 1.0;
    const moved = new Set();
    for (const c of this.cells) {
      if (c.type !== 'belt') continue;
      if (!c.item || c.fire > 0 || moved.has(c)) { c.beltT = 0; continue; }
      const n = this.cell(c.x + c.dir[0], c.y + c.dir[1]);
      const open = n && HOLDS_ITEM.has(n.type) && !n.item && n.fire <= 0;
      if (!open) { c.beltT = 0; continue; }
      c.beltT += DT;
      if (c.beltT >= step) {
        n.item = c.item; c.item = null; c.beltT = 0; n.beltT = 0; n.prog = 0; moved.add(n);
        this.emit('belt', { x: n.x, y: n.y });
      }
    }
  }

  updateOrders() {
    const OT = this.T.orders;
    if (this.lesson) { // 教學：一次一張單，不倒數
      if (!this.orders.length && this.time >= 1) this.addOrder(Object.keys(this.level.recipes)[0]);
      return;
    }
    for (const o of [...this.orders]) {
      o.t -= DT;
      if (o.t <= 0) {
        this.orders.splice(this.orders.indexOf(o), 1);
        this.score = Math.max(0, this.score - OT.expirePenalty); this.combo = 0; this.failed++;
        this.emit('expired', { r: o.r, oid: o.id });
      }
    }
    if (this.time >= this.nextOrderAt && this.timeLeft > 8) {
      if (this.orders.length < (this.level.maxOrders || OT.max)) {
        const w = this.level.recipes, keys = Object.keys(w);
        let total = keys.reduce((s, k) => s + w[k], 0), r = this.rand() * total, pick = keys[0];
        for (const k of keys) { r -= w[k]; if (r < 0) { pick = k; break; } }
        this.addOrder(pick);
      }
      // 一開始先來兩張，之後照間隔
      this.nextOrderAt = this.orders.length <= 1 && this.time - this.openAt < 10 ? this.time + 4 : this.time + this.level.orderEvery * this.scale;
    }
  }

  addOrder(r) {
    const max = RECIPES[r].patience * this.patienceMul * (this.level.patience || 1);
    this.orders.push({ id: this.orderId++, r, t: max, max });
    this.emit('order', { r });
  }

  // ---------- 快照（連線用：只放畫面要的東西，壓在 4KB 內） ----------
  snapshot() {
    const r2 = (v) => Math.round(v * 100) / 100;
    const enc = (it) => !it ? 0 : it.k === 'plate' ? (it.dirty ? 'P!' + (it.n || 1) : 'P:' + it.c.join(',')) : it.k;
    const cells = [];
    this.cells.forEach((c, i) => {
      if (c.item || c.prog || c.fire || c.oven || c.plates || c.dirty || c.clean || c.flash > 0.01)
        cells.push([i, enc(c.item), r2(c.prog), r2(c.fire), enc(c.oven), r2(c.ovenT), c.plates, c.dirty, c.clean]);
    });
    return {
      k: this.tick, t: r2(this.timeLeft), s: this.score, cb: this.combo, sv: this.served, fl: this.failed, ov: this.over ? 1 : 0, ls: this.lesson ? 1 : 0, pr: this.paradeOn ? 1 : this.paradeWarn ? 2 : 0,
      p: this.players.map((p) => [r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), r2(Math.atan2(p.fy, p.fx)), enc(p.held), p.act ? p.act[0] : 0, r2(p.stun), p.dashT > 0 ? 1 : 0]),
      c: cells,
      f: [...this.floorItems].map(([i, it]) => [i, enc(it)]),
      y: this.flying.map((f) => [r2(f.x), r2(f.y), r2(f.h), enc(f.it)]),
      o: this.orders.map((o) => [o.id, o.r, r2(o.t), o.max]),
      e: this.events,
    };
  }
}

// 快照字串 → 物品（畫面用，主機與連線端同一套）
export function decodeItem(v) {
  if (!v) return null;
  if (v[0] === 'P' && (v[1] === ':' || v[1] === '!')) return v[1] === '!' ? { k: 'plate', dirty: true, n: +v.slice(2), c: [] } : { k: 'plate', c: v.length > 2 ? v.slice(2).split(',') : [] };
  return { k: v };
}
