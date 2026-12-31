// 規則：不碰畫面、固定種子可以重播。玩家是天氣妖怪這邊，電腦扮演想活到天亮的主角。
export const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot;

export function create(D, lv, shape = 'tall', seed = 1) {
  const L = D.levels[lv], A = D.arena[shape], R = rng(seed * 7919 + lv * 131), H = D.hero;
  const S = {
    D, L, A, t: 0, over: null, ink: D.ink.start, rage: 0, rageNeed: D.rage.need, mobs: [], gems: [], heals: [], shots: [], marks: [], falls: [], ev: [],
    up: {}, foe: {}, draft: null, nextHeal: H.healFirst, id: 1,
    stat: { sent: 0, killed: 0, dmg: 0, stolen: 0, torn: 0, by: {}, eye: 0 },
    hero: { x: A.w / 2, y: A.h / 2, vx: 0, vy: 0, r: 22, hp: L.hp, max: L.hp, lvl: 1, xp: 0, need: H.xp0, cd: 0, dash: 0, dashT: 0, dx: 0, dy: 0, inv: 0, think: 0, tx: 0, ty: 0, mood: 'idle', face: 1, bolt: 5, lastHurt: -9, spin: 0, pulled: 0, fogged: false, gemT: 0 },
  };
  const h = S.hero, up = (k) => S.up[k] || 0, foe = (k) => S.foe[k] || 0, ev = (k, o) => S.ev.push({ k, ...o });
  S.up_ = up; S.foe_ = foe;
  const inside = (o, m = 24) => { o.x = clamp(o.x, m, A.w - m); o.y = clamp(o.y, m, A.h - m); };
  const range = () => L.range * (h.fogged ? D.mobs.fog.blind : 1);
  const pw = () => 1 + 0.17 * foe('armor');

  S.cost = (k) => D.mobs[k].cost;
  // 能不能丟在這裡：回傳 '' 表示可以，不然是原因
  S.why = (k, x, y) => {
    if (S.over || S.draft) return 'no';
    if (k === 'eye' ? S.rage < S.rageNeed : S.ink < D.mobs[k].cost) return 'ink';
    if (x < 0 || y < 0 || x > A.w || y > A.h) return 'out';
    if (hyp(x - h.x, y - h.y) < D.safe) return 'near';
    if (S.mobs.length >= D.maxMobs) return 'full';
    return '';
  };
  S.drop = (k, x, y) => {
    const w = S.why(k, x, y); if (w) return w; const M = D.mobs[k];
    if (k === 'eye') { S.rage = 0; S.rageNeed *= D.rage.grow; S.stat.eye++; } else S.ink -= M.cost;
    S.stat.sent++; S.falls.push({ k, x, y, t: D.land }); ev('drop', { mob: k, x, y }); return '';
  };
  function spawn(k, x, y) {
    const M = D.mobs[k], n = M.n + (k === 'slime' ? foe('count') : 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + R(), d = n > 1 ? 26 : 0, hp = M.hp * (1 + 0.22 * foe('power')) * (1 + D.lateHp * S.t / D.time), m = { id: S.id++, k, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: 0, r: M.r, hp, max: hp, t: 0, life: M.life || 0, st: 'go', st_t: 0.35 + R() * 0.3, hit: 0, kx: 0, ky: 0, cd: 0.6, got: 0 };
      inside(m, 14); S.mobs.push(m);
    }
    ev('land', { mob: k, x, y });
  }
  function hurt(d, from, x, y) {
    if (h.inv > 0 || S.over) return false;
    d *= pw() * (1 - 0.14 * up('armor')); h.hp -= d; h.inv = H.hurtCd; h.lastHurt = S.t; S.stat.dmg += d; S.stat.by[from] = (S.stat.by[from] || 0) + d; if (from !== 'eye') S.rage = Math.min(S.rageNeed, S.rage + d);
    ev('hurt', { d, from, x: x ?? h.x, y: y ?? h.y }); say('hurt', 1);
    if (h.hp <= 0) { h.hp = 0; S.over = 'win'; ev('over', { win: true }); }
    return true;
  }
  function hitMob(m, d, x, y, src) {
    if (!m.max || m.dead) return; m.hp -= d; m.hit = 0.12; const q = hyp(m.x - x, m.y - y) || 1, k = m.k === 'heat' ? 20 : 110; m.kx += (m.x - x) / q * k; m.ky += (m.y - y) / q * k;
    ev('hit', { x: m.x, y: m.y, d, src });
    if (m.hp <= 0) { m.dead = true; S.stat.killed++; S.rage = Math.min(S.rageNeed, S.rage + D.rage.kill * D.mobs[m.k].xp); ev('kill', { mob: m.k, x: m.x, y: m.y }); let xp = D.mobs[m.k].xp; while (xp > 0) { const v = xp >= 5 ? 5 : 1; xp -= v; const a = R() * TAU, r = R() * 18; S.gems.push({ x: clamp(m.x + Math.cos(a) * r, 16, A.w - 16), y: clamp(m.y + Math.sin(a) * r, 16, A.h - 16), v, t: 0 }); } }
  }
  function say(k, force) { if (h.sayT > S.t && !force) return; if (h.sayK === k && h.sayT + 2.5 > S.t) return; const T = D.say[L.id][k]; if (!T || !T.length) return; h.say = T[Math.floor(R() * T.length)]; h.sayK = k; h.sayT = S.t + (force ? 1.3 : 2); }

  // ---- 主角的腦袋：隔一小段反應時間才看一次場面，八方向各打分數，走分數最高的那邊 ----
  function think() {
    const goals = []; let mood = 'idle', near = 0; const low = h.hp < h.max * L.healAt;
    const eat = S.heals.filter((q) => q.on); if (eat.length && (low || h.hp < h.max - D.hero.heal * 0.6 && L.healAt > 0.8)) { eat.sort((a, b) => hyp(a.x - h.x, a.y - h.y) - hyp(b.x - h.x, b.y - h.y)); goals.push([eat[0].x, eat[0].y, 2.6]); mood = 'heal'; }
    else if (S.gems.length) { let b = null, bs = 0; for (const g of S.gems) { let s = 0; for (const q of S.gems) if (hyp(q.x - g.x, q.y - g.y) < 90) s += q.v; s = s / (90 + hyp(g.x - h.x, g.y - h.y)); if (s > bs) { bs = s; b = g; } } goals.push([b.x, b.y, L.greed]); mood = 'gem'; }
    let tm = null, td = 1e9; for (const m of S.mobs) { const d = hyp(m.x - h.x, m.y - h.y); if (d < L.fear + m.r + 20) near++; if (m.max && d < td) { td = d; tm = m; } }
    if (!goals.length && tm && td > range() * 0.8) goals.push([tm.x, tm.y, 0.9]);
    goals.push([A.w / 2, A.h / 2, 0.35]);
    let best = -1e9, bx = 0, by = 0;
    for (let i = -1; i < 16; i++) {
      const a = i / 16 * TAU, ux = i < 0 ? 0 : Math.cos(a), uy = i < 0 ? 0 : Math.sin(a); let s = (R() - 0.5) * 0.25;
      const x = h.x + ux * 62, y = h.y + uy * 62, x2 = h.x + ux * 120, y2 = h.y + uy * 120;
      for (const [gx, gy, w] of goals) { const d0 = hyp(gx - h.x, gy - h.y); s += w * (d0 - hyp(gx - x, gy - y)) / 62 * Math.min(1, d0 / 30); }
      for (const m of S.mobs) {
        const M = D.mobs[m.k]; if (m.k === 'thief') continue; let rad = L.fear + m.r, w = 3.4;
        if (m.k === 'heat') { rad = M.aura + 40; w = 5; } else if (m.k === 'eye') { rad = 210; w = 7; } else if (m.k === 'fog') { rad = M.reach; w = 1.3; } else if (m.k === 'swirl') { rad = 150; w = 2; } else if (m.k === 'cloud') w = 1.6;
        for (const [px, py, f] of [[x, y, 1], [x2, y2, 0.5]]) { const d = hyp(m.x - px, m.y - py); if (d < rad) s -= w * f * (1 - d / rad) * 1.6; }
        if (m.k === 'hail' && (m.st === 'aim' || m.st === 'rush')) { const rx = x - m.x, ry = y - m.y, al = rx * m.ax + ry * m.ay, of = Math.abs(rx * m.ay - ry * m.ax); if (al > 0 && al < 460 && of < 52) s -= 4 * L.dodge * (1 - of / 52) + 0.6; }
      }
      for (const k of S.marks) { const d = hyp(k.x - x, k.y - y); if (d < k.r + 24) s -= 5 * (0.35 + L.dodge) * (1 - d / (k.r + 30)); }
      const e = 70; for (const v of [x2, A.w - x2, y2, A.h - y2]) if (v < e) s -= (1 - v / e) * 2.1; if (i < 0) s -= 0.12;
      if (s > best) { best = s; bx = ux; by = uy; }
    }
    h.tx = bx; h.ty = by;
    if (near >= 3) mood = 'flee'; else if (mood === 'idle' && tm && td < range()) mood = 'fight';
    if (h.pulled > 0) mood = 'pull'; else if (h.fogged) mood = 'fog'; h.mood = mood; say(mood);
    // 翻滾：危險快到了才用；新手常常忘記
    if (h.dash <= 0 && (bx || by)) { let dg = 0; for (const m of S.mobs) { const d = hyp(m.x - h.x, m.y - h.y); if (m.k === 'hail' && m.st === 'rush' && d < 170) dg = 2; else if (m.k === 'eye' && d < 130) dg = 2; else if ((m.k === 'slime' || m.k === 'heat') && d < m.r + h.r + 16) dg += 0.5; } for (const k of S.marks) if (k.t < 0.35 && hyp(k.x - h.x, k.y - h.y) < k.r) dg = 2; if (dg >= 1.5 && R() < L.dodge) { h.dash = L.dashCd * (1 - 0.25 * up('dash')); h.dashT = 0.2; h.dx = bx; h.dy = by; h.inv = Math.max(h.inv, 0.3); ev('dash', { x: h.x, y: h.y }); } }
  }
  function moveHero(dt) {
    h.think -= dt; if (h.think <= 0) { h.think = L.react * (0.8 + R() * 0.4); think(); }
    let sp = L.sp * (1 + 0.09 * up('speed')); if (h.fogged) sp *= D.mobs.fog.slow; if (S.t - h.lastHurt < 0.18) sp *= 0.6;
    if (h.dashT > 0) { h.dashT -= dt; h.vx = h.dx * 560; h.vy = h.dy * 560; } else { const q = 1 - Math.exp(-dt * 11); h.vx += (h.tx * sp - h.vx) * q; h.vy += (h.ty * sp - h.vy) * q; }
    if (Math.abs(h.vx) > 20) h.face = h.vx > 0 ? 1 : -1; h.x += h.vx * dt; h.y += h.vy * dt; inside(h, 26); h.dash -= dt; h.inv -= dt;
    if (up('regen')) h.hp = Math.min(h.max, h.hp + dt * 0.45 * up('regen'));
  }
  function attack(dt) {
    h.cd -= dt; if (h.cd <= 0) {
      let b = null, bd = range(); for (const m of S.mobs) if (m.max && m.t > 0.1) { const d = hyp(m.x - h.x, m.y - h.y) - m.r; if (d < bd) { bd = d; b = m; } }
      if (b) { h.cd = L.cd / (1 + 0.16 * up('rate')); const n = 1 + up('count'), a0 = Math.atan2(b.y - h.y, b.x - h.x); for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.2; S.shots.push({ x: h.x, y: h.y - 8, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, t: 0.62, a }); } ev('shoot', { x: h.x, y: h.y }); }
    }
    const pwr = L.dmg * (1 + 0.24 * up('power'));
    for (const s of S.shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; for (const m of S.mobs) if (m.max && !m.dead && hyp(m.x - s.x, m.y - s.y) < m.r + 9) { hitMob(m, pwr, h.x, h.y, 'seed'); s.t = 0; break; } }
    S.shots = S.shots.filter((s) => s.t > 0);
    const n = up('ring') ? 1 + up('ring') : 0; h.spin += dt * 2.9; for (let i = 0; i < n; i++) { const a = h.spin + i / n * TAU, x = h.x + Math.cos(a) * 66, y = h.y + Math.sin(a) * 66; for (const m of S.mobs) if (m.max && !m.dead && (m.rg || 0) < S.t && hyp(m.x - x, m.y - y) < m.r + 13) { m.rg = S.t + 0.5; hitMob(m, pwr * 0.75, h.x, h.y, 'ring'); } }
    if (up('thunder')) { h.bolt -= dt; if (h.bolt <= 0) { const c = S.mobs.filter((m) => m.max && hyp(m.x - h.x, m.y - h.y) < 300); if (c.length) { h.bolt = 4.6 - 0.8 * up('thunder'); const m = c[Math.floor(R() * c.length)]; ev('zap', { x: m.x, y: m.y }); for (const q of S.mobs) if (hyp(q.x - m.x, q.y - m.y) < 78) hitMob(q, pwr * 1.8, m.x, m.y, 'zap'); } } }
  }
  function moveMobs(dt) {
    h.pulled = 0; h.fogged = false; const fast = 1 + 0.1 * foe('speed'), suck = 1 + 0.25 * foe('dash');
    for (const m of S.mobs) {
      const M = D.mobs[m.k], dx = h.x - m.x, dy = h.y - m.y, d = hyp(dx, dy) || 1; m.t += dt; m.hit -= dt; let sp = M.sp * fast, ux = dx / d, uy = dy / d;
      if (m.life) { m.life -= dt; if (m.life <= 0) { m.dead = true; ev('fade', { mob: m.k, x: m.x, y: m.y }); continue; } }
      if (m.k === 'hail') {
        m.st_t -= dt;
        if (m.st === 'go') { if (m.st_t <= 0 && d < 420) { m.st = 'aim'; m.st_t = M.aim; m.ax = ux; m.ay = uy; ev('aim', { x: m.x, y: m.y }); } }
        else if (m.st === 'aim') { sp = 0; if (m.st_t > 0.3) { m.ax += (ux - m.ax) * dt * 5; m.ay += (uy - m.ay) * dt * 5; const q = hyp(m.ax, m.ay) || 1; m.ax /= q; m.ay /= q; } if (m.st_t <= 0) { m.st = 'rush'; m.st_t = M.rushT * (1 + 0.25 * foe('ring')); m.hitH = false; ev('rush', { x: m.x, y: m.y }); } }
        else if (m.st === 'rush') { sp = M.rush; ux = m.ax; uy = m.ay; if (m.st_t <= 0) { m.st = 'rest'; m.st_t = M.rest; } }
        else { sp = 0; if (m.st_t <= 0) { m.st = 'go'; m.st_t = 0.2; } }
      } else if (m.k === 'cloud') {
        if (d < 150) { ux = -ux; uy = -uy; } m.cd -= dt; if (m.cd <= 0 && d < 430) { m.cd = M.every; for (let i = 0; i <= foe('thunder'); i++) { const q = M.warn * (0.55 + i * 0.4) * (0.7 + R() * 0.5); const k = { x: clamp(h.x + h.vx * q, 20, A.w - 20), y: clamp(h.y + h.vy * q, 20, A.h - 20), r: M.zone, t: M.warn + i * 0.18, T: M.warn + i * 0.18, sx: m.x, sy: m.y }; S.marks.push(k); } ev('charge', { x: m.x, y: m.y }); }
      } else if (m.k === 'thief') {
        let b = null, bs = 1e9; for (const g of S.gems) { const q = hyp(g.x - m.x, g.y - m.y); if (q < bs) { bs = q; b = g; } } for (const g of S.heals) if (g.on) { const q = hyp(g.x - m.x, g.y - m.y) * 0.5; if (q < bs) { bs = q; b = g; } }
        if (b) { const q = hyp(b.x - m.x, b.y - m.y) || 1; ux = (b.x - m.x) / q; uy = (b.y - m.y) / q; if (q < m.r + 14) { b.dead = true; m.got++; S.stat.stolen++; const g = b.on ? 1.5 : M.eat * b.v * (1 + 0.5 * foe('magnet')); S.ink = Math.min(D.ink.max, S.ink + g); ev('steal', { x: b.x, y: b.y, g, heal: !!b.on }); if (b.on) say('gone', 1); } } else { sp *= d < 230 ? 0.9 : 0; ux = -ux; uy = -uy; }
      } else if (m.k === 'swirl' || m.k === 'eye') { if (d < M.reach) { const p = M.pull * suck * (0.35 + 0.65 * (1 - d / M.reach)); if (h.dashT <= 0) { h.x += -dx / d * p * dt; h.y += -dy / d * p * dt; } if (m.k === 'swirl') h.pulled = 1; } }
      else if (m.k === 'fog') { if (d < M.reach) h.fogged = true; }
      else if (m.k === 'heat') { m.cd -= dt; if (d < M.aura + h.r * 0.5 && m.cd <= 0) { m.cd = 0.8; if (hurt(M.burn, 'heat')) ev('burn', { x: h.x, y: h.y }); } }
      const q = 1 - Math.exp(-dt * (m.st === 'rush' ? 30 : 6)); m.vx += (ux * sp - m.vx) * q; m.vy += (uy * sp - m.vy) * q; const kd = Math.exp(-dt * 9); m.kx *= kd; m.ky *= kd; m.x += (m.vx + m.kx) * dt; m.y += (m.vy + m.ky) * dt; inside(m, m.r * 0.7);
      if (M.dmg && m.k !== 'cloud' && d < m.r + h.r - 5 && (m.k !== 'hail' || m.st === 'rush' && !m.hitH)) { if (hurt(M.dmg, m.k, m.x, m.y)) { m.hitH = true; if (m.k === 'eye') m.kx -= dx / d * 2600, m.ky -= dy / d * 2600; if (m.k === 'slime') { m.kx -= dx / d * 210; m.ky -= dy / d * 210; } } }
    }
    for (let i = 0; i < S.mobs.length; i++) for (let j = i + 1; j < S.mobs.length; j++) { const a = S.mobs[i], b = S.mobs[j]; if (!a.max || !b.max) continue; const dx = b.x - a.x, dy = b.y - a.y, r = (a.r + b.r) * 0.82, d = hyp(dx, dy); if (d < r && d > 0.01) { const p = (r - d) * 0.25; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; } }
    for (const k of S.marks) { k.t -= dt; if (k.t <= 0) { k.dead = true; ev('bolt', { x: k.x, y: k.y }); if (hyp(k.x - h.x, k.y - h.y) < k.r) hurt(D.mobs.cloud.dmg, 'cloud', k.x, k.y); } }
    S.marks = S.marks.filter((k) => !k.dead); S.mobs = S.mobs.filter((m) => !m.dead);
  }
  function gainXp(v) { h.xp += v; ev('gem', { x: h.x, y: h.y }); }
  function items(dt) {
    // 每隔一陣子天上掉一顆寶石：玩家什麼都不丟，他還是會慢慢變強
    h.gemT += dt; if (h.gemT > H.gemSec) { h.gemT = 0; S.gems.push({ x: 60 + R() * (A.w - 120), y: 60 + R() * (A.h - 120), v: 5, t: 0 }); }
    const mr = 58 + 42 * up('magnet'); for (const g of S.gems) { g.t += dt; const dx = h.x - g.x, dy = h.y - g.y, d = hyp(dx, dy) || 1; if (g.dead || g.t < 0.35) continue; if (d < mr) { g.x += dx / d * 330 * dt; g.y += dy / d * 330 * dt; } if (d < h.r + 10) { g.dead = true; gainXp(g.v); } }
    if (S.t > S.nextHeal) { S.nextHeal = S.t + H.healEvery; let x, y, i = 0; do { x = 70 + R() * (A.w - 140); y = 70 + R() * (A.h - 140); } while (hyp(x - h.x, y - h.y) < 230 && i++ < 20); S.heals.push({ x, y, t: H.healWarn, on: false }); ev('sprout', { x, y }); }
    for (const q of S.heals) { if (!q.on) { q.t -= dt; if (q.t <= 0) { q.on = true; ev('mush', { x: q.x, y: q.y }); } } else if (!q.dead && hyp(q.x - h.x, q.y - h.y) < h.r + 18 && h.hp < h.max - 1) { q.dead = true; h.hp = Math.min(h.max, h.hp + H.heal * (1 - 0.35 * foe('regen'))); ev('heal', { x: q.x, y: q.y }); } }
    S.gems = S.gems.filter((g) => !g.dead); S.heals = S.heals.filter((g) => !g.dead);
    if (h.xp >= h.need && !S.over) { h.xp -= h.need; h.lvl++; h.need = Math.round(H.xp0 + H.xpStep * (h.lvl - 1) * Math.pow(H.xpGrow, h.lvl - 2)); draft(); }
  }
  // ---- 撕卡：他升級會抽到三張，你撕掉一張，那張的背面變成你的；他從剩下兩張挑最喜歡的 ----
  function draft() {
    const all = Object.keys(D.perks).filter((k) => up(k) < D.perks[k].max && foe(k) < D.perks[k].max && useful(k)), w = (k) => 1 + 0.35 * (L.like[k] || 0), out = []; while (out.length < 3 && all.length) { let s = all.reduce((a, k) => a + w(k), 0) * R(), i = 0; while (i < all.length - 1 && (s -= w(all[i])) > 0) i++; out.push(all.splice(i, 1)[0]); }
    if (!out.length) return; const like = (k) => (L.like[k] || 1) + (k === 'regen' && h.hp < h.max * 0.4 ? 1.5 : 0) + 0.1 * up(k); S.draft = { cards: out, rank: [...out].sort((a, b) => like(b) - like(a)) }; ev('level', { lvl: h.lvl }); say('lvl', 1);
  }
  const NEED = { count: 'slime', ring: 'hail', thunder: 'cloud', dash: 'swirl', magnet: 'thief' }, useful = (k) => !NEED[k] || L.deck.includes(NEED[k]);
  S.tear = (k) => { const d = S.draft; if (!d || !d.cards.includes(k)) return null; S.foe[k] = foe(k) + 1; S.stat.torn++; const his = d.rank.find((c) => c !== k) || null; if (his) S.up[his] = up(his) + 1; S.draft = null; ev('torn', { mine: k, his }); return his; };

  S.step = (dt) => {
    if (S.over || S.draft) return; S.t += dt; S.ink = Math.min(D.ink.max, S.ink + dt * D.ink.regen * (1 + 0.14 * foe('rate')) * (1 + D.ink.late * S.t / D.time));
    for (const f of S.falls) { f.t -= dt; if (f.t <= 0) spawn(f.k, f.x, f.y); } S.falls = S.falls.filter((f) => f.t > 0);
    moveMobs(dt); if (S.over) return; moveHero(dt); attack(dt); S.mobs = S.mobs.filter((m) => !m.dead); items(dt);
    if (S.t >= D.time && !S.over) { S.over = 'lose'; ev('over', { win: false }); }
  };
  return S;
}
