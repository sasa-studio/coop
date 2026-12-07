// 沙沙好朋友格鬥：戰鬥引擎（純邏輯，不碰畫面，node 測試可以直接跑）
// 場地座標：x 0～W（左右兩側沒有欄杆，會被推下去），y 0～D（前後是牆），z 是高度。
// 所有數值來自 data/fighters.json，程式裡不寫死角色數值。
// 勝負：只有打出場外（老闆 2026-12-06 定案）。挨打累積失衡值，越高飛越遠。
import { Ease } from './feel.js';

export const W = 1200, D = 360;
export const STEP = 1 / 120;           // 固定步長，畫面掉幀也一樣

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 跟 Unity C# 版逐格一致：只用 + - * / 和 sqrt（IEEE 保證兩邊結果相同），不用 hypot、exp
export const len = (x, y) => Math.sqrt(x * x + y * y);
const BUTTONS = ['attack', 'skill1', 'skill2', 'ult', 'jump'];

export function emptyInput() { return { mx: 0, my: 0, attack: false, skill1: false, skill2: false, ult: false, jump: false }; }

// data = fighters.json 的內容；picks = ['sasa','hulu']
export function createMatch(data, picks, seed = 1) {
  const G = {
    data, rules: data.rules, picks: picks.slice(), rnd: mulberry32(seed),
    t: 0, roundT: data.rules.roundTime, round: 1, wins: [0, 0],
    fighters: [], projs: [], waves: [], drops: [], events: [],
    hitstop: 0, state: 'intro', stateT: 1.2, roundWinner: -1, matchWinner: -1,
  };
  G.fighters = picks.map((id, side) => makeFighter(G, id, side));
  resetRound(G);
  return G;
}

function makeFighter(G, id, side) {
  const def = G.data.fighters[id];
  if (!def) throw new Error('找不到角色：' + id);
  return { id, side, def, r: def.radius, input: emptyInput(), prev: emptyInput(), buf: null };
}

function resetRound(G) {
  G.projs = []; G.waves = []; G.drops = []; G.roundT = G.rules.roundTime; G.roundWinner = -1;
  for (const f of G.fighters) {
    Object.assign(f, {
      x: f.side === 0 ? W * 0.3 : W * 0.7, y: D / 2, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, ky: 0,
      face: f.side === 0 ? 1 : -1, imb: 0, energy: 0, air: false, jumpsLeft: f.def.airJumps,
      act: null, stun: 0, inv: 0, cd: { skill1: 0, skill2: 0 }, boostT: 0, smokeT: 0,
      grabbedBy: null, falling: false, ko: false, koKind: null, buf: null, lastHitBy: null,
    });
  }
}

export function opponent(G, f) { return G.fighters[1 - f.side]; }
function emit(G, type, o) { G.events.push(Object.assign({ type, t: G.t }, o)); }
export function onGround(x) { return x >= 0 && x <= W; }
export function canAct(f) { return !f.ko && !f.act && f.stun <= 0 && !f.grabbedBy; }
// 失衡值越高飛越遠（打出場外才算贏）；重的角色飛得比較近
export function knockbackScale(G, f) { return (1 + G.rules.imbalanceKnockback * f.imb / 100) / f.def.weight; }

// ---------- 主迴圈 ----------
export function step(G, dt = STEP) {
  G.t += dt;
  // 打擊停頓中也要收按鍵，不然停頓那幾幀按的會被吃掉
  for (const f of G.fighters) readButtons(G, f, G.state === 'fight');
  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  if (G.state === 'intro') { G.stateT -= dt; if (G.stateT <= 0) { G.state = 'fight'; emit(G, 'fight', {}); } }
  else if (G.state === 'roundEnd') {
    G.stateT -= dt;
    if (G.stateT <= 0) {
      if (G.wins[0] >= G.rules.roundsToWin || G.wins[1] >= G.rules.roundsToWin) { G.state = 'matchEnd'; G.matchWinner = G.wins[0] > G.wins[1] ? 0 : 1; emit(G, 'matchEnd', { side: G.matchWinner }); }
      else { G.round++; resetRound(G); G.state = 'intro'; G.stateT = 1.2; emit(G, 'round', { round: G.round }); }
    }
  }
  const fighting = G.state === 'fight';
  if (fighting) { G.roundT -= dt; if (G.roundT <= 0) { G.roundT = 0; timeUp(G); } }
  for (const f of G.fighters) updateFighter(G, f, dt, fighting);
  separate(G);
  updateProjs(G, dt); updateWaves(G, dt); updateDrops(G, dt);
  if (G.state === 'fight') checkKo(G);
}

