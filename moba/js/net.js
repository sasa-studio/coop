// 連線（公開網站、免登入）：跟其他沙沙連線遊戲同一套
// - 4 碼房號，PeerJS 點對點；TURN 中繼共用 coop 的 js/net_config.js
// - 房主說了算：只有房主跑規則（含電腦英雄），客人只送「指令」，每 0.1 秒收一次戰場快照
// - 客人斷線：他的英雄改由電腦接手；房主斷線：這場結束
import { createGame, step, buildMap, snapshot, SKEYS, LANES } from './sim.js';
import { aiInit, aiStep } from './ai.js';

const CODE_CHARS = 'ACDEFHJKMNPRTWXY3479';
const makeCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; };
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const SNAP_EVERY = 3; // 每 3 格（0.1 秒）送一次快照
const DT = 1 / 30;
const MAX_PLAYERS = 10;

async function importCfg(file, key) {
  for (const p of ['../js/' + file, './' + file]) {
    try { const m = await import(new URL(p, location.href).href); if (m && m[key]) return m[key]; } catch { /* 沒有這個檔 */ }
  }
  return null;
}
async function loadPeer() {
  if (window.Peer) return true;
  for (const src of ['../vendor/peerjs.min.js', 'vendor/peerjs.min.js']) {
    const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = src; sc.onload = () => res(!!window.Peer); sc.onerror = () => res(false); document.head.appendChild(sc); });
    if (ok) return true;
  }
  return false;
}
async function peerOpts() {
  const ice = await importCfg('net_config.js', 'NET_CONFIG');
  const opts = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(ice && Array.isArray(ice.iceServers) ? ice.iceServers : []) } };
  const ph = new URLSearchParams(location.search).get('peerhost');
  if (ph) { const [host, port] = ph.split(':'); Object.assign(opts, { host, port: +port || 443, path: '/', secure: false }); }
  return opts;
}

// ---------- 傳輸：房主可以接很多人 ----------
// 測試用 ?local：同一台電腦用 BroadcastChannel 模擬
function localHub(code, role) {
  const bc = new BroadcastChannel('sasa-moba-' + code);
  const myId = role === 'host' ? 'host' : 'c' + Math.random().toString(36).slice(2, 8);
  const hub = { myId, onjoin: null, onmsg: null, onleave: null, closed: false };
  bc.onmessage = (e) => {
    const d = e.data; if (!d || d.from === myId) return;
    if (d.to && d.to !== myId && d.to !== '*') return;
    if (role === 'host' && d.hello) { if (hub.onjoin) hub.onjoin(d.from); return; }
    if (d.bye) { if (hub.onleave) hub.onleave(d.from); return; }
    if (hub.onmsg) hub.onmsg(d.from, d.m);
  };
  hub.send = (to, m) => { if (!hub.closed) bc.postMessage({ from: myId, to, m }); };
  hub.close = () => { if (hub.closed) return; bc.postMessage({ from: myId, to: '*', bye: true }); hub.closed = true; bc.close(); };
  if (role !== 'host') setTimeout(() => bc.postMessage({ from: myId, to: 'host', hello: true }), 50);
  return Promise.resolve(hub);
}
async function peerHub(code, role) {
  if (/[?&]local\b/.test(location.search)) return localHub(code, role);
  if (!(await loadPeer())) throw new Error('load');
  const opts = await peerOpts();
  const hostId = 'sasa-moba-' + code.toLowerCase();
  const peer = role === 'host' ? new window.Peer(hostId, opts) : new window.Peer(opts);
  await new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('timeout')), 15000); peer.on('open', () => { clearTimeout(to); res(); }); peer.on('error', (e) => { clearTimeout(to); rej(e); }); });
  const hub = { myId: role === 'host' ? 'host' : peer.id, onjoin: null, onmsg: null, onleave: null, closed: false };
  const conns = new Map();
  const hook = (c, id) => {
    c.on('open', () => { conns.set(id, c); if (role === 'host' && hub.onjoin) hub.onjoin(id); if (role !== 'host' && hub.onopen) hub.onopen(); });
    c.on('data', (d) => { if (hub.onmsg) hub.onmsg(id, d); });
    const gone = () => { if (!conns.has(id)) return; conns.delete(id); if (hub.onleave) hub.onleave(id); };
    c.on('close', gone); c.on('error', gone);
  };
  if (role === 'host') peer.on('connection', (c) => { if (conns.size >= MAX_PLAYERS - 1) { setTimeout(() => c.close(), 300); return; } hook(c, c.peer); });
  else { hook(peer.connect(hostId, { reliable: true, serialization: 'json' }), 'host'); peer.on('error', () => { if (hub.onleave) hub.onleave('host'); }); }
  hub.send = (to, m) => {
    if (hub.closed) return;
    if (to === '*') { for (const c of conns.values()) if (c.open) c.send(m); }
    else { const c = conns.get(to); if (c && c.open) c.send(m); }
  };
  hub.close = () => { hub.closed = true; try { peer.destroy(); } catch { /* 已關 */ } };
  return hub;
}

