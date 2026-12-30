// 玩家的成長：等級、魔法陣圖、裝備、技能樹、掉寶、存檔。連線時每個人自己算自己的。
export const SLOTS = ['wand', 'hat', 'cape', 'charm'];
export function newHero() { return { v: 1, face: 'sasa', lv: 1, xp: 0, sp: 0, coin: 0, sigils: { bolt: 1 }, skill: {}, wear: {}, bag: [], pity: 0, kills: 0, lords: {}, chests: {}, goal: 0, potions: 3, first: {}, gid: 1, time: 0, best: 0 }; }
export function createHero(D, h, R = Math.random) {
  const G = Object.fromEntries(D.sigils.map((s) => [s.id, s])), K = Object.fromEntries(D.skills.map((s) => [s.id, s]));
  const need = () => Math.round(D.player.xp[0] * Math.pow(h.lv, D.player.xp[1])), sk = (id) => (h.skill[id] || 0) * K[id].v;
  const base = (it) => { const [k, a, b] = D.gearBase[it.slot]; return [k, (a + b * (it.lv - 1)) * D.rarity[it.rar].mul * (1 + 0.1 * (it.up || 0))]; };
  function stats() {
    const s = { lv: h.lv, atk: D.player.atk + D.player.atkLv * (h.lv - 1), hp: D.player.hp + D.player.hpLv * (h.lv - 1), def: 0, luck: sk('luck'), crit: D.player.crit + sk('crit'), area: 1 + sk('area'), cd: sk('cd'), speed: 1, vamp: sk('vamp'), neat: 0.08 + sk('neat'), echo: sk('echo'), bolt: 1 + sk('bolt'), multi: sk('multi'), pierce: sk('pierce'), dodgeCd: 1 - sk('dodge'), hpm: 1 + sk('hp'), elem: { fire: sk('fire'), ice: sk('ice'), zap: sk('zap'), wind: sk('wind'), light: 0, life: 0 }, sigils: h.sigils };
    for (const it of Object.values(h.wear)) { const [k, v] = base(it); s[k] += v; if (it.elem) s.elem[it.elem] += 0.12 + 0.06 * it.rar; for (const [a, x] of it.aff) { if (a === 'elem') for (const e in s.elem) s.elem[e] += x; else if (a === 'hp') s.hpm += x; else s[a] += x; } }
    s.def = Math.min(0.5, s.def); s.cdMul = 1 / (1 + s.cd); s.maxhp = Math.round(s.hp * s.hpm); return s;
  }
  function score(it) { if (!it) return 0; const [k, v] = base(it); return (k === 'atk' ? v * 10 : k === 'hp' ? v * 1.1 : v * 420) + it.aff.reduce((t, [a, x]) => t + x / D.affix[a][0] * 9, 0) + (it.elem ? 6 : 0); }
  function makeGear(lv, luck = 0, min = 0) {
    const slot = SLOTS[Math.floor(R() * 4)], r = R() / (1 + luck), rar = Math.max(min, r < 0.02 + lv * 0.0012 ? 3 : r < 0.12 ? 2 : r < 0.42 ? 1 : 0), pool = D.gear[slot], t = pool[Math.floor(R() * pool.length)], keys = Object.keys(D.affix).sort(() => R() - 0.5).slice(0, D.rarity[rar].aff);
    return { uid: h.gid++, slot, id: t.id, name: t.name, elem: t.elem || null, rar, lv, up: 0, aff: keys.map((k) => [k, +(D.affix[k][0] * (0.8 + R() * 0.6) * (1 + lv * 0.05)).toFixed(4)]) };
  }
  // 打倒怪：回傳要掉在地上的東西
  function loot(e, region) {
    const out = [], s = stats(), luck = 1 + s.luck, L = D.loot, big = e.lord ? 1 : 0; if (e.noLoot) return R() < 0.3 ? [{ t: 'heal' }] : [];
    if (big || e.elite || R() < L.coin * luck) out.push({ t: 'coin', n: Math.round((e.lord ? 40 : e.elite ? 12 : 2 + R() * 3) * (1 + e.lv * 0.12)) });
    if (R() < L.heal * luck || e.elite) out.push({ t: 'heal' });
    const pool = D.regions[region].sigils, un = pool.filter((x) => !h.sigils[x]), any = pool.filter((x) => (h.sigils[x] || 0) < D.sigilMax); h.kills++; h.pity++;
    let sig = null;
    if (e.lord) sig = !h.sigils[e.b.loot] ? e.b.loot : (any.concat(e.b.loot))[Math.floor(R() * (any.length + 1))];
    else if (h.kills === 3 && !h.sigils.fire1) sig = 'fire1'; else if (h.kills === 9 && !h.sigils.zap1) sig = 'zap1';
    else if (un.length && (h.pity >= L.pity || R() < L.sigil * luck * (e.elite ? 6 : 1))) sig = un[Math.floor(R() * un.length)]; else if (any.length && R() < L.sigil * luck * (e.elite ? 5 : 0.7)) sig = any[Math.floor(R() * any.length)];
    if (sig) { out.push({ t: 'sigil', sid: sig }); h.pity = 0; }
    const n = e.lord ? 3 : e.elite ? 1 : R() < L.gear * luck || h.kills === 6 ? 1 : 0; for (let i = 0; i < n; i++) out.push({ t: 'gear', it: makeGear(e.lv, s.luck, e.lord && !i ? 2 : e.elite || e.lord ? 1 : 0) });
    return out;
  }
  function gain(xp) { let up = 0; if (h.lv >= D.player.maxLv) return 0; h.xp += xp; while (h.xp >= need() && h.lv < D.player.maxLv) { h.xp -= need(); h.lv++; h.sp++; up++; } return up; }
  function learn(id) { const o = h.sigils[id] || 0; if (o >= D.sigilMax) { h.coin += 30; return { coin: 30 }; } h.sigils[id] = o + 1; return { isNew: !o, lv: o + 1 }; }
  const canSkill = (id) => { const k = K[id], L = D.skills.filter((s) => s.branch === k.branch), i = L.indexOf(k); return h.sp > 0 && (h.skill[id] || 0) < k.max && (!i || (h.skill[L[i - 1].id] || 0) > 0); };
  const price = (it) => Math.round((14 + it.lv * 7) * (1 + it.rar * 0.5) * Math.pow(1.55, it.up || 0));
  return { h, need, stats, score, base, makeGear, loot, gain, learn, canSkill, price,
    skill(id) { if (!canSkill(id)) return false; h.skill[id] = (h.skill[id] || 0) + 1; h.sp--; return true; },
    resetSkill() { let n = 0; for (const k in h.skill) n += h.skill[k]; h.skill = {}; h.sp += n; },
    take(it) { h.bag.unshift(it); if (!h.wear[it.slot]) return this.wear(it.uid), true; while (h.bag.length > 24) { const w = h.bag.reduce((a, b) => (score(a) < score(b) ? a : b)); this.sell(w.uid); } return false; },
    wear(uid) { const i = h.bag.findIndex((x) => x.uid === uid); if (i < 0) return; const it = h.bag.splice(i, 1)[0], old = h.wear[it.slot]; h.wear[it.slot] = it; if (old) h.bag.unshift(old); },
    sell(uid) { const i = h.bag.findIndex((x) => x.uid === uid); if (i < 0) return 0; const it = h.bag.splice(i, 1)[0], n = Math.round((5 + it.lv * 2) * (1 + it.rar)); h.coin += n; return n; },
    upgrade(slot) { const it = h.wear[slot]; if (!it || (it.up || 0) >= 8 || h.coin < price(it)) return false; h.coin -= price(it); it.up = (it.up || 0) + 1; return true; } };
}
