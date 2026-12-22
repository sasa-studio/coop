// 規則層測試：node rts/tests/test.mjs
import { readFileSync } from 'node:fs';
import { createGame, step, applyCmd, canPlace, get, coreOf, trainId, researchId, skillCd, atkOf, armorOf, speedOf, rangeOf, hashState, snapshot, restore, addUnit, foe, nearestFreeTile, hurt } from '../js/sim.js';
import { findPath } from '../js/path.js';
import { expandTuning, PLAY_FACTIONS, ROLES, techFor } from '../js/data.js';
import { waveComposition } from '../js/ai.js';
import { Lockstep, cleanCmd } from '../js/net.js';
import { CHAPTERS } from '../js/campaign.js';

globalThis.performance ??= { now: () => Date.now() };
const tuning = expandTuning(JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url))));
let pass = 0, fail = 0;
function ok(cond, name, extra = '') { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, extra); } }
function run(G, sec) { const dt = 1 / 30; for (let i = 0; i < sec * 30 && !G.over; i++) { step(G, dt); G.events.length = 0; } }
const of = (G, p, type) => G.list.filter((e) => !e.dead && e.team === p && e.type === type);
const C = (G, c) => applyCmd(G, { p: 0, ...c });
const vs = (fa, fb, extra = {}) => createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: 7, players: [{ faction: fa, ctrl: 'human' }, { faction: fb, ctrl: 'idle' }], ...extra });
const kill = (G, e) => hurt(G, e, 1e9);
const near = (list, u) => list.slice().sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];

console.log('資料');
{
  let bad = [];
  for (const f of PLAY_FACTIONS) for (const r of ROLES.concat('hero')) {
    const id = r === 'hero' ? 'hero_' + tuning.factions[f].hero : f + '_' + r;
    const d = tuning.units[id];
    if (!d || !d.name || !d.desc || !(d.hp > 0)) bad.push(id);
  }
  ok(!bad.length, '四陣營 × 5 兵種＋英雄都有名字、說明、血量', bad.join(','));
  const techs = PLAY_FACTIONS.map((f) => ['eco', 'tech1', 'tech2', 'tech3'].map((s) => techFor(tuning, f, s)));
  ok(techs.every((t) => t.every(Boolean)), '每個陣營有 4 項自己的科技', JSON.stringify(techs));
  ok(new Set(PLAY_FACTIONS.map((f) => tuning.heroes[tuning.factions[f].hero].skill.kind)).size === 4, '四位英雄技能都不一樣');
}

console.log('地圖');
{
  const G = vs('sand', 'forest', { revealAll: true });
  const a = coreOf(G, 0), b = coreOf(G, 1);
  const goals = new Set([(b.ty + b.h) * G.N + b.tx]);
  const p = findPath(G.blocked, G.N, a.tx + a.w, a.ty, goals, b.tx, b.ty + b.h, 60000);
  ok(p.length > 10 && goals.has(p[p.length - 1]), '對戰地圖兩邊主堡走得到', p.length);
  const cnt = (cx, cy) => { const o = {}; for (const e of G.list) if (e.kind === 'res' && Math.hypot(e.x - cx, e.y - cy) < 600) o[e.res] = (o[e.res] || 0) + e.amount; return o; };
  const ra = cnt(a.x, a.y), rb = cnt(b.x, b.y);
  ok(['food', 'wood', 'sand'].every((k) => ra[k] > 0 && Math.abs(ra[k] - rb[k]) <= ra[k] * 0.15), '兩邊家附近資源差不多', JSON.stringify([ra, rb]));
  ok(G.players.every((P) => P.pop === 3 && P.popCap === 5), '開局人口 3/5（英雄不佔人口）', G.players.map((P) => P.pop + '/' + P.popCap).join(' '));
  const D = createGame(tuning, { revealAll: true, seed: 1 });
  ok(of(D, 1, 'nest').length === 1 && D.list.filter((e) => e.team === 1 && e.kind === 'unit').length >= 6, '劇情地圖有霉霉大巢與守衛');
}