// ---------- 收進來的指令只留認得的欄位 ----------
const NUM = (v) => (typeof v === 'number' && isFinite(v) ? Math.max(-1e5, Math.min(1e5, v)) : 0);
export function cleanCmd(T, c) {
  if (!c || typeof c !== 'object' || typeof c.c !== 'string') return null;
  const o = { c: c.c };
  switch (c.c) {
    case 'move': case 'amove': o.x = NUM(c.x); o.y = NUM(c.y); break;
    case 'joy': o.x = Math.max(-1, Math.min(1, NUM(c.x))); o.y = Math.max(-1, Math.min(1, NUM(c.y))); break;
    case 'attack': o.t = c.t | 0; break;
    case 'cast': if (!SKEYS.includes(c.k)) return null; o.k = c.k; o.x = NUM(c.x); o.y = NUM(c.y); o.t = c.t | 0; break;
    case 'learn': if (!SKEYS.includes(c.k)) return null; o.k = c.k; break;
    case 'buy': if (typeof c.i !== 'string' || !Object.hasOwn(T.items, c.i)) return null; o.i = c.i; break;
    case 'use': o.s = Math.max(0, Math.min(5, c.s | 0)); break;
    case 'reinf': if (!LANES.includes(c.lane)) return null; o.lane = c.lane; break;
    case 'smart': case 'stop': case 'recall': break;
    default: return null;
  }
  return o;
}

// ================== 房主 ==================
export async function hostRoom(T, me, ui) {
  const code = makeCode();
  ui.status('開房間中…');
  let hub;
  try { hub = await peerHub(code, 'host'); } catch (e) { ui.error('開不了房間（網路或伺服器忙），等一下再試'); return null; }
  const players = [{ id: 'host', name: me.name, hero: me.hero, team: 0, host: true }];
  let diff = 'normal', started = null;
  const freeHero = (want, id) => { const used = new Set(players.filter((p) => p.id !== id).map((p) => p.hero)); if (!used.has(want)) return want; return Object.keys(T.heroes).find((k) => !used.has(k)); };
  const teamOk = (t) => players.filter((p) => p.team === t).length < 5;
  const lobby = () => {
    const st = { t: 'lobby', code, players, diff };
    hub.send('*', st);
    ui.lobby({ ...st, isHost: true, myId: 'host' });
  };
  hub.onjoin = (id) => {
    if (started) { hub.send(id, { t: 'full', why: 'started' }); return; }
    if (players.length >= MAX_PLAYERS) { hub.send(id, { t: 'full', why: 'full' }); return; }
    players.push({ id, name: '朋友', hero: freeHero('mimi', id), team: teamOk(1) && players.filter((p) => p.team === 1).length < players.filter((p) => p.team === 0).length ? 1 : teamOk(1) ? 1 : 0 });
    lobby();
  };
  hub.onleave = (id) => {
    const i = players.findIndex((p) => p.id === id); if (i < 0) return;
    players.splice(i, 1);
    if (started) { const h = started.G.heroes.find((x) => x.peer === id); if (h) { h.ctrl = 'bot'; h.ai = { next: 0.3, buildI: 0, mode: 'lane' }; started.G.events.push({ e: 'left', id: h.id }); } }
    else lobby();
  };
  hub.onmsg = (id, m) => {
    if (!m || typeof m !== 'object') return;
    const p = players.find((x) => x.id === id);
    if (m.t === 'hello' && p && !started) { p.name = String(m.name || '朋友').slice(0, 8); p.hero = freeHero(T.heroes[m.hero] ? m.hero : 'mimi', id); lobby(); }
    else if (m.t === 'hero' && p && !started && T.heroes[m.hero]) { p.hero = freeHero(m.hero, id); lobby(); }
    else if (m.t === 'team' && p && !started && (m.team === 0 || m.team === 1) && teamOk(m.team)) { p.team = m.team; lobby(); }
    else if (m.t === 'cmd' && started) {
      const h = started.G.heroes.find((x) => x.peer === id); const c = cleanCmd(T, m.c);
      if (h && c && h.ctrl === 'remote') started.q.push({ ...c, h: h.id });
    }
  };
  lobby();
  ui.status('房間開好了，把房號傳給朋友');
  return {
    setHero(k) { if (started) return; players[0].hero = freeHero(k, 'host'); lobby(); },
    setTeam(t) { if (started) return; if (teamOk(t)) { players[0].team = t; lobby(); } },
    setDiff(d) { diff = d; lobby(); },
    start() {
      if (started) return;
      // 排隊伍：真人先、空位補電腦（不重複英雄）
      const used = new Set(players.map((p) => p.hero));
      const pool = Object.keys(T.heroes).filter((k) => !used.has(k));
      const slots = [];
      for (const team of [0, 1]) {
        const ps = players.filter((p) => p.team === team);
        for (const p of ps) slots.push({ team, hero: p.hero, ctrl: p.id === 'host' ? 'human' : 'remote', name: p.name, peer: p.id });
        for (let i = ps.length; i < 5; i++) slots.push({ team, hero: pool.shift() || 'sasa', ctrl: 'bot' });
      }
      const G = createGame(T, { slots, seed: (Math.random() * 1e9) | 0, diff });
      G.heroes.forEach((h, i) => { h.peer = slots[i].peer; });
      aiInit(G);
      started = { G, q: [] };
      for (const h of G.heroes) if (h.peer && h.peer !== 'host') hub.send(h.peer, { t: 'start', me: h.id, diff });
      ui.start(hostSession(G, started, hub), { diff });
    },
    close() { hub.close(); },
  };
}

