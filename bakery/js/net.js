// 線上房號連線：主機跑規則（權威），其他人只送按鍵、收快照。
// 傳輸層兩種：RoomTransport（Claude 頁面內建的房間，正式用）、LocalTransport（同一台電腦的分頁，測試用）
// 頻寬：主機快照每秒 12 次、每則 < 4KB；客人只在按鍵改變時送（最多每秒 10 次）＋每 0.4 秒心跳。

const TOPIC = 'net';
const CODE_CHARS = 'ACDEFHJKMNPRTWXY3479'; // 去掉容易看錯的字

export function makeCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export const myId = () => Math.random().toString(36).slice(2, 10);

// ---------- 傳輸層 ----------
export class LocalTransport {
  constructor(code) { this.bc = new BroadcastChannel('sasa-bakery-' + code); this.handlers = []; this.bc.onmessage = (e) => this.handlers.forEach((h) => h(e.data)); }
  static async open(code) { return new LocalTransport(code); }
  send(data) { this.bc.postMessage(data); }
  on(h) { this.handlers.push(h); }
  close() { this.bc.close(); }
  get ok() { return true; }
}

export class RoomTransport {
  static async available() {
    try { return !!(window.claude && window.claude.use && await window.claude.use('room')); } catch { return false; }
  }
  static async open(code) {
    const room = await window.claude.use('room');
    if (!room) throw new Error('no-room');
    const t = new RoomTransport();
    t.room = await room.join('bakery-' + code.toLowerCase());
    t.handlers = [];
    t.room.on(TOPIC, (msg) => { if (msg.sameTab) return; t.handlers.forEach((h) => h(msg.data, msg.peer)); }, (e) => { t.error = e.code; });
    return t;
  }
  send(data) { this.room.emit(TOPIC, data).catch((e) => { this.error = e && e.code; }); }
  on(h) { this.handlers.push(h); }
  close() { try { this.room.leave(); } catch { /* 已離開 */ } }
  get ok() { return this.room.connected(); }
}

// 一般網站（GitHub Pages 等）：PeerJS（WebRTC 點對點）。房主 id＝sasa-bakery-房號，客人連進來（星狀，最多 3 台）。
// 中繼（TURN）設定放在 net_config.js（公開網站用的前端帳密，不進 sasa-game 的 git）。
export class PeerTransport {
  static async load() {
    if (window.Peer) return true;
    for (const src of ['vendor/peerjs.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js']) {
      const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = src; sc.onload = () => res(!!window.Peer); sc.onerror = () => res(false); document.head.appendChild(sc); });
      if (ok) return true;
    }
    return false;
  }
  static async iceServers() {
    for (const path of ['./net_config.js', '../../js/net_config.js']) {
      try { const cfg = (await import(path)).NET_CONFIG; if (cfg && Array.isArray(cfg.iceServers) && cfg.iceServers.length) return cfg.iceServers; } catch { /* 沒有這個檔 */ }
    }
    return null;
  }
  static async open(code, role) {
    if (!(await PeerTransport.load())) throw new Error('連線元件載入失敗');
    const t = new PeerTransport(); t.handlers = []; t.conns = new Set(); t.queue = []; t.role = role; t.onclose = null;
    const id = 'sasa-bakery-' + code.toLowerCase();
    const ice = await PeerTransport.iceServers();
    const opts = ice ? { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...ice] } } : {};
    // 測試用：?peerhost=localhost:9000 改用自己架的 PeerJS 伺服器（tools/peertest.mjs）
    const ph = new URLSearchParams(location.search).get('peerhost');
    if (ph) { const [host, port] = ph.split(':'); Object.assign(opts, { host, port: +port || 443, path: '/', secure: false }); }
    t.peer = role === 'host' ? new window.Peer(id, opts) : new window.Peer(opts);
    await new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('timeout')), 15000);
      t.peer.on('open', () => { clearTimeout(to); res(); });
      t.peer.on('error', (e) => { clearTimeout(to); t.error = e.type; rej(e); });
    });
    const hook = (c) => {
      c.on('open', () => { t.conns.add(c); if (role !== 'host') { for (const m of t.queue) c.send(m); t.queue = []; } });
      c.on('data', (d) => t.handlers.forEach((h) => h(d)));
      c.on('close', () => { t.conns.delete(c); if (role !== 'host' && t.onclose) t.onclose(); });
    };
    if (role === 'host') t.peer.on('connection', (c) => { if (t.conns.size < 3) hook(c); else c.close(); });
    else { hook(t.peer.connect(id, { reliable: true, serialization: 'json' })); t.peer.on('error', (e) => { t.error = e.type; if (t.onclose) t.onclose(e.type); }); }
    return t;
  }
  send(data) {
    if (!this.conns.size && this.role !== 'host') { this.queue.push(data); if (this.queue.length > 20) this.queue.shift(); return; }
    for (const c of this.conns) if (c.open) c.send(data);
  }
  on(h) { this.handlers.push(h); }
  close() { try { this.peer.destroy(); } catch { /* 已關 */ } }
  get ok() { return !this.peer.disconnected; }
}

