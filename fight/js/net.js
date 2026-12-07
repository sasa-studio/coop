// 線上對戰（公開網站，不用登入）：跟沙沙麵包坊、沙沙生存同一套
// - 4 碼房號，PeerJS 點對點；TURN 中繼共用 coop 的 js/net_config.js
// - 鎖步（lockstep）：兩邊都跑同一個引擎、同一個種子，只交換每一格的按鍵。
//   引擎只用 + - * / 和 sqrt（IEEE 保證各瀏覽器結果相同），所以兩邊畫面逐格一致，不用傳整個戰場。
// - 輸入延遲 DELAY 格（1/120 秒一格）：自己的按鍵晚幾格才生效，讓對方的按鍵有時間送到；沒收到就等。
// - 每 120 格交換一次狀態指紋，對不上就提示（正常不會發生）。
import { emptyInput } from './engine.js';

const CODE_CHARS = 'ACDEFHJKMNPRTWXY3479'; // 去掉容易看錯的字（同麵包坊）
export const makeCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; };
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export const DELAY = 8;          // 預設約 67 毫秒；開打時房主依實測來回時間調整（6～20 格）
const SEND_BACK = 24;            // 每則訊息附最近 24 格（掉封包也補得回來）
const BUTTONS = ['attack', 'skill1', 'skill2', 'ult', 'jump'];

// 按鍵打包成一個整數：5 個按鈕各 1 位元，搖桿 x、y 各量化成 -7～7
const q7 = (v) => Math.max(-7, Math.min(7, Math.round((+v || 0) * 7)));
export function packInput(i) { let n = 0; BUTTONS.forEach((b, k) => { if (i[b]) n |= 1 << k; }); return n | ((q7(i.mx) + 7) << 5) | ((q7(i.my) + 7) << 9); }
export function unpackInput(n) { const i = emptyInput(); BUTTONS.forEach((b, k) => { i[b] = !!(n & (1 << k)); }); i.mx = (((n >> 5) & 15) - 7) / 7; i.my = (((n >> 9) & 15) - 7) / 7; return i; }

async function importCfg(file, key) {
  for (const p of ['./' + file, '../js/' + file]) {
    try { const m = await import(new URL(p, location.href).href); if (m && m[key]) return m[key]; } catch { /* 沒有這個檔 */ }
  }
  return null;
}
async function loadPeer() {
  if (window.Peer) return true;
  for (const src of ['vendor/peerjs.min.js', '../vendor/peerjs.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js']) {
    const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = src; sc.onload = () => res(!!window.Peer); sc.onerror = () => res(false); document.head.appendChild(sc); });
    if (ok) return true;
  }
  return false;
}

// 傳輸層：send(物件)、onmsg、onclose；兩人對戰只有一條連線
export async function openWire(code, role) {
  const w = { onmsg: null, onclose: null, closed: false, open: false };
  const lost = (why) => { if (w.closed) return; w.closed = true; if (w.onclose) w.onclose(why); };
  if (/[?&]local\b/.test(location.search)) { // 測試：同一台電腦兩個分頁
    const bc = new BroadcastChannel('sasa-fight-' + code); const me = role;
    bc.onmessage = (e) => { if (e.data && e.data.from !== me && w.onmsg) { w.open = true; w.onmsg(e.data.m); } };
    w.send = (m) => { if (!w.closed) bc.postMessage({ from: me, m }); };
    w.close = () => { w.closed = true; bc.close(); };
    w.open = true; return w;
  }
  if (!(await loadPeer())) throw new Error('load');
  const ice = await importCfg('net_config.js', 'NET_CONFIG');
  const opts = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(ice && Array.isArray(ice.iceServers) ? ice.iceServers : []) } };
  const ph = new URLSearchParams(location.search).get('peerhost'); // 測試：自己架的 PeerJS 伺服器
  if (ph) { const [host, port] = ph.split(':'); Object.assign(opts, { host, port: +port || 443, path: '/', secure: false }); }
  const id = 'sasa-fight-' + code.toLowerCase();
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
  w.send = (m) => { if (w.closed) return; if (conn && conn.open) conn.send(m); else { queue.push(m); if (queue.length > 30) queue.shift(); } };
  w.close = () => { w.closed = true; try { peer.destroy(); } catch { /* 已關 */ } };
  return w;
}