function hostSession(G, S, hub) {
  let n = 0, outEv = [], localEv = [];
  // 分頁被切走時，瀏覽器會把畫面更新停掉；改用背景計時器繼續跑，朋友才不會卡住
  let lastTick = performance.now();
  const sess = {
    kind: 'host', V: G, get me() { return G.me; },
    send(c) { S.q.push({ ...c, h: G.me.id }); },
    tick(dt) {
      lastTick = performance.now();
      for (const e of G.ents) { e.px = e.x; e.py = e.y; }
      aiStep(G, dt);
      step(G, dt, S.q.splice(0));
      for (const e of G.events) { localEv.push(e); outEv.push(e); }
      G.events.length = 0;
      if (++n % SNAP_EVERY === 0 || G.over) {
        const snap = snapshot(G);
        snap.ev = outEv.filter((e) => e.e !== 'swing' || Math.random() < 0.5).slice(-120); outEv = [];
        hub.send('*', { t: 'snap', s: snap });
      }
    },
    takeEvents() { return localEv.splice(0); },
    alpha: (acc) => acc / DT,
    close() { clearInterval(bg); hub.close(); },
  };
  // 背景計時器用 Worker：一般 setInterval 在背景分頁會被壓到一秒一次，朋友那邊就變慢動作
  // 條件看「上次往下跑是多久前」，不看 document.hidden（被遮住的視窗畫面更新也會變很慢）
  const catchUp = () => {
    const now = performance.now();
    if (now - lastTick < 120) return;
    const k = Math.min(30, Math.floor((now - lastTick) / (DT * 1000)));
    const from = lastTick;
    for (let i = 0; i < k; i++) sess.tick(DT);
    lastTick = k === 30 ? now : from + k * DT * 1000; // 零頭留到下次，時間才不會越跑越慢
    sess.bgTicked = true;
    localEv.length = Math.min(localEv.length, 200);
  };
  let worker = null;
  try { worker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50);'], { type: 'text/javascript' }))); worker.onmessage = catchUp; } catch { worker = null; }
  const bg = worker ? 0 : setInterval(catchUp, 100);
  const close0 = sess.close;
  sess.close = () => { if (worker) worker.terminate(); close0(); };
  return sess;
}

// ================== 客人 ==================
export async function joinRoom(T, code, me, ui) {
  ui.status('連線中…');
  let hub;
  try { hub = await peerHub(code, 'client'); } catch (e) { ui.error('找不到這個房間，確認一下房號'); return null; }
  let view = null, myHero = 0, ready = false;
  const hello = () => hub.send('host', { t: 'hello', name: me.name, hero: me.hero });
  hub.onopen = hello; if (hub.myId && /[?&]local\b/.test(location.search)) setTimeout(hello, 120);
  const timeout = setTimeout(() => { if (!ready) ui.error('連不上房主，確認一下房號'); }, 15000);
  hub.onleave = (id) => { if (id === 'host') { if (view) { view.V.over = true; view.V.hostLeft = true; view.V.winner = -1; } else ui.error('房主離開了'); } };
  hub.onmsg = (_from, m) => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'lobby') { ready = true; clearTimeout(timeout); ui.lobby({ ...m, isHost: false, myId: hub.myId }); }
    else if (m.t === 'full') ui.error(m.why === 'started' ? '這場已經開打了' : '房間滿了');
    else if (m.t === 'start') { myHero = m.me; view = clientSession(T, hub, myHero); ui.start(view, { diff: m.diff }); }
    else if (m.t === 'snap' && view) view.apply(m.s);
  };
  return {
    setHero(k) { hub.send('host', { t: 'hero', hero: k }); },
    setTeam(t) { hub.send('host', { t: 'team', team: t }); },
    setDiff() {}, start() {},
    close() { hub.close(); },
  };
}

