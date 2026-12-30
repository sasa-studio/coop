// 六種玩家代打：從 1 級開始自由走，看升級速度、死幾次、多久打得贏各區大王與世界王。
import { readFileSync } from 'node:fs';
import { makeWorld, LAIR, CAMP, regionAt } from '../js/world.js';
import { createSim } from '../js/sim.js';
import { createHero, newHero } from '../js/hero.js';
const D = JSON.parse(readFileSync(new URL('../data/game.json', import.meta.url))), W = (D.story = JSON.parse(readFileSync(new URL('../data/story.json', import.meta.url))), makeWorld(D));
const rnd = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let bad = 0; const ck = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) bad++; };
// draw：畫一筆要幾秒；err：畫壞的機率；dodge：看到危險會閃的機率；gear：會不會換裝備點技能；rush：幾級就去打大王（相對大王等級）
const TYPES = { 新手: { draw: 0.62, err: 0.2, dodge: 0.3, gear: 0.6, rush: 1, still: 0.15 }, 手機休閒: { draw: 0.45, err: 0.12, dodge: 0.45, gear: 0.8, rush: 0, still: 0.4 }, 急躁: { draw: 0.36, err: 0.16, dodge: 0.45, gear: 0.5, rush: -2, still: 0.5 }, 收集控: { draw: 0.42, err: 0.08, dodge: 0.55, gear: 1, rush: 1, still: 0.5 }, 只揮光彈: { draw: 0.3, err: 0, dodge: 0.5, gear: 0.8, rush: 1, only: true, still: 0.5 }, 硬核: { draw: 0.28, err: 0.04, dodge: 0.9, gear: 1, rush: -1, still: 0.9 } };
export function play(cfg, seed, minutes = 45, face = 'sasa') {
  const R = rnd(seed), sim = createSim(D, W, R), H = createHero(D, { ...newHero(), face }, R), h = H.h, p = sim.addPlayer('me', H.stats()); const cds = {}, log = { deaths: 0, lords: {}, lv: {}, casts: 0, ults: 0 }; let busy = 0, plan = null, seq = 0, goalT = 0, wp = null, react = 0, pot = 3, stuck = 0, lx = 0, ly = 0;
  const order = ['kslime', 'monkey', 'frost', 'kcloud', 'typhoon'], dt = 1 / 30;
  for (let t = 0; t < minutes * 60; t += dt) {
    for (const k in cds) cds[k] -= dt;
    const S = sim.S, foe = sim.near(p.x, p.y, 460), nextLord = order.find((k) => !log.lords[k]); if (!nextLord) break;
    // 走：打怪時保持距離、閃子彈
    react -= dt; let mx = 0, my = 0; const lordFight = foe && foe.lord && foe.aggro;
    const danger = S.fields.some((f) => f.foe && f.k === 'warn' && f.dur - f.t < 0.5 && Math.hypot(f.x - p.x, f.y - p.y) < f.r + 20) || S.shots.some((s) => Math.hypot(s.x + s.vx * 0.2 - p.x, s.y + s.vy * 0.2 - p.y) < 42) || S.enemies.some((e) => e.st === 'dash' && Math.hypot(e.x - p.x, e.y - p.y) < 90);
    if (p.hp / p.st.maxhp < 0.4 && pot > 0 && p.hp > 0) { pot--; sim.heal('me', p.st.maxhp * D.player.potionHeal); }
    if (foe && (foe.aggro || Math.hypot(foe.x - p.x, foe.y - p.y) < 330)) { const dx = p.x - foe.x, dy = p.y - foe.y, d = Math.hypot(dx, dy) || 1, keep = foe.lord ? 230 : 170; const s = Math.sin(t * 0.35 + seed) > 0 ? 1 : -1; mx = -dy / d * s * 0.75; my = dx / d * s * 0.75; if (d < keep) { mx += dx / d; my += dy / d; } else if (d > keep + 90) { mx -= dx / d; my -= dy / d; } }
    else { let goal; if (p.hp / p.st.maxhp < 0.45) { goal = CAMP; pot = pot || 0; } else if (h.lv >= D.lords[nextLord].lv + cfg.rush && (!cfg.gear || h.lv > 2)) goal = LAIR[nextLord]; else { if (!wp || Math.hypot(wp.x - p.x, wp.y - p.y) < 160 || t > goalT) { const L = W.packs.filter((k) => k.lv <= h.lv + 1 && k.lv >= Math.min(h.lv - 3, 9)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).filter((k) => k !== wp && sim.packs[k.id].wait <= 0); wp = L[Math.floor(R() * Math.min(3, L.length))] || W.packs[0]; goalT = t + 30; } goal = wp; } const dx = goal.x - p.x, dy = goal.y - p.y, d = Math.hypot(dx, dy) || 1; if (d > 30) { mx = dx / d; my = dy / d; } if (Math.hypot(p.x - lx, p.y - ly) < 1.5) stuck += dt; else stuck = Math.max(0, stuck - dt * 2); lx = p.x; ly = p.y; if (stuck > 0.4) { const q = Math.sin(t) > 0 ? 1 : -1; [mx, my] = [my * q, -mx * q]; if (stuck > 1.4) stuck = 0; } }
    if (Math.hypot(p.x - CAMP.x, p.y - CAMP.y) < CAMP.r) pot = 3;
    if (foe && busy > 0) { mx *= cfg.still; my *= cfg.still; } p.mx = mx; p.my = my; if (danger && react <= 0) { react = 0.35; if (R() < cfg.dodge) sim.dodge('me'); }
    if (p.ult >= D.ultNeed && foe && (lordFight || foe.elite || S.enemies.filter((e) => e.aggro).length > 2) && R() < dt) { sim.ult('me'); log.ults++; }
    // 畫
    busy -= dt; if (busy <= 0 && p.hp > 0 && foe) {
      if (plan) { if (R() > cfg.err * (plan.seq.length > 1 ? 1.3 : 1)) { sim.cast('me', plan.id, { q: 0.4 + R() * 0.5, x: foe.x, y: foe.y, dx: foe.x - p.x, dy: foe.y - p.y }); cds[plan.id] = plan.cd * p.st.cdMul; log.casts++; } plan = null; busy = 0.12; }
      else { const L = D.sigils.filter((g) => h.sigils[g.id] && !(cds[g.id] > 0) && !(cfg.only && g.id !== 'bolt') && (!g.heal || p.hp / p.st.maxhp < 0.6) && (g.id !== 'ward' || lordFight) && (g.tier < 2 || foe.lord || foe.elite || S.enemies.filter((e) => e.aggro && Math.hypot(e.x - foe.x, e.y - foe.y) < 160).length > 1)).sort((a, b) => b.tier - a.tier || (foe.b.weak === b.elem) - (foe.b.weak === a.elem)); plan = L[0] || D.sigils[0]; busy = cfg.draw * plan.seq.reduce((s, x) => s + (x === 'ring' ? 1 : x === 'line' ? 0.5 : x === 'star' || x === 'square' ? 1.4 : 1), 0) * (plan.id === 'bolt' ? 0.9 : 1); }
    }
    sim.step(dt);
    for (const ev of sim.drain()) {
      if (ev.type === 'down') log.deaths++;
      if (ev.type === 'kill') { const e = ev.e; H.gain(e.xp); if (e.lord && !log.lords[e.kind]) log.lords[e.kind] = Math.round(t / 6) / 10; for (const d of H.loot(e, regionAt(e.x, e.y))) { if (d.t === 'coin') h.coin += d.n; if (d.t === 'heal') sim.heal('me', p.st.maxhp * 0.18); if (d.t === 'sigil') H.learn(d.sid); if (d.t === 'gear') { H.take(d.it); if (R() < cfg.gear) for (const it of h.bag.slice()) if (H.score(it) > H.score(h.wear[it.slot])) H.wear(it.uid); } } if (R() < cfg.gear) { for (const s of ['wand', 'hat', 'cape']) H.upgrade(s); while (h.sp > 0) { const c = D.skills.filter((s) => H.canSkill(s.id)); if (!c.length) break; H.skill(c[Math.floor(R() * c.length)].id); } for (const n of D.chars[face].tree) while (H.charSkill(n.id)); } sim.setStats('me', H.stats()); if (!(h.lv in log.lv)) log.lv[h.lv] = Math.round(t / 6) / 10; }
    }
  }
  return { ...log, lv: h.lv, lvAt: log.lv, sigils: Object.keys(h.sigils).length, coin: h.coin, kills: h.kills };
}
const FACES = Object.keys(D.chars), arg = process.argv[2], avg = (r, f) => (r.reduce((a, b) => a + f(b), 0) / r.length).toFixed(1), t0 = Date.now();
const line = (n, r) => console.log(n, '等級', avg(r, (x) => x.lv), '倒下', avg(r, (x) => x.deaths), '絕招', avg(r, (x) => x.ults), '大王', Object.keys(D.lords).map((k) => { const L = r.filter((x) => x.lords[k]); return `${D.lords[k].name}:${L.length}/${r.length}@${L.length ? avg(L, (x) => x.lords[k]) : '-'}分`; }).join(' '), '3級@' + avg(r, (x) => x.lvAt[3] || 99), '5級@' + avg(r, (x) => x.lvAt[5] || 99));
const won = (r, k) => r.filter((x) => x.lords[k]).length / r.length;
if (arg !== 'chars') { // 六種玩家
  const sum = {}; for (const [n, c] of Object.entries(TYPES)) { const r = sum[n] = [0, 1, 2, 3].map((i) => play(c, 11 + i * 97, 45, FACES[(i * 2 + n.length) % 7])); line(n, r); }
  ck(W.packs.length > 50 && W.chests.length === 20 && W.shards.length === 24, `地圖有 ${W.packs.length} 群怪、${W.chests.length} 個寶箱、${W.props.length} 個障礙物`); ck(Object.values(LAIR).every((l) => !W.props.some((p) => Math.hypot(p.x - l.x, p.y - l.y) < 200)), '大王的場地沒有障礙物');
  ck(won(sum['新手'], 'kslime') >= 0.75, '新手 45 分鐘內打得贏水滴王'); ck(won(sum['手機休閒'], 'monkey') >= 0.75, '休閒玩家打得到第二個大王'); ck(won(sum['硬核'], 'typhoon') >= 0.75, '硬核玩家打得贏世界王'); ck(sum['手機休閒'].every((x) => (x.lvAt[3] || 99) < 8), '8 分鐘內升到 3 級');
}
if (arg !== 'types') { // 每一隻都要能自己一個人過關
  const T = {}; for (const f of FACES) { const r = [0, 1, 2].map((i) => play(TYPES['手機休閒'], 5 + i * 61, 45, f)); T[f] = r; line(D.chars[f].name + '（' + D.chars[f].role + '）', r); ck(won(r, 'kcloud') === 1 && won(r, 'typhoon') >= 0.6, `${D.chars[f].name}一個人打得到世界王`); }
  const t = FACES.map((f) => +avg(T[f], (x) => x.lords.kcloud || 60)); ck(Math.max(...t) / Math.min(...t) < 1.9, `每隻過關時間差不多（${Math.min(...t)}～${Math.max(...t)} 分）`);
  for (const f of FACES) { // 一開始的三種小法都能一下打倒最前面的小怪
    const H = createHero(D, { ...newHero(), face: f }), st = H.stats(), hp = D.enemies.slime.hp * D.enemyEarly.hp[0], S3 = Object.keys(H.h.sigils); ck(S3.length === 3 && S3.every((id) => { const g = D.sigils.find((q) => q.id === id); return !g.mult || st.atk * g.mult * 0.98 >= hp; }), `${D.chars[f].name}一開始有 ${S3.length} 種小法，都能一下打倒水滴怪`); }
}
console.log(`${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(bad ? 1 : 0);
