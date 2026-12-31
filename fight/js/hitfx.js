// 打擊畫面：火花分力道、揮擊軌跡、噴沙、鏡頭頂一下、決勝一擊放慢推近。
// 只畫畫面，不改引擎的任何狀態（線上對戰兩邊要逐格一致）。數值在 data/hitfx.json。
import { Ease, Spring } from './feel.js';
import { W, D } from './engine.js';

const INK = '#3b2a22', TAU = Math.PI * 2;
const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

// 這一下算哪一級力道（e＝引擎的 hit 事件，kind＝出招的種類）
export function levelOf(e, kind) {
  if (e.smash) return 'smash';
  if (e.big) return 'heavy';
  if (kind === 'spin') return 'flurry';
  return e.damage >= 8 ? 'medium' : 'light';
}
// 被打飛的這個人，照現在的速度會不會飛出台子（只拿來決定要不要演決勝一擊，猜錯不影響勝負）
export function willLeaveRing(f) {
  const x = f.x + f.kx * 0.55;
  return Math.abs(f.kx) > 500 && (x < -20 || x > W + 20);
}
// 決勝一擊的時間曲線：t＝打中後幾秒（停頓結束才開始算），回傳遊戲要跑幾倍速
export function finaleSpeed(t, F) {
  if (t >= F.hold + F.release) return 1;
  const back = Ease.inOutCubic((t - F.hold) / F.release);
  return F.slow + (1 - F.slow) * back;
}

export class HitFx {
  constructor(data) {
    this.d = data; this.bursts = []; this.swipes = []; this.drops = []; this.specks = []; this.rings = [];
    this.kx = new Spring(0, 900, 26); this.ky = new Spring(0, 900, 26);   // 鏡頭：頂出去、彈回來，衝過頭一點
    this.push = new Spring(0, 260, 22); this.pushT = 0; this.at = { x: W / 2, y: D / 2, z: 60 };
    this.shot = null; this.cool = 0; this.trails = [[], []];
  }
  clear() { this.bursts = []; this.swipes = []; this.drops = []; this.specks = []; this.rings = []; this.trails = [[], []]; this.shot = null; this.cool = 0; this.pushT = 0; this.push.target = 0; }

  // ---------- 事件 ----------
  onHit(G, e) {
    const def = G.fighters[e.side], att = G.fighters[e.by], kind = att.act ? att.act.move.kind : null, name = levelOf(e, kind), L = this.d.levels[name];
    // 同樣力道，招式不同火花也不同：震波從腳下掀起來（扁的）、沙球是一小團、近身是正常的星形
    const S = this.d.shapes[kind === 'wave' ? 'wave' : kind === 'melee' || kind === 'spin' || L.lines ? 'melee' : 'ball'];
    // 打擊點放在兩人中間偏被打的那邊，不蓋住臉
    const x = def.x - e.dir * def.r * 0.75, z = Math.max(0, def.z) + (L.lines ? 52 : S.z) * def.def.scale;
    const up = Math.min(0.75, Math.max(0.1, def.vz / (Math.abs(def.kx) + 420)));   // 往哪飛，火花就往哪噴
    this.bursts.push({ x, y: def.y + 1, z, t: 0, L, S, of: L.lines ? def : null, dir: e.dir, ang: -up, seed: Math.random() * 99 });
    for (let i = 0; i < L.drops; i++) {
      const a = up + (Math.random() - 0.5) * 2 * L.cone, v = L.speed * (0.35 + Math.random() * 0.75);
      const ahead = L.size * (0.75 + Math.random() * 0.7);   // 一出現就已經散在火花外圍，停頓時才不會擠成一團
      const r = 2.2 + Math.pow(Math.random(), 3) * (name === 'smash' ? 9 : 6);
      this.drops.push({ x: x + e.dir * Math.cos(a) * ahead, y: def.y + (Math.random() - 0.5) * 24, z: z + Math.sin(a) * ahead, vx: e.dir * Math.cos(a) * v, vy: (Math.random() - 0.5) * v * 0.45, vz: Math.sin(a) * v + 90, r, back: r > 3.6 || i % 3 !== 0, t: 0, dur: 0.5 + Math.random() * 0.45 });
    }
    for (const q of this.swipes) if (q.f === att) q.t = Math.max(q.t, q.wind + 0.1);   // 打中了：軌跡先收掉上半截，露出被打的人的臉
    if (this.drops.length > 130) this.drops.splice(0, this.drops.length - 130);
    if (L.ring && def.z < 60) this.rings.push({ x: def.x, y: def.y, t: 0, dur: 0.38, R: L.ring });
    if (!calm) { this.kx.kick(e.dir * L.kick * 48); this.ky.kick(-up * L.kick * 34); }
    this.at = { x, y: def.y, z };
    if (!calm && L.push) { this.push.target = L.push; this.pushT = 0.16; }
    if (!calm && name === 'smash' && this.cool <= 0 && willLeaveRing(def)) { this.shot = { t: 0, side: e.side }; this.cool = this.d.finale.cooldown; }
    return name;
  }
  onMove(f, e) {
    const S = this.d.swipes[f.id], m = f.def.moves[e.key];
    if (S && m.kind === 'melee') this.swipes.push({ f, S, act: f.act, t: 0, wind: m.startup, go: Math.min(0.09, m.startup * 0.75), stay: 0.2, face: f.face, seed: Math.random() * 99 });
  }

