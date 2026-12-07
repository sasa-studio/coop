// 連線版：兩台電腦各跑一份一模一樣的規則，只互傳「每一格按了哪些鍵」。
// 做法是 rollback（倒帶重算）：對方的按鍵還沒到就先猜「跟上一格一樣」，
// 真的按鍵到了、發現猜錯，就倒回那一格用正確的按鍵重算到現在。規則是逐格一致的，所以兩邊畫面會一樣。
//
// 傳輸層三種（同一套訊息格式）：
//   RoomTransport  — 放在 Claude 試玩頁（artifact）裡：用頁面的 room 能力（同一個房號的人互傳訊息）
//   PeerTransport  — 放在一般網站（GitHub Pages 等）：用 PeerJS（WebRTC 點對點）
//   LocalTransport — 同一台電腦兩個分頁（BroadcastChannel），自動測試用，可模擬延遲與掉封包

export const CMD = { REGROUP: 16 };     // 放在按鍵位元裡的指令：一起回燈柱（任何一方按都算，兩邊在同一格執行）
const KEY_MASK = 15;

// ---------- 規則存檔／讀檔（倒帶用） ----------
// 關卡資料（lv）、數值（T）、角色數值（players[i].d）是唯讀的，共用參考，不複製。
export function snapshotSim(sim) {
  const o = {};
  for (const k of Object.keys(sim)) {
    if (k === 'lv' || k === 'T' || k === 'events') continue;
    if (k === 'players') o.players = sim.players.map((p) => { const { d, ...rest } = p; return structuredCloneSafe(rest); });
    else o[k] = structuredCloneSafe(sim[k]);
  }
  return o;
}
export function restoreSim(sim, snap) {
  for (const k of Object.keys(snap)) {
    if (k === 'players') sim.players = snap.players.map((p, i) => Object.assign(structuredCloneSafe(p), { d: playerDef(sim, i) }));
    else sim[k] = structuredCloneSafe(snap[k]);
  }
  sim.events = [];
}
// 這關第 i 位的角色數值（第二世界起 2P 換朋友，例如米米）
function playerDef(sim, i) {
  if (i === 1 && sim.lv && sim.lv.partner) for (const q of sim.T.partners || []) if (q.id === sim.lv.partner) return q;
  return sim.T.players[i];
}
const structuredCloneSafe = (v) => (v === null || typeof v !== 'object' ? v : typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

// 比對用的短雜湊（FNV-1a）
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

// ---------- 倒帶重算的核心（不碰畫面，可以在 node 測） ----------
// me：自己是哪個角色（0＝沙沙／房主，1＝呼嚕／加入的人）
// sim：規則（CoopSim）。send(msg)：送出訊息。
export class NetSession {
  constructor({ me, sim, send, delay = 2, maxPred = 10, now = () => Date.now() }) {
    this.me = me; this.sim = sim; this.send = send; this.delay = delay; this.maxPred = maxPred; this.now = now;
    this.local = [];            // 自己每一格的按鍵（已經排進去的）
    this.remote = [];           // 對方每一格的真實按鍵
    this.used = [];             // 每一格算的時候用的對方按鍵（猜的或真的）
    this.remoteMax = -1;        // 對方按鍵連續收到第幾格
    this.ackByRemote = -1;      // 對方說已經收到我第幾格
    this.snaps = new Map();     // 第 f 格開始前的狀態
    this.rollFrom = Infinity;
    this.remoteCur = 0; this.remoteLag = 0; this.myLagAtRecv = 0;
    this.hashes = new Map(); this.nextHash = 60; this.remoteHashes = new Map(); this.desync = -1;
    this.lastRecv = now(); this.lastSend = 0; this.skipCool = 0;
    this.stats = { rollbacks: 0, resim: 0, stalls: 0, skips: 0 };
    for (let f = 0; f < delay; f++) this.local[f] = 0;
  }

  get cur() { return this.sim.tick; }

  // 收到對方的訊息
  onMessage(m) {
    this.lastRecv = this.now();
    if (m.t !== 'in') return;
    const s = m.s || '';
    for (let k = 0; k < s.length; k++) {
      const f = m.f + k;
      if (this.remote[f] !== undefined) continue;
      const v = parseInt(s[k], 36);
      this.remote[f] = v;
      if (f < this.cur && this.used[f] !== v) this.rollFrom = Math.min(this.rollFrom, f);
    }
    while (this.remote[this.remoteMax + 1] !== undefined) this.remoteMax++;
    if (m.a > this.ackByRemote) this.ackByRemote = m.a;
    if (typeof m.c === 'number') { this.remoteCur = Math.max(this.remoteCur, m.c); this.remoteLag = m.l || 0; this.myLagAtRecv = this.cur - m.c; }
    if (Array.isArray(m.hs)) for (const [f, h] of m.hs) { this.remoteHashes.set(f, h); this.checkHash(f); }
  }

  checkHash(f) {
    const a = this.hashes.get(f), b = this.remoteHashes.get(f);
    if (a !== undefined && b !== undefined && a !== b && this.desync < 0) this.desync = f;
  }

  predict(f) {
    // 猜對方的按鍵：跟最後收到的一樣（指令位元不猜）
    if (this.remote[f] !== undefined) return this.remote[f];
    const last = this.remoteMax >= 0 ? this.remote[this.remoteMax] : 0;
    return last & KEY_MASK;
  }

  // 算一格（f＝sim.tick），回傳這一格的事件
  stepOne(onCommand) {
    const f = this.cur;
    if (f > this.remoteMax || f % 60 === 0) this.snaps.set(f, snapshotSim(this.sim));
    const r = this.predict(f); this.used[f] = r;
    const l = this.local[f] || 0;
    const a = this.me === 0 ? l : r, b = this.me === 0 ? r : l;
    let pre = null;
    if ((a | b) & CMD.REGROUP) { this.sim.regroup(); pre = this.sim.events.slice(); this.sim.events = []; onCommand && onCommand('regroup'); }
    const was = this.sim.cleared;
    this.sim.step(a & KEY_MASK, b & KEY_MASK);
    if (!was && this.sim.cleared) this.clearTick = this.sim.tick;
    if (pre) this.sim.events = pre.concat(this.sim.events);
    return this.sim.events;
  }

  // 有猜錯就倒帶重算；回傳 true＝有倒帶
  rollback(onCommand) {
    if (this.rollFrom === Infinity) return false;
    const from = this.rollFrom, to = this.cur; this.rollFrom = Infinity;
    const snap = this.snaps.get(from);
    if (!snap) return false;          // 不該發生：沒存到就放棄（雜湊比對會抓到）
    restoreSim(this.sim, snap);
    while (this.cur < to) { this.stepOne(onCommand); this.stats.resim++; }
    this.stats.rollbacks++;
    return true;
  }

  // 能不能往前算一格：猜太多格就停下來等對方
  // 過關確定了嗎（過關那一格之前的按鍵都是真的，不是猜的）
  clearConfirmed() { return this.sim.cleared && this.clearTick !== undefined && this.remoteMax >= this.clearTick - 1; }

  canAdvance() { return this.cur - this.remoteMax <= this.maxPred; }

  // 對時：我比對方快太多就偶爾停一格（兩邊各自估算，慢的不會停）
  shouldSkip() {
    if (this.skipCool > 0) { this.skipCool--; return false; }
    const adv = (this.myLagAtRecv - this.remoteLag) / 2;
    if (adv >= 1.5) { this.skipCool = 6; this.myLagAtRecv -= 1; this.stats.skips++; return true; }
    return false;
  }

  // 排進自己的按鍵（這一格按的鍵，會在 delay 格之後生效）
  pushLocal(bits) {
    const f = this.cur + this.delay;
    if (this.local[f] === undefined) this.local[f] = bits;
  }

  // 送出訊息：自己還沒被確認收到的按鍵（重複送，掉封包也沒關係）
  flush(force = false) {
    const t = this.now();
    if (!force && t - this.lastSend < 33) return;
    this.lastSend = t;
    const from = Math.max(0, this.ackByRemote + 1), top = this.local.length - 1;
    const start = Math.max(from, top - 120);
    let s = '';
    for (let f = start; f <= top; f++) s += (this.local[f] || 0).toString(36);
    const h = [];
    for (const [f, v] of this.hashes) if (f > this.cur - 600) h.push([f, v]);
    this.send({ t: 'in', f: start, s, a: this.remoteMax, c: this.cur, l: this.cur - this.remoteCur, hs: h.slice(-4) });
    // 兩邊都用真實按鍵算出來的格子（每 60 格）：記下雜湊，跟對方比
    while (this.nextHash <= this.cur && this.nextHash - 1 <= this.remoteMax) {
      const f = this.nextHash; let d = null;
      if (f === this.cur) d = this.sim.digest();
      else if (this.snaps.has(f)) { const tmp = Object.create(Object.getPrototypeOf(this.sim)); tmp.T = this.sim.T; tmp.lv = this.sim.lv; restoreSim(tmp, this.snaps.get(f)); d = tmp.digest(); }
      if (d !== null) { this.hashes.set(f, hash(d)); this.checkHash(f); }
      this.nextHash += 60;
    }
    // 對方已經確認的舊存檔丟掉
    for (const f of this.snaps.keys()) if (f <= this.remoteMax - 1 && f < this.nextHash) this.snaps.delete(f);
  }

  // 一幀（畫面每次更新呼叫）：倒帶 → 依時間往前算 n 格。回傳 {events, rolled, steps}
  // sample()：取自己這一格的按鍵（有算才會呼叫，點按不會被吃掉）
  advance(n, sample, onCommand) {
    const out = { events: [], rolled: false, steps: 0, stalled: false };
    out.rolled = this.rollback(onCommand);
    for (let k = 0; k < n; k++) {
      if (!this.canAdvance()) { out.stalled = true; this.stats.stalls++; break; }
      if (this.shouldSkip()) break;
      this.pushLocal(sample());
      const ev = this.stepOne(onCommand);
      out.events.push(...ev); out.steps++;
    }
    this.flush();
    return out;
  }

  silentFor() { return this.now() - this.lastRecv; }
}

// ---------- 房號 ----------
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 不用 I O 0 1，免得看錯
export function newCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]; return s; }
export function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); }