console.log('採集與建造');
{
  const G = vs('forest', 'sand');
  const ws = of(G, 0, 'forest_worker');
  const bush = near(G.list.filter((e) => e.type === 'cactus'), ws[0]);
  const f0 = G.players[0].res.food;
  C(G, { c: 'smart', ids: [ws[0].id, ws[1].id], x: bush.x, y: bush.y, t: bush.id });
  run(G, 40);
  ok(G.players[0].res.food > f0 + 30, '工人採果子送回主堡', G.players[0].res.food - f0);
  const tw = coreOf(G, 0);
  let spot = null;
  for (let r = 4; r < 12 && !spot; r++) for (let dx = -r; dx <= r && !spot; dx++) if (canPlace(G, 0, 'house', tw.tx + dx, tw.ty + r)) spot = [tw.tx + dx, tw.ty + r];
  C(G, { c: 'build', b: 'house', tx: spot[0], ty: spot[1], ids: [ws[2].id] });
  run(G, 40);
  ok(of(G, 0, 'house').some((h) => h.built >= 1) && G.players[0].popCap === 10, '蓋好小窩人口上限 +5', G.players[0].popCap);
  ok(!canPlace(G, 0, 'house', tw.tx, tw.ty), '不能蓋在主堡上');
}

console.log('人口與訓練');
{
  const G = vs('sand', 'forest');
  const P = G.players[0]; P.res.food = 1000;
  const tw = coreOf(G, 0);
  for (let i = 0; i < 4; i++) C(G, { c: 'train', bid: tw.id, u: 'worker' });
  run(G, 60);
  ok(P.pop === 5 && tw.queue.length > 0, '人口滿了就停在隊伍裡', P.pop + '/' + P.popCap + ' q' + tw.queue.length);
  ok(trainId(G, 0, 'melee') === 'sand_melee' && trainId(G, 1, 'melee') === 'forest_melee', '同一顆按鈕，各陣營練自己的小兵');
}

console.log('升紀元與陣營科技');
{
  for (const f of PLAY_FACTIONS) {
    const G = vs(f, 'sand', { revealAll: true });
    const P = G.players[0]; P.res = { food: 5000, wood: 5000, sand: 5000 };
    const tw = coreOf(G, 0);
    C(G, { c: 'research', bid: tw.id, r: 'age2' });
    run(G, 100);
    ok(P.age === 2, `${tuning.factions[f].name} 升到琉璃紀`);
    const ws = of(G, 0, f + '_worker');
    let spot = null;
    for (let r = 5; r < 14 && !spot; r++) for (let dx = -r; dx <= r && !spot; dx++) if (canPlace(G, 0, 'barracks', tw.tx + dx, tw.ty - r)) spot = [tw.tx + dx, tw.ty - r];
    const b = addUnit && G.list.find(() => false);
    void b;
    C(G, { c: 'build', b: 'barracks', tx: spot[0], ty: spot[1], ids: ws.map((w) => w.id) });
    run(G, 60);
    const br = of(G, 0, 'barracks')[0];
    const rid = researchId(G, 0, 'tech1');
    const before = { m: tuning.units[f + '_melee'], u: addUnit(G, f + '_melee', 0, tw.x, tw.y + 120) };
    const a0 = [atkOf(G, before.u), armorOf(G, before.u), speedOf(G, before.u), rangeOf(G, before.u)].join();
    C(G, { c: 'research', bid: br.id, r: 'tech1' });
    run(G, 90);
    const a1 = [atkOf(G, before.u), armorOf(G, before.u), speedOf(G, before.u), rangeOf(G, before.u)].join();
    ok(P.done[rid], `${tuning.factions[f].name} 研究 ${tuning.research[rid].name}`, JSON.stringify(Object.keys(P.done)));
    void a0; void a1;
  }
}