  // ---------- 每一幀 ----------
  // real＝真實經過的秒數。回傳遊戲要跑幾倍速（只有單機會用；線上對戰兩邊要同步，不放慢）
  tick(G, real) {
    const F = this.d.finale; this.cool -= real; this.pushT -= real;
    let speed = 1;
    if (this.shot) {
      if (G.hitstop <= 0) this.shot.t += real;   // 停頓那一下先看清楚，之後才放慢
      const t = this.shot.t, f = G.fighters[this.shot.side];
      if (t >= F.hold + F.release || G.state === 'intro') this.shot = null;
      else { if (G.hitstop <= 0) speed = finaleSpeed(t, F); this.push.target = t < F.hold ? F.zoom : 0; this.at = { x: Math.max(40, Math.min(W - 40, f.x)), y: f.y, z: Math.max(0, f.z) + 50 }; }
    } else if (this.pushT <= 0) this.push.target = 0;
    this.push.step(real); this.kx.step(real); this.ky.step(real);
    return speed;
  }
  // 鏡頭：以打擊點為中心推近，再往出拳方向頂
  camera(c, proj, VW, VH) {
    const z = 1 + Math.max(0, this.push.value), M = this.d.maxKick, lim = (v) => Math.max(-M, Math.min(M, v));
    const p = proj(this.at.x, this.at.y, this.at.z), x = Math.max(0, Math.min(VW, p.x)), y = Math.max(0, Math.min(VH, p.y));
    c.translate(lim(this.kx.value), lim(this.ky.value));
    c.translate(x, y); c.scale(z, z); c.translate(-x, -y);
  }
  // 決勝一擊：四周壓暗，眼睛只看打擊點
  dim(c, proj, VW, VH) {
    if (!this.shot) return;
    const k = Math.max(0, Math.min(1, this.push.value / this.d.finale.zoom)); if (k < 0.02) return;
    const p = proj(this.at.x, this.at.y, this.at.z), g = c.createRadialGradient(p.x, p.y, 120, p.x, p.y, 720);
    g.addColorStop(0, 'rgba(70,34,24,0)'); g.addColorStop(1, `rgba(70,34,24,${(this.d.finale.dim * k * 2).toFixed(3)})`);
    c.fillStyle = g; c.fillRect(-60, -60, VW + 120, VH + 120);
  }

