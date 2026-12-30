// 戰鬥規則：不碰畫面、不碰存檔。玩家可以有好幾位（連線時由房主算）。發生的事放進 ev，畫面和掉寶自己去讀。
import { LAIR, CAMP, SIZE } from './world.js?v=7';
const hyp = Math.hypot, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function createSim(D, W, R = Math.random) {
  const S = { t: 0, players: new Map(), enemies: [], shots: [], bolts: [], fields: [], timers: [], ev: [] };
  let uid = 1; const packs = W.packs.map((p) => ({ ...p, alive: 0, wait: 0 })), lords = Object.keys(D.lords).map((k) => ({ k, alive: false, wait: 0 }));
  const emit = (type, o) => S.ev.push({ type, ...o }), P = D.player, SG = Object.fromEntries(D.sigils.map((s) => [s.id, s]));
  const lvK = (lv, k) => (1 + D.enemyLv[k] * (lv - 1)) * ((D.enemyEarly[k] || [])[lv - 1] || 1), live = () => [...S.players.values()].filter((p) => p.hp > 0);
  const later = (s, f) => S.timers.push({ t: s, f });

  function addPlayer(id, st, at) { const p = { id, x: (at || CAMP).x, y: (at || CAMP).y + (at ? 0 : 95), hp: st.maxhp, st, mx: 0, my: 0, fx: 0, fy: 1, dodge: 0, safe: 0, cd: 0, shield: 0, shieldT: 0, dead: 0, remote: false, ult: 0, boost: 0, haste: 0, swings: 0, leech: 0, boostK: 0, swift: 0 }; S.players.set(id, p); return p; }
  function setStats(id, st) { const p = S.players.get(id); if (!p) return; const k = p.hp / p.st.maxhp; p.st = st; p.hp = p.hp <= 0 ? 0 : Math.max(1, k * st.maxhp); }
  function dodge(id) { const p = S.players.get(id); if (!p || p.hp <= 0 || p.cd > 0) return false; const m = hyp(p.mx, p.my); if (m > 0.1) { p.fx = p.mx / m; p.fy = p.my / m; } p.dodge = P.dodge.time; p.safe = Math.max(p.safe, P.dodge.safe); p.cd = P.dodge.cd * p.st.dodgeCd; emit('dodge', { id, x: p.x, y: p.y });
    if (p.st.face === 'gaga') { p.haste = 1.4; shock(p, 105, p.st.atk * tv(p), 'wind', 520); } return true; }
  // 角色特色：數值在 game.json 的 chars，程式只管「什麼時候發動」
  const C = (p) => D.chars[p.st.face] || D.chars.sasa, tv = (p) => C(p).trait.v * p.st.trait;
  function shock(p, r, pow, elem, kick, o = {}) { emit('shock', { id: p.id, x: p.x, y: p.y, r, elem }); for (const e of inR(p.x, p.y, r)) { const a = Math.atan2(e.y - p.y, e.x - p.x); hurtEnemy(e, pow, p.id, { elem, kx: Math.cos(a) * kick, ky: Math.sin(a) * kick, ...o }); } }
  function ult(id) {
    const p = S.players.get(id); if (!p || p.hp <= 0 || p.ult < D.ultNeed) return false; const u = C(p).ult, el = C(p).elem, k = u.v * p.st.ult, pow = p.st.atk * k * (1 + (p.st.elem[el] || 0)), F = p.st.face; p.ult = 0; p.safe = Math.max(p.safe, 0.9); emit('ult', { id, face: F });
    const mates = live().filter((q) => hyp(q.x - p.x, q.y - p.y) < 720), alive = () => S.players.get(id) === p && p.hp > 0;
    if (F === 'sasa') for (let w = 0; w < 7; w++) later(0.45 + w * 0.26, () => alive() && shock(p, 215 * p.st.area, pow, el, 60, { ult: true }));
    if (F === 'shaishai') S.fields.push({ id: uid++, k: 'sun', x: p.x, y: p.y, r: 165 * p.st.area, t: 0, next: 0.4, tick: 0.4, dur: 6.4, pid: id, pow, elem: el, follow: id, ult: true });
    if (F === 'shishi') { p.safe = Math.max(p.safe, 1.9); for (let w = 0; w < 10; w++) later(0.45 + w * 0.13, () => { if (!alive()) return; const e = inR(p.x, p.y, 430).sort((a, b) => b.hp - a.hp)[0]; if (!e) return; emit('strike', { x: e.x, y: e.y, big: true }); for (const q of inR(e.x, e.y, 58)) hurtEnemy(q, pow, id, { elem: el, ult: true }); }); }
    if (F === 'gaga') for (let w = 0; w < 3; w++) { const a = w / 3 * TAU; S.fields.push({ id: uid++, k: 'wind', x: p.x + Math.cos(a) * 90, y: p.y + Math.sin(a) * 90, r: 95 * p.st.area, t: 0, next: 0.3, tick: 0.3, dur: 5, move: 165, pid: id, pow, elem: el, ult: true }); }
    if (F === 'hulu') { later(0.35, () => { if (!alive()) return; shock(p, 235, pow, el, 260, { stun: 1.6, ult: true }); for (const e of inR(p.x, p.y, 420)) e.aggro = id; }); for (const q of mates) { q.shield = p.st.maxhp * 0.4 * p.st.ult; q.shieldT = 10; emit('shield', { id: q.id }); } }
    if (F === 'mimi') { for (const q of mates) heal(q, q.st.maxhp * 0.45 * p.st.ult * p.st.heal); later(0.35, () => alive() && shock(p, 205, pow, el, 160, { ult: true })); S.fields.push({ id: uid++, k: 'heal', x: p.x, y: p.y, r: 150, t: 0, next: 0.6, tick: 0.6, dur: 5, pid: id, pow: 0.03 * p.st.heal, elem: el }); }
    if (F === 'guadi') { later(0.35, () => { if (alive()) { for (const e of inR(p.x, p.y, 420)) e.wet = 9 * p.st.ult; shock(p, 250, pow, el, 0, { freeze: 2.4, ult: true }); emit('boom', { x: p.x, y: p.y, r: 250, elem: 'ice' }); } }); }
    return true;
  }
  function heal(p, n) { if (p.hp <= 0) return; const v = Math.min(p.st.maxhp - p.hp, n); p.hp += v; if (v >= 1) emit('heal', { id: p.id, n: Math.round(v) }); }

  // ───── 怪 ─────
  function spawn(kind, lv, x, y, o = {}) {
    const lord = !!D.lords[kind], b = lord ? D.lords[kind] : D.enemies[kind], el = o.elite ? D.elite : o.tiny ? D.tiny : { hp: 1, dmg: 1, xp: 1, size: 1 }, mp = lord ? 1 + 0.65 * (Math.max(1, S.players.size) - 1) : 1;
    const e = { id: uid++, kind, lv, x, y, hx: x, hy: y, vx: 0, vy: 0, r: b.r * (o.elite ? 1.25 : o.tiny ? 0.8 : 1), size: b.size * el.size, hp: 0, max: 0, dmg: b.dmg * lvK(lv, 'dmg') * el.dmg, xp: b.xp * lvK(lv, 'xp') * el.xp, b, elite: !!o.elite, tiny: !!o.tiny, stun: 0, dotT: 0, dotP: 0, lord, world: !!b.world, pack: o.pack ?? -1, st: 'idle', tm: R() * 2, cool: 0.6 + R(), aggro: null, slow: 0, freeze: 0, burn: 0, flash: 0, dir: 1, phase: 0, hitBy: new Set(), mv: 0, ph: R() * 9 };
    if (o.elite) { e.aff = o.aff || Object.keys(D.affixes)[Math.floor(R() * Object.keys(D.affixes).length)]; }
    e.max = e.hp = b.hp * lvK(lv, 'hp') * el.hp * mp; if (e.aff === 'armor') e.guard = e.gmax = e.max * D.affixes.armor.v; S.enemies.push(e); emit('spawn', { e }); return e;
  }
  function hurtEnemy(e, n, pid, o = {}) {
    if (e.hp <= 0 || e.st === 'home') return; const p = S.players.get(pid), crit = !o.dot && p && R() < p.st.crit + (o.crit || 0); if (crit) n *= 1.8; const wk = o.elem && e.b.weak === o.elem ? 1 : o.elem && e.b.res === o.elem ? -1 : 0; n *= wk > 0 ? D.weakK : wk < 0 && !o.crack && !(p && C(p).trait.nores) ? D.resK : 1; if (e.wet > 0) n *= 1 + D.buff.wet; if (p) { const v = C(p).vs; n *= (1 + (p.boost > 0 ? p.boostK : 0)) * (v ? 1 + v[e.lord || e.elite ? 1 : 0] : 1); if (p.st.face === 'shishi') { const m = (e.mark ||= {}), k = m[pid]; if (k && k[1] > S.t) n *= 1 + k[0] * tv(p); if (!o.dot) m[pid] = [Math.min(8, (k && k[1] > S.t ? k[0] : 0) + 1), S.t + 5]; } } if (e.freeze > 0 && !o.dot) n *= 1.15;
    if (e.guard > 0) { const g = n * (wk > 0 ? 2.4 : 1); e.guard -= g; if (e.guard <= 0) { e.guard = 0; e.stun = Math.max(e.stun, 1.8); e.st = 'chase'; emit('break', { e }); } n *= 0.25; }
    e.hp -= n; e.flash = 0.12; e.hitBy.add(pid); if (!e.aggro && p) wake(e, pid);
    emit('hit', { e, n: Math.max(1, Math.round(n)), crit, elem: o.elem, dot: o.dot, wk });
    if (p && p.hp > 0) {
      if (!o.ult) p.ult = Math.min(D.ultNeed, p.ult + (o.dot ? 0.3 : 1.3) * p.st.charge * (e.lord ? 1.25 : 1)); const F = p.st.face;
      if (F === 'mimi' && !o.burn) { let q = p, b = p.hp / p.st.maxhp; for (const m of live()) if (hyp(m.x - p.x, m.y - p.y) < 520 && m.hp / m.st.maxhp < b) { b = m.hp / m.st.maxhp; q = m; } p.leech = Math.min(q.st.maxhp * 0.05, p.leech + n * tv(p) * p.st.heal); if (p.leech >= Math.max(1, q.st.maxhp * 0.012) && b < 1 && p.leechT <= 0) { heal(q, p.leech); p.leech = 0; p.leechT = 0.7; } }
      if (F === 'shaishai' && o.elem === 'fire' && !o.burn) { e.dotT = 3; e.dotP = Math.max(e.dotP * (e.dotT > 0 ? 1 : 0), n * (crit ? 0.6 : 1) * tv(p) / 5); e.dotBy = pid; }
      if (F === 'guadi' && o.elem === 'ice' && !o.crack && e.hp > 0) { e.chill = (e.chill || 0) + (o.dot ? 0.34 : 1); if (e.chill >= 5) { e.chill = 0; emit('boom', { x: e.x, y: e.y - e.size * 0.3, r: 70, elem: 'ice', small: true }); emit('crack', { e }); hurtEnemy(e, p.st.atk * tv(p) * (1 + (p.st.elem.ice || 0)), pid, { elem: 'ice', crack: true, ult: o.ult }); if (e.hp <= 0) return; } }
    }
    if (o.kx !== undefined && !e.lord) { const k = e.elite ? 0.4 : 1; e.vx += o.kx * k; e.vy += o.ky * k; }
    if (o.stun && !e.lord) { e.stun = Math.max(e.stun, o.stun); if (e.st === 'wind' || e.st === 'dash') { e.st = 'chase'; e.cool = 0.8; } } if (o.slow) e.slow = Math.max(e.slow, o.slow); if (o.freeze) e.freeze = Math.max(e.freeze, o.freeze * (e.lord ? 0.3 : e.elite ? 0.6 : 1));
    if (e.hp <= 0 && !e.dead) { e.dead = true; if (e.dotT > 0 && e.dotP > 0) for (const f of inR(e.x, e.y, 135)) if (f !== e && !(f.dotT > 0)) { f.dotT = 3; f.dotP = e.dotP; f.dotBy = e.dotBy; if (!f.aggro) wake(f, e.dotBy); } if (e.aff === 'split') for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, m = spawn(e.kind, e.lv, e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 30, { tiny: true }); m.aggro = pid; m.st = 'chase'; m.own = e.id; m.noLoot = true; } emit('kill', { e, by: pid, x: e.x, y: e.y }); }
  }
  function wake(e, pid) { e.aggro = pid; e.st = 'chase'; e.cool = Math.max(e.cool, 0.35); if (e.lord) emit('lordWake', { e }); for (const f of S.enemies) if (f !== e && f.pack === e.pack && e.pack >= 0 && !f.aggro && f.hp > 0) { f.aggro = pid; f.st = 'chase'; f.cool = 0.3 + R() * 1.2; } }
  // 米米的增益：附近的人（含自己）威力變大、或是走得快又充能快。同一種取比較強的，不會疊加
  function buff(p, g, lv) { for (const q of live()) if (hyp(q.x - p.x, q.y - p.y) < Math.max(420, g.r)) { if (g.might) { const k = g.might + D.buff.mightUp * (lv - 1); q.boostK = q.boost > 0 ? Math.max(q.boostK, k) : k; q.boost = Math.max(q.boost, g.buff); emit('buff', { id: q.id, k: 'might' }); } if (g.swift) { q.swift = Math.max(q.swift, g.buff); emit('buff', { id: q.id, k: 'swift' }); } } }
  function hurtPlayer(p, n, from) {
    if (p.st.face === 'hulu' && p.hp > 0 && p.safe <= 0 && !(p.shockT > 0)) { p.shockT = 0.8; later(0.02, () => p.hp > 0 && shock(p, 118, p.st.atk * tv(p), 'earth', 420)); }
    if (p.hp <= 0) return false; if (p.safe > 0) { if (p.dodge > 0 || p.safe > P.dodge.safe * 0.2) { if (!p.near) emit('evade', { id: p.id, x: p.x, y: p.y }); p.near = 0.4; } return false; }
    n *= 1 - p.st.def; if (p.shield > 0) { const a = Math.min(p.shield, n); p.shield -= a; n -= a; emit('block', { id: p.id }); if (n <= 0) { p.safe = 0.25; return true; } }
    p.hp -= n; p.safe = P.hurtSafe; emit('ouch', { id: p.id, n: Math.round(n), x: from ? from.x : p.x, y: from ? from.y : p.y });
    if (p.hp <= 0) { p.hp = 0; p.dead = 4; p.mx = p.my = 0; emit('down', { id: p.id }); for (const e of S.enemies) if (e.aggro === p.id) e.aggro = null; } return true;
  }
  const warn = (x, y, r, dur, dmg, o = {}) => S.fields.push({ id: uid++, k: 'warn', x, y, r, t: 0, dur, dmg, foe: true, ...o });
  function shoot(e, a, v, art) { S.shots.push({ id: uid++, x: e.x + Math.cos(a) * e.r, y: e.y - e.size * 0.22 + Math.sin(a) * e.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: e.lord ? 15 : 12, dmg: e.dmg, art, life: 4.2 }); }
  const target = (e) => { let b = S.players.get(e.aggro); if (!b || b.hp <= 0) { b = null; let bd = 700; for (const p of live()) { const d = hyp(p.x - e.x, p.y - e.y); if (d < bd) { bd = d; b = p; } } e.aggro = b && b.id; } return b; };

  function lordMove(e, p) {
    const L = e.b, ph = e.hp / e.max < 0.34 ? 2 : e.hp / e.max < 0.67 ? 1 : 0, mv = L.moves[e.mv++ % L.moves.length], a = Math.atan2(p.y - e.y, p.x - e.x), all = live().filter((q) => hyp(q.x - e.x, q.y - e.y) < 900); let busy = 0.9;
    emit('cast_e', { e, mv });
    if (mv === 'slam') { const r = 150 + e.r + ph * 22; warn(e.x, e.y, r, 1.05, e.dmg * 1.4, { own: e.id }); busy = 1.15; if (ph) later(1.0, () => e.hp > 0 && radial(e, 10 + ph * 4, 170)); }
    if (mv === 'fan') { const n = 5 + ph * 2; for (let w = 0; w <= ph; w++) later(0.5 + w * 0.42, () => { if (e.hp <= 0) return; const q = target(e); if (!q) return; const b = Math.atan2(q.y - e.y, q.x - e.x); for (let i = 0; i < n; i++) shoot(e, b + (i - (n - 1) / 2) * 0.2, 215, L.shot); emit('shot', { e }); }); busy = 0.9 + ph * 0.42; }
    if (mv === 'ring') { for (let w = 0; w <= ph; w++) later(0.6 + w * 0.6, () => e.hp > 0 && radial(e, 14 + ph * 3, 150 + ph * 18, w * 0.13)); busy = 1.1 + ph * 0.5; }
    if (mv === 'marks') { for (let w = 0; w < 3 + ph * 2; w++) later(w * 0.32, () => { if (e.hp <= 0) return; for (const q of all) if (q.hp > 0) warn(q.x + (R() - 0.5) * 90 + q.mx * 60, q.y + (R() - 0.5) * 90 + q.my * 60, 72, 0.95, e.dmg, { bolt: e.world || L.shot === 'bolt' }); }); busy = 1.4 + ph * 0.5; }
    if (mv === 'charge') { const d = 420 + ph * 60; S.fields.push({ id: uid++, k: 'line', x: e.x, y: e.y, a, len: d, r: e.r * 1.05, t: 0, dur: 0.8, foe: true }); later(0.8, () => { if (e.hp <= 0 || e.freeze > 0) return; e.st = 'dash'; e.tm = 0.5; e.dx = Math.cos(a) * d / 0.5; e.dy = Math.sin(a) * d / 0.5; e.did = new Set(); emit('dash', { e }); }); busy = 1.5; }
    if (mv === 'spin') { const s0 = R() * TAU; for (let w = 0; w < 16 + ph * 8; w++) later(0.4 + w * 0.12, () => { if (e.hp <= 0) return; for (let i = 0; i < 2 + (ph > 1); i++) shoot(e, s0 + w * 0.33 + i * TAU / (2 + (ph > 1)), 165, L.shot); if (w % 4 === 0) emit('shot', { e }); }); busy = 2.4 + ph; }
    if (mv === 'summon') { if (S.enemies.filter((q) => q.own === e.id).length < 5) for (let i = 0; i < 2 + ph; i++) { const b = R() * TAU, m = spawn(L.minion, Math.max(1, e.lv - 2), e.x + Math.cos(b) * 150, e.y + Math.sin(b) * 120); m.own = e.id; m.aggro = p.id; m.st = 'chase'; m.noLoot = true; } busy = 0.8; }
    e.st = 'busy'; e.tm = busy; e.cool = (L.rest - ph * 0.18);
    if (ph > e.phase) { e.phase = ph; emit('rage', { e, ph }); }
  }
  function radial(e, n, v, off = 0) { for (let i = 0; i < n; i++) shoot(e, off + i / n * TAU, v, e.b.shot); emit('shot', { e }); }

  function stepEnemy(e, dt) {
    e.flash -= dt; e.tm -= dt; e.slow -= dt; if (e.wet > 0) e.wet -= dt; if (e.burn > 0) e.burn -= dt;
    const drag = Math.exp(-dt * 5); e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= drag; e.vy *= drag;
    if (e.dotT > 0) { e.dotT -= dt; e.burn = Math.max(e.burn, 0.2); e.dotN = (e.dotN || 0) - dt; if (e.dotN <= 0) { e.dotN = 0.6; hurtEnemy(e, e.dotP, e.dotBy, { elem: 'fire', dot: true, burn: true }); if (e.hp <= 0) return; } }
    if (e.stun > 0) { e.stun -= dt; W.collide(e, e.r); return; }
    if (e.freeze > 0) { e.freeze -= dt; if (e.st === 'wind') e.st = 'chase'; W.collide(e, e.r); return; }
    const rage = e.aff === 'rage' && e.hp < e.max * 0.6 ? 1.55 : 1, k = (e.slow > 0 ? 0.5 : 1) * rage, b = e.b, home = hyp(e.x - e.hx, e.y - e.hy);
    if (e.st === 'home') { const a = Math.atan2(e.hy - e.y, e.hx - e.x); e.x += Math.cos(a) * 260 * dt; e.y += Math.sin(a) * 260 * dt; if (home < 30) { e.st = 'idle'; e.hp = e.max; e.phase = 0; e.mv = 0; e.hitBy.clear(); } return; }
    if (e.st === 'idle') {
      for (const p of live()) if (hyp(p.x - e.x, p.y - e.y) < (e.lord ? 330 : 235) && hyp(p.x - CAMP.x, p.y - CAMP.y) > CAMP.r) { wake(e, p.id); return; }
      if (e.tm < 0) { e.tm = 1.5 + R() * 2.5; const a = R() * TAU, far = home > 90; e.wx = far ? Math.sign(e.hx - e.x) * 0.5 : Math.cos(a) * 0.35 * (R() > 0.4); e.wy = far ? Math.sign(e.hy - e.y) * 0.5 : Math.sin(a) * 0.35 * (R() > 0.4); }
      e.x += (e.wx || 0) * b.speed * dt; e.y += (e.wy || 0) * b.speed * dt; if (e.wx) e.dir = Math.sign(e.wx); W.collide(e, e.r); return;
    }
    if (S.players.size > 1 && R() < dt * 0.5) for (const q of live()) if (q.st.face === 'hulu' && e.aggro !== q.id && hyp(q.x - e.x, q.y - e.y) < 300) e.aggro = q.id; // 呼嚕幫大家擋
    const p = target(e); if (!p || home > (e.lord ? 720 : 780) || (hyp(p.x - CAMP.x, p.y - CAMP.y) < CAMP.r && !e.own)) { if (e.own) { e.hp = 0; e.gone = true; return; } e.st = 'home'; e.aggro = null; emit('leash', { e }); return; }
    const dx = p.x - e.x, dy = p.y - e.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d; e.cool -= dt * k;
    if (e.st === 'dash') { e.x += e.dx * dt; e.y += e.dy * dt; for (const q of live()) if (!e.did.has(q.id) && hyp(q.x - e.x, q.y - e.y) < e.r + P.r + 4) { e.did.add(q.id); hurtPlayer(q, e.dmg * (e.lord ? 1.3 : 1), e); } if (e.tm < 0) { e.st = 'chase'; e.cool = e.lord ? b.rest : b.rest; } if (!e.lord) W.collide(e, e.r); return; }
    if (e.st === 'wind') { // 蓄力：看得到、來得及閃
      if (e.tm > 0) return; const a = e.aim;
      if (b.ai === 'melee' || b.ai === 'charge') { e.st = 'dash'; const T = b.ai === 'charge' ? 0.42 : 0.24; e.tm = T; e.dx = Math.cos(a) * b.lunge; e.dy = Math.sin(a) * b.lunge; e.did = new Set(); emit('dash', { e }); return; }
      if (b.ai === 'ranged') { for (let i = 0; i < b.n; i++) shoot(e, a + (i - (b.n - 1) / 2) * (b.spread || 0), b.shotV, b.shot); emit('shot', { e }); }
      if (e.aff === 'echo' && !e.again) { e.again = true; e.tm = 0.3; const q = target(e); if (q) e.aim = Math.atan2(q.y - e.y, q.x - e.x); return; } e.again = false; e.st = 'chase'; e.cool = b.rest * (0.8 + R() * 0.4); return;
    }
    if (e.st === 'busy') { if (e.tm < 0) e.st = 'chase'; return; }
    e.dir = Math.sign(ux) || 1;
    if (e.lord) { if (e.cool <= 0) { lordMove(e, p); return; } if (d > e.r + 70) { e.x += ux * b.speed * k * dt; e.y += uy * b.speed * k * dt; } return; }
    if (e.cool <= 0 && d < b.range) {
      e.aim = Math.atan2(dy, dx); e.st = 'wind'; e.tm = b.wind; emit('wind', { e });
      if (b.ai === 'slam') { warn(e.x, e.y, b.aoe * (e.elite ? 1.3 : 1), b.wind, e.dmg, { own: e.id }); }
      if (b.ai === 'marks') for (let i = 0; i < b.n + (e.elite ? 2 : 0); i++) later(i * 0.4, () => e.hp > 0 && p.hp > 0 && warn(p.x + p.mx * 45, p.y + p.my * 45, b.aoe, 0.95, e.dmg, { bolt: true }));
      return;
    }
    // 走位：近戰靠過來、遠程保持距離，彼此不疊在一起
    let vx = ux, vy = uy; if (b.keep) { if (d < b.keep) { vx = -ux; vy = -uy; } else if (d < b.range * 0.85) { const s = e.id % 2 ? 1 : -1; vx = -uy * s * 0.7; vy = ux * s * 0.7; } } else if (d < e.r + P.r + 6) { vx = vy = 0; }
    if (e.kind === 'swirl') { const s = Math.sin(S.t * 3 + e.ph) * 0.8; vx += -uy * s; vy += ux * s; }
    for (const f of S.enemies) if (f !== e) { const qx = e.x - f.x, qy = e.y - f.y, q = hyp(qx, qy), m = e.r + f.r; if (q < m && q > 0) { vx += qx / q * 1.2; vy += qy / q * 1.2; } }
    const m = Math.max(1, hyp(vx, vy)); e.x += vx / m * b.speed * k * dt; e.y += vy / m * b.speed * k * dt; W.collide(e, e.r);
  }

  // ───── 玩家的魔法 ─────
  const inR = (x, y, r) => S.enemies.filter((e) => e.hp > 0 && e.st !== 'home' && hyp(e.x - x, (e.y - e.size * 0.15) - y) < r + e.r);
  function near(x, y, r, not) { let b = null, bd = r; for (const e of S.enemies) { if (e.hp <= 0 || e.st === 'home' || (not && not.has(e.id))) continue; const d = hyp(e.x - x, e.y - y) - e.r; if (d < bd) { bd = d; b = e; } } return b; }
  // c：{ q 準度 0～1, dx, dy 揮的方向, x, y 圈圈在世界的位置 }
  function cast(pid, id, c, again) {
    const p = S.players.get(pid), g = SG[id]; if (!p || p.hp <= 0 || !g || (g.only && g.only !== p.st.face)) return; const st = p.st, lvS = st.sigils && st.sigils[id] || 1, up = 1 + D.sigilUp * ((st.sigils && st.sigils[id] || 1) - 1);
    const pow = st.atk * (g.mult || 0) * up * (1 + (st.elem[id === 'bolt' ? C(p).elem : g.elem] || 0)) * (0.9 + 0.2 * c.q) * (c.q > 0.72 ? 1 + st.neat : 1) * (again ? 0.6 : 1), rad = (g.r || 0) * st.area * (1 + D.areaUp * ((st.sigils && st.sigils[id] || 1) - 1));
    let aim = near(p.x, p.y, 470), x = p.x, y = p.y; const opt = { elem: g.elem };
    if (g.tier >= 2) { const t = c.x !== undefined ? near(c.x, c.y, 190) : null; if (t) { x = t.x; y = t.y; } else if (aim) { x = aim.x; y = aim.y; } else if (c.x !== undefined) { const d = hyp(c.x - p.x, c.y - p.y), k = Math.min(1, 380 / (d || 1)); x = p.x + (c.x - p.x) * k; y = p.y + (c.y - p.y) * k; } if (g.tier >= 3 && t && c.x !== undefined) { x = (x + c.x) / 2; y = (y + c.y) / 2; } }
    if (g.heal || g.shield || g.buff) { x = p.x; y = p.y; } let pal = p; if (id === 'heal1') { for (const q of live()) if (hyp(q.x - p.x, q.y - p.y) < g.r && q.hp / q.st.maxhp < pal.hp / pal.st.maxhp) pal = q; x = pal.x; y = pal.y; }
    // 小法：往揮的方向找怪，那邊沒有怪才打最近的
    if (g.size === 0 && id !== 'bolt' && (c.dx || c.dy)) { const w = Math.atan2(c.dy, c.dx); let bs = 9; for (const e of S.enemies) { if (e.hp <= 0 || e.st === 'home') continue; const d = hyp(e.x - p.x, e.y - p.y); if (d > 450) continue; const q = Math.atan2(e.y - p.y, e.x - p.x), da = Math.abs(Math.atan2(Math.sin(q - w), Math.cos(q - w))); if (da < 1.15 && da * 0.6 + d / 450 < bs) { bs = da * 0.6 + d / 450; aim = e; } } }
    const ang = aim ? Math.atan2(aim.y - aim.size * 0.2 - p.y + 14, aim.x - p.x) : Math.atan2(p.fy, p.fx);
    emit('cast', { id: pid, sigil: id, x, y, r: rad, q: c.q, again: !!again, to: pal.id });
    const field = (o) => S.fields.push({ id: uid++, x, y, r: rad, t: 0, next: 0, pid, pow, elem: g.elem, tick: g.tick, dur: g.dur, ...o }), fly = (a, o) => S.bolts.push({ id: uid++, x: p.x + Math.cos(a) * 18, y: p.y - 14 + Math.sin(a) * 18, vx: Math.cos(a) * o.v, vy: Math.sin(a) * o.v, pid, pow, elem: g.elem, r: 10, life: 0.75, hit: new Set(), pierce: 0, ...o });
    switch (id) {
      case 'bolt': { let a = ang; if (c.dx !== undefined && (c.dx || c.dy)) { const w = Math.atan2(c.dy, c.dx); let b = null, bs = 9; for (const e of S.enemies) { if (e.hp <= 0 || e.st === 'home') continue; const d = hyp(e.x - p.x, e.y - p.y); if (d > 480) continue; const t = Math.atan2(e.y - e.size * 0.2 - p.y + 14, e.x - p.x), da = Math.abs(Math.atan2(Math.sin(t - w), Math.cos(t - w))); if (da < 0.85 && da + d / 500 < bs) { bs = da + d / 500; b = t; } } a = b ?? (aim ? ang : w); } const n = 1 + st.multi; for (let i = 0; i < n; i++) fly(a + (i - (n - 1) / 2) * 0.17, { v: 640, k: 'bolt', elem: C(p).elem, pow: pow * st.bolt * (i ? 0.75 : 1), pierce: st.pierce, life: 0.8 }); if (st.face === 'sasa' && ++p.swings % 5 === 0) fly(a, { v: 560, k: 'star', elem: 'light', pow: pow * st.bolt * tv(p), boom: 72 * st.area, r: 15, life: 0.85 }); break; }
      case 'fire1': fly(ang, { v: 470, k: 'fire', boom: rad, r: 14, life: 1 }); break;
      case 'ice1': fly(ang, { v: 720, k: 'ice', pierce: 99, r: 15, slow: 2.4, life: 0.75 }); break;
      case 'zap1': { const done = new Set(); let fx = p.x, fy = p.y - 16, from = { x: p.x, y: p.y }, n = 0; for (; n < g.chain + (st.sigils && st.sigils[id] > 2 ? 1 : 0); n++) { const e = !n && aim ? aim : near(from.x, from.y, n ? 210 : 420, done); if (!e) break; done.add(e.id); const ey = e.y - e.size * 0.4; emit('zap', { x: fx, y: fy, x2: e.x, y2: ey }); fx = e.x; fy = ey; from = e; hurtEnemy(e, pow * (1 - n * 0.12), pid, opt); } if (!n) emit('zap', { x: fx, y: fy, x2: fx + p.fx * 150, y2: fy + p.fy * 150 }); break; }
      case 'wind1': for (const e of inR(p.x, p.y, rad)) { const a = Math.atan2(e.y - p.y, e.x - p.x); hurtEnemy(e, pow, pid, { ...opt, kx: Math.cos(a) * 620, ky: Math.sin(a) * 620 }); if (e.st === 'wind' && !e.lord) { e.st = 'chase'; e.cool = 1; } } S.shots = S.shots.filter((s) => hyp(s.x - p.x, s.y - p.y) > rad); break;
      case 'heal1': heal(pal, pal.st.maxhp * g.heal * up * st.heal); break;
      case 'might': case 'swift': buff(p, g, lvS); break;
      case 'feast': buff(p, g, lvS); field({ k: 'heal', pow: g.heal * up * st.heal }); break;
      case 'hexlife': buff(p, g, lvS); for (const q of live()) if (hyp(q.x - p.x, q.y - p.y) < 720) { heal(q, q.st.maxhp * g.healAll * up * st.heal); q.shield = Math.max(q.shield, st.maxhp * g.shield * up * st.heal); q.shieldT = 9; emit('shield', { id: q.id }); } later(g.delay, () => { emit('boom', { x, y, r: rad, elem: 'life', big: true, grand: true }); for (const e of inR(x, y, rad)) hurtEnemy(e, pow, pid, opt); }); break;
      case 'earth1': shock(p, rad, pow, 'earth', 380); p.shield = Math.max(p.shield, st.maxhp * g.shield * up); p.shieldT = 4; emit('shield', { id: p.id }); break;
      case 'earth2': case 'earth3': for (let i = 0; i < g.hits; i++) later(0.2 + i * 0.32, () => { emit('quake', { x, y, r: rad }); for (const e of inR(x, y, rad)) hurtEnemy(e, pow, pid, { ...opt, stun: g.stun }); }); break;
      case 'light1': for (let i = 0; i < g.n; i++) fly(ang + (i - (g.n - 1) / 2) * 0.3, { v: 470, k: 'star', boom: rad, r: 11, life: 0.7 }); break;
      case 'fire2': field({ k: 'fire' }); break;
      case 'hexfire': later(g.delay, () => { emit('boom', { x, y, r: rad, elem: 'fire', big: true, grand: true }); for (const e of inR(x, y, rad)) hurtEnemy(e, pow, pid, opt); field({ k: 'fire', pow: pow * 0.05 }); }); break;
      case 'hexice': later(0.5, () => { for (const e of inR(x, y, rad)) hurtEnemy(e, pow * 0.15, pid, { ...opt, freeze: g.freeze }); emit('boom', { x, y, r: rad, elem: 'ice' }); }); later(2.3, () => { emit('boom', { x, y, r: rad, elem: 'ice', big: true, grand: true }); for (const e of inR(x, y, rad)) hurtEnemy(e, pow * 0.85, pid, opt); }); break;
      case 'ice2': later(0.25, () => { for (const e of inR(x, y, rad)) hurtEnemy(e, pow, pid, { ...opt, freeze: g.freeze * (1 + (st.elem.ice || 0) * 0.5) }); emit('boom', { x, y, r: rad, elem: 'ice' }); }); break;
      case 'zap2': case 'storm3': case 'hexzap': for (let i = 0; i < g.hits; i++) later(0.2 + i * (id === 'zap2' ? 0.16 : 0.13), () => { const L = inR(x, y, rad), e = L[Math.floor(R() * L.length)], a = R() * TAU, d = Math.sqrt(R()) * rad, bx = e ? e.x : x + Math.cos(a) * d, by = e ? e.y : y + Math.sin(a) * d; emit('strike', { x: bx, y: by, big: id !== 'zap2' }); for (const q of inR(bx, by, id === 'zap2' ? 44 : id === 'hexzap' ? 78 : 62)) hurtEnemy(q, pow, pid, opt); }); break;
      case 'wind2': case 'wind3': field({ k: 'wind', move: 130 }); break;
      case 'ward': for (const q of live()) if (hyp(q.x - p.x, q.y - p.y) < rad) { q.shield = p.st.maxhp * g.shield * up * st.heal; q.shieldT = 9; emit('shield', { id: q.id }); } break;
      case 'heal2': field({ k: 'heal', pow: g.heal * up * st.heal }); break;
      case 'ice3': field({ k: 'blizzard' }); break;
      case 'meteor': later(g.delay, () => { emit('boom', { x, y, r: rad, elem: 'fire', big: true }); for (const e of inR(x, y, rad)) { const d = hyp(e.x - x, e.y - y), a = Math.atan2(e.y - y, e.x - x); hurtEnemy(e, pow * (d < rad * 0.5 ? 1 : 0.65), pid, { ...opt, kx: Math.cos(a) * 480, ky: Math.sin(a) * 480 }); } }); break;
      case 'light2': case 'star3': case 'grand': if (id === 'grand') later(5, () => { emit('boom', { x, y, r: rad, elem: 'light', big: true, grand: true }); for (const e of inR(x, y, rad)) hurtEnemy(e, pow * 4, pid, opt); }); for (let i = 0; i < g.hits; i++) later(0.3 + i * 0.14, () => { const L = inR(x, y, rad), e = L.length && R() < 0.8 ? L[Math.floor(R() * L.length)] : null, a = R() * TAU, d = Math.sqrt(R()) * rad, bx = e ? e.x : x + Math.cos(a) * d, by = e ? e.y : y + Math.sin(a) * d; emit('star', { x: bx, y: by }); later(0.32, () => { emit('boom', { x: bx, y: by, r: 66, elem: 'light', small: true }); for (const q of inR(bx, by, 66)) hurtEnemy(q, pow, pid, opt); }); }); break;
    }
    if (!again && g.tier && st.echo && R() < st.echo) later(0.45, () => cast(pid, id, c, true));
  }

  function step(dt) {
    S.t += dt; const L = live();
    for (const t of S.timers.slice()) { t.t -= dt; if (t.t <= 0) { t.t = 1e9; t.f(); } } S.timers = S.timers.filter((t) => t.t < 1e8);
    for (const p of S.players.values()) {
      p.cd -= dt; p.safe -= dt; p.boost -= dt; p.haste -= dt; p.swift -= dt; p.shockT = (p.shockT || 0) - dt; p.leechT = (p.leechT || 0) - dt; if (p.near) p.near = Math.max(0, p.near - dt); if (p.shieldT > 0) { p.shieldT -= dt; if (p.shieldT <= 0) p.shield = 0; }
      if (p.hp <= 0) { p.dead -= dt; if (p.dead <= 0) { p.x = CAMP.x; p.y = CAMP.y + 95; p.hp = p.st.maxhp; p.safe = 2; emit('back', { id: p.id }); } continue; }
      if (p.remote) { if (p.dodge > 0) p.dodge -= dt; }
      else if (p.dodge > 0) { p.dodge -= dt; p.x += p.fx * P.dodge.speed * dt; p.y += p.fy * P.dodge.speed * dt; W.collide(p, P.r * 0.7); }
      else { const m = hyp(p.mx, p.my); if (m > 0.05) { const k = Math.min(1, m) / m * P.speed * p.st.speed * (p.haste > 0 ? 1.25 : 1) * (p.swift > 0 ? 1 + D.buff.speed : 1); p.x += p.mx * k * dt; p.y += p.my * k * dt; p.fx = p.mx / m; p.fy = p.my / m; W.collide(p, P.r); } }
      if (hyp(p.x - CAMP.x, p.y - CAMP.y) < CAMP.r && p.hp < p.st.maxhp) p.hp = Math.min(p.st.maxhp, p.hp + p.st.maxhp * P.regenCamp * dt);
    }
    // 出怪：有人靠近才生，沒人就收起來
    for (const k of packs) {
      const d = Math.min(9999, ...L.map((p) => hyp(p.x - k.x, p.y - k.y))); if (k.wait > 0) k.wait -= dt;
      if (!k.alive && k.wait <= 0 && d < 950 && (d > 420 || S.t < 3)) { const rare = k.rare < D.eliteChance * 2; for (let i = 0; i < k.n; i++) { const a = i / k.n * TAU + k.id, o = 26 + 34 * (i % 2); spawn(k.mob[i], k.lv, k.x + Math.cos(a) * o, k.y + Math.sin(a) * o, { pack: k.id, elite: k.camp ? i < 2 : rare && i === 0, tiny: k.tiny }); k.alive++; } }
      if (k.alive && d > 1250) { S.enemies = S.enemies.filter((e) => e.pack !== k.id); k.alive = 0; }
    }
    for (const l of lords) { if (l.wait > 0) l.wait -= dt; const h = LAIR[l.k], d = Math.min(9999, ...L.map((p) => hyp(p.x - h.x, p.y - h.y))); if (!l.alive && l.wait <= 0 && d < 1000) { const e = spawn(l.k, D.lords[l.k].lv, h.x, h.y); l.alive = e.id; if (e.world) emit('worldUp', { e }); } }
    for (const e of S.enemies) if (e.hp > 0) stepEnemy(e, dt);
    for (const e of S.enemies) if (e.hp <= 0) { if (e.pack >= 0) { const k = packs[e.pack]; if (--k.alive <= 0) { k.alive = 0; k.wait = D.packRespawn; } } if (e.lord) { const l = lords.find((q) => q.k === e.kind); l.alive = false; l.wait = e.world ? D.worldRespawn : D.lordRespawn; S.shots = []; S.fields = S.fields.filter((f) => !f.foe); for (const m of S.enemies) if (m.own === e.id && m.hp > 0) { m.hp = 0; m.gone = true; emit('poof', { e: m }); } } }
    S.enemies = S.enemies.filter((e) => e.hp > 0);
    for (const b of S.bolts) {
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      for (const e of S.enemies) { if (b.life <= 0) break; if (e.hp <= 0 || b.hit.has(e.id) || e.st === 'home' || hyp(e.x - b.x, e.y - e.size * 0.22 - b.y) > e.r + b.r + 6) continue; b.hit.add(e.id); const v = hyp(b.vx, b.vy); if (b.boom) { b.life = 0; break; } hurtEnemy(e, b.pow, b.pid, { elem: b.elem, slow: b.slow, kx: b.vx / v * 130, ky: b.vy / v * 130 }); if (b.pierce-- <= 0) b.life = 0; }
      if (b.life <= 0 && b.boom) { emit('boom', { x: b.x, y: b.y, r: b.boom, elem: b.elem, small: true }); for (const e of inR(b.x, b.y, b.boom)) hurtEnemy(e, b.pow, b.pid, { elem: b.elem, kx: b.vx * 0.3, ky: b.vy * 0.3 }); }
    } S.bolts = S.bolts.filter((b) => b.life > 0);
    for (const s of S.shots) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; if (W.blocked(s.x, s.y + 12)) { s.life = 0; emit('puff', { x: s.x, y: s.y }); continue; } for (const p of L) if (p.hp > 0 && hyp(p.x - s.x, p.y - 14 - s.y) < P.r * 0.72 + s.r) { if (hurtPlayer(p, s.dmg, s)) s.life = 0; } } S.shots = S.shots.filter((s) => s.life > 0);
    for (const f of S.fields) {
      f.t += dt;
      if (f.k === 'warn') { if (f.own) { const e = S.enemies.find((q) => q.id === f.own); if (!e || (e.freeze > 0 && !e.lord)) { f.t = 99; continue; } } if (f.t >= f.dur) { emit(f.bolt ? 'strike' : 'slam', { x: f.x, y: f.y, r: f.r, foe: true }); for (const p of L) if (p.hp > 0 && hyp(p.x - f.x, p.y - f.y) < f.r + P.r * 0.4) hurtPlayer(p, f.dmg, f); } continue; }
      if (f.k === 'line') continue; if (f.follow) { const p = S.players.get(f.follow); if (!p || p.hp <= 0) { f.t = 99; continue; } f.x = p.x; f.y = p.y; }
      if (f.k === 'wind') { const e = near(f.x, f.y, 420); if (e) { const d = hyp(e.x - f.x, e.y - f.y) || 1, m = Math.min(d, f.move * dt); f.x += (e.x - f.x) / d * m; f.y += (e.y - f.y) / d * m; } for (const q of inR(f.x, f.y, f.r * 1.5)) if (!q.lord) { const d = hyp(f.x - q.x, f.y - q.y) || 1; q.x += (f.x - q.x) / d * 95 * dt; q.y += (f.y - q.y) / d * 95 * dt; } }
      if (f.t >= f.next) { f.next += f.tick; if (f.k === 'heal') { for (const p of L) if (hyp(p.x - f.x, p.y - f.y) < f.r) heal(p, p.st.maxhp * f.pow); } else for (const e of inR(f.x, f.y, f.r)) { hurtEnemy(e, f.pow, f.pid, { elem: f.elem, dot: true, ult: f.ult, slow: f.k === 'blizzard' ? 1 : 0 }); if (f.k === 'fire') e.burn = 1; } }
    } S.fields = S.fields.filter((f) => f.t < f.dur);
  }
  // 故事要用的怪：守陣的小怪一隻一隻來；大王剛被朋友打倒過，還沒打的人走到了就快點再出現。連線時由房主這邊出怪
  function want(pid, id, left = 1) {
    const p = S.players.get(pid); if (!p || p.hp <= 0) return; const l = lords.find((q) => q.k === id); if (l) { const h = LAIR[id]; if (!l.alive && hyp(p.x - h.x, p.y - h.y) < 1000) l.wait = Math.min(l.wait, 5); return; }
    const g = id === 'guard' && D.story && D.story.chapters.flatMap((c) => c.steps).find((s) => s.t === 'guard'); if (!g || hyp(p.x - g.x, p.y - g.y) > g.r + 60 || S.enemies.filter((e) => e.guard0).length >= Math.min(5, left)) return;
    const a = Math.random() * TAU, e = spawn(g.mob[Math.floor(Math.random() * g.mob.length)], g.lv, g.x + Math.cos(a) * g.r, g.y + Math.sin(a) * g.r * 0.8); e.guard0 = true; e.st = 'chase'; e.aggro = pid; emit('poof', { e });
  }
  return { S, want, ult, addPlayer, removePlayer: (id) => S.players.delete(id), setStats, dodge, cast, step, spawn, heal: (id, n) => { const p = S.players.get(id); if (p) heal(p, n); }, near, hurtPlayer, drain: () => S.ev.splice(0), lordWait: (k) => lords.find((l) => l.k === k).wait, lords, packs };
}
