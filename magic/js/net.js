// 連線一起打：最多 4 人，免登入房號。房主算怪和傷害，客人自己算走路（所以不會卡），掉寶每個人各自一份。
// 傳輸：PeerJS＋js/net_config.js 的中繼；網址加 ?net=local 用同一台電腦的分頁互連（測試用）。
import { CAMP } from './world.js?v=3';
const QS = new URLSearchParams(location.search), MAX = 4, HZ = 0.1, r1 = Math.round, r2 = (v) => Math.round(v * 100) / 100, hyp = Math.hypot;
function script(src) { return new Promise((ok) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(!!window.Peer); s.onerror = () => ok(false); document.head.append(s); }); }
async function peer(id) {
  if (!window.Peer && !(await script(new URL('../../vendor/peerjs.min.js', import.meta.url).href)) && !(await script('https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js'))) throw new Error('連線元件載入失敗');
  let ice = []; try { ice = (await import('../../js/net_config.js')).NET_CONFIG.iceServers || []; } catch { /* 只用直連 */ }
  const o = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...ice] } }, h = QS.get('peerhost'); if (h) { const [host, port] = h.split(':'); Object.assign(o, { host, port: +port, path: '/', secure: false }); }
  return new Promise((ok, no) => { const p = id ? new window.Peer(id, o) : new window.Peer(o), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 15000); p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', (e) => { clearTimeout(t); no(e); }); });
}
// 兩種傳輸都變成同樣的「一條線」：{ send(obj), onmsg, onclose, close() }
async function listen(code, onLine) {
  if (QS.get('net') === 'local') { const ch = new BroadcastChannel('sasa-magic-' + code), L = new Map(); ch.onmessage = ({ data: d }) => { if (d.to !== 'host') return; if (!L.has(d.from)) { const l = { send: (m) => ch.postMessage({ to: d.from, m }), close: () => ch.postMessage({ to: d.from, bye: 1 }) }; L.set(d.from, l); onLine(l); } const l = L.get(d.from); if (d.bye) { L.delete(d.from); l.onclose && l.onclose(); } else l.onmsg && l.onmsg(d.m); }; return () => ch.close(); }
  const p = await peer('sasa-magic-' + code.toLowerCase()); p.on('disconnected', () => { try { p.reconnect(); } catch { /* 之後再試 */ } }); p.on('connection', (c) => { const l = { send: (m) => c.open && c.send(m), close: () => c.close() }; c.on('open', () => onLine(l)); c.on('data', (m) => l.onmsg && l.onmsg(m)); c.on('close', () => l.onclose && l.onclose()); }); return () => p.destroy();
}
async function dial(code) {
  if (QS.get('net') === 'local') { const ch = new BroadcastChannel('sasa-magic-' + code), id = Math.random().toString(36).slice(2), l = { send: (m) => ch.postMessage({ to: 'host', from: id, m }), close: () => { ch.postMessage({ to: 'host', from: id, bye: 1 }); ch.close(); } }; ch.onmessage = ({ data: d }) => { if (d.to !== id) return; if (d.bye) l.onclose && l.onclose(); else l.onmsg && l.onmsg(d.m); }; return l; }
  const p = await peer(null); return new Promise((ok, no) => { const c = p.connect('sasa-magic-' + code.toLowerCase(), { reliable: true, serialization: 'json' }), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 12000); p.on('error', (e) => { clearTimeout(t); no(e); }); const l = { send: (m) => c.open && c.send(m), close: () => p.destroy() }; c.on('data', (m) => l.onmsg && l.onmsg(m)); c.on('close', () => l.onclose && l.onclose()); c.on('open', () => { clearTimeout(t); ok(l); }); });
}
const ST = ['idle', 'chase', 'wind', 'dash', 'busy', 'home'], num = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);
const packE = (e) => [e.id, e.kind, e.lv, (e.elite ? 1 : 0) | (e.freeze > 0 ? 2 : 0) | (e.slow > 0 ? 4 : 0) | (e.burn > 0 ? 8 : 0) | (e.aggro ? 16 : 0) | (e.flash > 0 ? 32 : 0) | (e.dir < 0 ? 64 : 0) | (e.noLoot ? 128 : 0) | (e.tiny ? 256 : 0) | (e.stun > 0 ? 512 : 0), r1(e.x), r1(e.y), r1(e.hp), r1(e.max), ST.indexOf(e.st), r2(Math.max(0, e.tm)), e.aff || 0, e.gmax ? r2(e.guard / e.gmax) : 0];
const evE = (e) => ({ id: e.id, kind: e.kind, lv: e.lv, x: r1(e.x), y: r1(e.y), size: e.size, xp: e.xp, elite: e.elite, lord: e.lord, world: e.world, noLoot: e.noLoot, tiny: e.tiny, aff: e.aff });
// 客人送來的數值不能亂填：夾在合理範圍
function safeStats(s, D) { const o = { ...s }, E = {}; for (const k of ['fire', 'ice', 'zap', 'wind', 'light', 'life', 'earth']) E[k] = num((s.elem || {})[k], 0, 3); o.elem = E; for (const [k, a, b] of [['atk', 1, 400], ['maxhp', 50, 4000], ['def', 0, 0.55], ['crit', 0, 1], ['area', 1, 2], ['vamp', 0, 0.2], ['neat', 0, 1], ['echo', 0, 0.6], ['bolt', 1, 3], ['multi', 0, 3], ['pierce', 0, 4], ['dodgeCd', 0.4, 1], ['speed', 1, 1.6], ['lv', 1, 30], ['cdMul', 0.2, 1], ['trait', 1, 3], ['ult', 1, 2], ['charge', 1, 2], ['heal', 1, 2.5]]) o[k] = num(s[k], a, b); const g = {}; for (const k in s.sigils || {}) g[k] = num(s.sigils[k], 1, 5); o.sigils = g; o.face = D.chars[s.face] ? s.face : 'sasa'; return o; }

