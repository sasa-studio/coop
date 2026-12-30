// 跨遊戲共用的角色存檔（大世界與每款沙沙遊戲讀寫同一份）。純邏輯，不碰畫面。
// 存的只有「事實」：做過什麼事蹟、花過多少、有哪些裝扮。沙幣餘額和素質都是現算的，
// 而且事實只會變多，所以兩台裝置、兩個分頁、重複回報都能安全合併，不會重複給錢。
// 各遊戲自己的進度（等級、背包、關卡）不放這裡；買了哪款遊戲也不放，要當場問平台。
export const V = 1, KEY = 'sasa-profile';
const ID = /^[a-z][a-z0-9_.-]{0,39}$/i, obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const count = (n) => (Number.isFinite(n) && n > 0 ? Math.min(1e9, Math.floor(n)) : 0);
const counts = (o) => Object.fromEntries(Object.entries(obj(o)).filter(([k, n]) => ID.test(k) && count(n)).map(([k, n]) => [k, count(n)]));
const maxOf = (a, b) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] || 0, b[k]); return r; };
const def = (table, id) => (ID.test(id) && table && Object.hasOwn(table, id) ? table[id] : null);

export const blank = () => ({ v: V, hero: { name: '', friend: 'sasa', look: null, wear: {}, at: 0 }, feats: {}, spent: {}, items: {} });

// 整理成合法的樣子。看不懂的欄位、別款遊戲的事蹟一律留著：比較舊的遊戲存檔時不可以弄丟新遊戲的資料
export function clean(raw) {
  const s = obj(raw), h = obj(s.hero), feats = {};
  for (const [g, f] of Object.entries(obj(s.feats))) if (ID.test(g)) feats[g] = counts(f);
  const wear = Object.fromEntries(Object.entries(obj(h.wear)).filter(([k, v]) => ID.test(k) && typeof v === 'string' && ID.test(v)));
  return { ...s, v: V, feats, spent: counts(s.spent), items: counts(s.items),
    hero: { ...h, name: typeof h.name === 'string' ? h.name : '', friend: typeof h.friend === 'string' ? h.friend : 'sasa', look: h.look && typeof h.look === 'object' ? h.look : null, wear, at: count(h.at / 1000) ? Math.floor(h.at) : 0 } };
}

// 合併兩份：事實取多的，名字與造型取最後改的
export function merge(x, y) {
  let a = clean(x), b = clean(y);
  if (b.hero.at > a.hero.at || (b.hero.at === a.hero.at && JSON.stringify(b.hero) > JSON.stringify(a.hero))) [a, b] = [b, a];
  const feats = { ...a.feats }; for (const g in b.feats) feats[g] = maxOf(feats[g] || {}, b.feats[g]);
  return { ...b, ...a, feats, spent: maxOf(a.spent, b.spent), items: maxOf(a.items, b.items) };
}

export function coinsOf(s, C) {
  let n = 0;
  for (const g in s.feats) for (const [id, c] of Object.entries(s.feats[g])) { const f = def(def(C.games, g)?.feats, id); if (f?.coin) n += f.coin * Math.min(c, f.max); }
  for (const k in s.spent) n -= s.spent[k];
  return Math.max(0, n);
}
export function traitsOf(s, C) {
  const T = C.traits, out = Object.fromEntries(Object.keys(T.list).map((k) => [k, 0]));
  for (const g in s.feats) {
    const mine = {};
    for (const [id, c] of Object.entries(s.feats[g])) { const f = def(def(C.games, g)?.feats, id); if (f?.trait) mine[f.trait] = (mine[f.trait] || 0) + Math.floor(Math.min(c, f.max) / (f.per || 1)); }
    for (const k in mine) if (k in out) out[k] = Math.min(T.max, out[k] + Math.min(T.perGame, mine[k]));
  }
  return out;
}

// 網頁版存在瀏覽器；Steam 版換成讀寫檔案的 store（一樣是 read(名稱)、write(名稱, 文字)）
export const browserStore = { read: (k) => localStorage.getItem(k), write: (k, t) => localStorage.setItem(k, t) };
const parse = (t) => { try { const x = JSON.parse(t); return x && typeof x === 'object' && !Array.isArray(x) && Number.isInteger(x.v) ? x : null; } catch { return null; } };

// owns(遊戲編號)：Steam 版接「有沒有買這個 DLC」，網頁版不鎖
export function openProfile(C, { store = browserStore, now = Date.now, owns = () => true } = {}) {
  const get = (k) => { try { return parse(store.read(k)); } catch { return null; } };
  const disk = () => get(KEY) || get(KEY + '-bak');
  let s = blank(), readOnly = false;
  const pull = () => { const d = disk(); if (!d) return; if (d.v > V) readOnly = true; s = merge(d, s); };
  // 每次都先讀最新的再併進去；比我新的格式只讀不寫。回傳有沒有真的存進去
  function save(change) {
    pull(); change(s); if (readOnly) return false;
    try { const old = store.read(KEY); if (parse(old)) store.write(KEY + '-bak', old); store.write(KEY, JSON.stringify(s)); return true; } catch { return false; }
  }
  pull();
  const setHero = (o) => save((q) => { q.hero = { ...q.hero, ...o, at: Math.max(now(), q.hero.at + 1) }; });
  return {
    get data() { return structuredClone(s); }, get readOnly() { return readOnly; },
    get coins() { return coinsOf(s, C); }, get traits() { return traitsOf(s, C); },
    get name() { return s.hero.name; }, get friend() { return C.friends.includes(s.hero.friend) ? s.hero.friend : 'sasa'; }, get look() { return structuredClone(s.hero.look); },
    // 現在穿的：只算真的擁有、而且這份規則表認得的
    get wear() { return Object.fromEntries(Object.entries(s.hero.wear).filter(([slot, id]) => s.items[id] && def(C.items, id)?.slot === slot)); },
    has: (id) => !!s.items[id],
    // 素質換成倍率：1.00～1.10。對戰與排行榜不可以用
    boost(trait) { return 1 + (traitsOf(s, C)[trait] || 0) * C.traits.effect; },
    // 回報「到目前為止總共幾次」，不是「又多了一次」，重複回報也不會多給
    report(game, totals) { const t = counts(totals); return save((q) => { q.feats[game] = maxOf(q.feats[game] || {}, t); }); },
    gain(id) { return !!def(C.items, id) && save((q) => { q.items[id] = 1; }); },
    buy(id) { pull(); const it = def(C.items, id); if (!it?.price || s.items[id] || readOnly || coinsOf(s, C) < it.price) return false; return save((q) => { q.spent[id] = it.price; q.items[id] = 1; }); },
    setName(n) { return setHero({ name: [...String(n).trim()].slice(0, C.nameMax).join('') }); },
    setFriend(f) { return C.friends.includes(f) && setHero({ friend: f }); },
    setLook(look) { return setHero({ look: structuredClone(look) }); },
    putOn(slot, id) { if (id !== null && !(s.items[id] && def(C.items, id)?.slot === slot)) return false; pull(); const w = { ...s.hero.wear }; if (id === null) delete w[slot]; else w[slot] = id; return setHero({ wear: w }); },
    // 小鎮入口：open 可以進去、locked 看得到但要買、soon 還沒做好
    entry(game) { const g = def(C.games, game); return !g ? 'soon' : g.sale === 'dlc' && !owns(game) ? 'locked' : 'open'; },
    // 把另一份存檔（例如從網頁版帶過來的）併進來；太新的格式不收
    absorb(text) { const d = parse(text); return !!d && d.v <= V && save((q) => { s = merge(q, d); }); },
  };
}
