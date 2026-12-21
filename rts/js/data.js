// 數值組裝：兵種骨架（roles）× 陣營（factions）→ 每個陣營自己的小兵。
// 載入 tuning.json 後呼叫一次 expandTuning；之後 tuning.units 裡就有 sand_worker、forest_melee、hero_sasa…
export const ROLES = ['worker', 'melee', 'ranged', 'heavy', 'fast'];
export const PLAY_FACTIONS = ['sand', 'forest', 'pond', 'wind'];

export function expandTuning(t) {
  if (t._expanded) return t;
  for (const fk of PLAY_FACTIONS) {
    const f = t.factions[fk], m = f.mods || {};
    for (const role of ROLES) {
      const base = t.roles[role], over = f.units[role] || {};
      const u = JSON.parse(JSON.stringify(base));
      Object.assign(u, over);
      u.faction = fk; u.role = role; u.body = f.body;
      if (m.hp) u.hp = Math.round(u.hp * m.hp);
      if (m.speed) u.speed = Math.round(u.speed * m.speed);
      if (m.sight) u.sight = Math.round(u.sight * m.sight);
      if (m.rangedRange && role === 'ranged') u.range += m.rangedRange;
      if (m.cost && role !== 'worker') for (const k in u.cost) u.cost[k] = Math.round(u.cost[k] * m.cost / 5) * 5;
      t.units[fk + '_' + role] = u;
    }
    const h = JSON.parse(JSON.stringify(t.heroes[f.hero]));
    h.faction = fk; h.role = 'hero'; h.hero = f.hero;
    t.units['hero_' + f.hero] = h;
  }
  t._expanded = true;
  return t;
}

export const unitId = (faction, role) => (role === 'hero' ? 'hero_' + heroKey(faction) : faction + '_' + role);
let _t = null;
export function bindTuning(t) { _t = t; }
function heroKey(f) { return _t ? _t.factions[f].hero : { sand: 'sasa', forest: 'hulu', pond: 'guadi', wind: 'gaga' }[f]; }

// 陣營的科技：eco 在主堡，tech1～3 在營房
export function techFor(t, faction, slot) {
  const list = (t.factions[faction] && t.factions[faction].research) || [];
  return list.find((r) => t.research[r] && t.research[r].slot === slot) || null;
}

// 建築在這個陣營叫什麼
export function bname(t, faction, type) {
  const f = t.factions[faction];
  return (f && f.bnames && f.bnames[type]) || t.buildings[type].name;
}