export async function hostRoom(code, { D, on }) {
  const lines = new Map(); let sim, me, n = 1, T = 0, look = null, evs = [];
  const r = { host: true, code, look(l) { look = l; }, attach(s, id) { sim = s; me = id; },
    count: () => lines.size + 1,
    tick(dt, ev) {
      for (const v of ev) evs.push(v.e ? { ...v, e: evE(v.e) } : v); T += dt; for (const [id, l] of lines) if (performance.now() - l.heard > 9000) drop(id); if (T < HZ) return; T = 0; const S = sim.S, out = evs; evs = [];
      const P = [...S.players.values()].map((p) => [p.id, r1(p.x), r1(p.y), r1(p.hp), p.st.maxhp, r1(p.shield), r2(p.mx), r2(p.my), r2(Math.max(0, p.dodge)), r2(Math.max(0, p.safe)), [r1(p.ult), p.boost > 0 ? 1 : 0], p.look || null]);
      for (const [id, l] of lines) { const q = S.players.get(id); if (!q) continue; const near = (o, m = 950) => hyp(o.x - q.x, o.y - q.y) < m; l.send({ t: 's', P: P.map((p) => (l.looks[p[0]] === JSON.stringify(p[11]) ? p.slice(0, 11) : ((l.looks[p[0]] = JSON.stringify(p[11])), p))), E: S.enemies.filter((e) => near(e)).map(packE), S: S.shots.filter((o) => near(o)).map((o) => [o.id, r1(o.x), r1(o.y), r1(o.vx), r1(o.vy), o.r, o.art]), B: S.bolts.filter((o) => near(o)).map((o) => [o.id, r1(o.x), r1(o.y), r1(o.vx), r1(o.vy), o.k, o.elem]), F: S.fields.filter((o) => near(o, 1200)).map((f) => [f.id, f.k, r1(f.x), r1(f.y), r1(f.r), r2(f.t), f.dur, r2(f.a || 0), r1(f.len || 0)]), V: out.filter((v) => { const o = v.e || (v.x !== undefined ? v : S.players.get(v.id)); return !o || near(o, 1100); }) }); }
    }, close() { for (const l of lines.values()) l.close(); stop(); } };
  function drop(id) { const l = lines.get(id); if (!l) return; lines.delete(id); if (sim) sim.removePlayer(id); on.info('一位朋友離開了'); }
  const stop = await listen(code, (l) => {
    if (lines.size >= MAX - 1) { l.send({ t: 'full' }); return; } const id = 'g' + n++; Object.assign(l, { heard: performance.now(), looks: {} });
    l.onclose = () => drop(id);
    l.onmsg = (m) => { if (!m || !sim) return; l.heard = performance.now(); let p = sim.S.players.get(id); if (m.t === 'hi') { if (p) return; lines.set(id, l); p = sim.addPlayer(id, safeStats(m.st || {}, D)); p.remote = true; p.look = m.look; l.send({ t: 'wel', id }); on.info('一位朋友加入了'); return; } if (!p) return;
      if (m.t === 'm' && p.hp > 0) { p.x = num(m.x, 50, 4750); p.y = num(m.y, 50, 4750); p.mx = num(m.a, -1, 1); p.my = num(m.b, -1, 1); if (p.mx || p.my) { p.fx = p.mx; p.fy = p.my; } } if (m.t === 'c' && typeof m.id === 'string') sim.cast(id, m.id, { q: num(m.a.q, 0, 1), dx: m.a.dx, dy: m.a.dy, x: m.a.x, y: m.a.y }); if (m.t === 'u') sim.ult(id); if (m.t === 'd') { p.cd = 0; sim.dodge(id); } if (m.t === 'h') sim.heal(id, num(m.n, 0, 9999)); if (m.t === 'st') { sim.setStats(id, safeStats(m.st, D)); } if (m.t === 'look') p.look = m.look; };
  }); return r;
}