// 鎖步：local / remote 是兩邊的 side（0＝房主、1＝客人）
export class Lockstep {
  constructor(wire, side) {
    this.w = wire; this.side = side; this.inputs = [new Map(), new Map()]; this.tick = 0; this.sentTo = -1; this.stallT = 0;
    this.hashes = new Map(); this.desync = false; this.lastRecv = performance.now(); this.delay = DELAY; this.rtt = 0; this.pingT = 0;
  }
  reset(gid, delay) { this.gid = gid | 0; this.delay = Math.max(4, Math.min(24, delay | 0 || DELAY)); this.inputs = [new Map(), new Map()]; this.tick = 0; this.sentTo = -1; this.hashes.clear(); this.desync = false; this.stallT = 0; }
  // 每格呼叫：把本機按鍵登記到 tick+DELAY
  pushLocal(input) { const t = this.tick + this.delay; const n = packInput(input); this.inputs[this.side].set(t, n); this.sentTo = t; return n; }
  flush() {
    const mine = this.inputs[this.side], v = []; const from = Math.max(0, this.sentTo - SEND_BACK + 1);
    for (let t = from; t <= this.sentTo; t++) v.push(mine.has(t) ? mine.get(t) : 0);
    this.w.send({ t: 'in', g: this.gid, f: from, v });
  }
  // 量來回時間：每 0.5 秒送一次 ping，對方原樣回 pong（大廳等待時也在量）
  ping(now) { if (now - this.pingT > 500) { this.pingT = now; this.w.send({ t: 'p', s: now }); } }
  // 建議的輸入延遲：單程時間＋兩格畫面的餘裕
  suggestDelay() { if (!this.rtt) return DELAY; return Math.max(6, Math.min(20, Math.ceil((this.rtt / 2 + 34) / (1000 / 120)))); }
  onRemote(m) {
    this.lastRecv = performance.now();
    if (m.t === 'p') { this.w.send({ t: 'P', s: m.s }); return; }
    if (m.t === 'P') { const r = performance.now() - (+m.s || 0); if (r > 0 && r < 5000) this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; return; }
    if ((m.g | 0) !== this.gid) return; // 上一場還在路上的訊息
    if (m.t === 'in' && Array.isArray(m.v) && Number.isInteger(m.f)) { const r = this.inputs[1 - this.side]; m.v.forEach((n, k) => { if (!r.has(m.f + k)) r.set(m.f + k, n | 0); }); }
    else if (m.t === 'h' && Number.isInteger(m.k)) { const mine = this.hashes.get(m.k); if (mine !== undefined && mine !== m.h) this.desync = true; else this.hashes.set('r' + m.k, m.h); }
  }
  // 這一格兩邊的按鍵都到了嗎（開場前 DELAY 格沒人按鍵，直接算空的）
  ready() { const t = this.tick; return t < this.delay || (this.inputs[0].has(t) && this.inputs[1].has(t)); }
  take() {
    const t = this.tick; const a = t < this.delay ? 0 : this.inputs[0].get(t), b = t < this.delay ? 0 : this.inputs[1].get(t);
    this.inputs[0].delete(t - 200); this.inputs[1].delete(t - 200);
    this.tick++; return [unpackInput(a), unpackInput(b)];
  }
  // 狀態指紋：兩位選手的位置、失衡、能量、回合狀態
  check(G) {
    if (this.tick % 120) return;
    let h = 0; const mix = (v) => { h = (Math.imul(h ^ Math.round(v * 1000), 2654435761) + 0x9e3779b9) | 0; };
    for (const f of G.fighters) { mix(f.x); mix(f.y); mix(f.z); mix(f.imb); mix(f.energy); }
    mix(G.round); mix(G.wins[0]); mix(G.wins[1]);
    this.hashes.set(this.tick, h); const r = this.hashes.get('r' + this.tick); if (r !== undefined && r !== h) this.desync = true;
    this.w.send({ t: 'h', g: this.gid, k: this.tick, h });
  }
}
