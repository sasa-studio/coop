// 沙瓶小舖的畫面：工作站、手上的東西、進度條、訂單票、倒數與分數。
// 跟 render.js 同一套貼紙風（粗深咖啡外框、平塗、圓角）；所有動作用彈簧或緩動，規則狀態只讀不改。
import { VW, VH } from './view.js';
import { Ease, Spring } from './feel.js';

const INK = '#3a2a1e', PAPER = '#fffaf0', YELLOW = '#ffd66b', PINK = '#f7a8b8', MINT = '#9ad8b4', WOOD = '#d9a066', WOOD_D = '#b97a3e';
const SAND = '#efcf98', SAND_TOP = '#fbe5b6', SAND_D = '#ddb779', GLASS = 'rgba(222,241,255,.96)', RED = '#f08a7a', LUMP = '#8b7465';
const KEY = ['S', '↓'];
const BIG = 1.4;           // 工作站比一格大一點，店裡看起來才飽滿   // 1P／2P 的動作鍵（跟標題畫面一致）

export class ShopView {
  constructor(r, sim, ui) {
    this.r = r; this.sim = sim; this.ui = ui;
    this.stK = sim.stations.map(() => new Spring(1, 520, 13));   // 工作站被碰到時的 Q 彈
    this.work = sim.stations.map(() => 0);                         // 正在做事（篩、壓）的抖動計時
    this.press = sim.stations.map(() => new Spring(0, 300, 18));  // 壓蓋機的壓頭
    this.held = [0, 1].map(() => ({ item: '', k: new Spring(1, 460, 12) }));
    this.tickets = new Map();   // 訂單 id → { x, k（進場）, out（離場）, kind, ok }
    this.score = new Spring(1, 500, 14); this.shownScore = 0;
    this.clock = new Spring(1, 500, 14); this.lastSec = -1;
    // 動態指示：前兩瓶出貨前一直出現，之後誰發呆 7 秒才出現
    this.idle = [0, 0]; this.lastItem = ['', ''];
    this.guideK = [new Spring(0, 260, 14), new Spring(0, 260, 14)];
  }

  // 下一步該去哪個工作站、做什麼（只看規則狀態，給新手的建議路線）
  guides() {
    const sim = this.sim, st = sim.stations, find = (t) => st.findIndex((q) => q.type === t);
    const iPile = find('pile'), iSieve = find('sieve'), iDye = find('dye'), iShelf = find('shelf'), iTable = find('table'), iPress = find('press'), iCounter = find('counter'), iBin = find('bin');
    const wantPink = sim.orders.some((o) => o.kind === 'p'), wantWhite = sim.orders.some((o) => o.kind === 'w');
    const held = sim.players.map((p) => p.item);
    const anyone = (it) => held.includes(it);
    const taken = new Set(), out = [null, null];
    // 手上有東西的先決定，空手的再分工（同一件事不派給兩個人）
    const order = [0, 1].sort((a, b) => (held[b] ? 1 : 0) - (held[a] ? 1 : 0));
    for (const i of order) {
      const p = sim.players[i], h = p.item, T = (k, verb) => (k >= 0 ? { k, verb } : null);
      let g = null;
      if (h === 'raw') g = T(iSieve, '放進篩子');
      else if (h === 'fine') g = iDye >= 0 && wantPink && st[iDye].item === '' && !(wantWhite && st[iTable].item === 'bottle') ? T(iDye, '倒進染缸') : T(iTable, st[iTable].item === 'bottle' ? '倒進瓶子' : '放桌上');
      else if (h === 'pink') g = T(iTable, st[iTable].item === 'bottle' ? '倒進瓶子' : '放桌上');
      else if (h === 'bottle') g = T(iTable, st[iTable].item === 'fine' || st[iTable].item === 'pink' ? '裝沙' : '放桌上');
      else if (h === 'wb' || h === 'pb') g = T(iPress, '放上去');
      else if (h === 'ws' || h === 'ps') g = T(iCounter, '出貨！');
      else if (h === 'lump') g = T(iBin, '丟掉');
      else {
        const cand = [];
        const pi = st[iPress];
        if (pi && (pi.item === 'wb' || pi.item === 'pb') && p.d.heavy) cand.push(['press', T(iPress, '按住壓')]);
        if (pi && (pi.item === 'ws' || pi.item === 'ps')) cand.push(['pressTake', T(iPress, '拿瓶子')]);
        const tb = st[iTable];
        if (tb && (tb.item === 'wb' || tb.item === 'pb') && !(pi && pi.item !== '')) cand.push(['tableTake', T(iTable, '拿去壓')]);
        if (iDye >= 0 && st[iDye].item === 'pink') cand.push(['dyeTake', T(iDye, '快拿！')]);
        if (iDye >= 0 && st[iDye].item === 'lump') cand.push(['dyeLump', T(iDye, '拿去丟')]);
        if (st[iSieve].item === 'fine') cand.push(['sieveTake', T(iSieve, '拿細沙')]);
        if (st[iSieve].item === 'raw') cand.push(['sieve', T(iSieve, '按住篩')]);
        const bottleSomewhere = anyone('bottle') || ['bottle', 'wb', 'pb'].includes(tb && tb.item);
        if (!p.d.heavy && !bottleSomewhere) cand.push(['shelf', T(iShelf, '拿空瓶')]);
        if (st[iSieve].item === '' && !anyone('raw') && !anyone('fine')) cand.push(['pile', T(iPile, '挖沙')]);
        const pick = cand.find(([key]) => !taken.has(key));
        if (pick) { taken.add(pick[0]); g = pick[1]; }
      }
      out[i] = g;
    }
    return out;
  }