export async function joinRoom(code, { D, W, on }) {
  const l = await dial(code), S = { t: 0, players: new Map(), enemies: [], shots: [], bolts: [], fields: [], ev: [] }, PD = D.player; let id = null, T = 0, heard = performance.now(), gone = false;
  const sync = (list, rows, mk, upd) => { const m = new Map(list.map((o) => [o.id, o])); return rows.map((r) => { const o = m.get(r[0]); if (o) { upd(o, r); return o; } return mk(r); }); };
  const hydrate = (e) => ({ ...e, b: D.lords[e.kind] || D.enemies[e.kind] });
  function snap(m) {
    heard = performance.now(); const seen = new Set(); for (const r of m.P) { seen.add(r[0]); let p = S.players.get(r[0]); if (!p) { p = { id: r[0], x: r[1], y: r[2], st: { maxhp: r[4], dodgeCd: 1, speed: 1 }, mx: 0, my: 0, fx: 0, fy: 1, cd: 0, dodge: 0, safe: 0 }; S.players.set(r[0], p); } p.hp = r[3]; p.shield = r[5]; [p.ult, p.boost] = r[10]; if (r[11]) p.look = r[11]; if (r[0] !== id) { p.tx = r[1]; p.ty = r[2]; p.mx = r[6]; p.my = r[7]; if (r[8] > 0.1 && p.dodge <= 0) p.dodge = r[8]; p.st.maxhp = r[4]; p.safe = r[9]; } } for (const k of [...S.players.keys()]) if (!seen.has(k) && k !== id) S.players.delete(k);
    const fl = (e, r) => { e.elite = !!(r[3] & 1); e.freeze = r[3] & 2 ? 1 : 0; e.slow = r[3] & 4 ? 1 : 0; e.burn = r[3] & 8 ? 1 : 0; e.aggro = !!(r[3] & 16); if (r[3] & 32) e.flash = 0.12; e.dir = r[3] & 64 ? -1 : 1; e.noLoot = !!(r[3] & 128); e.tiny = !!(r[3] & 256); e.stun = r[3] & 512 ? 1 : 0; e.tx = r[4]; e.ty = r[5]; e.hp = r[6]; e.max = r[7]; e.st = ST[r[8]] || 'idle'; e.tm = r[9]; e.aff = r[10] || undefined; e.guard = r[11]; e.gmax = 1; };
    S.enemies = sync(S.enemies, m.E, (r) => { const lord = !!D.lords[r[1]], b = lord ? D.lords[r[1]] : D.enemies[r[1]], e = { id: r[0], kind: r[1], lv: r[2], x: r[4], y: r[5], b, lord, world: !!b.world, r: b.r, size: b.size * (r[3] & 1 ? D.elite.size : r[3] & 256 ? D.tiny.size : 1), flash: 0 }; fl(e, r); return e; }, fl);
    const sh = (o, r) => { o.x += (r[1] - o.x) * 0.5; o.y += (r[2] - o.y) * 0.5; o.vx = r[3]; o.vy = r[4]; }; S.shots = sync(S.shots, m.S, (r) => ({ id: r[0], x: r[1], y: r[2], vx: r[3], vy: r[4], r: r[5], art: r[6] }), sh); S.bolts = sync(S.bolts, m.B, (r) => ({ id: r[0], x: r[1], y: r[2], vx: r[3], vy: r[4], k: r[5], elem: r[6] }), sh);
    S.fields = sync(S.fields, m.F, (r) => ({ id: r[0], k: r[1], x: r[2], y: r[3], r: r[4], t: r[5], dur: r[6], a: r[7], len: r[8] }), (o, r) => { o.x = r[2]; o.y = r[3]; });
    for (const v of m.V) { if (v.type === 'dodge' && v.id === id) continue; if (v.type === 'back' && v.id === id) { const p = S.players.get(id); if (p) { p.x = CAMP.x; p.y = CAMP.y + 95; } } if (v.type === 'down' && v.id === id) { const p = S.players.get(id); if (p) p.mx = p.my = 0; } S.ev.push(v.e ? { ...v, e: hydrate(v.e) } : v); }
  }
  const sim = { S, addPlayer(_i, st) { const p = { id, x: CAMP.x, y: CAMP.y + 95, hp: st.maxhp, st, mx: 0, my: 0, fx: 0, fy: 1, dodge: 0, safe: 0, cd: 0, shield: 0 }; S.players.set(id, p); return p; }, setStats(_i, st) { const p = S.players.get(id); if (p) p.st = st; l.send({ t: 'st', st }); }, ult() { const p = S.players.get(id); if (!p || p.hp <= 0 || p.ult < D.ultNeed) return false; p.ult = 0; l.send({ t: 'u' }); return true; }, cast(_i, k, a) { l.send({ t: 'c', id: k, a }); }, heal(_i, n) { l.send({ t: 'h', n }); }, drain: () => S.ev.splice(0),
    dodge() { const p = S.players.get(id); if (!p || p.hp <= 0 || p.cd > 0) return false; const m = hyp(p.mx, p.my); if (m > 0.1) { p.fx = p.mx / m; p.fy = p.my / m; } p.dodge = PD.dodge.time; p.safe = PD.dodge.safe; p.cd = PD.dodge.cd * p.st.dodgeCd; l.send({ t: 'd' }); S.ev.push({ type: 'dodge', id, x: p.x, y: p.y }); return true; },
    step(dt) { S.t += dt; const k = 1 - Math.exp(-dt * 13); for (const p of S.players.values()) { p.safe -= dt; if (p.id !== id) { if (p.dodge > 0) p.dodge -= dt; if (p.tx !== undefined) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; } continue; } p.cd -= dt; if (p.hp <= 0) continue; if (p.dodge > 0) { p.dodge -= dt; p.x += p.fx * PD.dodge.speed * dt; p.y += p.fy * PD.dodge.speed * dt; W.collide(p, PD.r * 0.7); } else { const m = hyp(p.mx, p.my); if (m > 0.05) { const q = Math.min(1, m) / m * PD.speed * p.st.speed * dt; p.x += p.mx * q; p.y += p.my * q; p.fx = p.mx / m; p.fy = p.my / m; W.collide(p, PD.r); } } }
      for (const e of S.enemies) { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.flash -= dt; e.tm -= dt; } for (const L of [S.shots, S.bolts]) for (const o of L) { o.x += o.vx * dt; o.y += o.vy * dt; } for (const f of S.fields) f.t += dt; } };
  const r = { guest: true, code, sim, id: null, look(k) { l.send({ t: 'look', look: k }); }, lost: () => gone || performance.now() - heard > 7000, tick(dt) { T += dt; if (T < 0.066) return; T = 0; const p = S.players.get(id); if (p) l.send({ t: 'm', x: r1(p.x), y: r1(p.y), a: r2(p.mx), b: r2(p.my) }); }, close() { l.close(); } };
  l.onclose = () => { gone = true; };
  await new Promise((ok, no) => { const t = setTimeout(() => { l.close(); no(new Error('timeout')); }, 8000); l.onmsg = (m) => { if (!m) return; if (m.t === 'full') { clearTimeout(t); l.close(); no(new Error('full')); } if (m.t === 'wel') { clearTimeout(t); id = r.id = m.id; l.onmsg = (q) => q && q.t === 's' && snap(q); ok(); } }; l.send({ t: 'hi', ...on.hello() }); });
  return r;
}