function clientSession(T, hub, myId) {
  const map = buildMap(T);
  const V = { kind: 'view', T, map, t: 0, ents: [], heroes: [], byId: new Map(), vis: [new Set(), new Set()], eyes: [[], []], teams: [{ kills: 0, reinfCd: 0 }, { kills: 0, reinfCd: 0 }], over: false, winner: -1 };
  let ev = [], lastAt = 0, gap = 100, meObj = null;
  const sess = {
    kind: 'client', V,
    get me() { return meObj; },
    send(c) { hub.send('host', { t: 'cmd', c }); },
    tick() {},
    takeEvents() { return ev.splice(0); },
    alpha() { return Math.min(1, (performance.now() - lastAt) / gap); },
    close() { hub.close(); },
    apply(s) {
      const now = performance.now(); if (lastAt) gap = gap * 0.8 + Math.min(300, now - lastAt) * 0.2; lastAt = now;
      applySnapshot(V, s);
      meObj = V.byId.get(myId) || meObj;
      if (s.ev) ev.push(...s.ev);
    },
  };
  return sess;
}

const KIND_R = { tower: 55, core: 95, courier: 14, proj: 0, zone: 0 };
export function applySnapshot(V, s) {
  const T = V.T;
  V.t = s.t; V.over = s.over; V.winner = s.winner; V.waveN = s.waveN; V.nextWave = s.nextWave;
  V.teams = s.teams.map((t) => ({ kills: t.kills, reinfCd: s.t + Math.max(0, t.reinfCd), lostT2: t.lostT2 }));
  const seen = new Set();
  for (const a of s.E) {
    const [id, kind, team, x, y, hp, maxHp] = a;
    let e = V.byId.get(id);
    if (!e) { e = { id, kind, team, x, y }; V.byId.set(id, e); }
    e.px = e.x; e.py = e.y; e.x = x; e.y = y; e.hp = hp; e.maxHp = maxHp; e.kind = kind; e.team = team; e.dead = false;
    if (kind === 'creep' || kind === 'neutral') { [e.type, e.face, e.moving, e.stunT, e.wind] = a.slice(7); e.r = (kind === 'creep' ? T.creeps[e.type] : T.neutral[e.type]).r; }
    else if (kind === 'tower') { [e.tier, e.lane, e.target] = a.slice(7); e.r = 55; e.range = T.towers[e.tier].range; }
    else if (kind === 'proj') { const [pk, shot, vx, vy, k, delay, owner] = a.slice(7); e.pk = pk; e.vx = vx / 100; e.vy = vy / 100; e.k = k; e.delay = delay; if (pk === 'line') { e.hero = shot; } else e.shot = shot; e.owner = owner || 0; }
    else if (kind === 'zone') { const [hero, k, radius, fired, fireIn] = a.slice(7); e.hero = hero; e.k = k; e.radius = radius; e.fired = !!fired; e.fire = s.t + fireIn / 100; }
    else if (kind === 'courier') { e.face = a[7]; }
    if (e.r == null) e.r = KIND_R[kind] || 20;
    seen.add(id);
  }
  for (const h of s.H) {
    let e = V.byId.get(h.id);
    if (!e) { e = { id: h.id, kind: 'hero' }; V.byId.set(h.id, e); }
    e.px = e.x != null ? e.x : h.x; e.py = e.y != null ? e.y : h.y;
    Object.assign(e, h, { kind: 'hero', dead: false, r: T.heroes[h.key].r, speedNow: h.speed });
    e.moving = !!h.moving; e.dash = !!h.dash;
    e.buffs = h.buffs.map((b) => ({ ...b, invis: !!b.invis, aura: b.aura ? { kind: b.aura, radius: b.r } : null }));
    seen.add(h.id);
  }
  for (const [id, e] of V.byId) if (!seen.has(id)) { e.dead = true; V.byId.delete(id); }
  V.heroes = s.H.map((h) => V.byId.get(h.id));
  V.ents = [...V.byId.values()];
  V.vis = s.vis.map((a) => new Set(a));
  // 視野圈（畫迷霧用）
  V.eyes = [[], []];
  for (const e of V.ents) {
    if (e.team !== 0 && e.team !== 1) continue;
    if (e.kind === 'hero') { if (e.respawnT <= 0) V.eyes[e.team].push([e.x, e.y, e.sight || T.hero.sight]); }
    else if (e.kind === 'creep') V.eyes[e.team].push([e.x, e.y, T.creeps[e.type].sight]);
    else if (e.kind === 'tower') V.eyes[e.team].push([e.x, e.y, 900]);
    else if (e.kind === 'core') V.eyes[e.team].push([e.x, e.y, 1000]);
  }
  T.teams.forEach((tm, i) => V.eyes[i].push([tm.fountain[0], tm.fountain[1], 900]));
}

export { DT };
void step;