// ---------- 傳輸層 ----------
// 共通介面：await t.open(code, role)；t.send(obj)；t.onmessage = (obj) => {}；t.close()；t.kind

export class LocalTransport {
  constructor({ lag = 0, jitter = 0, drop = 0 } = {}) { this.kind = 'local'; this.lag = lag; this.jitter = jitter; this.drop = drop; this.onmessage = null; }
  async open(code, role) {
    this.role = role; this.ch = new BroadcastChannel('sasa-coop-' + code);
    this.ch.onmessage = (e) => {
      if (e.data.from === this.role) return;
      if (Math.random() < this.drop) return;
      const d = this.lag + Math.random() * this.jitter;
      setTimeout(() => this.onmessage && this.onmessage(e.data.m), d);
    };
  }
  send(m) { this.ch && this.ch.postMessage({ from: this.role, m }); }
  close() { this.ch && this.ch.close(); this.ch = null; }
}

// Claude 試玩頁的 room 能力：同一個房名的人互傳，一秒最多約 40 則（我們一秒送約 30 則）
export class RoomTransport {
  constructor(room) { this.kind = 'room'; this.room = room; this.onmessage = null; }
  async open(code) {
    this.r = await this.room.join('coop-' + code.toLowerCase());
    this.off = this.r.on('net', (msg) => { if (!msg.sameTab && this.onmessage) this.onmessage(msg.data); });
  }
  send(m) { if (this.r) this.r.emit('net', m).catch(() => { /* 掉了就掉了，下一則會補 */ }); }
  close() { try { this.off && this.off(); this.r && this.r.leave(); } catch (e) { /* 無妨 */ } this.r = null; }
}