  // 地上的東西（在角色後面）：沙圈、落下來的沙粒
  drawGround(c, proj, dt) {
    for (const s of this.specks) {
      s.t += dt; const p = proj(s.x, s.y, 0);
      c.globalAlpha = 0.75 * (1 - Ease.inCubic(s.t / s.dur)); c.fillStyle = '#c49a5c';
      c.beginPath(); c.ellipse(p.x, p.y, s.r * 1.5 * p.s, s.r * 0.6 * p.s, 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1; this.specks = this.specks.filter((s) => s.t < s.dur);
    for (const q of this.rings) {
      q.t += dt; const k = q.t / q.dur, p = proj(q.x, q.y, 0), R = q.R * (0.35 + 0.65 * Ease.outCubic(k)) * p.s, w = 17 * (1 - Ease.inOutCubic(k)) * p.s;
      if (w < 0.4) continue;
      // 一圈被推開的沙：一段一段、粗細不一
      for (let i = 0; i < 7; i++) {
        const a0 = i * TAU / 7 + noise(i + q.R) * 0.3, a1 = a0 + 0.55 + noise(i * 3 + q.R) * 0.3, ww = w * (0.6 + noise(i * 7) * 0.6);
        const pts = []; for (let j = 0; j <= 8; j++) { const a = a0 + (a1 - a0) * j / 8; pts.push([p.x + Math.cos(a) * R, p.y + Math.sin(a) * R * 0.42]); }
        ribbon(c, pts, ww, 0, '#c9a064', 0.5); ribbon(c, pts, ww * 0.6, -ww * 0.16, '#fff3d6', 0.5);
      }
    }
    this.rings = this.rings.filter((q) => q.t < q.dur); this.drawDrops(c, proj, true);
  }

  // 揮擊軌跡：一筆沙子掃過去，頭粗尾細，掃完從尾巴開始收掉。behind＝畫角色身後那半圈
  drawSwipes(c, proj, f, BASE_H, behind) {
    for (const q of this.swipes) {
      if (q.f !== f) continue;
      const t0 = q.wind - q.go, head = Ease.outCubic((q.t - t0) / (q.go * 1.25)); if (q.t < t0) continue;
      const tail = Ease.inOutCubic((q.t - q.wind - 0.03) / q.stay); if (tail >= 0.98) continue;
      const S = q.S, p = proj(f.x, f.y, f.z), h = BASE_H * f.def.scale * p.s, a0 = S.from * Math.PI / 180, a1 = S.to * Math.PI / 180;
      c.save(); c.translate(p.x, p.y); c.scale(q.face, 1);
      S.strands.forEach((k, i) => {
        const from = tail, to = Math.max(from + 0.02, head - i * 0.05), N = 26, pts = [];
        for (let j = 0; j <= N; j++) {
          const u = from + (to - from) * j / N, a = a0 + (a1 - a0) * u;
          pts.push([(S.cx + Math.cos(a) * S.rx * k) * h, (S.cy + Math.sin(a) * S.ry * k) * h, Math.sin(a)]);
        }
        // 沙沙的尾巴是水平掃：畫面上半圈在身後、下半圈在身前。呼嚕由上往下拍，整筆都在身前
        const flat = S.ry < S.rx * 0.6; if (behind && !flat) return;
        const part = flat ? pts.filter((v) => (v[2] < 0.02) === behind) : pts; if (part.length < 3) return;
        const wd = S.width * h * (1 - 0.35 * tail) * (i ? 0.85 : 1);
        ribbon(c, part, wd + 6, 0, INK, 0.72);
        ribbon(c, part, wd, 0, S.colors[0], 0.72);
        ribbon(c, part, wd * 0.72, -wd * 0.1, S.colors[1], 0.72);
        ribbon(c, part, wd * 0.2, -wd * 0.22, S.colors[2], 0.78);
        // 乾筆的細毛：幾根深色的細線，沙子才有顆粒感
        for (let b = 0; b < 3; b++) ribbon(c, part.slice(Math.floor(part.length * (0.08 + b * 0.12)), Math.floor(part.length * (0.62 + b * 0.1))), 2.2, wd * (0.14 + b * 0.11), S.colors[0], 0.5);
      });
      c.restore();
    }
  }
  stepSwipes(dt, frozen) {
    for (const q of this.swipes) {
      q.t += frozen ? dt * 0.7 : dt;   // 打擊停頓時軌跡慢一點收，看得清楚這一揮
      if (q.f.act !== q.act && q.t < q.wind) q.t = 99;   // 還沒揮出去就被打斷：不畫
    }
    this.swipes = this.swipes.filter((q) => q.t < q.wind + q.stay + 0.04);
  }

  // 角色前面的東西：速度線、火花、噴沙
  drawFront(c, proj, dt, frozen) {
    for (const q of this.bursts) { if (!frozen || q.t < 0.075) q.t += dt; if (!q.of) this.burst(c, proj, q); }   // 停頓時火花停在最大的那一格
    this.bursts = this.bursts.filter((q) => q.t < q.L.dur);
    const h = frozen ? dt * 0.12 : dt;   // 停頓時沙粒懸在空中慢慢飄
    for (const q of this.drops) {
      q.t += h; q.vx *= Math.pow(0.22, h); q.vy *= Math.pow(0.22, h); q.vz -= 1500 * h; q.x += q.vx * h; q.y += q.vy * h; q.z += q.vz * h;
      if (q.z <= 0 && q.vz < 0) { if (q.x > 0 && q.x < W && q.y > 0 && q.y < D) { this.specks.push({ x: q.x, y: q.y, r: q.r, t: 0, dur: 1.8 + Math.random() }); if (this.specks.length > 70) this.specks.shift(); q.t = 9; continue; } if (q.z < -160) { q.t = 9; continue; } }
    }
    this.drops = this.drops.filter((q) => q.t < q.dur); this.drawDrops(c, proj, false);
  }
  // 大半的沙粒畫在角色後面，才不會糊在臉上
  drawDrops(c, proj, back) {
    for (const q of this.drops) {
      if (q.back !== back) continue;
      const p = proj(q.x, q.y, q.z), k = 1 - Ease.inCubic(q.t / q.dur), r = q.r * k * p.s; if (r < 0.4) continue;
      // 水滴形：尖尾巴拖在後面，越快拖越長
      const a = Math.atan2(-q.vz, q.vx), l = r * (1 + Math.min(3.2, Math.hypot(q.vx, q.vz) / 170));
      c.save(); c.translate(p.x, p.y); c.rotate(a); c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.quadraticCurveTo(-l * 0.5, r * 0.7, -l, 0); c.quadraticCurveTo(-l * 0.5, -r * 0.7, 0, -r); c.closePath();
      if (r > 2.6) { c.lineWidth = 3.4; c.strokeStyle = INK; c.stroke(); }
      c.fillStyle = r > 5 ? '#f3d08c' : '#d9ad68'; c.fill(); c.restore();
    }
  }
  // 重的火花開在被打的人身後：人被打扁的樣子看得一清二楚，不會被火花蓋掉
  drawBehind(c, proj, f, frozen, dt) {
    const T = this.trails[f.side], v = Math.hypot(f.kx, f.vz), h = 46 * f.def.scale;
    if (!frozen && dt) { if (Math.abs(f.kx) > 430 && (f.stun > 0 || f.falling)) T.push([f.x, f.y, f.z + h]); else T.shift(); if (T.length > 13 || (f.falling && T.length > 1)) T.shift(); }
    if (T.length > 2) {   // 飛出去的那一條沙痕，越快越粗
      const pts = T.map((q) => { const p = proj(...q); return [p.x, p.y]; }), w = Math.min(46, 14 + v / 28);
      ribbon(c, pts, w, 0, '#c99a54', 0.9); ribbon(c, pts, w * 0.7, -w * 0.08, '#f3d08c', 0.9); ribbon(c, pts, w * 0.24, -w * 0.2, '#fffaf0', 0.9);
    }
    for (const q of this.bursts) if (q.of === f) this.burst(c, proj, q);
  }
  // 沙浴大旋風：一圈圈沙子筆觸疊成漏斗，後半圈在角色身後；身前只留最低的兩圈，不擋住臉和身體
  drawSpin(c, proj, f, time, behind) {
    if (!(f.act && f.act.move.kind === 'spin' && f.act.phase === 'active')) return;
    const p = proj(f.x, f.y, f.z), R = f.act.move.radius * p.s;
    for (let i = 0; i < 4; i++) {
      if (!behind && i > 1) continue;
      const rr = R * (0.62 + i * 0.13), y = p.y - (2 + i * 24) * p.s, w = (behind ? 25 - i * 2 : 19 - i * 5) * p.s;
      for (let j = 0; j < 2; j++) {
        const a0 = time * (13 - i) + i * 1.9 + j * Math.PI, pts = []; let last = null;
        const flush = () => { if (pts.length > 3) { ribbon(c, pts, w + 6, 0, INK, 0.75); ribbon(c, pts, w, 0, '#d2a35c', 0.75); ribbon(c, pts, w * 0.7, -w * 0.1, '#f3d08c', 0.75); ribbon(c, pts, w * 0.22, -w * 0.2, '#fffaf0', 0.8); } pts.length = 0; };
        for (let n = 0; n <= 26; n++) { const a = a0 + n * 0.09, back = Math.sin(a) < 0; if (last !== null && back !== last) flush(); last = back; if (back === behind) pts.push([p.x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.34]); }
        flush();
      }
    }
  }
  // 震波：一圈往外推的沙浪，外緣是真正打得到人的範圍
  sandRing(c, p, R, flat, w) {
    w = Math.min(w, R * 0.24) * 0.8;
    const N = 7, at = (a, d) => [p.x + Math.cos(a) * (R - d), p.y + Math.sin(a) * (R - d) * flat];
    for (const [k, col] of [[5, INK], [0, '#dcb06c'], [-1, '#f0d29a']]) for (let i = 0; i < N; i++) {
      const a0 = i * TAU / N + noise(i) * 0.2, long = 0.72 + noise(i * 3) * 0.16, ww = w * (0.6 + noise(i * 5) * 0.4), pts = [];
      for (let j = 0; j <= 14; j++) pts.push(at(a0 + long * j / 14, w * 0.5));
      ribbon(c, pts, k < 0 ? ww * 0.45 : ww + k, k < 0 ? -ww * 0.2 : 0, col, 0.5);
      // 沙浪前緣濺出去的沙粒：貼著地往外飛
      if (k === 0) for (let g = 0; g < 5; g++) {
        const a = a0 + long * (0.1 + g * 0.24), q = at(a, -w * (0.35 + noise(i * 7 + g) * 0.7)), rr = w * (0.06 + noise(i * 11 + g) * 0.1), dx = Math.cos(a), dy = Math.sin(a) * flat, l = Math.hypot(dx, dy) || 1;
        c.fillStyle = '#b98544'; c.beginPath(); c.ellipse(q[0], q[1], rr * 1.9, rr, Math.atan2(dy / l, dx / l), 0, TAU); c.fill();
      }
    }
  }
  // 沙球後面拖的沙尾巴：三條長短不一、會飄動的筆觸
  sandTail(c, p, r, dir, time) {
    [[-0.5, 2.5, 0.5], [0.5, 2.2, 0.5], [0, 3.6, 0.95]].forEach(([y, l, w], i) => {
      const pts = []; for (let j = 0; j <= 12; j++) { const u = 1 - j / 12; pts.push([p.x - dir * u * l * r, p.y + (y + Math.sin(time * 26 + u * 5 + i * 2) * 0.16 * u) * r]); }
      ribbon(c, pts, r * w * 1.25 + 6, 0, INK, 0.96); ribbon(c, pts, r * w * 1.25, 0, '#e2b877', 0.96); ribbon(c, pts, r * w * 0.5, -r * w * 0.2, '#fff1cf', 0.96);
    });
  }
  burst(c, proj, q) {
    const L = q.L, k = q.t / L.dur, p = proj(q.x, q.y, q.z), grow = 0.45 + 0.55 * Ease.outBack(q.t / 0.07), R = L.size * q.S.size * p.s * grow;
    const gone = Ease.inOutCubic((k - 0.42) / 0.58);   // 後半段從中間破洞、往外散，不是整顆淡掉
    if (gone > 0.97) return;
    c.save(); c.translate(p.x, p.y); c.scale(q.dir * q.S.sx, q.S.sy); c.rotate(q.S.sy < 1 ? 0 : q.ang);
    // 速度線：重擊以上才有，集中射向被打飛的那一邊
    for (let i = 0; i < L.lines; i++) {
      const a = (i / (L.lines - 1) - 0.5) * 3 + (noise(q.seed + i) - 0.5) * 0.24, r0 = R * (1.12 + gone * 0.8 + noise(q.seed + i * 5) * 0.25), r1 = r0 + R * (0.35 + noise(q.seed + i * 3) * 0.5) * (1 - gone), w = (5 + noise(i + q.seed) * 5) * p.s * (1 - gone);
      if (r1 - r0 < 4) continue;
      c.save(); c.rotate(a); c.beginPath(); c.moveTo(r0, -w); c.lineTo(r1, 0); c.lineTo(r0, w); c.quadraticCurveTo(r0 - w, 0, r0, -w); c.closePath();
      c.lineWidth = 5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); c.fillStyle = L.colors[1]; c.fill(); c.restore();
    }
    c.lineJoin = 'round';
    if (gone > 0) {   // 散掉：每根尖角變成一片碎片，邊往外飛邊變細
      const w = Math.PI / L.spikes * 0.95 * Math.sqrt(1 - gone);
      const shard = (i, k) => {
        const a = i * TAU / L.spikes, tip = spike(L, q.seed, i * 2, R), r0 = R * 0.42 + (tip - R * 0.42) * gone * 0.75, out = tip + R * 0.22 * gone;
        c.moveTo(Math.cos(a) * out, Math.sin(a) * out); c.lineTo(Math.cos(a - w * k) * r0, Math.sin(a - w * k) * r0); c.lineTo(Math.cos(a + w * k) * r0, Math.sin(a + w * k) * r0); c.closePath();
      };
      c.beginPath(); for (let i = 0; i < L.spikes; i++) shard(i, 1); c.lineWidth = 7 * p.s * (1 - gone * 0.7); c.strokeStyle = INK; c.stroke(); c.fillStyle = L.colors[0]; c.fill();
      c.beginPath(); for (let i = 0; i < L.spikes; i++) shard(i, 0.45); c.fillStyle = L.colors[1]; c.fill();
    } else L.colors.forEach((col, i) => {
      const s = [1, 0.7, 0.42][i], n = L.spikes * 2;
      c.beginPath(); for (let j = 0; j < n; j++) { const a = j * TAU / n, r = spike(L, q.seed, j, R * s); c.lineTo(R * 0.06 * i + Math.cos(a) * r, Math.sin(a) * r); } c.closePath();
      if (i === 0) { c.lineWidth = 9 * p.s; c.strokeStyle = INK; c.stroke(); }
      c.fillStyle = col; c.fill();
    });
    c.restore();
  }
}
// 尖角長短：往出拳方向（角度 0）拉長，其餘長短不一；單數是凹進去的
function spike(L, seed, i, R) {
  const a = i * Math.PI / L.spikes, f = Math.max(0, Math.cos(a)), back = L.lines ? 1 - 0.42 * Math.max(0, -Math.cos(a)) : 1;   // 重擊的尖角集中在打飛的方向，背後的縮短
  return back * (i % 2 ? R * (0.44 + 0.2 * L.fwd * f * f) : R * (0.78 + 0.3 * noise(seed + i) + L.fwd * f * f * f));
}
// 一筆：沿著一串點畫頭粗尾細的帶子（最後一點是筆頭）。off＝往外側平移、peak＝最粗的位置
export function ribbon(c, pts, width, off, color, peak = 0.7) {
  const n = pts.length - 1; if (n < 2 || width <= 0) return;
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, u = i / n;
    const w = width / 2 * Math.sin(Math.PI / 2 * (u < peak ? u / peak : 1 - (u - peak) / (1 - peak) * 0.94)), nx = dy / l, ny = -dx / l;
    L.push([pts[i][0] + nx * (off + w), pts[i][1] + ny * (off + w)]); R.push([pts[i][0] + nx * (off - w), pts[i][1] + ny * (off - w)]);
  }
  c.beginPath(); c.moveTo(L[0][0], L[0][1]); for (const q of L) c.lineTo(q[0], q[1]); for (let i = n; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
  c.closePath(); c.fillStyle = color; c.fill();
}
