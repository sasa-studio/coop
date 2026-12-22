// 電腦對手：照角色個性打（沙沙愛跑位丟沙球，呼嚕愛貼身抱摔）
import { W, D, opponent, canAct, len } from './engine.js';

const CORNER = 230;   // 背後離場邊不到這個距離＝被逼到邊上
const CHASE = 90;     // 連打時對手被打退、超出攻擊範圍這麼多以內還會踏步追上去

export const DIFF = {
  // grab＝用抓技的意願（抓技是呼嚕最強的出場手段，簡單難度少用，新手才打得贏）
  // dodgeBall＝跳過飛行道具（沙球）的意願；簡單難度不會躲
  // chain＝普攻打完、對手還在攻擊範圍內就馬上再接一下的機率（真人會連按；出招快的沙沙因此打得到比較多下）
  // dodgeDrop＝看到天上掉東西的紅圈會不會走開
  easy: { react: 0.7, aggression: 0.22, jumpWave: 0.65, grab: 0.05, dodgeBall: 0, chain: 0.75, dodgeDrop: 0.95, wave: 0.2, shoot: 0.45, retreat: 0.1, escape: 0.65, dodgeArmor: 0 },
  normal: { react: 0.32, aggression: 0.6, jumpWave: 0.8, grab: 0.65, dodgeBall: 0.35, chain: 0.7, dodgeDrop: 0.85, wave: 1, shoot: 0.6, retreat: 0.4, escape: 0.875, dodgeArmor: 0.6 },
  hard: { react: 0.22, aggression: 0.85, jumpWave: 0.9, grab: 1, dodgeBall: 0.75, chain: 0.85, dodgeDrop: 1, wave: 1, shoot: 0.7, retreat: 0.4, escape: 0.94, dodgeArmor: 0.81 },
};

// 震波還要幾秒打到 f（已經過了或打不到回傳 -1）；跟引擎 updateWaves 同一個公式，每 1/60 秒往後看
export function waveArrival(w, f) {
  const m = w.move, dist = len(f.x - w.x, (f.y - w.y) * 1.3), band = m.thickness / 2 + f.r * 0.5;
  for (let t = w.t; t <= m.active; t += 1 / 60) {
    const k = Math.min(1, t / m.active), u = 1 - k, cur = m.radius * (1 - u * u * u);
    if (Math.abs(dist - cur) < band) return t - w.t;
    if (cur > dist + band) return -1;
  }
  return -1;
}

export function makeAi(level = 'normal') { return { d: DIFF[level] || DIFF.normal, think: 0, plan: null, strafe: 1, out: null }; }

