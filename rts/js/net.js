// 連線對戰（公開網站，不用登入）：跟格鬥、麵包坊同一套
// - 4 碼房號，PeerJS 點對點；TURN 中繼共用 coop 的 js/net_config.js
// - 鎖步（lockstep）：兩邊各跑同一份規則、同一個種子，只交換「指令」（移動、蓋房子、練兵…）
//   規則只用 + - * / 與 sqrt，各瀏覽器算出來一樣；每 60 格比一次狀態指紋，
//   萬一對不上，房主把整個戰場傳過去讓客人對齊（正常不會發生）。
// - 指令晚 DELAY 格才生效，讓對方的指令有時間送到；沒收到就等。
const CODE_CHARS = 'ACDEFHJKMNPRTWXY3479';
export const makeCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; };
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export const DELAY = 6;          // 1/30 秒一格，預設 200 毫秒；開打時依實測調整（4～15 格）
const HASH_EVERY = 60;
const KEEP = 900;                // 保留最近 30 秒的指令（對齊時要重算）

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

// 傳輸層：send(物件)、onmsg、onclose
export async function openWire(code, role) {
  const w = { onmsg: null, onclose: null, closed: false, open: false };
  const lost = (why) => { if (w.closed) return; w.closed = true; if (w.onclose) w.onclose(why); };
  if (/[?&]local\b/.test(location.search)) { // 測試：同一台電腦兩個分頁
    const bc = new BroadcastChannel('sasa-rts-' + code); const me = role;
    bc.onmessage = (e) => { if (e.data && e.data.from !== me && w.onmsg) { w.open = true; w.onmsg(e.data.m); } };
    w.send = (m) => { if (!w.closed) bc.postMessage({ from: me, m }); };
    w.close = () => { w.closed = true; bc.close(); };
    w.open = true; return w;
  }
  if (!(await loadPeer())) throw new Error('load');
  const ice = await importCfg('net_config.js', 'NET_CONFIG');
  const opts = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(ice && Array.isArray(ice.iceServers) ? ice.iceServers : []) } };
  const ph = new URLSearchParams(location.search).get('peerhost');
  if (ph) { const [host, port] = ph.split(':'); Object.assign(opts, { host, port: +port || 443, path: '/', secure: false }); }
  const id = 'sasa-rts-' + code.toLowerCase();
  const peer = role === 'host' ? new window.Peer(id, opts) : new window.Peer(opts);
  await new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('timeout')), 15000); peer.on('open', () => { clearTimeout(to); res(); }); peer.on('error', (e) => { clearTimeout(to); rej(e); }); });
  let conn = null, queue = [];
  const hook = (c) => {
    c.on('open', () => { conn = c; w.open = true; for (const m of queue) c.send(m); queue = []; if (w.onopen) w.onopen(); });
    c.on('data', (d) => { if (w.onmsg) w.onmsg(d); });
    c.on('close', () => lost('close')); c.on('error', () => lost('close'));
  };
  if (role === 'host') peer.on('connection', (c) => { if (conn) { setTimeout(() => c.close(), 300); return; } hook(c); });
  else { hook(peer.connect(id, { reliable: true, serialization: 'json' })); peer.on('error', (e) => lost(e && e.type)); }
  w.send = (m) => { if (w.closed) return; if (conn && conn.open) conn.send(m); else { queue.push(m); if (queue.length > 200) queue.shift(); } };
  w.close = () => { w.closed = true; try { peer.destroy(); } catch { /* 已關 */ } };
  return w;
}

// 指令要能安全地從網路收進來：只留認得的欄位
const NUM = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const IDS = (a) => (Array.isArray(a) ? a.slice(0, 200).map((x) => x | 0) : []);
const STR = (s) => (typeof s === 'string' ? s.slice(0, 24) : '');
export function cleanCmd(c, p) {
  if (!c || typeof c !== 'object') return null;
  const k = STR(c.c);
  const o = { c: k, p };
  switch (k) {
    case 'move': Object.assign(o, { ids: IDS(c.ids), x: NUM(c.x), y: NUM(c.y), am: !!c.am }); break;
    case 'stop': o.ids = IDS(c.ids); break;
    case 'smart': Object.assign(o, { ids: IDS(c.ids), x: NUM(c.x), y: NUM(c.y), t: c.t | 0 }); break;
    case 'build': Object.assign(o, { b: STR(c.b), tx: c.tx | 0, ty: c.ty | 0, ids: IDS(c.ids) }); break;
    case 'train': Object.assign(o, { bid: c.bid | 0, u: STR(c.u) }); break;
    case 'research': Object.assign(o, { bid: c.bid | 0, r: STR(c.r) }); break;
    case 'cancel': Object.assign(o, { bid: c.bid | 0, i: c.i | 0 }); break;
    case 'rally': Object.assign(o, { bid: c.bid | 0, x: NUM(c.x), y: NUM(c.y), t: c.t | 0 }); break;
    case 'skill': case 'resign': break;
    default: return null;
  }
  return o;
}