// 選擇傳輸層：?local（測試）→ Claude 試玩頁的房間 → 一般網站用 PeerJS
export async function openTransport(code, role) {
  if (/[?&]local/.test(location.search)) return LocalTransport.open(code);
  if (window.claude && window.claude.use && await Promise.race([RoomTransport.available(), new Promise((r) => setTimeout(() => r(false), 5000))])) return RoomTransport.open(code);
  return PeerTransport.open(code, role);
}

// ---------- 主機 ----------
// 大廳：slots = [{ owner（裝置 id）, local（那台裝置上的第幾位）, char }]
export class Host {
  constructor(transport, id, onChange) {
    this.t = transport; this.id = id; this.onChange = onChange;
    this.remote = new Map(); // 裝置 id → { last: 時間, slots: [索引] }
    this.inputs = new Map(); // `${owner}:${local}` → 打包的按鍵
    this.t.on((m) => this.handle(m));
    this.lobby = null; this.beatT = 0;
  }
  handle(m) {
    if (!m || typeof m !== 'object' || m.to && m.to !== this.id) return;
    if (m.t === 'hi' && typeof m.id === 'string') {
      const r = this.remote.get(m.id) || { slots: [] }; r.last = performance.now(); r.n = Math.max(1, Math.min(2, m.n | 0)); r.chars = Array.isArray(m.chars) ? m.chars.slice(0, 2).map(String) : []; this.remote.set(m.id, r);
      this.onChange && this.onChange('hi', m);
    } else if (m.t === 'in' && typeof m.id === 'string' && Array.isArray(m.v)) {
      const r = this.remote.get(m.id); if (r) r.last = performance.now();
      m.v.slice(0, 2).forEach((v, i) => this.inputs.set(m.id + ':' + i, v | 0));
    } else if (m.t === 'char' && typeof m.id === 'string') {
      this.onChange && this.onChange('char', m);
    } else if (m.t === 'bye' && typeof m.id === 'string') {
      this.remote.delete(m.id); this.onChange && this.onChange('bye', m);
    }
  }
  input(owner, local) { return this.inputs.get(owner + ':' + local) || 0; }
  sendLobby(lobby) { this.lobby = lobby; this.t.send({ t: 'lobby', host: this.id, ...lobby }); }
  start(info) { this.t.send({ t: 'start', host: this.id, ...info }); }
  snap(s) { this.t.send({ t: 's', host: this.id, d: s }); } // 快照自己也有 t 欄位（剩餘時間），要包起來
  // 沒心跳超過 6 秒的客人算離開
  prune(now) { for (const [id, r] of this.remote) if (now - r.last > 6000) { this.remote.delete(id); this.onChange && this.onChange('bye', { id }); } }
  close() { this.t.send({ t: 'end', host: this.id }); this.t.close(); }
}

// ---------- 客人 ----------
export class Guest {
  constructor(transport, id, onMsg) {
    this.t = transport; this.id = id; this.onMsg = onMsg; this.host = null;
    this.lastSent = ''; this.lastT = 0; this.snaps = [];
    this.t.on((m) => {
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
      if (m.host) this.host = m.host;
      if (m.t === 's' && m.d && Array.isArray(m.d.p)) { this.snaps.push({ at: performance.now(), s: m.d }); if (this.snaps.length > 6) this.snaps.shift(); }
      this.onMsg && this.onMsg(m);
    });
  }
  hello(n, chars) { this.t.send({ t: 'hi', id: this.id, n, chars }); }
  setChar(local, char) { this.t.send({ t: 'char', id: this.id, local, char }); }
  // 按鍵有變就送；沒變也每 0.4 秒送一次（心跳＋補掉的封包）
  sendInput(v, now) {
    const k = v.join(',');
    if (k !== this.lastSent && now - this.lastT > 90 || now - this.lastT > 400) { this.t.send({ t: 'in', id: this.id, v }); this.lastSent = k; this.lastT = now; }
  }
  bye() { this.t.send({ t: 'bye', id: this.id }); this.t.close(); }
}

// 兩張快照之間內插（位置），其他狀態用較新的那張；延遲 110ms 播放，網路抖一下也順。
// 這裡只算「資料上的目標位置」；畫面上的角色再由 main.js 用 Spring 跟上，不直接線性移動。
export function interpSnap(snaps, now, delay = 110) {
  if (!snaps.length) return null;
  const tt = now - delay;
  let a = snaps[0], b = snaps[snaps.length - 1];
  for (let i = 0; i < snaps.length - 1; i++) if (snaps[i].at <= tt && snaps[i + 1].at >= tt) { a = snaps[i]; b = snaps[i + 1]; break; }
  if (tt >= b.at) return b.s;
  const k = Math.max(0, Math.min(1, (tt - a.at) / Math.max(1, b.at - a.at)));
  const s = { ...b.s, p: b.s.p.map((p, i) => { const q = a.s.p[i]; if (!q) return p; const r = p.slice(); r[0] = q[0] + (p[0] - q[0]) * k; r[1] = q[1] + (p[1] - q[1]) * k; let d = p[4] - q[4]; d = Math.atan2(Math.sin(d), Math.cos(d)); r[4] = q[4] + d * k; return r; }) };
  return s;
}