function readButtons(G, f, fighting) {
  const i = f.input, p = f.prev;
  // 預輸入：動作快結束、頓幀中、落地前先按的都記住 inputBuffer 秒，能動的第一幀就出
  if (fighting) for (const b of BUTTONS) if (i[b] && !p[b]) f.buf = { b, t: G.rules.inputBuffer };
  f.prev = Object.assign({}, i);
}

function updateFighter(G, f, dt, fighting) {
  f.stun -= dt; f.inv -= dt; f.boostT -= dt; f.smokeT -= dt;
  f.cd.skill1 -= dt; f.cd.skill2 -= dt;
  if (f.buf) { f.buf.t -= dt; if (f.buf.t <= 0) f.buf = null; }
  const foe = opponent(G, f);

  if (f.grabbedBy) { holdGrab(G, f, dt); return; }

  // 開始動作
  if (fighting && f.buf && !f.ko) {
    const b = f.buf.b;
    if (b === 'jump') { if (tryJump(G, f)) f.buf = null; }
    else if (canAct(f) && tryMove(G, f, b)) f.buf = null;
  }
  // 面向：沒在出招時自動看向對手
  if (!f.act && !f.ko && Math.abs(foe.x - f.x) > 4) f.face = foe.x > f.x ? 1 : -1;

  // 移動
  const mv = fighting && !f.ko && f.stun <= 0 && !f.grabbedBy;
  let factor = 1;
  if (f.act) factor = f.act.move.kind === 'spin' && f.act.phase === 'active' ? f.act.move.moveFactor : 0.15;
  const sp = f.def.speed * (f.boostT > 0 ? f.def.moves.skill2.speedBoost || 1 : 1) * factor;
  let ix = mv ? f.input.mx : 0, iy = mv ? f.input.my : 0; const il = len(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  const grip = f.air ? 7 : 18, k = Math.min(1, dt * grip);
  f.vx += (ix * sp - f.vx) * k; f.vy += (iy * sp * 0.75 - f.vy) * k;
  const kd = 1 - (f.air ? 1.2 : 6) * dt; f.kx *= kd; f.ky *= kd;   // 擊退衰減
  f.x += (f.vx + f.kx) * dt; f.y += (f.vy + f.ky) * dt;
  f.y = clamp(f.y, f.r * 0.5, D - f.r * 0.5);
  if (f.ky !== 0 && (f.y <= f.r * 0.5 || f.y >= D - f.r * 0.5)) f.ky *= -0.4;   // 撞牆反彈一點
  // 自己走不會掉下去：沒被打飛時邊緣會停住；在地上滑出去但力道不夠，也會在邊緣踩住
  // 已經被打飛到場外（超出邊緣 edgeSnap 以上）就不會被瞬間拉回來，要靠空中跳飛回來
  const off = f.x < 0 ? -f.x : f.x - W;
  if (!f.falling && off > 0 && off < G.rules.edgeSnap && (f.stun <= 0 || (!f.air && Math.abs(f.kx) < G.rules.edgeHoldSpeed))) {
    if (f.stun > 0) emit(G, 'teeter', { side: f.side }); f.x = clamp(f.x, 0, W); f.kx = 0;
  }

  // 重力與落地
  f.vz -= G.rules.gravity * dt; f.z += f.vz * dt;
  if (f.z <= 0) {
    if (onGround(f.x) && !f.falling && f.z < -40) {
      // 從台子下面飛回來：撞到沙台側面，推回場外（不會從台底穿上去）
      f.x = f.x < W / 2 ? -1 : W + 1; f.kx = 0; f.vx = 0; f.air = true;
    } else if (onGround(f.x) && !f.falling) {
      if (f.air) { emit(G, 'land', { side: f.side, hard: f.vz < -700 }); f.air = false; f.jumpsLeft = f.def.airJumps; }
      f.z = 0; if (f.vz < 0) f.vz = 0;
    } else if (!f.falling && f.z < -40 && f.vz < 0) { f.falling = true; f.air = true; emit(G, 'falling', { side: f.side }); }
    else f.air = true;
  } else f.air = true;

  if (f.act) updateAct(G, f, dt);
}

function tryJump(G, f) {
  if (f.ko || f.stun > 0 || f.grabbedBy) return false;
  // 往下掉時還沒太深、還有空中跳：可以跳回來（救場）
  if (f.falling) {
    if (f.z < -G.rules.recoverDepth || f.jumpsLeft <= 0) return false;
    f.falling = false; f.jumpsLeft--; f.vz = f.def.jump * 0.85; f.act = null; emit(G, 'jump', { side: f.side, air: true, recover: true }); return true;
  }
  if (f.act && f.act.move.kind !== 'spin') return false;
  if (!f.air) { f.vz = f.def.jump; f.air = true; emit(G, 'jump', { side: f.side, air: false }); return true; }
  if (f.jumpsLeft > 0) { f.jumpsLeft--; f.vz = f.def.jump * 0.85; emit(G, 'jump', { side: f.side, air: true }); return true; }
  return false;
}

function tryMove(G, f, key) {
  const m = f.def.moves[key]; if (!m) return false;
  if (key === 'skill1' || key === 'skill2') { if (f.cd[key] > 0) return false; f.cd[key] = m.cooldown; }
  if (key === 'ult') { if (f.energy < 100) return false; f.energy = 0; emit(G, 'ult', { side: f.side, name: m.name }); }
  f.act = { key, move: m, t: 0, phase: 'startup', hit: false, tickT: 0, ticks: 0, target: null };
  emit(G, 'move', { side: f.side, key, name: m.name, kind: m.kind });
  return true;
}

function updateAct(G, f, dt) {
  const a = f.act, m = a.move; a.t += dt;
  if (a.phase === 'startup' && a.t >= m.startup) { a.phase = 'active'; a.t = 0; activate(G, f, a); }
  if (!f.act) return;
  if (a.phase === 'active') {
    activeTick(G, f, a, dt);
    if (!f.act) return;
    if (a.t >= m.active) { a.phase = 'recovery'; a.t = 0; if (m.kind === 'spin') spinFinisher(G, f, a); }
  }
  if (a.phase === 'recovery' && a.t >= m.recovery) f.act = null;
}

function activate(G, f, a) {
  const m = a.move, foe = opponent(G, f);
  switch (m.kind) {
    case 'projectile':
      G.projs.push({ owner: f.side, x: f.x + f.face * (f.r + 10), y: f.y, z: f.z + 30 * f.def.scale, vx: f.face * m.projSpeed, r: m.projRadius, left: m.range, move: m, spin: 0 });
      emit(G, 'proj', { side: f.side }); break;
    case 'wave':
      G.waves.push({ owner: f.side, x: f.x, y: f.y, t: 0, move: m, hit: false });
      emit(G, 'wave', { side: f.side, x: f.x, y: f.y }); G.hitstop = Math.max(G.hitstop, 0.04); break;
    case 'smoke':
      f.inv = m.invuln; f.boostT = m.boostTime; f.smokeT = m.invuln; emit(G, 'smoke', { side: f.side, x: f.x, y: f.y }); break;
    case 'drop': {
      const tx = clamp(foe.x, 0, W), ty = foe.y;
      G.drops.push({ owner: f.side, x: tx, y: ty, t: 0, move: m, done: false });
      emit(G, 'dropMark', { side: f.side, x: tx, y: ty }); break;
    }
    case 'spin': emit(G, 'spin', { side: f.side }); break;
  }
}

function activeTick(G, f, a, dt) {
  const m = a.move, foe = opponent(G, f);
  if ((m.kind === 'melee' || m.kind === 'grab') && !a.hit) {
    const hx = f.x + f.face * m.reach, hy = f.y;
    if (overlaps(foe, hx, hy, f.z, m.hitRadius)) {
      a.hit = true;
      if (m.kind === 'grab') startGrab(G, f, foe, m);
      else hit(G, f, foe, m, f.face);
    }
  }
  if (m.kind === 'spin') {
    a.tickT -= dt;
    if (a.tickT <= 0) { a.tickT = m.tick; if (overlaps(foe, f.x, f.y, f.z, m.radius)) hit(G, f, foe, m, Math.sign(foe.x - f.x) || f.face); }
  }
}
function spinFinisher(G, f, a) {
  const m = a.move, foe = opponent(G, f);
  if (overlaps(foe, f.x, f.y, f.z, m.radius * 1.1)) hit(G, f, foe, Object.assign({}, m, { damage: m.finisherDamage, knockback: m.finisherKnockback, lift: m.lift * 2, big: true }), Math.sign(foe.x - f.x) || f.face);
}

function overlaps(t, x, y, z, rad) {
  if (t.ko || t.grabbedBy) return false;
  const dx = t.x - x, dy = (t.y - y) * 1.3;   // 前後深度判定稍嚴，看起來沒碰到就不算
  return len(dx, dy) < rad + t.r && Math.abs(t.z - z) < 70 * t.def.scale;
}

// ---------- 受擊 ----------
export function hit(G, att, def, m, dirX) {
  if (def.ko || G.state !== 'fight') return false;
  if (def.inv > 0) { emit(G, 'dodge', { side: def.side }); return false; }
  // 大絕有霸體；有 armor 的招式在出招中被小招打到不會中斷（呼嚕的熊掌）
  const armored = def.act && (def.act.key === 'ult' || (def.act.move.armor && m.damage < def.act.move.armor && def.act.phase !== 'recovery'));
  const ks = knockbackScale(G, def);   // 用挨打前的失衡值算，這一下的傷害下一下才生效
  def.imb = Math.min(G.rules.imbalanceMax, def.imb + m.damage * G.rules.imbalancePerDamage);
  let dx = def.x - att.x, dy = def.y - att.y; const l = len(dx, dy) || 1;
  dx /= l; dy /= l; if (Math.abs(dx) < 0.35) { dx = dirX * 0.8; dy *= 0.6; }
  const kb = m.knockback * ks;
  const kbMul = armored ? 0.25 : 1;
  def.kx = dx * kb * kbMul; def.ky = dy * kb * 0.5 * kbMul;
  if (!armored) { def.vz = Math.max(def.vz, (m.lift || 0) * Math.sqrt(ks)); def.air = def.air || def.vz > 0; def.stun = (0.12 + kb / 1700) / Math.sqrt(def.def.weight); def.act = null; }
  def.lastHitBy = att.side;
  att.energy = Math.min(100, att.energy + G.rules.energyPerHitDealt);
  def.energy = Math.min(100, def.energy + G.rules.energyPerHitTaken);
  // 頓幀：力道越大停越久；可能打出場的重擊停最久，給玩家看清楚
  const launch = kb * kbMul, smash = !armored && launch >= G.rules.smashKnockback;
  const big = !!m.big || m.damage >= 12 || smash;
  const hs = smash ? G.rules.hitstopSmash : clamp(G.rules.hitstopBase + launch * G.rules.hitstopPerKnockback, G.rules.hitstopBase, G.rules.hitstopMax);
  G.hitstop = Math.max(G.hitstop, hs);
  emit(G, 'hit', { side: def.side, by: att.side, x: def.x, y: def.y, z: def.z + 40 * def.def.scale, damage: m.damage, imb: def.imb, big, smash, hitstop: hs, dir: Math.sign(dx) || dirX });
  return true;
}

function startGrab(G, att, def, m) {
  if (def.inv > 0) { emit(G, 'dodge', { side: def.side }); return; }
  def.grabbedBy = { side: att.side, t: m.hold, move: m }; def.act = null; def.vx = def.vy = def.kx = def.ky = 0;
  att.act.phase = 'active'; att.act.t = -m.hold;   // 抱住期間呼嚕停在動作裡
  emit(G, 'grab', { side: def.side, by: att.side });
}
function holdGrab(G, f, dt) {
  const g = f.grabbedBy, att = G.fighters[g.side];
  f.x = att.x + att.face * (att.r + f.r * 0.6); f.y = att.y; f.z = 30; f.vz = 0;
  g.t -= dt;
  if (g.t <= 0 || att.ko) {
    f.grabbedBy = null; f.z = 30;
    hit(G, att, f, Object.assign({}, g.move, { big: true }), att.face);
    emit(G, 'throw', { side: f.side, by: att.side });
  }
}

// ---------- 飛行物 ----------
function updateProjs(G, dt) {
  for (const p of G.projs) {
    const step = p.vx * dt; p.x += step; p.left -= Math.abs(step); p.spin += dt * 14;
    const t = G.fighters[1 - p.owner];
    if (overlaps(t, p.x, p.y, p.z - 30 * t.def.scale, p.r)) {
      if (t.inv > 0) { emit(G, 'dodge', { side: t.side }); p.left = 0; }
      else { hit(G, G.fighters[p.owner], t, p.move, Math.sign(p.vx)); p.left = 0; emit(G, 'projHit', { x: p.x, y: p.y, z: p.z }); }
    }
  }
  G.projs = G.projs.filter((p) => p.left > 0 && p.x > -200 && p.x < W + 200);
}
function updateWaves(G, dt) {
  for (const w of G.waves) {
    w.t += dt; const m = w.move, k = Math.min(1, w.t / m.active), cur = m.radius * Ease.outCubic(k);
    const t = G.fighters[1 - w.owner];
    if (!w.hit && !t.ko) {
      const d = len(t.x - w.x, (t.y - w.y) * 1.3);
      if (Math.abs(d - cur) < m.thickness / 2 + t.r * 0.5) {
        if (t.z > m.jumpClear) { if (!w.cleared) { w.cleared = true; emit(G, 'jumpedOver', { side: t.side }); } }
        else { w.hit = true; hit(G, G.fighters[w.owner], t, m, Math.sign(t.x - w.x) || 1); }
      }
    }
  }
  G.waves = G.waves.filter((w) => w.t < w.move.active);
}
function updateDrops(G, dt) {
  for (const d of G.drops) {
    d.t += dt;
    if (!d.done && d.t >= d.move.delay) {
      d.done = true; emit(G, 'drop', { side: d.owner, x: d.x, y: d.y });
      const t = G.fighters[1 - d.owner];
      if (overlaps(t, d.x, d.y, 0, d.move.radius) && t.z < 120) hit(G, G.fighters[d.owner], t, Object.assign({}, d.move, { big: true }), Math.sign(t.x - d.x) || 1);
    }
  }
  G.drops = G.drops.filter((d) => d.t < d.move.delay + 0.6);
}

function separate(G) {
  const [a, b] = G.fighters;
  if (a.ko || b.ko || a.grabbedBy || b.grabbedBy || Math.abs(a.z - b.z) > 60) return;
  const dx = b.x - a.x, dy = b.y - a.y, d = len(dx, dy) || 1, ov = a.r + b.r - d;
  if (ov <= 0) return;
  const wa = b.def.weight / (a.def.weight + b.def.weight), wb = 1 - wa;
  a.x -= dx / d * ov * wa; a.y -= dy / d * ov * wa; b.x += dx / d * ov * wb; b.y += dy / d * ov * wb;
}

// ---------- 勝負 ----------
function checkKo(G) {
  for (const f of G.fighters) {
    if (f.ko) continue;
    if (f.falling && f.z < -G.rules.fallKoDepth) { f.ko = true; f.koKind = 'ringout'; }
    if (f.ko) { f.act = null; emit(G, 'ko', { side: f.side, kind: f.koKind }); endRound(G, 1 - f.side); return; }
  }
}
function timeUp(G) {
  // 時間到：失衡值低的（比較站得穩）贏，一樣就平手
  const [a, b] = G.fighters;
  emit(G, 'timeUp', {});
  endRound(G, Math.abs(a.imb - b.imb) < 1e-6 ? -1 : a.imb < b.imb ? 0 : 1);
}
function endRound(G, winner) {
  G.state = 'roundEnd'; G.stateT = 2.4; G.roundWinner = winner;
  if (winner >= 0) G.wins[winner]++;
  for (const f of G.fighters) f.act = null;
  G.hitstop = Math.max(G.hitstop, 0.25);
  emit(G, 'roundEnd', { winner });
}