export class Lockstep {
  constructor(wire, side) {
    this.w = wire; this.side = side; this.other = 1 - side;
    this.reset(0, DELAY);
    this.rtt = 0; this.pingT = 0; this.lastRecv = performance.now();
  }
  reset(gid, delay) {
    this.gid = gid | 0; this.delay = Math.max(4, Math.min(15, delay | 0 || DELAY));
    this.inputs = [new Map(), new Map()]; this.tick = 0; this.pending = []; this.sentTo = -1;
    this.hashes = new Map(); this.remoteHash = new Map(); this.desync = false; this.needSnap = false; this.snap = null;
  }
  // 介面下的指令先排著，下一格一起送
  queue(cmd) { this.pending.push(cmd); }
  // 每格開始：把這格收集的指令登記到 tick+delay，送給對方
  pushLocal() {
    let t = this.tick + this.delay;
    if (t <= this.sentTo) {
      // 對齊後重算時，這格早就送過了；新的指令排到下一個還沒送的格子
      if (!this.pending.length) return;
      t = this.sentTo + 1;
    }
    const batch = this.pending; this.pending = [];
    this.inputs[this.side].set(t, batch);
    this.sentTo = t;
    this.w.send({ t: 'in', g: this.gid, k: t, c: batch });
  }
  ready() { const t = this.tick; return t < this.delay || (this.inputs[0].has(t) && this.inputs[1].has(t)); }
  // 取出這一格兩邊的指令（房主先、客人後，兩邊順序一樣）
  take() {
    const t = this.tick;
    if (t < this.delay) return [];
    const out = [];
    for (const s of [0, 1]) for (const c of this.inputs[s].get(t) || []) { const cc = cleanCmd(c, s); if (cc) out.push(cc); }
    return out;
  }
  // 算完一格之後
  after(hash) {
    const t = this.tick;
    if (t % HASH_EVERY === 0) {
      this.hashes.set(t, hash);
      this.w.send({ t: 'h', g: this.gid, k: t, h: hash });
      const r = this.remoteHash.get(t);
      if (r !== undefined && r !== hash) this.onDesync(t);
    }
    this.tick++;
    const old = this.tick - KEEP;
    if (old > 0) { this.inputs[0].delete(old); this.inputs[1].delete(old); this.hashes.delete(old); this.remoteHash.delete(old); }
  }
  onDesync(t) { this.desync = true; if (this.side === 0) this.needSnap = t; else this.w.send({ t: 'resync', g: this.gid, k: t }); }
  onRemote(m) {
    this.lastRecv = performance.now();
    if (!m || m.g !== this.gid) return;
    if (m.t === 'in' && Number.isInteger(m.k)) this.inputs[this.other].set(m.k, Array.isArray(m.c) ? m.c.slice(0, 40) : []);
    else if (m.t === 'h' && Number.isInteger(m.k)) {
      this.remoteHash.set(m.k, m.h >>> 0);
      const mine = this.hashes.get(m.k);
      if (mine !== undefined && mine !== (m.h >>> 0)) this.onDesync(m.k);
    } else if (m.t === 'resync' && this.side === 0) this.needSnap = m.k | 0 || 1;
    else if (m.t === 'snap' && this.side === 1 && typeof m.s === 'string') this.snap = { k: m.k | 0, s: m.s };
  }
  ping() { this.pingT = performance.now(); this.w.send({ t: 'p', g: this.gid }); }
  suggestDelay() { if (!this.rtt) return DELAY; return Math.max(4, Math.min(15, Math.ceil((this.rtt / 2 + 70) / (1000 / 30)))); }
}
