// 規則（不碰畫面，測試直接跑這支）。
// 位置：z 從 1（巷子最裡面）走到 0（沙沙面前）；x 是左右 -1～1。
export const ORDER = ['火', '日', '雨', '雷', '風', '冰'];

export function createSim(L, opt = {}) {
  let nextId = 1;
  const S = {
    L, t: 0, hearts: L.hearts, wave: -1, phase: 'idle', waveT: 0, gap: 0, queue: [], enemies: [], events: [],
    boss: null, known: new Set(), teach: null, lastHeal: -99, ease: 0, stats: { casts: 0, weak: 0, combos: 0, hits: 0, kills: 0, grades: [0, 0, 0], time: 0 },
  };
  const emit = (type, o = {}) => S.events.push({ type, ...o });

  function startWave(i) {
    const w = L.waves[i];
    Object.assign(S, { wave: i, phase: 'fight', waveT: 0, enemies: [], boss: null });
    S.queue = w.list.map(([at, kind, x]) => ({ at, kind, x }));
    S.teach = w.teach && !S.known.has(w.teach) ? w.teach : null;
    if (w.boss) {
      const B = L.boss;
      S.boss = { id: nextId++, boss: true, kind: 'boss', x: 0.1, z: 0.85, hp: B.hp, max: B.hp, weak: '雷', next: 4, wet: 0, burn: 0, freeze: 0, burnTick: 0, hurt: 0, half: 0, born: S.t };
      S.enemies.push(S.boss);
    }
    emit('wave', { i, tip: w.tip, teach: S.teach, boss: !!w.boss });
    if (S.boss) emit('spawn', { e: S.boss });
  }
  function spawn(kind, x, z = 1) {
    const d = L.enemies[kind];
    const e = { id: nextId++, kind, x, z, hp: d.hp, max: d.hp, weak: d.weak, wet: 0, burn: 0, burnTick: 0, freeze: 0, hurt: 0, born: S.t };
    S.enemies.push(e); emit('spawn', { e });
    return e;
  }
  function damage(e, n, why) {
    if (e.hp <= 0) return;
    e.hp -= n; e.hurt = 0.25;
    emit('hit', { e, n, why });
    if (e.boss && e.hp > 0) {
      const part = e.hp < e.max / 3 ? 2 : e.hp < e.max * 2 / 3 ? 1 : 0;
      if (part > e.half) { e.half = part; e.next = Math.min(e.next, 1.2); emit('bossPhase', { part }); }
    }
    if (e.hp <= 0) { S.stats.kills++; emit('die', { e }); }
  }
  const near = () => S.enemies.filter((e) => e.hp > 0).sort((a, b) => a.z - b.z);
  const nextWeak = (now) => { const o = ORDER.filter((c) => c !== now); return o[Math.floor((opt.random || Math.random)() * o.length)]; };

  function hitBy(ch, e, base, mul, extra = 1) {
    const weak = e.weak === ch;
    let n;
    if (e.boss) n = (weak ? L.boss.weakDmg : L.boss.otherDmg) * mul * extra;
    else n = base * mul * extra * (weak ? L.weakMul : 1);
    if (weak) {
      S.stats.weak++;
      emit('weak', { e, ch });
      if (e.boss) { e.weak = nextWeak(ch); e.z = Math.min(0.95, e.z + L.boss.push); }
    }
    damage(e, n, ch);
    return weak;
  }

  function cast(ch, grade = 0) {
    const sp = L.spells[ch];
    if (!sp || S.phase !== 'fight') return false;
    const mul = L.gradeMul[grade] || 1;
    S.stats.casts++; S.stats.grades[grade]++;
    S.known.add(ch);
    if (S.teach === ch) S.teach = null;
    const all = near();
    // 弱點對得上的優先，再打最近的
    let targets = all.slice().sort((a, b) => (b.weak === ch) - (a.weak === ch) || a.z - b.z).slice(0, sp.targets);
    let combo = null;
    if (ch === '雷') {
      const wet = all.filter((e) => e.wet > 0);
      if (wet.length) { combo = wet.length > 1 ? '連鎖閃電' : '濕透觸電'; targets = [...new Set([...targets, ...wet])]; }
      emit('cast', { ch, grade, targets: targets.slice() });
      for (const e of targets) { const w = e.wet > 0; hitBy(ch, e, sp.dmg, mul, w ? L.wetBolt : 1); e.wet = 0; }
    } else {
      emit('cast', { ch, grade, targets: targets.slice() });
      if (ch === '風' && all.some((e) => e.burn > 0) && all.length > 1) { combo = '火燒連環'; for (const e of all) if (!e.burn) { e.burn = 3; e.burnTick = 0; } }
      if (ch === '冰' && targets.some((e) => e.wet > 0)) combo = '瞬間急凍';
      if (ch === '火' && targets.some((e) => e.freeze > 0)) combo = '冷熱炸裂';
      for (const e of targets) {
        const wet = e.wet > 0, cold = e.freeze > 0;
        hitBy(ch, e, sp.dmg, mul, (ch === '冰' && wet) || (ch === '火' && cold) ? 2 : 1);
        if (e.hp <= 0) continue;
        if (ch === '火') { e.freeze = 0; if (wet) e.wet = 0; else e.burn = sp.burn; }
        if (ch === '雨') { e.wet = sp.wet; e.burn = 0; }
        if (ch === '日') e.wet = 0;
        if (ch === '冰') { e.freeze = sp.freeze * (wet ? 2 : 1) * (e.boss ? 0.5 : 1); e.burn = 0; e.wet = 0; }
        if (ch === '風') e.z = Math.min(0.97, e.z + sp.push * (e.boss ? 0.25 : 1));
      }
      if (ch === '日' && S.hearts < L.hearts && S.t - S.lastHeal >= L.healEvery) { S.hearts++; S.lastHeal = S.t; emit('heal'); }
    }
    if (combo) { S.stats.combos++; emit('combo', { name: combo }); }
    return true;
  }

  function reach(e) {
    S.hearts--; S.stats.hits++;
    emit('ouch', { e });
    if (e.boss) e.z = 0.45; else { e.hp = 0; e.gone = true; }
    if (S.hearts <= 0) { S.phase = 'lost'; emit('lost'); }
  }

  function step(dt) {
    if (S.phase === 'gap') { S.gap -= dt; if (S.gap <= 0) startWave(S.wave + 1); return; }
    if (S.phase !== 'fight') return;
    S.t += dt; S.stats.time += dt;
    // 教新字的時候，第一隻走到一半會停下來等玩家寫
    const holding = S.teach && S.enemies.some((e) => e.weak === S.teach && e.z <= 0.5);
    if (!holding) S.waveT += dt;
    while (S.queue.length && S.queue[0].at <= S.waveT) { const q = S.queue.shift(); spawn(q.kind, q.x); }
    for (const e of S.enemies) {
      if (e.hp <= 0) continue;
      e.hurt = Math.max(0, e.hurt - dt); e.wet = Math.max(0, e.wet - dt);
      if (e.burn > 0) {
        e.burn = Math.max(0, e.burn - dt); e.burnTick += dt;
        if (e.burnTick >= 1) { e.burnTick -= 1; damage(e, 1, 'burn'); if (e.hp <= 0) continue; }
      }
      if (e.freeze > 0) { e.freeze = Math.max(0, e.freeze - dt); continue; }
      const travel = e.boss ? L.boss.travel : L.enemies[e.kind].travel;
      e.z -= dt * (1 - S.ease) / travel;
      if (S.teach && e.z < 0.5) e.z = 0.5;
      if (e.z <= 0) { reach(e); if (S.phase !== 'fight') return; }
    }
    const b = S.boss;
    if (b && b.hp > 0 && b.freeze <= 0) {
      b.next -= dt * (1 - S.ease);
      if (b.next <= 0) {
        b.next = L.boss.summonEvery;
        const n = 1 + b.half;
        if (S.enemies.filter((e) => e.hp > 0).length < 6) for (let i = 0; i < n; i++) {
          const kind = L.boss.minions[Math.floor((opt.random || Math.random)() * L.boss.minions.length)];
          spawn(kind, n === 1 ? -0.7 : -0.8 + 1.6 * i / (n - 1), Math.min(1, b.z + 0.02));
        }
        emit('summon');
      }
    }
    S.enemies = S.enemies.filter((e) => e.hp > 0);
    const over = b ? b.hp <= 0 : !S.queue.length && !S.enemies.length;
    if (over) {
      if (S.wave === L.waves.length - 1) {
        for (const e of S.enemies) emit('die', { e });
        S.enemies = []; S.phase = 'won'; emit('won');
      } else { S.phase = 'gap'; S.gap = 1.4; emit('clear', { i: S.wave }); }
    }
  }
  return {
    S, step, cast, startWave,
    // 每重來一次，怪就走慢一點，卡關的人多試幾次一定過得了
    retry() { S.ease = Math.min(L.easierMax, S.ease + L.easierPerRetry); S.hearts = L.hearts; S.lastHeal = -99; startWave(S.wave); },
    drain() { const e = S.events; S.events = []; return e; },
  };
}
