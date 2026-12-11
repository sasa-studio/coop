// 電腦對手：照角色個性打（沙沙愛跑位丟沙球，呼嚕愛貼身抱摔）
import { W, opponent, canAct, len } from './engine.js';

export const DIFF = {
  // grab＝用抓技的意願（抓技是呼嚕最強的出場手段，簡單難度少用，新手才打得贏）
  easy: { react: 0.7, aggression: 0.22, jumpWave: 0.4, grab: 0.15 },   // 12/11 稽查：新手追著打也要贏得了（原 0.45/0.35/0.5/0.3）
  normal: { react: 0.25, aggression: 0.6, jumpWave: 0.8, grab: 0.65 },
  hard: { react: 0.12, aggression: 0.85, jumpWave: 0.9, grab: 1 },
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
  ai.think -= dt;
  if (ai.think <= 0) {
    ai.think = d.react * (0.6 + rnd() * 0.8);
    ai.strafe = rnd() < 0.5 ? -1 : 1;
    const reach = m.attack.reach + m.attack.hitRadius + foe.r;
    if (f.energy >= 100 && dist < (m.ult.radius || 200) + 60 && rnd() < d.aggression) ai.plan = 'ult';
    else if (m.skill1.kind === 'projectile' && f.cd.skill1 <= 0 && dist > 220 && Math.abs(dy) < 40 && rnd() < d.aggression) ai.plan = 'skill1';
    else if (m.skill1.kind === 'wave' && f.cd.skill1 <= 0 && dist < m.skill1.radius * 0.8 && rnd() < d.aggression * 0.7) ai.plan = 'skill1';
    else if (m.skill2.kind === 'grab' && f.cd.skill2 <= 0 && dist < reach + 20 && rnd() < d.aggression * d.grab) ai.plan = 'skill2';
    else if (m.skill2.kind === 'smoke' && f.cd.skill2 <= 0 && foe.act && dist < 200 && rnd() < d.aggression) ai.plan = 'skill2';
    else if (dist < reach && rnd() < d.aggression + 0.2) ai.plan = 'attack';
    else {
      // 對手抓技好了又靠很近：反應快的會先退開（簡單難度比較常忘記）
      const fm = foe.def.moves, grabReady = fm.skill2.kind === 'grab' && foe.cd.skill2 <= 0, danger = grabReady && dist < fm.skill2.reach + fm.skill2.hitRadius + f.r + 50;
      ai.plan = f.def.role === '平衡型' && ((danger && rnd() < 1 - d.react) || (dist < 160 && rnd() < 0.4)) ? 'backoff' : 'approach';
    }
  }
  const edge = Math.min(f.x, W - f.x);
  if (ai.plan === 'backoff' && edge > 160) { out.mx = -Math.sign(dx); out.my = ai.strafe * 0.6; }
  else if (ai.plan === 'skill1' && m.skill1.kind === 'projectile') { out.my = Math.sign(dy) * Math.min(1, Math.abs(dy) / 30); }
  else { out.mx = Math.abs(dx) > 40 ? Math.sign(dx) : 0; out.my = Math.abs(dy) > 12 ? Math.sign(dy) : 0; }
  // 對手出霸體招（呼嚕熊掌）時別硬換：反應快的會先退一步，等收招再打
  const fa = foe.act, armorUp = fa && fa.move.armor && fa.phase !== 'recovery' && m.attack.damage < fa.move.armor;
  if (armorUp && dist < fa.move.reach + fa.move.hitRadius + f.r + 40) {
    if (ai.dodgeArmor === undefined) ai.dodgeArmor = rnd() < 1 - d.react * 1.6;
    if (ai.dodgeArmor) { out.mx = -Math.sign(dx) || 1; if (ai.plan === 'attack') ai.plan = null; }
  } else ai.dodgeArmor = undefined;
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