// 一般網站：PeerJS（房主的 id＝sasa-coop-房號）
export class PeerTransport {
  constructor() { this.kind = 'peer'; this.onmessage = null; this.conn = null; }
  static async load() {
    if (window.Peer) return true;
    // 先用自己帶的（coop-web/vendor/，MIT），不行再用 cdnjs
    for (const src of ['vendor/peerjs.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js']) {
      const ok = await new Promise((res) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(!!window.Peer); s.onerror = () => res(false); document.head.appendChild(s); });
      if (ok) return true;
    }
    return false;
  }
  // 測試用：?peerhost=localhost:9000 改用自己架的 PeerJS 伺服器
  static opts() {
    const h = new URLSearchParams(location.search).get('peerhost');
    if (!h) return {};
    const [host, port] = h.split(':');
    return { host, port: +port || 443, path: '/', secure: location.protocol === 'https:' && host !== 'localhost' };
  }
  // 中繼（TURN）：兩邊直接連不上時（行動網路、公司網路）改從中繼轉送。設定在 js/net_config.js（公開網站用的前端 key）
  static async iceServers() {
    let cfg = null;
    try { cfg = (await import('./net_config.js')).NET_CONFIG; } catch (e) { return null; }
    if (cfg && Array.isArray(cfg.iceServers) && cfg.iceServers.length) return cfg.iceServers;   // 固定帳密（Metered 後台建的 credential）
    if (!cfg || !cfg.meteredApp || !cfg.meteredKey) return null;
    try {
      const r = await fetch(`https://${cfg.meteredApp}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(cfg.meteredKey)}`);
      const list = await r.json();
      if (Array.isArray(list) && list.length) return list;
    } catch (e) { /* 拿不到就只用直連 */ }
    return null;
  }
  async open(code, role) {
    if (!(await PeerTransport.load())) throw new Error('連線元件載入失敗');
    const id = 'sasa-coop-' + code.toLowerCase();
    const opts = PeerTransport.opts(), ice = await PeerTransport.iceServers();
    if (ice) opts.config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...ice] };
    this.relay = !!ice;
    this.peer = role === 'host' ? new window.Peer(id, opts) : new window.Peer(opts);
    await new Promise((res, rej) => { this.peer.on('open', res); this.peer.on('error', (e) => rej(e)); });
    const hook = (c) => { this.conn = c; c.on('data', (d) => this.onmessage && this.onmessage(d)); };
    if (role === 'host') this.peer.on('connection', (c) => { if (!this.conn || !this.conn.open) hook(c); });
    else { const c = this.peer.connect(id, { reliable: false, serialization: 'json' }); hook(c); }
  }
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
  close() { try { this.peer && this.peer.destroy(); } catch (e) { /* 無妨 */ } }
}

// 選擇傳輸層：網址 ?net=local（測試）→ Claude 試玩頁的 room → PeerJS
export async function pickTransport(qs) {
  if (qs.get('net') === 'local') return new LocalTransport({ lag: +(qs.get('lag') || 0), jitter: +(qs.get('jitter') || 0), drop: +(qs.get('drop') || 0) });
  if (window.claude && typeof window.claude.use === 'function') {
    try {
      const room = await Promise.race([window.claude.use('room'), new Promise((r) => setTimeout(() => r(null), 10000))]);
      if (room) return new RoomTransport(room);
    } catch (e) { /* 改用 PeerJS */ }
  }
  return new PeerTransport();
}