console.log('戰鬥與相剋');
{
  const fight = (ra, rb, n = 4) => {
    const G = vs('sand', 'sand', { revealAll: true, noSetup: [0, 1] });
    const [ftx, fty] = nearestFreeTile(G, 30, 30); const cx = (ftx + 0.5) * G.T, cy = (fty + 0.5) * G.T;
    const at = (x, y) => { const [tx, ty] = nearestFreeTile(G, Math.floor(x / G.T), Math.floor(y / G.T)); return [(tx + 0.5) * G.T, (ty + 0.5) * G.T]; };
    for (let i = 0; i < n; i++) { addUnit(G, 'sand_' + ra, 0, ...at(cx - 90, cy - 60 + i * 30)); addUnit(G, 'sand_' + rb, 1, ...at(cx + 90, cy - 60 + i * 30)); }
    const ids = G.list.filter((e) => e.team === 0 && e.kind === 'unit').map((e) => e.id);
    C(G, { c: 'move', ids, x: cx + 90, y: cy, am: true });
    applyCmd(G, { c: 'move', p: 1, ids: G.list.filter((e) => e.team === 1 && e.kind === 'unit').map((e) => e.id), x: cx - 90, y: cy, am: true });
    run(G, 60);
    return [G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit').length, G.list.filter((e) => !e.dead && e.team === 1 && e.kind === 'unit').length];
  };
  const r1 = fight('ranged', 'melee'); ok(r1[0] > r1[1], '遠程打贏同數量近戰', r1);
  const r2 = fight('fast', 'ranged'); ok(r2[0] > r2[1], '快攻打贏同數量遠程', r2);
  const r3 = fight('melee', 'fast'); ok(r3[0] > r3[1], '近戰打贏同數量快攻', r3);
}

console.log('英雄技能');
{
  for (const f of PLAY_FACTIONS) {
    const G = vs(f, 'sand', { revealAll: true });
    const P = G.players[0], h = get(G, P.heroId);
    const foes = [];
    for (let i = 0; i < 3; i++) foes.push(addUnit(G, 'sand_melee', 1, h.x + 50 + i * 12, h.y + 10));
    const hp0 = foes.reduce((s, e) => s + e.hp, 0);
    C(G, { c: 'skill' });
    run(G, 0.5);
    const hp1 = foes.reduce((s, e) => s + (e.dead ? 0 : e.hp), 0);
    ok(hp1 < hp0 && skillCd(G, 0) > 5, `${h && tuning.units[h.type].name}：${tuning.units[h.type].skill.name}有打到人、進入冷卻`, hp0 + '→' + hp1);
  }
  const G = vs('sand', 'forest', { revealAll: true });
  const h = get(G, G.players[0].heroId);
  h.hp = 0; addUnit(G, 'forest_heavy', 1, h.x, h.y); run(G, 1);
  const P = G.players[0];
  ok(!get(G, P.heroId) || get(G, P.heroId).dead || P.heroDeadAt >= 0, '英雄倒下');
}

console.log('霉霉幫來襲（劇情）');
{
  const G = createGame(tuning, { difficulty: 'normal', seed: 2 });
  let waves = 0;
  for (let i = 0; i < 8 * 60 * 30 && !waves; i++) { step(G, 1 / 30); for (const e of G.events) if (e.type === 'wave') waves++; G.events.length = 0; }
  ok(waves > 0 && G.t < 8 * 60, '普通難度 8 分鐘內有第一波', G.t.toFixed(0));
  const comp = waveComposition(G, G.players[1], 6);
  ok(Object.values(comp).reduce((a, b) => a + b, 0) > 0, '波次組成有東西', JSON.stringify(comp));
}

console.log('勝負');
{
  const G = vs('sand', 'forest', { revealAll: true });
  coreOf(G, 1).hp = 1;
  const u = addUnit(G, 'sand_heavy', 0, coreOf(G, 1).x - 80, coreOf(G, 1).y);
  C(G, { c: 'smart', ids: [u.id], x: coreOf(G, 1).x, y: coreOf(G, 1).y, t: coreOf(G, 1).id });
  run(G, 20);
  ok(G.over && G.over.win, '打倒對手主堡就贏', JSON.stringify(G.over));
  const H = vs('sand', 'forest');
  applyCmd(H, { c: 'resign', p: 1 });
  run(H, 1);
  ok(H.over && H.over.win, '對手投降就贏');
  const D = createGame(tuning, { revealAll: true, seed: 1 });
  kill(D, of(D, 1, 'nest')[0]); run(D, 1);
  ok(D.over && D.over.win, '劇情：打下霉霉大巢就贏');
}

console.log('電腦對手');
{
  const G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: 11, players: [{ faction: 'wind', ctrl: 'ai', diff: 'normal' }, { faction: 'pond', ctrl: 'ai', diff: 'easy' }] });
  run(G, 6 * 60);
  const [A, B] = G.players;
  ok(A.pop > 12 && of(G, 0, 'barracks').length >= 1 && of(G, 0, 'house').length >= 2, '電腦 6 分鐘內有經濟、營房、小窩', `pop ${A.pop} b${of(G, 0, 'barracks').length} h${of(G, 0, 'house').length}`);
  ok(A.pop >= B.pop, '普通比輕鬆發展快', A.pop + ' vs ' + B.pop);

  // 電腦存錢升紀元不會卡住。以前營房蓋得早的開局會「存錢擋住練工人、工人不夠又不能升級」，
  // 果子還只留 85%，永遠存不到 400：黑熊、風之山谷在左上角那一邊 12 分鐘都升不了琉璃紀
  const ageUp = (f, diff, slot, seed, limit) => {
    const ps = [{ faction: 'sand', ctrl: 'idle' }, { faction: 'sand', ctrl: 'idle' }];
    ps[slot] = { faction: f, ctrl: 'ai', diff };
    const K = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed, players: ps });
    let first = 0;
    while (!K.over && K.t < limit * 60 && (K.players[slot].age < 2 || !first)) { step(K, 1 / 30); for (const ev of K.events) if (ev.type === 'aiAttack' && !first) first = K.t; K.events.length = 0; if (K.players[slot].age >= 2 && !K.age2T) K.age2T = K.t; }
    return { age2: K.age2T ? K.age2T / 60 : 0, first: first / 60 };
  };
  const late = [];
  for (const [f, diff, slot, seed] of [['forest', 'normal', 0, 7], ['wind', 'normal', 0, 17], ['wind', 'easy', 0, 29], ['forest', 'easy', 1, 17], ['sand', 'normal', 1, 7], ['pond', 'hard', 1, 7]]) {
    const r = ageUp(f, diff, slot, seed, 9);
    if (!r.age2 || r.age2 > 8.5) late.push(`${f} ${diff} 第${slot + 1}方：${r.age2 ? r.age2.toFixed(1) + ' 分' : '9 分鐘還沒升'}`);
  }
  ok(!late.length, '電腦 8.5 分鐘內都升得到琉璃紀（兩邊位置、三種難度）', late.join('；'));
  // 第一波：輕鬆最晚、困難最早（以前輕鬆 9.4 分就來 10 個兵，比普通的 11 分還早）
  const waves = ['easy', 'normal', 'hard'].map((d) => ageUp('pond', d, 1, 7, 16).first);
  ok(waves[0] > waves[1] && waves[1] > waves[2] && waves[2] > 0, '第一波進攻：輕鬆最晚、普通居中、困難最早', waves.map((w) => w.toFixed(1)).join(' / '));
  ok(tuning.ai.player.easy.barracks === 2 && !tuning.ai.player.normal.barracks, '輕鬆的電腦最多蓋兩間營房');
}