  // ---------- 事件 ----------
  onEvent(e) {
    const r = this.r, sim = this.sim, st = e.s >= 0 && e.s !== undefined ? sim.stations[e.s] : null;
    const bump = (k, v = 1.25) => { if (k >= 0 && this.stK[k]) { this.stK[k].value = v; this.stK[k].kick(3); } };
    switch (e.type) {
      case 'pick': case 'put': case 'fill':
        bump(e.s, e.type === 'fill' ? 1.35 : 1.2);
        if (e.p >= 0) { const h = this.held[e.p]; h.k.value = e.type === 'pick' ? 0.4 : 1; h.k.kick(4); }
        if (e.type === 'fill') { r.sparkle(st.x + 0.5, st.y + 0.3, 8, e.item === 'pb' ? PINK : SAND_TOP); r.textPop(st.x + 0.5, st.y - 0.4, '裝好了'); }
        break;
      case 'work': this.work[e.s] = 0.18; if (st.type === 'sieve') r.dust(st.x + 0.5, st.y + 0.95, 1, 0.5); if (st.type === 'press') this.press[e.s].target = 1; break;
      case 'sieved': bump(e.s, 1.3); r.sparkle(st.x + 0.5, st.y + 0.3, 10, SAND_TOP); r.textPop(st.x + 0.5, st.y - 0.5, '篩好了'); break;
      case 'sealed': bump(e.s, 1.35); this.press[e.s].target = 0; this.press[e.s].kick(-6); r.sparkle(st.x + 0.5, st.y + 0.2, 12, YELLOW); r.textPop(st.x + 0.5, st.y - 0.6, '啵！封好了', true); r.shake = Math.max(r.shake, 3); break;
      case 'dyed': bump(e.s, 1.3); r.sparkle(st.x + 0.5, st.y + 0.3, 14, PINK); r.textPop(st.x + 0.5, st.y - 0.6, '染好了，快拿', true); break;
      case 'burn': bump(e.s, 0.7); for (let j = 0; j < 8; j++) r.parts.push({ k: 'dust', x: st.x + 0.5 + (Math.random() - 0.5) * 0.6, y: st.y + 0.2, vx: (Math.random() - 0.5) * 1.5, vy: -2 - Math.random() * 2, r: 0.16, t: 0, dur: 0.9 }); r.textPop(st.x + 0.5, st.y - 0.6, '結塊了…丟掉吧', true); r.shake = Math.max(r.shake, 4); break;
      case 'trash': bump(e.s, 0.8); r.dust(st.x + 0.5, st.y + 0.2, 6, 0.6); break;
      case 'serve': {
        bump(e.s, 1.4); r.sparkle(st.x + 0.5, st.y + 0.2, 18, YELLOW); const base = sim.T.shop.serve;
        r.textPop(st.x + 0.5, st.y - 0.7, e.tip > 0 ? `+${base + e.tip} 有小費` : `+${base}`, true);
        const t = this.tickets.get(e.id);
        this.score.value = 1.35; this.score.kick(4); r.shake = Math.max(r.shake, 2);
        if (t) t.ok = true;
        break;
      }
      case 'wrong': bump(e.s, 0.85); r.textPop(st.x + 0.5, st.y - 0.6, '沒人點這個'); break;
      case 'expire': r.textPop(this.sim.stations.find((q) => q.type === 'counter').x + 0.5, 10.6, '客人等不及走了…', true); this.score.value = 0.75; this.score.kick(-3); break;
      case 'drop': break;
    }
  }