export function aiInput(G, f, ai, dt) {
  const foe = opponent(G, f), rnd = G.rnd, d = ai.d;
  const out = { mx: 0, my: 0, attack: false, skill1: false, skill2: false, ult: false, jump: false };
  if (G.state !== 'fight' || f.ko) return out;
  const dx = foe.x - f.x, dy = foe.y - f.y, dist = len(dx, dy);
  const m = f.def.moves;
  const back = dx >= 0 ? f.x : W - f.x;   // 背後（遠離對手那一側）離場邊多遠
  // 躲震波：每道波決定一次要不要躲（jumpWave 機率），然後算波什麼時候到腳下，在 lead 秒前起跳
  // 反應慢的難度 lead 誤差大，太早跳會在波到之前落地、太晚跳會被打到，像真人一樣會失手
  if (!ai.waves) ai.waves = new Map();
  for (const w of G.waves) {
    if (w.owner === f.side) continue;
    let plan = ai.waves.get(w);
    if (!plan) { plan = { go: rnd() < d.jumpWave, lead: 0.15 + (rnd() - 0.5) * d.react }; ai.waves.set(w, plan); }
    if (plan.go && !f.air) { const t = waveArrival(w, f); if (t >= 0 && t <= plan.lead) out.jump = true; }
  }
  for (const w of ai.waves.keys()) if (!G.waves.includes(w)) ai.waves.delete(w);
  // 躲沙球：每顆決定一次（dodgeBall 機率），球快到身上前 lead 秒起跳，讓球從腳下滾過去
  if (!ai.balls) ai.balls = new Map();
  for (const p of G.projs) {
    if (p.owner === f.side) continue;
    let plan = ai.balls.get(p);
    if (!plan) { plan = { go: rnd() < d.dodgeBall, lead: 0.2 + (rnd() - 0.5) * d.react }; ai.balls.set(p, plan); }
    if (plan.go && !f.air && Math.abs(p.y - f.y) * 1.3 < p.r + f.r) {
      const gap = (f.x - p.x) * Math.sign(p.vx) - p.r - f.r;   // 球離身體邊緣還有多遠（負的＝已經到了）
      if (gap >= 0 && gap <= Math.abs(p.vx) * plan.lead) out.jump = true;
    }
  }
  for (const p of ai.balls.keys()) if (!G.projs.includes(p)) ai.balls.delete(p);
  // 連打：普攻一收招、對手還在攻擊範圍內，就馬上再接一下（不用等下一次「想事情」）
  // 對手被打退一小步、還追得到：踏一步跟上再打（chase）。出招快、擊退小的沙沙因此能黏著打；呼嚕一掌把人拍遠了就追不到
  const acting = !!(f.act && f.act.key === 'attack'), atkReach = m.attack.reach + m.attack.hitRadius + foe.r;
  if (ai.wasAttacking && !acting && canAct(f) && (!ai.plan || ai.plan === 'approach')) {
    if (dist < atkReach + CHASE && rnd() < d.chain) { ai.plan = dist < atkReach ? 'attack' : 'chase'; ai.chaseT = 0.5; }
  }
  ai.wasAttacking = acting;
  if (ai.plan === 'chase') { ai.chaseT -= dt; if (dist < atkReach - 10) ai.plan = 'attack'; else if (ai.chaseT <= 0) ai.plan = 'approach'; }
  ai.think -= dt;
  if (ai.think <= 0) {
    ai.think = d.react * (0.6 + rnd() * 0.8);
    ai.strafe = rnd() < 0.5 ? -1 : 1;
    const reach = m.attack.reach + m.attack.hitRadius + foe.r;
    if (f.energy >= 100 && dist < (m.ult.radius || 200) + 60 && rnd() < d.aggression) ai.plan = 'ult';
    else if (m.skill1.kind === 'projectile' && f.cd.skill1 <= 0 && dist > 220 && Math.abs(dy) < 40 && rnd() < d.shoot) ai.plan = 'skill1';
    else if (m.skill1.kind === 'wave' && f.cd.skill1 <= 0 && dist < m.skill1.radius * 0.8 && rnd() < d.aggression * 0.7 * d.wave) ai.plan = 'skill1';
    else if (m.skill2.kind === 'grab' && f.cd.skill2 <= 0 && dist < reach + 20 && rnd() < d.aggression * d.grab) ai.plan = 'skill2';
    else if (m.skill2.kind === 'smoke' && f.cd.skill2 <= 0 && foe.act && dist < 200 && rnd() < d.aggression) ai.plan = 'skill2';
    else if (dist < reach && rnd() < d.aggression + 0.2) ai.plan = 'attack';
    else {
      // 對手抓技好了又靠很近：反應快的會先退開（簡單難度比較常忘記）
      const fm = foe.def.moves, grabReady = fm.skill2.kind === 'grab' && foe.cd.skill2 <= 0, danger = grabReady && dist < fm.skill2.reach + fm.skill2.hitRadius + f.r + 50;
      ai.plan = f.def.role === '平衡型' && ((danger && rnd() < 1 - d.react) || (dist < 160 && rnd() < d.retreat)) ? 'backoff' : 'approach';
    }
    // 背後就是場邊、對手又貼上來：繞到對手另一邊（往場中央），不要被堵在邊上挨打
    if (back < CORNER && dist < 280 && (ai.plan === 'backoff' || ai.plan === 'approach') && rnd() < d.escape) { ai.plan = 'escape'; ai.hop = rnd() < 0.5; }
  }
  const edge = Math.min(f.x, W - f.x);
  if (ai.plan === 'escape') {
    // 斜著繞過對手：前後（y）往空間大的那邊閃，左右往場中央走；會跳的順便跳過去
    if (back > CORNER + 160 || dist > 360) ai.plan = 'approach';
    out.mx = f.x < W / 2 ? 1 : -1; out.my = Math.abs(dy) > foe.r + f.r + 10 ? 0 : (foe.y > D / 2 ? -1 : 1);
    if (ai.hop && !f.air && dist < foe.r + f.r + 60) { out.jump = true; ai.hop = false; }
  } else if (ai.plan === 'backoff' && edge > 160 && back > CORNER) { out.mx = -Math.sign(dx); out.my = ai.strafe * 0.6; }
  else if (ai.plan === 'skill1' && m.skill1.kind === 'projectile') { out.my = Math.sign(dy) * Math.min(1, Math.abs(dy) / 30); }
  else { out.mx = Math.abs(dx) > 40 ? Math.sign(dx) : 0; out.my = Math.abs(dy) > 12 ? Math.sign(dy) : 0; }
  // 對手出霸體招（呼嚕熊掌）時別硬換：反應快的會先退一步，等收招再打
  const fa = foe.act, armorUp = fa && fa.move.kind === 'melee' && fa.move.armor && fa.phase !== 'recovery' && m.attack.damage < fa.move.armor;
  if (armorUp && dist < fa.move.reach + fa.move.hitRadius + f.r + 40) {
    if (ai.dodgeArmor === undefined) ai.dodgeArmor = rnd() < d.dodgeArmor;
    if (ai.dodgeArmor) { out.mx = -Math.sign(dx) || 1; if (ai.plan === 'attack') ai.plan = null; }
  } else ai.dodgeArmor = undefined;
  // 天上要掉東西（紅圈）：每個決定一次要不要躲，要躲就往圈外走（優先往場中央那一側）
  if (!ai.drops) ai.drops = new Map();
  for (const dr of G.drops) {
    if (dr.owner === f.side || dr.done) continue;
    let go = ai.drops.get(dr);
    if (go === undefined) { go = rnd() < d.dodgeDrop; ai.drops.set(dr, go); }
    const ddx = f.x - dr.x, ddy = (f.y - dr.y) * 1.3;
    if (go && len(ddx, ddy) < dr.move.radius + f.r + 20) {
      const dir = Math.abs(ddx) > 8 ? Math.sign(ddx) : (f.x < W / 2 ? 1 : -1);
      out.mx = (dir < 0 ? f.x : W - f.x) > 140 ? dir : -dir; out.my = 0;
    }
  }
  for (const dr of ai.drops.keys()) if (!G.drops.includes(dr)) ai.drops.delete(dr);
  if (edge < 90) out.mx = f.x < W / 2 ? 1 : -1;
  // 被打出場外：往回飛；往下掉、快到 recoverDepth 前才用空中跳（太早跳高度不夠）；反應慢的會晚一點按
  if (f.x < 0 || f.x > W) {
    out.mx = f.x < 0 ? 1 : -1; out.my = 0;
    const late = f.z < -40 - d.react * 120;
    if (f.vz < 0 && f.jumpsLeft > 0 && late && !ai.jumped) { out.jump = true; ai.jumped = true; } else ai.jumped = false;
  }
  // 按鍵要「放開再按」才算新的一下，所以按過的下一幀一定放開
  if (ai.pressed) ai.pressed = false;
  else if (canAct(f) && ['attack', 'skill1', 'skill2', 'ult'].includes(ai.plan)) { out[ai.plan] = true; ai.pressed = true; ai.plan = null; }
  return out;
}