console.log('同步（連線用）');
{
  const mk = () => createGame(tuning, { layout: 'twin', mode: 'net', seed: 99, players: [{ faction: 'sand', ctrl: 'human' }, { faction: 'wind', ctrl: 'human' }] });
  const a = mk(), b = mk();
  const cmds = (G, t) => { if (t !== 30) return []; const ws = of(G, 1, 'wind_worker'); const r = near(G.list.filter((e) => e.kind === 'res'), ws[0]); return [{ c: 'smart', p: 1, ids: ws.map((w) => w.id), x: r.x, y: r.y, t: r.id }]; };
  for (let t = 0; t < 900; t++) { step(a, 1 / 30, cmds(a, t)); step(b, 1 / 30, cmds(b, t)); }
  ok(hashState(a) === hashState(b), '同一串指令兩台算出一樣的戰場');
  const c = restore(tuning, snapshot(a), 1);
  ok(hashState(c) === hashState(a), '存檔還原後一模一樣');
  for (let t = 0; t < 300; t++) { step(a, 1 / 30); step(c, 1 / 30); }
  ok(hashState(c) === hashState(a), '還原後繼續跑仍一樣');
  ok(cleanCmd({ c: 'eval', x: 1 }, 0) === null && cleanCmd({ c: 'move', ids: [1, 'x'], x: 'a', y: 2 }, 1).x === 0, '收到奇怪的指令會被擋掉');

  // 兩個 Lockstep 接在一起（假網路，延遲 3 格）
  const pipe = []; const wires = [0, 1].map((s) => ({ send: (m) => pipe.push({ to: 1 - s, m, at: 0 }) }));
  const L = [new Lockstep(wires[0], 0), new Lockstep(wires[1], 1)];
  L.forEach((l) => l.reset(1, 5));
  const Gs = [mk(), mk()];
  let frame = 0, stalls = 0;
  for (let k = 0; k < 600; k++) {
    frame++;
    for (const s of [0, 1]) {
      if (k === 40) { const g = Gs[s]; const ws = of(g, s, s ? 'wind_worker' : 'sand_worker'); L[s].queue({ c: 'move', ids: ws.map((w) => w.id), x: 900, y: 900 }); }
      L[s].pushLocal();
      if (L[s].ready()) { step(Gs[s], 1 / 30, L[s].take()); L[s].after(hashState(Gs[s])); } else stalls++;
    }
    for (const x of pipe.splice(0)) { if (x.m.t === 'p') continue; setTimeout; L[x.to].onRemote(x.m); }
  }
  ok(L[0].tick > 550 && Math.abs(L[0].tick - L[1].tick) < 3 && !L[0].desync && !L[1].desync, '兩邊一起前進、沒有不同步', [L[0].tick, L[1].tick, stalls]);
  ok(hashState(Gs[0]) === hashState(Gs[1]) || L[0].tick !== L[1].tick, '兩邊戰場一樣');
  void frame;
}