  // ---------- 世界裡的工作站 ----------
  drawStations(c, dt) {
    const sim = this.sim, T = sim.T.shop;
    sim.stations.forEach((s, k) => {
      const K = this.stK[k]; K.step(dt); this.work[k] = Math.max(0, this.work[k] - dt);
      const pk = this.press[k]; if (this.work[k] <= 0 && s.type === 'press') pk.target = 0; pk.step(dt);
      const [x, y, , , S] = this.r.rectS(s.x + 0.5, s.y + 1, 0, 0);   // 腳底中心
      const shakeX = this.work[k] > 0 ? Math.sin(this.r.time * 55) * S * 0.03 : 0;
      c.save(); c.translate(x + shakeX, y); c.scale(BIG / Math.sqrt(Math.max(0.4, K.value)), BIG * K.value);
      c.lineWidth = S * 0.065; c.strokeStyle = INK; c.lineJoin = 'round';
      this['st_' + s.type](c, s, S, k);
      c.restore();
      // 進度條：篩、壓、染
      let prog = 0, col = MINT, warn = false;
      if (s.type === 'sieve' && s.item === 'raw' && s.prog > 0) prog = s.prog / T.sieveWork;
      else if (s.type === 'press' && (s.item === 'wb' || s.item === 'pb') && s.prog > 0) prog = s.prog / T.pressWork;
      else if (s.type === 'dye' && s.item === 'fine') { prog = s.prog / T.dyeTicks; col = PINK; }
      else if (s.type === 'dye' && s.item === 'pink') { prog = 1 - (s.prog - T.dyeTicks) / T.burnTicks; col = prog > 0.45 ? MINT : prog > 0.25 ? YELLOW : RED; warn = prog <= 0.45; }
      if (prog > 0) this.bar(c, x, y - S * (s.type === 'press' ? 2.1 : 1.45), S, prog, col, warn);
    });
    // 站在工作站旁邊：頭上出現該按的鍵（只在第一關教學、或手上的東西放得進去時）
    sim.players.forEach((p, i) => {
      if (p.state !== 'play' || p.carried) return;
      const k = sim.stationNear(p); if (k < 0) return;
      const s = sim.stations[k];
      if (!this.useful(p, s)) return;
      // 鍵帽放在工作站旁邊（離玩家那一側的反方向），不會跟頭上拿的東西、名牌疊在一起
      const side = this.bothNear(k) ? (i ? 1 : -1) : p.x <= s.x + 0.5 ? 1 : -1;
      const [x, y, , , S] = this.r.rectS(s.x + 0.5 + side * 0.95, s.y + 0.25, 0, 0);
      const holdWork = (s.type === 'sieve' && s.item === 'raw' && p.item === '') || (s.type === 'press' && (s.item === 'wb' || s.item === 'pb') && p.item === '' && p.d.heavy);
      const bob = Math.sin(this.r.time * 6 + i) * S * 0.04;
      c.save(); c.translate(x, y + bob);
      c.fillStyle = i ? MINT : YELLOW; c.strokeStyle = INK; c.lineWidth = 3.5;
      c.beginPath(); c.roundRect(-S * 0.24, -S * 0.24, S * 0.48, S * 0.44, S * 0.1); c.fill(); c.stroke();
      c.fillStyle = INK; c.font = `900 ${S * 0.3}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(KEY[i], 0, -S * 0.01);
      if (holdWork) { c.font = `900 ${S * 0.2}px ${FONT}`; outlinedText(c, '按住', 0, -S * 0.42, S * 0.24); }
      c.restore();
    });
  }
  bothNear(k) { return this.sim.players.every((p) => p.state === 'play' && !p.carried && this.sim.stationNear(p) === k); }

  // 這個工作站現在按下去有沒有事（避免一直跳鍵帽）
  useful(p, s) {
    const h = p.item;
    switch (s.type) {
      case 'pile': return h === '' || h === 'raw';
      case 'shelf': return h === '' || h === 'bottle';
      case 'sieve': return (h === '' && s.item !== '') || (h === 'raw' && s.item === '');
      case 'dye': return (h === '' && s.item !== '') || (h === 'fine' && s.item === '');
      case 'press': return (h === '' && (s.item === 'ws' || s.item === 'ps')) || (h === '' && s.item !== '' && p.d.heavy) || ((h === 'wb' || h === 'pb') && s.item === '');
      case 'table': return (h === '' && s.item !== '') || (h !== '' && s.item === '') || (h !== '' && combineOk(h, s.item));
      case 'counter': return h === 'ws' || h === 'ps';
      case 'bin': return h !== '';
    }
    return false;
  }

  bar(c, x, y, S, k, col, warn) {
    const w = S * 1.0, h = S * 0.2, flash = warn && Math.sin(this.r.time * 16) > 0;
    c.save(); c.translate(x, y);
    if (warn) { const s2 = 1 + (flash ? 0.08 : 0); c.scale(s2, s2); }
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 3.5;
    c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
    c.fillStyle = flash ? '#ffffff' : col; c.beginPath(); c.roundRect(-w / 2, -h / 2, Math.max(h, w * Math.min(1, k)), h, h / 2); c.fill();
    c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.stroke();
    if (warn) outlinedText(c, '!', w / 2 + S * 0.2, 0, S * 0.42, RED);
    c.restore();
  }

  // 沙堆：一坨沙＋插著的小鏟子
  st_pile(c, s, S) {
    c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(S * 0.22, -S * 1.05, S * 0.08, S * 0.7, S * 0.03); c.fill(); c.stroke();
    c.fillStyle = '#c9cdd4'; c.beginPath(); c.moveTo(S * 0.12, -S * 0.42); c.lineTo(S * 0.4, -S * 0.42); c.lineTo(S * 0.36, -S * 0.2); c.lineTo(S * 0.16, -S * 0.2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = SAND; c.beginPath(); c.moveTo(-S * 0.72, 0); c.bezierCurveTo(-S * 0.5, -S * 0.75, S * 0.45, -S * 0.8, S * 0.72, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = SAND_TOP; c.beginPath(); c.ellipse(-S * 0.15, -S * 0.42, S * 0.2, S * 0.08, -0.2, 0, 7); c.fill();
    c.fillStyle = SAND_D; for (const [dx, dy] of [[-0.4, -0.15], [0.1, -0.25], [0.35, -0.1], [-0.1, -0.08]]) { c.beginPath(); c.arc(dx * S, dy * S, S * 0.035, 0, 7); c.fill(); }
  }
  // 篩子：木腳架＋圓篩盤，按住 A 會抖
  st_sieve(c, s, S) {
    c.fillStyle = WOOD_D;
    for (const dx of [-0.38, 0.32]) { c.beginPath(); c.roundRect(dx * S, -S * 0.62, S * 0.08, S * 0.62, S * 0.03); c.fill(); c.stroke(); }
    c.fillStyle = WOOD; c.beginPath(); c.ellipse(0, -S * 0.66, S * 0.62, S * 0.2, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#f6ead2'; c.beginPath(); c.ellipse(0, -S * 0.68, S * 0.5, S * 0.13, 0, 0, 7); c.fill();
    c.save(); c.clip(); c.strokeStyle = 'rgba(58,42,30,.35)'; c.lineWidth = 1.5;
    for (let j = -5; j <= 5; j++) { c.beginPath(); c.moveTo(j * S * 0.1 - S * 0.15, -S * 0.85); c.lineTo(j * S * 0.1 + S * 0.15, -S * 0.5); c.stroke(); }
    c.restore();
    if (s.item) this.mound(c, 0, -S * 0.72, S * 0.85, s.item === 'raw' ? 'raw' : 'fine');
  }
  // 染色缸：圓肚鍋，粉紅慢慢染上去；放太久變灰色結塊
  st_dye(c, s, S) {
    const T = this.sim.T.shop;
    c.fillStyle = '#7d8b99'; c.beginPath(); c.roundRect(-S * 0.5, -S * 0.12, S * 1.0, S * 0.12, S * 0.04); c.fill(); c.stroke();
    c.fillStyle = '#a7b6c4'; c.beginPath(); c.moveTo(-S * 0.55, -S * 0.78); c.bezierCurveTo(-S * 0.6, -S * 0.05, S * 0.6, -S * 0.05, S * 0.55, -S * 0.78); c.closePath(); c.fill(); c.stroke();
    let col = '#d6eef6';
    if (s.item === 'fine') col = mix(SAND_TOP, PINK, Math.min(1, s.prog / T.dyeTicks));
    else if (s.item === 'pink') col = mix(PINK, '#e48aa0', Math.min(1, (s.prog - T.dyeTicks) / T.burnTicks));
    else if (s.item === 'lump') col = LUMP;
    c.fillStyle = col; c.beginPath(); c.ellipse(0, -S * 0.78, S * 0.55, S * 0.13, 0, 0, 7); c.fill(); c.stroke();
    if (s.item === 'fine' || s.item === 'pink') {
      for (let j = 0; j < 3; j++) { const ph = (this.r.time * 1.3 + j * 0.37) % 1, bx = (j - 1) * S * 0.24; c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(bx, -S * (0.82 + ph * 0.35), S * 0.05 * (1 - ph * 0.5), 0, 7); c.fill(); }
    }
    if (s.item === 'lump') { c.fillStyle = LUMP; c.beginPath(); c.ellipse(-S * 0.1, -S * 0.86, S * 0.22, S * 0.12, 0.2, 0, 7); c.fill(); c.stroke(); }
    c.fillStyle = PINK; c.beginPath(); c.roundRect(-S * 0.12, -S * 0.5, S * 0.24, S * 0.2, S * 0.06); c.fill(); c.stroke();
  }
  // 瓶架：閣樓上的小櫃子，擺三支空瓶
  st_shelf(c, s, S) {
    c.fillStyle = WOOD; c.beginPath(); c.roundRect(-S * 0.62, -S * 1.0, S * 1.24, S * 1.0, S * 0.1); c.fill(); c.stroke();
    c.fillStyle = '#f4d7a8'; c.beginPath(); c.roundRect(-S * 0.5, -S * 0.88, S * 1.0, S * 0.74, S * 0.06); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-S * 0.5, -S * 0.5); c.lineTo(S * 0.5, -S * 0.5); c.stroke();
    for (const [dx, dy] of [[-0.3, -0.5], [0, -0.5], [0.3, -0.5], [-0.15, -0.14], [0.15, -0.14]]) this.item(c, 'bottle', dx * S, dy * S - S * 0.15, S * 0.5);
  }
  // 桌子：放東西、把沙倒進瓶子
  st_table(c, s, S) {
    c.fillStyle = WOOD_D;
    for (const dx of [-0.46, 0.38]) { c.beginPath(); c.roundRect(dx * S, -S * 0.55, S * 0.08, S * 0.55, S * 0.03); c.fill(); c.stroke(); }
    c.fillStyle = WOOD; c.beginPath(); c.roundRect(-S * 0.62, -S * 0.66, S * 1.24, S * 0.16, S * 0.06); c.fill(); c.stroke();
    if (s.item) this.item(c, s.item, 0, -S * 0.98, S * 0.75);
  }
  // 壓蓋機：只有呼嚕壓得動；壓頭跟著按住 A 一上一下
  st_press(c, s, S, k) {
    const d = Math.max(0, Math.min(1.2, this.press[k].value)) * (0.5 + 0.5 * Math.abs(Math.sin(this.r.time * 9)));
    c.fillStyle = '#9fb3c2'; c.beginPath(); c.roundRect(-S * 0.55, -S * 0.22, S * 1.1, S * 0.22, S * 0.06); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(S * 0.3, -S * 1.35, S * 0.18, S * 1.15, S * 0.05); c.fill(); c.stroke();
    if (s.item) this.item(c, s.item, -S * 0.1, -S * 0.55, S * 0.7);
    const hy = -S * (1.2 - d * 0.32);
    c.fillStyle = '#cfd8df'; c.beginPath(); c.roundRect(-S * 0.38, hy, S * 0.72, S * 0.16, S * 0.05); c.fill(); c.stroke();
    c.fillStyle = RED; c.beginPath(); c.arc(S * 0.39, -S * 1.42, S * 0.12, 0, 7); c.fill(); c.stroke();
  }
  // 出貨口：有條紋遮雨棚的小窗口
  st_counter(c, s, S) {
    c.fillStyle = '#f4d7a8'; c.beginPath(); c.roundRect(-S * 0.7, -S * 0.72, S * 1.4, S * 0.72, S * 0.08); c.fill(); c.stroke();
    c.fillStyle = WOOD; c.beginPath(); c.roundRect(-S * 0.82, -S * 0.82, S * 1.64, S * 0.16, S * 0.06); c.fill(); c.stroke();
    for (const dx of [-0.68, 0.6]) { c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(dx * S, -S * 1.95, S * 0.08, S * 1.15, S * 0.03); c.fill(); c.stroke(); }
    for (let j = 0; j < 5; j++) {
      c.fillStyle = j % 2 ? PAPER : PINK;
      c.beginPath(); c.moveTo((-0.85 + j * 0.34) * S, -S * 2.0); c.lineTo((-0.51 + j * 0.34) * S, -S * 2.0); c.lineTo((-0.51 + j * 0.34) * S, -S * 1.78);
      c.arc((-0.68 + j * 0.34) * S, -S * 1.78, S * 0.17, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
    }
    c.font = `900 ${S * 0.3}px ${FONT}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('出貨', 0, -S * 0.38);
    c.fillStyle = YELLOW; c.beginPath(); c.arc(S * 0.5, -S * 0.98, S * 0.13, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
  }
  // 垃圾桶
  st_bin(c, s, S) {
    c.fillStyle = MINT; c.beginPath(); c.moveTo(-S * 0.36, -S * 0.72); c.lineTo(S * 0.36, -S * 0.72); c.lineTo(S * 0.28, 0); c.lineTo(-S * 0.28, 0); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(-S * 0.44, -S * 0.86, S * 0.88, S * 0.16, S * 0.06); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(58,42,30,.4)'; c.lineWidth = 2;
    for (const dx of [-0.12, 0.12]) { c.beginPath(); c.moveTo(dx * S, -S * 0.6); c.lineTo(dx * S * 0.8, -S * 0.12); c.stroke(); }
  }

  // 一坨沙（碗裡的、篩子上的）
  mound(c, x, y, w, kind) {
    const col = kind === 'raw' ? SAND_D : kind === 'pink' ? PINK : kind === 'lump' ? LUMP : SAND_TOP;
    c.fillStyle = col; c.beginPath(); c.moveTo(x - w * 0.42, y); c.bezierCurveTo(x - w * 0.3, y - w * 0.36, x + w * 0.3, y - w * 0.36, x + w * 0.42, y); c.closePath(); c.fill(); c.stroke();
    if (kind === 'raw') { c.fillStyle = '#a8865c'; for (const [dx, dy] of [[-0.15, -0.08], [0.08, -0.15], [0.2, -0.05], [-0.02, -0.04]]) { c.beginPath(); c.arc(x + dx * w, y + dy * w, w * 0.04, 0, 7); c.fill(); } }
    else if (kind !== 'lump') { c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(x - w * 0.08, y - w * 0.18, w * 0.1, w * 0.035, -0.3, 0, 7); c.fill(); }
  }

  // 物品圖示：中心 (x,y)，大小 w（像素）
  item(c, it, x, y, w) {
    c.save(); c.lineWidth = Math.max(2, w * 0.09); c.strokeStyle = INK; c.lineJoin = 'round';
    if (it === 'raw' || it === 'fine' || it === 'pink' || it === 'lump') {
      // 小木碗裝沙
      c.fillStyle = WOOD; c.beginPath(); c.moveTo(x - w * 0.46, y); c.bezierCurveTo(x - w * 0.42, y + w * 0.42, x + w * 0.42, y + w * 0.42, x + w * 0.46, y); c.closePath(); c.fill(); c.stroke();
      this.mound(c, x, y, w * 0.95, it);
      if (it === 'lump') { c.fillStyle = INK; c.font = `900 ${w * 0.22}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('× ×', x, y - w * 0.12); }
    } else {
      // 玻璃瓶：bottle 空、wb/pb 裝了沒封、ws/ps 封好有緞帶
      const fill = it[0] === 'w' ? SAND_TOP : it[0] === 'p' ? PINK : null, sealed = it[1] === 's';
      const bw = w * 0.52, bh = w * 0.62, top = y - bh * 0.42;
      c.fillStyle = GLASS; c.beginPath(); c.roundRect(x - bw / 2, top, bw, bh, bw * 0.32); c.fill(); c.stroke();
      if (fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x - bw / 2 + 2, top + bh * 0.38, bw - 4, bh * 0.62 - 2, [2, 2, bw * 0.3, bw * 0.3]); c.fill(); c.beginPath(); c.roundRect(x - bw / 2, top, bw, bh, bw * 0.32); c.stroke(); }
      c.fillStyle = GLASS; c.beginPath(); c.roundRect(x - bw * 0.22, top - bh * 0.22, bw * 0.44, bh * 0.26, 3); c.fill(); c.stroke();
      if (sealed) {
        c.fillStyle = WOOD; c.beginPath(); c.roundRect(x - bw * 0.26, top - bh * 0.36, bw * 0.52, bh * 0.2, 3); c.fill(); c.stroke();
        c.fillStyle = it[0] === 'w' ? YELLOW : '#e4708a'; c.beginPath(); c.moveTo(x + bw * 0.1, top - bh * 0.05); c.lineTo(x + bw * 0.55, top + bh * 0.12); c.lineTo(x + bw * 0.4, top + bh * 0.28); c.closePath(); c.fill(); c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.roundRect(x - bw * 0.32, top + bh * 0.12, bw * 0.12, bh * 0.36, 2); c.fill();
    }
    c.restore();
  }

  // 手上拿的東西：畫在頭頂（拿起來時彈一下）
  // 工作站名牌（地上）＋下一步箭頭（工作站上方）
  drawGuides(c, dt) {
    const sim = this.sim, r = this.r;
    const NAMES = { pile: '沙堆', sieve: '篩子', dye: '染色缸', shelf: '空瓶', table: '裝瓶桌', press: '壓蓋機', counter: '出貨', bin: '垃圾桶' };
    // 名牌由左到右排；跟鄰居擠不下時（手機直拿畫面窄）把那塊縮到剛好放得下
    const tags = [];
    for (const s of sim.stations) {
      const t = NAMES[s.type]; if (!t || s.type === 'counter') continue;
      const ts = r.ts || 1, [x, y, , , S0] = r.rectS(s.x + 0.5, s.y + 1.2, 0, 0);
      tags.push({ t, x, y, S: S0 * ts });
    }
    tags.sort((a, b) => a.x - b.x);
    tags.forEach((g) => {
      // 只跟同一高度的名牌比（閣樓的「空瓶」在上面，不算鄰居）
      let room = 1e9;
      for (const o of tags) if (o !== g && Math.abs(o.y - g.y) < g.S * 0.66) room = Math.min(room, Math.abs(o.x - g.x) - 4);
      c.font = `900 ${Math.round(g.S * 0.5)}px ${FONT}`; const w0 = c.measureText(g.t).width + g.S * 0.4;
      if (w0 > room) g.S *= Math.max(0.6, room / w0);
    });
    for (const { t, x, y, S } of tags) {
      c.font = `900 ${Math.round(S * 0.5)}px ${FONT}`; const w = c.measureText(t).width + S * 0.4, h = S * 0.66;
      c.fillStyle = 'rgba(255,250,240,.92)'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(x - w / 2, y, w, h, h / 2); c.fill(); c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + h / 2 + 1);
    }
    // 發呆計時：手上東西變了就算有在動
    sim.players.forEach((p, i) => { if (p.item !== this.lastItem[i]) { this.lastItem[i] = p.item; this.idle[i] = 0; } else this.idle[i] += dt; });
    if (sim.timeLeft <= 0) return;
    const g = this.guides(), early = sim.served < 2;
    g.forEach((q, i) => {
      const K = this.guideK[i]; K.target = q && (early || this.idle[i] > 7) ? 1 : 0; K.step(dt);
      if (!q || K.value < 0.03) return;
      const s = sim.stations[q.k], same = g[1 - i] && g[1 - i].k === q.k;
      const bob = Math.sin(r.time * 5 + i * 1.3) * 0.12;
      const [x, y, , , S0] = r.rectS(s.x + 0.5 + (same ? (i ? 0.9 : -0.9) : 0), s.y - 1.15 - bob, 0, 0), S = S0 * (r.ts || 1);
      const col = i ? MINT : YELLOW, k = Math.max(0, K.value);
      c.save(); c.translate(x, y); c.scale(k, k);
      // 箭頭
      c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-S * 0.28, -S * 0.1); c.lineTo(S * 0.28, -S * 0.1); c.lineTo(S * 0.28, S * 0.12); c.lineTo(S * 0.45, S * 0.12); c.lineTo(0, S * 0.55); c.lineTo(-S * 0.45, S * 0.12); c.lineTo(-S * 0.28, S * 0.12); c.closePath(); c.fill(); c.stroke();
      // 標籤：1P／2P＋要做的事
      const txt = `${i ? '2P' : '1P'} ${q.verb}`; c.font = `900 ${Math.round(S * 0.56)}px ${FONT}`;
      const w = c.measureText(txt).width + S * 0.56, h = S * 0.8;
      // 標籤別超出畫面左右邊（箭頭留在原位）
      const kk = Math.max(k, 0.01), half = w / 2 + 6, dx = Math.max(half - x / kk, Math.min((VW - x) / kk - half, 0));
      c.fillStyle = col; c.beginPath(); c.roundRect(dx - w / 2, -S * 0.2 - h, w, h, h / 2); c.fill(); c.stroke();
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, dx, -S * 0.2 - h / 2 + 1);
      c.restore();
    });
  }

  drawHeld(c, dt) {
    const sim = this.sim, r = this.r;
    sim.players.forEach((p, i) => {
      const h = this.held[i]; h.k.step(dt);
      if (p.item !== h.item) { if (p.item && !h.item) { h.k.value = 0.3; h.k.kick(5); } h.item = p.item; }
      if (!p.item || p.state !== 'play') return;
      const H = r.heights[p.d.id] || 1.1, bob = Math.sin(r.time * 4 + i) * 0.04;
      const [x, y, , , S] = r.rectS(p.x + p.face * 0.05, p.y - H - 0.35 + bob, 0, 0);
      c.save(); c.translate(x, y); const k = Math.max(0.1, h.k.value); c.scale(k, k);
      this.item(c, p.item, 0, 0, S * 0.7);
      c.restore();
    });
  }

  // ---------- HUD：訂單票（左上）、倒數與分數（右上）、最後 10 秒 ----------
  drawHud(c, dt) {
    const sim = this.sim, r = this.r, sh = sim.shop;
    // 訂單票
    const alive = new Set(sim.orders.map((o) => o.id));
    sim.orders.forEach((o, j) => {
      let t = this.tickets.get(o.id);
      if (!t) { t = { id: o.id, kind: o.kind, x: new Spring(40 + j * 116, 300, 16), k: new Spring(0, 320, 12), out: 0, left: o.left, full: o.full }; t.k.target = 1; this.tickets.set(o.id, t); }
      t.x.target = 40 + j * 116; t.left = o.left; t.full = o.full;
    });
    for (const t of this.tickets.values()) {
      if (sim.timeLeft === 0 && !t.out) t.out = 0.001;   // 打烊：剩下的訂單票收起來
      if (!alive.has(t.id) || t.out > 0) { t.out += dt; if (t.out > 0.45) { this.tickets.delete(t.id); continue; } }
      t.x.step(dt); t.k.step(dt);
      const k = t.left / t.full, gone = t.out > 0 ? Ease.inBack(Math.min(1, t.out / 0.45)) : 0;
      const shake = k < 0.25 && !t.out ? Math.sin(r.time * 30) * 2 : 0;
      c.save(); c.translate(t.x.value * 1.25 + 62 + shake, 96 - gone * (t.ok ? 160 : -40)); c.scale(Math.max(0, t.k.value) * 1.25, Math.max(0, t.k.value) * 1.25);
      c.globalAlpha = 1 - (t.ok ? 0 : gone);
      c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 5;
      c.beginPath(); c.roundRect(-48, -48, 96, 104, 18); c.fill(); c.stroke();
      c.fillStyle = t.kind === 'w' ? '#fff1c9' : '#ffdfe6'; c.beginPath(); c.roundRect(-40, -40, 80, 58, 12); c.fill();
      this.item(c, t.kind === 'w' ? 'ws' : 'ps', 0, -8, 62);
      const bw = 76, col = k > 0.5 ? MINT : k > 0.25 ? YELLOW : RED;
      c.fillStyle = '#efe4d2'; c.beginPath(); c.roundRect(-bw / 2, 28, bw, 14, 7); c.fill();
      c.fillStyle = col; c.beginPath(); c.roundRect(-bw / 2, 28, Math.max(14, bw * k), 14, 7); c.fill();
      c.lineWidth = 3; c.beginPath(); c.roundRect(-bw / 2, 28, bw, 14, 7); c.stroke();
      if (k > 0.5) { c.fillStyle = YELLOW; c.beginPath(); c.arc(36, -36, 11, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.font = `900 13px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 36, -35); }
      c.restore();
    }
    if (sim.orders.length && sim.timeLeft > 0) outlined(c, '客人要：', 30, 24, 26 * Math.min(1.4, r.ts || 1), PAPER, 'left');
    // 右上：倒數＋分數＋三顆星門檻
    const secs = Math.ceil(sim.timeLeft / 60);
    if (secs !== this.lastSec) { if (secs <= 10 && this.lastSec > 0) { this.clock.value = 1.3; this.clock.kick(4); } this.lastSec = secs; }
    this.clock.step(dt); this.score.step(dt);
    this.shownScore += (sim.score - this.shownScore) * Math.min(1, dt * 12);
    c.save(); c.translate(VW - 330, 22);
    pill(c, 0, 0, 290, 56);
    c.save(); c.translate(38, 28); c.scale(this.clock.value, this.clock.value);
    c.fillStyle = secs <= 10 ? RED : PAPER; c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fill(); c.stroke();
    const a = -Math.PI / 2 + (1 - sim.timeLeft / (sh.time * 60)) * Math.PI * 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); c.stroke();
    c.restore();
    outlined(c, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, 62, 29, 30, secs <= 10 ? RED : PAPER, 'left');
    c.save(); c.translate(200, 28); c.scale(this.score.value, this.score.value);
    outlined(c, String(Math.round(this.shownScore)), 0, 1, 30, YELLOW, 'center'); c.restore();
    c.font = `900 16px ${FONT}`; c.fillStyle = '#9b7f66'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('分', 246, 31);
    c.restore();
    // 星星門檻條
    const top = sh.stars[sh.stars.length - 1] * 1.1, bx = VW - 310, bw = 250;
    c.save(); c.translate(bx, 92);
    c.fillStyle = '#efe4d2'; c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); c.roundRect(0, -7, bw, 14, 7); c.fill();
    c.fillStyle = YELLOW; c.beginPath(); c.roundRect(0, -7, Math.max(14, bw * Math.min(1, this.shownScore / top)), 14, 7); c.fill();
    c.beginPath(); c.roundRect(0, -7, bw, 14, 7); c.stroke();
    sh.stars.forEach((v, j) => r.drawStar(c, bw * v / top, 0, sim.score >= v ? 15 : 11, sim.score >= v ? YELLOW : '#e6dccd'));
    c.restore();
    // 最後 10 秒：畫面中央大數字
    if (secs <= 10 && sim.timeLeft > 0) {
      const f = (sim.timeLeft % 60) / 60, sc = 0.8 + Ease.outBack(Math.min(1, (1 - f) * 3)) * 0.4;
      c.save(); c.translate(VW / 2, 150); c.scale(sc, sc); c.globalAlpha = 0.55 + f * 0.45;
      outlined(c, String(secs), 0, 0, 96, secs <= 3 ? RED : PAPER, 'center'); c.restore();
    }
    if (sim.timeLeft === 0) {
      c.save(); c.translate(VW / 2, VH / 2 - 60);
      pill(c, -200, -50, 400, 100, YELLOW); outlined(c, '打烊囉！', 0, 2, 52, PAPER, 'center'); c.restore();
    }
  }
}

// 全站統一粉圓體（Huninn）；還沒載到或離線時退回系統字
export const FONT = '"Huninn", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif';
export function pill(c, x, y, w, h, fill = PAPER) {
  c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 5;
  c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); c.stroke();
}
export function outlined(c, txt, x, y, size, fill, align) {
  c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = size * 0.28; c.strokeStyle = INK; c.strokeText(txt, x, y);
  c.fillStyle = fill; c.fillText(txt, x, y);
}
function outlinedText(c, txt, x, y, size, fill = PAPER) { outlined(c, txt, x, y, size, fill, 'center'); }
function combineOk(a, b) { return (a === 'bottle' && (b === 'fine' || b === 'pink')) || (b === 'bottle' && (a === 'fine' || a === 'pink')); }
function mix(a, b, k) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
}