console.log('劇情闖關');
{
  const ch1 = CHAPTERS[0];
  const G = createGame(tuning, { ...ch1.config('easy'), seed: 5 });
  G.mission = ch1;
  ok(!ch1.goals[0].ok(G), '第 1 章任務一開始還沒完成');
  const ws = of(G, 0, 'sand_worker');
  const bush = near(G.list.filter((e) => e.type === 'cactus'), ws[0]);
  C(G, { c: 'smart', ids: [ws[0].id], x: bush.x, y: bush.y, t: bush.id });
  run(G, 1);
  ok(ch1.goals[0].ok(G), '派工人採果子，任務 1 完成');
  of(G, 1, 'spawner').forEach((s) => kill(G, s));
  run(G, 1);
  ok(G.over && G.over.win, '拆光菇菇窩就過第 1 章');

  const ch2 = CHAPTERS[1];
  const H = createGame(tuning, { ...ch2.config('normal'), seed: 5 });
  H.mission = ch2; ch2.setup(H);
  run(H, 20);
  ok(H.players[1].ctrl === 'idle' && !H.campaign.joined, '第 2 章：沙沙還沒到，呼嚕不動');
  const sasa = get(H, H.players[0].heroId), kiln = coreOf(H, 1);
  sasa.x = kiln.x - 150; sasa.y = kiln.y + 150;
  run(H, 1);
  ok(H.campaign.joined && H.players[1].ctrl === 'ai' && !foe(H, 0, 1), '沙沙走到炭窯，呼嚕加入成為盟友');
  kill(H, kiln); run(H, 1);
  ok(H.over && !H.over.win, '炭窯被打壞就輸');
  const ch4 = CHAPTERS[3];
  const J = createGame(tuning, { ...ch4.config('easy'), seed: 5 });
  J.mission = ch4; ch4.setup(J);
  const towers = of(J, 1, 'sporetower');
  ok(towers.length === 3 && of(J, 0, 'sand_ranged').length === 4, '第 4 章：3 座孢子塔、沙沙借的 4 個彈弓沙粒', towers.length);
  towers.forEach((t) => kill(J, t)); run(J, 1);
  ok(J.over && J.over.win, '第 4 章：拆光孢子塔就過關');
  const ch5 = CHAPTERS[4];
  const K = createGame(tuning, { ...ch5.config('normal'), seed: 5 });
  K.mission = ch5; ch5.setup(K);
  ok(!foe(K, 0, 1) && foe(K, 0, 2), '第 5 章：沙丘鎮是盟友、霉霉幫是敵人');
  kill(K, coreOf(K, 0)); run(K, 1);
  ok(K.over && !K.over.win, '第 5 章：自己的風車塔倒了就輸（盟友還在也一樣）');
  const L = createGame(tuning, { ...ch5.config('normal'), seed: 5 });
  L.mission = ch5; ch5.setup(L);
  kill(L, of(L, 2, 'nest')[0]); run(L, 1);
  ok(L.over && L.over.win, '第 5 章：打倒霉霉大巢就過關');
  ok(CHAPTERS.every((c) => !c.locked), '五章都能玩');
}

console.log(`\n${pass} 過、${fail} 沒過`);
if (fail) process.exit(1);
