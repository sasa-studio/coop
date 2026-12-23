/* SasaNet：沙沙工作室網頁遊戲的共用連線層（跟「沙沙麵包坊」同一套）
 * - 在 Claude 試玩頁：直接用 window.claude（db／room／user 平台能力）。
 * - 在一般網站（GitHub Pages）：PeerJS 點對點 + Metered 中繼（TURN，金鑰在 ../js/net_config.js，跟麵包坊共用）。
 *   同一個房號的人連成一組：第一個進來的當主機（中繼＋驗證），其他人連主機；主機離開就自動重選。
 *   預設進「公開大廳」，也可以換成 4 碼私人房號（網址 ?room=XXXX 可直接邀請）。
 * - ?local：同一台電腦的分頁互連（BroadcastChannel，測試用）。
 * 遊戲端只要把 window.claude 換成 await SasaNet.platform({...})，其餘呼叫（use('db'|'room'|'user')）不變。
 */
(function () {
  'use strict';
  if (window.SasaNet) return;
  const CODE_CHARS = 'ACDEFHJKMNPRTWXY3479';
  const LOBBY = 'LOBBY';
  const MAX_CONNS = 24, DOC_MAX = 24000, COL_MAX = 500, PRES_EVERY = 3000, PRES_TTL = 11000;
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const now = () => Date.now();
  // ?newid：這個分頁當成另一位玩家（身分存在 sessionStorage），同一台電腦開兩個分頁就能測連線
  const store = (k) => (/[?&]newid\b/.test(location.search) && (k === 'sasanet:uid' || k === 'sasanet:auth') ? sessionStorage : localStorage);
  const ls = {
    get(k, d) { try { const v = store(k).getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { store(k).setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不足就算了 */ } },
  };
  const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  function makeCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
  const ownedBy = (docs, u) => { const o = {}; if (docs && typeof docs === 'object') for (const p in docs) if (docs[p] && docs[p].o === u) o[p] = docs[p]; return o; };
  const okUid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(v);

  // ---------- 載入 PeerJS 與中繼設定（路徑跟麵包坊一樣：站台根目錄的 vendor/、js/） ----------
  function loadScript(src) { return new Promise((res) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(!!window.Peer); s.onerror = () => res(false); document.head.appendChild(s); }); }
  async function loadPeer() {
    if (window.Peer) return true;
    for (const src of ['../vendor/peerjs.min.js', 'vendor/peerjs.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js']) if (await loadScript(src)) return true;
    return false;
  }
  async function iceServers() {
    for (const p of ['../js/net_config.js', './js/net_config.js']) {
      try { const m = await import(new URL(p, location.href).href); const c = m && m.NET_CONFIG; if (c && Array.isArray(c.iceServers) && c.iceServers.length) return c.iceServers; } catch (e) { /* 沒有這個檔 */ }
    }
    return null;
  }

  // ---------- 傳輸：BroadcastChannel（?local）或 PeerJS 星狀 ----------
  class LocalBus {
    constructor(name, onMsg) { this.bc = new BroadcastChannel('sasanet-' + name); this.bc.onmessage = (e) => onMsg(e.data, null); this.isHost = false; this.mesh = true; }
    send(m) { this.bc.postMessage(m); }
    sendTo(_c, m) { this.bc.postMessage(m); }
    relay() { /* 每個分頁都直接收得到 */ }
    close() { try { this.bc.close(); } catch (e) { } }
  }
  class PeerBus {
    // 先搶主機 id；被占走就當客人連過去
    static async open(peerId, onMsg, onConn, onDrop) {
      if (!(await loadPeer())) throw new Error('連線元件載入失敗');
      const ice = await iceServers();
      const opts = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(ice || []) } };
      const ph = new URLSearchParams(location.search).get('peerhost'); // 測試用：自己架的 PeerJS 伺服器
      if (ph) { const [host, port] = ph.split(':'); Object.assign(opts, { host, port: +port || 443, path: '/', secure: false }); }
      const b = new PeerBus(); b.onMsg = onMsg; b.onConn = onConn; b.onDrop = onDrop; b.conns = new Set(); b.queue = [];
      const tryOpen = (id) => new Promise((res, rej) => {
        const p = id ? new window.Peer(id, opts) : new window.Peer(opts);
        const to = setTimeout(() => { try { p.destroy(); } catch (e) { } rej(new Error('timeout')); }, 15000);
        p.on('open', () => { clearTimeout(to); res(p); });
        p.on('error', (e) => { clearTimeout(to); try { p.destroy(); } catch (x) { } rej(e); });
      });
      try { b.peer = await tryOpen(peerId); b.isHost = true; }
      catch (e) { if (e && e.type !== 'unavailable-id') throw e; b.peer = await tryOpen(null); b.isHost = false; }
      b.peer.on('disconnected', () => { try { b.peer.reconnect(); } catch (e) { } });
      if (b.isHost) {
        b.peer.on('connection', (c) => { if (b.conns.size >= MAX_CONNS) { c.on('open', () => c.close()); return; } b.hook(c); });
        b.peer.on('error', () => { });
      } else {
        try { await new Promise((res, rej) => {
          const c = b.peer.connect(peerId, { reliable: true, serialization: 'json' });
          const to = setTimeout(() => rej(new Error('timeout')), 12000);
          b.peer.on('error', (e) => { clearTimeout(to); rej(e); if (b.onDrop) b.onDrop(); });
          c.on('open', () => { clearTimeout(to); res(); });
          b.hook(c);
        }); } catch (e) { b.onDrop = null; b.close(); throw e; }
      }
      return b;
    }
    hook(c) {
      c.on('open', () => { this.conns.add(c); if (this.onConn) this.onConn(c); });
      c.on('data', (d) => this.onMsg(d, c));
      const gone = () => { if (!this.conns.has(c)) return; this.conns.delete(c); if (this.isHost) { if (this.onConn) this.onConn(c, true); } else if (this.onDrop) this.onDrop(); };
      c.on('close', gone); c.on('error', gone);
    }
    send(m) { for (const c of this.conns) if (c.open) { try { c.send(m); } catch (e) { } } }
    sendTo(c, m) { if (c && c.open) { try { c.send(m); } catch (e) { } } }
    relay(m, except) { if (!this.isHost) return; for (const c of this.conns) if (c !== except && c.open) { try { c.send(m); } catch (e) { } } }
    close() { try { this.peer.destroy(); } catch (e) { } }
  }

  // ---------- 一組房號：同步的文件庫＋頻道＋在線名單 ----------
  class Group {
    constructor(opts) {
      this.game = opts.game; this.shared = opts.shared || []; this.uid = opts.uid; this.name = opts.name;
      this.code = LOBBY; this.docs = {}; this.subs = new Set(); this.chans = {}; this.state = 'off'; this.listeners = new Set();
      this.connUid = new Map(); this.connRx = new Map(); this.local = /[?&]local\b/.test(location.search);
    }
    key() { return 'sasanet:' + this.game + ':' + this.code + ':docs'; }
    setState(s) { this.state = s; this.listeners.forEach((f) => { try { f(); } catch (e) { } }); }
    async start(code) {
      this.stop(true);
      this.code = cleanCode(code) || LOBBY; this.docs = ls.get(this.key(), {}) || {}; this.notifyAll();
      const ep = this.ep = (this.ep || 0) + 1;
      this.setState('connecting');
      const onMsg = (m, c) => { if (ep === this.ep) this.recv(m, c); };
      try {
        if (this.local) this.bus = new LocalBus(this.game + '-' + this.code, onMsg);
        else this.bus = await PeerBus.open('sasa-' + this.game + '-' + this.code.toLowerCase(), onMsg,
          (c, closed) => { if (ep !== this.ep) return; if (closed) this.dropConn(c); },
          () => { if (ep === this.ep) this.retry(); });
      } catch (e) { if (ep === this.ep) { this.setState('error'); this.retry(); } return; }
      if (ep !== this.ep) { this.bus.close(); return; }
      this.tries = 0; this.setState('on');
      this.send({ k: 'hello', name: this.name, docs: this.mine() });
      this.lastRx = now();
      this.beat(); clearInterval(this.beatT); this.beatT = setInterval(() => { this.send({ k: 'ping' }); this.beat(); this.expire(); this.watch(); }, PRES_EVERY);
    }
    // 對方突然關掉分頁時 WebRTC 不一定會通知，所以靠心跳判斷：客人 10 秒沒收到主機任何訊息就重連（會重選主機）
    watch() {
      const b = this.bus; if (!b || b.mesh) return; const t = now();
      if (!b.isHost) { if (t - (this.lastRx || 0) > 10000) { this.stop(true); this.retry(); } return; }
      for (const c of [...b.conns]) if (t - (this.connRx.get(c) || t) > 12000) { b.conns.delete(c); this.connRx.delete(c); try { c.close(); } catch (e) { } this.dropConn(c); }
    }
    retry() {
      if (this.retryT) return; this.setState('connecting');
      const wait = Math.min(15000, 600 + Math.random() * 1800 + (this.tries = (this.tries || 0) + 1) * 1500);
      this.retryT = setTimeout(() => { this.retryT = 0; this.start(this.code); }, wait);
    }
    stop(keep) { this.ep = (this.ep || 0) + 1; clearInterval(this.beatT); clearTimeout(this.retryT); this.retryT = 0; if (this.bus) { try { this.send({ k: 'bye' }); } catch (e) { } this.bus.close(); this.bus = null; } for (const ch in this.chans) this.chans[ch].peers = {}; this.firePeers(); if (!keep) this.setState('off'); }
    mine() { const o = {}; for (const p in this.docs) if (this.docs[p].o === this.uid) o[p] = this.docs[p]; return o; }
    send(m) { if (!this.bus) return; m.v = 1; m.from = this.uid; this.bus.send(m); }
    // 主機：驗證、套用、轉送；客人／分頁：套用
    recv(m, c) {
      this.lastRx = now(); if (c) this.connRx.set(c, this.lastRx);
      if (!m || typeof m !== 'object' || m.v !== 1 || !okUid(m.from) || m.from === this.uid) return;
      const host = this.bus && this.bus.isHost;
      if (host && c) { const bound = this.connUid.get(c); if (bound && bound !== m.from) return; if (!bound) this.connUid.set(c, m.from); }
      switch (m.k) {
        case 'hello':
          if (typeof m.name === 'string') this.setName(m.from, m.name);
          this.mergeDocs(m.docs, host || this.bus.mesh ? m.from : null);
          if (host || this.bus.mesh) this.bus.sendTo(c, { v: 1, from: this.uid, k: 'state', docs: host ? this.docs : this.mine(), names: this.names() });
          for (const ch in this.chans) { const me = this.chans[ch].me; if (me) this.bus.sendTo(c, { v: 1, from: this.uid, k: 'pres', ch, p: me, name: this.name }); }
          if (host) this.bus.relay({ v: 1, from: m.from, k: 'state', docs: ownedBy(m.docs, m.from), names: { [m.from]: m.name } }, c);
          if (host) for (const ch in this.chans) for (const u in this.chans[ch].peers) { const q = this.chans[ch].peers[u]; this.bus.sendTo(c, { v: 1, from: u, k: 'pres', ch, p: q.p, name: q.name }); }
          break;
        case 'state': if (host) return; this.mergeDocs(m.docs, null); if (m.names && typeof m.names === 'object') for (const u in m.names) this.setName(u, m.names[u]); break;
        case 'set': if (!this.mergeDocs({ [m.path]: m.doc }, host || this.bus.mesh ? m.from : null)) return; break;
        case 'emit': { const ch = this.chans[m.ch]; if (ch) ch.fire(m.topic, m.data, m.from); break; }
        case 'pres': { if (typeof m.name === 'string') this.setName(m.from, m.name); const ch = this.chans[m.ch]; if (ch) ch.setPeer(m.from, m.p, m.name); break; }
        case 'ping': return;
        case 'bye': for (const ch in this.chans) this.chans[ch].setPeer(m.from, null); break;
        default: return;
      }
      if (host && m.k !== 'hello' && m.k !== 'state') this.bus.relay(m, c);
    }
    dropConn(c) { const u = this.connUid.get(c); this.connUid.delete(c); if (u) { for (const ch in this.chans) this.chans[ch].setPeer(u, null); this.bus.relay({ v: 1, from: u, k: 'bye' }, c); } }
    // 文件：{ d: 內容, t: 寫入時間, o: 擁有者 }；只能寫自己 id 底下的路徑（第二段＝自己）
    owns(path, uid) { const s = String(path).split('/'); return s.length >= 2 && s.length <= 4 && this.shared.includes(s[0]) && s[1] === uid && s.every((x) => /^[A-Za-z0-9_:.@-]{1,128}$/.test(x)); }
    mergeDocs(docs, mustOwner) {
      if (!docs || typeof docs !== 'object') return false;
      let n = 0, changed = false;
      for (const path in docs) {
        if (++n > 2000) break;
        const e = docs[path]; if (!e || typeof e !== 'object' || typeof e.t !== 'number' || !okUid(e.o)) continue;
        if (!this.owns(path, e.o)) continue;
        if (mustOwner && e.o !== mustOwner) continue;
        if (e.t > now() + 120000) continue;
        if (JSON.stringify(e.d || null).length > DOC_MAX) continue;
        const cur = this.docs[path];
        if (cur && cur.t >= e.t) continue;
        if (cur && cur.o === this.uid && e.o === this.uid && cur.t >= e.t) continue;
        this.docs[path] = { d: e.d, t: e.t, o: e.o }; changed = true; this.dirty(path);
      }
      if (changed) this.trim();
      return changed;
    }
    trim() {
      const byCol = {};
      for (const p in this.docs) { const c = p.split('/')[0]; (byCol[c] = byCol[c] || []).push(p); }
      for (const c in byCol) if (byCol[c].length > COL_MAX) byCol[c].sort((a, b) => this.docs[a].t - this.docs[b].t).slice(0, byCol[c].length - COL_MAX).forEach((p) => { if (this.docs[p].o !== this.uid) delete this.docs[p]; });
    }
    write(path, data) {
      const e = { d: clone(data), t: Math.max(now(), ((this.docs[path] || {}).t || 0) + 1), o: this.uid };
      this.docs[path] = e; this.dirty(path); this.send({ k: 'set', path, doc: e });
    }
    dirty(path) { this.pend = this.pend || new Set(); this.pend.add(path); if (this.flushT) return; this.flushT = setTimeout(() => { this.flushT = 0; const ps = this.pend; this.pend = null; ls.set(this.key(), this.docs); for (const s of this.subs) if ([...ps].some((p) => s.match(p))) s.fire(); }, 60); }
    notifyAll() { for (const s of this.subs) s.fire(); }
    // 名字：每個人自己取的暱稱，跟著在線名單與文件傳
    names() { return Object.assign({}, this._names || {}); }
    setName(u, n) { if (!okUid(u)) return; n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); if (!n) return; this._names = this._names || {}; if (this._names[u] !== n) { this._names[u] = n; ls.set('sasanet:names', this._names); } }
    chan(name) { return this.chans[name] || (this.chans[name] = new Chan(this, name)); }
    beat() { for (const ch in this.chans) { const c = this.chans[ch]; if (c.me) this.send({ k: 'pres', ch, p: c.me, name: this.name }); } }
    expire() { const t = now(); for (const ch in this.chans) { const c = this.chans[ch]; let ch2 = false; for (const u in c.peers) if (t - c.peers[u].at > PRES_TTL) { delete c.peers[u]; ch2 = true; } if (ch2) c.firePeers(); } }
    firePeers() { for (const ch in this.chans) this.chans[ch].firePeers(); }
    count() { const s = new Set(); for (const ch in this.chans) for (const u in this.chans[ch].peers) s.add(u); return s.size; }
  }

  // 頻道：跟 Claude room 的 join() 回傳物件同樣的用法（on／emit／presence／onPeers／leave）
  class Chan {
    constructor(g, name) { this.g = g; this.name = name; this.peers = {}; this.me = null; this.handlers = {}; this.peerCbs = new Set(); }
    on(topic, cb) { (this.handlers[topic] = this.handlers[topic] || new Set()).add(cb); return () => this.handlers[topic].delete(cb); }
    fire(topic, data, from) { const hs = this.handlers[topic]; if (!hs) return; for (const h of hs) { try { h(clone(data), { from, peer: from, userId: from }); } catch (e) { console.warn(e); } } }
    emit(topic, data) { this.g.send({ k: 'emit', ch: this.name, topic: String(topic), data: clone(data) }); return Promise.resolve(); }
    presence(p) { this.me = Object.assign({}, p || {}, { uid: this.g.uid }); this.g.send({ k: 'pres', ch: this.name, p: this.me, name: this.g.name }); this.firePeers(); return Promise.resolve(); }
    onPeers(cb) { this.peerCbs.add(cb); setTimeout(() => cb(this.list()), 0); return () => this.peerCbs.delete(cb); }
    setPeer(u, p, name) { if (!okUid(u)) return; if (p && typeof p === 'object') { this.peers[u] = { p, name, at: now() }; } else if (this.peers[u]) delete this.peers[u]; else return; this.firePeers(); }
    list() { const out = []; if (this.me) out.push({ id: this.g.uid, userId: this.g.uid, kind: 'user', self: true, presence: clone(this.me) }); for (const u in this.peers) out.push({ id: u, userId: u, kind: 'user', presence: clone(this.peers[u].p) }); return out; }
    firePeers() { clearTimeout(this.pt); this.pt = setTimeout(() => { const l = this.list(); for (const cb of this.peerCbs) { try { cb(l); } catch (e) { console.warn(e); } } }, 50); }
    leave() { this.me = null; this.g.send({ k: 'pres', ch: this.name, p: null }); this.handlers = {}; this.peerCbs.clear(); delete this.g.chans[this.name]; }
    connected() { return this.g.state === 'on'; }
  }

  // ---------- 仿 db 能力：collection／doc／where／get／onSnapshot／set ----------
  function makeDb(g) {
    const priv = (path) => 'sasanet:' + g.game + ':priv:' + path;
    const isPriv = (path) => String(path).startsWith('data/');
    const docSnap = (path, e) => ({ id: path.split('/').pop(), exists: !!e, ref: { id: path.split('/').pop(), path }, data: () => (e ? clone(e.d) : undefined) });
    function docRef(path) {
      path = String(path).replace(/^\/+|\/+$/g, '');
      return {
        id: path.split('/').pop(), path,
        async get() { if (isPriv(path)) { const v = ls.get(priv(path), null); return docSnap(path, v ? { d: v } : null); } return docSnap(path, g.docs[path]); },
        async set(data) {
          if (isPriv(path)) { ls.set(priv(path), clone(data)); return; }
          if (!g.owns(path, g.uid)) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
          g.write(path, data);
        },
        onSnapshot(cb) { const s = { match: (p) => p === path, fire: () => { try { cb(docSnap(path, g.docs[path])); } catch (e) { console.warn(e); } } }; g.subs.add(s); setTimeout(() => s.fire(), 0); return () => g.subs.delete(s); },
      };
    }
    function colRef(path, filters) {
      path = String(path).replace(/^\/+|\/+$/g, ''); filters = filters || [];
      const depth = path.split('/').length + 1;
      const match = (p) => p.startsWith(path + '/') && p.split('/').length === depth;
      const snap = () => {
        const docs = [];
        for (const p in g.docs) if (match(p)) { const e = g.docs[p]; if (filters.every(([f, v]) => e.d && e.d[f] === v)) docs.push(docSnap(p, e)); }
        return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) };
      };
      return {
        path, id: path.split('/').pop(),
        doc: (id) => docRef(path + '/' + id),
        where: (f, op, v) => colRef(path, filters.concat(op === '==' ? [[f, v]] : [])),
        async get() { return snap(); },
        onSnapshot(cb) { const s = { match, fire: () => { try { cb(snap()); } catch (e) { console.warn(e); } } }; g.subs.add(s); setTimeout(() => s.fire(), 0); return () => g.subs.delete(s); },
      };
    }
    return { collection: colRef, doc: docRef };
  }

  // ---------- 連線面板（只在一般網站出現）：點遊戲原本的「已連線」小牌子打開 ----------
  function widget(g, opts) {
    const chip = opts.chip;
    const css = `.snw{position:fixed;left:50%;top:calc(56px + env(safe-area-inset-top));transform:translateX(-50%);z-index:99999;font:14px/1.4 system-ui,-apple-system,"PingFang TC","Microsoft JhengHei",sans-serif;color:#3b2f2a}
.snw .pan{background:#fffaf0;border:2px solid #4b3a4e;border-radius:16px;padding:12px;width:min(290px,86vw);box-shadow:0 4px 0 #4b3a4e,0 10px 30px rgba(0,0,0,.35)}
.snw .hd{display:flex;align-items:center;font-weight:800;font-size:15px}.snw .hd span{flex:1}.snw .x{flex:0 0 auto;width:30px;height:30px;padding:0;background:#eee}
.snw b{display:block;margin:8px 0 3px;font-size:13px}.snw input{width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border:2px solid #c9b8a6;border-radius:9px;background:#fff;color:#3b2f2a}
.snw .row{display:flex;gap:6px;margin-top:7px}.snw button{flex:1;font:inherit;font-weight:700;padding:7px;border-radius:11px;border:2px solid #4b3a4e;background:#ffe08a;cursor:pointer;color:#3b2f2a}
.snw button.g{background:#f1ebe3}.snw .s{font-size:12px;opacity:.75;margin-top:7px}.snw .st i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:#bbb}
.snw .st i.on{background:#3cb371}.snw .st i.connecting{background:#f2b632}.snw .st i.error{background:#e05a4f}
${chip}{cursor:pointer;pointer-events:auto}${chip}::after{content:attr(data-snw);margin-left:4px;font-weight:700;opacity:.85}`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const el = document.createElement('div'); el.className = 'snw'; el.hidden = true; el.innerHTML = '<div class="pan"></div>';
    const pan = el.firstChild;
    const label = () => (g.code === LOBBY ? '公開大廳' : '房號 ' + g.code);
    const status = () => { const n = g.count(); return g.state === 'on' ? (n ? n + ' 位朋友在線' : '等朋友加入') : g.state === 'connecting' ? '連線中…' : g.state === 'error' ? '連不上，重試中' : '離線'; };
    const tag = () => { const n = g.count(); return '・' + (g.code === LOBBY ? '大廳' : g.code) + (n ? ' ' + n + '人' : '') + ' ▾'; };
    const draw = () => {
      document.querySelectorAll(chip).forEach((c) => { const t = tag(); if (c.getAttribute('data-snw') !== t) c.setAttribute('data-snw', t); c.title = '點這裡：換房號、邀請朋友'; });
      const s = pan.querySelector('.st'); if (s) s.innerHTML = `<i class="${g.state}"></i>${label()}・${status()}`;
    };
    const panel = () => {
      const link = location.origin + location.pathname + (g.code === LOBBY ? '' : '?room=' + g.code);
      pan.innerHTML = `<div class="hd"><span>一起玩</span><button class="x g" id="snwX">✕</button></div><div class="st s" style="opacity:1"></div>
<b>我的暱稱</b><input id="snwName" maxlength="16" value="${(g.name || '').replace(/[<>"&]/g, '')}">
<b>換位置</b><div class="row"><button id="snwNew">開私人房</button><button class="g" id="snwLobby">回公開大廳</button></div>
<div class="row"><input id="snwCode" maxlength="4" placeholder="輸入 4 碼房號" style="flex:2;text-transform:uppercase"><button id="snwJoin">加入</button></div>
<div class="row"><button class="g" id="snwCopy">複製邀請網址</button></div><div class="s">把網址傳給朋友，打開就能一起玩，不用登入。公開大廳＝所有玩家在一起；私人房只有拿到房號的人。</div>`;
      pan.querySelector('#snwX').onclick = () => { el.hidden = true; };
      pan.querySelector('#snwName').onchange = (e) => { const v = e.target.value.replace(/[<>"&]/g, '').trim().slice(0, 16); if (v) { g.name = v; ls.set('sasanet:name', v); g.setName(g.uid, v); g.beat(); if (g.onRename) g.onRename(); } };
      pan.querySelector('#snwNew').onclick = () => go(makeCode());
      pan.querySelector('#snwLobby').onclick = () => go(LOBBY);
      pan.querySelector('#snwJoin').onclick = () => { const c = cleanCode(pan.querySelector('#snwCode').value); if (c.length === 4) go(c); };
      pan.querySelector('#snwCopy').onclick = async (e) => { try { await navigator.clipboard.writeText(link); e.target.textContent = '已複製！'; } catch (x) { prompt('複製這個網址給朋友：', link); } };
      draw();
    };
    const go = (c) => { ls.set('sasanet:' + g.game + ':code', c); const u = new URL(location.href); if (c === LOBBY) u.searchParams.delete('room'); else u.searchParams.set('room', c); history.replaceState(null, '', u); g.start(c).then(() => { if (opts.onSwitch) opts.onSwitch(c); }); panel(); };
    SasaNet.openPanel = () => { el.hidden = !el.hidden; if (!el.hidden) panel(); };
    document.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest(chip); if (!t) return; e.preventDefault(); e.stopPropagation(); SasaNet.openPanel(); }, true);
    g.listeners.add(draw); setInterval(draw, 1000);
    const mount = () => { document.body.appendChild(el); draw(); };
    if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
  }


  // ---------- 雲端資料（跟沙沙生存同一個 Firebase 專案 sasa-games，匿名身分、REST，不用 SDK） ----------
  // 資料位置：sasanet/<遊戲>/<集合>/<擁有者 id>/d（兩段路徑的文件）或 …/s/<其餘路徑用 ~ 連起來>（更深的文件）
  // 內容存成 { j: JSON 字串, t: 伺服器時間 }，規則在 coop 的 firebase/database.rules.json（只能寫自己 id 底下）。
  // 規則還沒發布（讀取被拒）或設定檔讀不到時，自動改用上面的點對點同步。
  async function cloudCfg() {
    const q = new URLSearchParams(location.search).get('cloudcfg'); // 測試用假伺服器
    if (q) return { apiKey: 'test', databaseURL: q, authBase: q };
    for (const p of ['../js/cloud_config.js', './js/cloud_config.js']) {
      try { const m = await import(new URL(p, location.href).href); const c = m && m.CLOUD_CONFIG; if (c && c.apiKey && c.databaseURL) return c; } catch (e) { /* 沒有這個檔 */ }
    }
    return null;
  }
  class Cloud {
    constructor(cfg, game) { this.cfg = cfg; this.game = game; this.base = cfg.databaseURL.replace(/\/$/, '') + '/sasanet/' + game + '/'; this.cache = {}; this.subs = new Set(); }
    async auth() {
      const key = encodeURIComponent(this.cfg.apiKey), A = this.cfg.authBase;
      const set = (tok, uid, rt, exp) => { this.tok = tok; this.uid = uid; this.exp = now() + (+exp || 3600) * 1000; ls.set('sasanet:auth', { rt, uid }); };
      const saved = ls.get('sasanet:auth', null);
      if (saved && typeof saved.rt === 'string') {
        const r = await fetch((A ? A + '/token' : 'https://securetoken.googleapis.com/v1/token') + '?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(saved.rt) }).catch(() => null);
        if (r && r.ok) { const j = await r.json(); set(j.id_token, j.user_id, j.refresh_token, j.expires_in); return true; }
      }
      const r = await fetch((A ? A + '/signUp' : 'https://identitytoolkit.googleapis.com/v1/accounts:signUp') + '?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' }).catch(() => null);
      if (!r || !r.ok) return false;
      const j = await r.json(); set(j.idToken, j.localId, j.refreshToken, j.expiresIn); return okUid(this.uid);
    }
    async token() { if (!this.tok || now() > this.exp - 60000) await this.auth(); return this.tok; }
    // 路徑 → 雲端節點
    node(path) { const s = String(path).split('/'); if (s.length === 2) return s[0] + '/' + s[1] + '/d'; return s[0] + '/' + s[1] + '/s/' + s.slice(2).map((x) => x.replace(/\./g, ',')).join('~'); }
    async get(rel) { const r = await fetch(this.base + rel + '.json'); if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status }); return r.json(); }
    async put(path, data) {
      const tk = await this.token(); if (!tk) throw new Error('no-auth');
      const r = await fetch(this.base + this.node(path) + '.json?auth=' + encodeURIComponent(tk), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ j: JSON.stringify(data), t: { '.sv': 'timestamp' } }) });
      if (!r.ok) throw Object.assign(new Error('http ' + r.status), { code: r.status === 401 ? 'permission-denied' : 'unavailable' });
      this.cache[path] = { d: clone(data), t: now() }; this.fire(path);
    }
    static val(e) { if (!e || typeof e.j !== 'string' || e.j.length > 8000) return null; try { return { d: JSON.parse(e.j), t: +e.t || 0 }; } catch (x) { return null; } }
    // 讀一個集合（兩段路徑＝players 這種；四段＝gifts/<id>/sent 這種）
    async loadCol(path) {
      const s = path.split('/'); const out = {};
      if (s.length === 1) { const j = await this.get(s[0]); if (j && typeof j === 'object') for (const u in j) { const v = Cloud.val(j[u] && j[u].d); if (v && okUid(u)) out[s[0] + '/' + u] = v; } }
      else if (s.length >= 3) {
        const j = await this.get(s[0] + '/' + s[1] + '/s'); const pre = s.slice(2).join('~') + '~';
        if (j && typeof j === 'object') for (const k in j) if (k.startsWith(pre) && !k.slice(pre.length).includes('~')) { const v = Cloud.val(j[k]); if (v) out[path + '/' + k.slice(pre.length).replace(/,/g, '.')] = v; }
      }
      for (const p in this.cache) if (p.startsWith(path + '/') && p.split('/').length === s.length + 1 && !out[p]) delete this.cache[p];
      Object.assign(this.cache, out); this.fire(path + '/');
    }
    fire(p) { for (const x of this.subs) if (x.match(p.endsWith('/') ? p + 'x' : p)) x.fire(); }
    makeDb() {
      const me = this; const docSnap = (path, e) => ({ id: path.split('/').pop(), exists: !!e, ref: { id: path.split('/').pop(), path }, data: () => (e ? clone(e.d) : undefined) });
      const isPriv = (p) => String(p).startsWith('data/'); const priv = (p) => 'sasanet:' + me.game + ':priv:' + p;
      const docRef = (path) => ({
        id: path.split('/').pop(), path,
        async get() { if (isPriv(path)) { const v = ls.get(priv(path), null); return docSnap(path, v ? { d: v } : null); } try { const v = Cloud.val(await me.get(me.node(path))); if (v) me.cache[path] = v; return docSnap(path, v); } catch (e) { return docSnap(path, me.cache[path]); } },
        async set(data) { if (isPriv(path)) { ls.set(priv(path), clone(data)); return; } return me.put(path, data); },
      });
      const colRef = (path, filters) => {
        path = String(path).replace(/^\/+|\/+$/g, ''); filters = filters || []; const depth = path.split('/').length + 1;
        const match = (p) => p.startsWith(path + '/') && p.split('/').length === depth;
        const snap = () => { const docs = []; for (const p in me.cache) if (match(p)) { const e = me.cache[p]; if (filters.every(([f, v]) => e.d && e.d[f] === v)) docs.push(docSnap(p, e)); } return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) }; };
        return {
          path, doc: (id) => docRef(path + '/' + id), where: (f, op, v) => colRef(path, filters.concat(op === '==' ? [[f, v]] : [])),
          async get() { try { await me.loadCol(path); } catch (e) { } return snap(); },
          onSnapshot(cb) {
            const x = { match, fire: () => { try { cb(snap()); } catch (e) { console.warn(e); } } }; me.subs.add(x);
            const every = /chat/.test(path) ? 6000 : 15000; let t = 0, dead = false;
            const loop = async () => { if (dead) return; if (!document.hidden) { try { await me.loadCol(path); } catch (e) { } } t = setTimeout(loop, every); };
            loop(); return () => { dead = true; clearTimeout(t); me.subs.delete(x); };
          },
        };
      };
      return { collection: colRef, doc: docRef };
    }
    // 暱稱放在 names/<id>，給別人顯示
    async names(ids) { if (!this.nameAt || now() - this.nameAt > 30000) { this.nameAt = now(); try { await this.loadCol('names'); } catch (e) { } } const o = {}; for (const id of ids) { const e = this.cache['names/' + id]; o[id] = { id, name: e && e.d && typeof e.d.n === 'string' ? e.d.n.slice(0, 16) : '' }; } return o; }
  }
  async function openCloud(game, shared) {
    const cfg = await cloudCfg(); if (!cfg) return null;
    const c = new Cloud(cfg, game);
    if (!(await Promise.race([c.auth().catch(() => false), new Promise((r) => setTimeout(() => r(false), 8000))]))) return null;
    try { await c.get((shared[0] || 'names') + '/x'); } catch (e) { return null; } // 規則沒發布會被拒絕 → 改走點對點
    return c;
  }

  // ---------- 對外介面 ----------
  let group = null;
  const SasaNet = {
    LOBBY, makeCode, cleanCode,
    inClaude() { return !!(window.claude && typeof window.claude.use === 'function'); },
    // opts: { game:'match3', shared:['players','gifts'], corner:'br' }
    async platform(opts) {
      if (SasaNet.inClaude() && !/[?&](peer|local)\b/.test(location.search)) return window.claude;
      if (!group) {
        let uid = ls.get('sasanet:uid', null); if (!okUid(uid)) { uid = 'p' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 6); ls.set('sasanet:uid', uid); }
        const local = /[?&]local\b/.test(location.search);
        if (local) { uid = 't' + Math.random().toString(36).slice(2, 12); } // 測試分頁各自一個人
        SasaNet.cloud = local ? null : await openCloud(opts.game, opts.shared || []);
        if (SasaNet.cloud) uid = SasaNet.cloud.uid; // 有雲端就用匿名身分當 id，點對點也用同一個
        let name = ls.get('sasanet:name', ''); if (!name) { name = '玩家' + (1000 + Math.floor(Math.random() * 9000)); ls.set('sasanet:name', name); }
        group = new Group({ game: opts.game, shared: opts.shared || [], uid, name });
        group._names = ls.get('sasanet:names', {}) || {}; group.setName(uid, name);
        if (SasaNet.cloud) { const put = () => SasaNet.cloud.put('names/' + uid, { n: group.name }).catch(() => { }); put(); group.onRename = put; }
        const q = cleanCode(new URLSearchParams(location.search).get('room'));
        const code = q.length === 4 ? q : (ls.get('sasanet:' + opts.game + ':code', LOBBY) || LOBBY);
        group.start(code);
        if (opts.widget !== false) widget(group, opts);
        SasaNet.group = group;
      }
      const g = group, cl = SasaNet.cloud, db = cl ? cl.makeDb() : makeDb(g), top = g.chan('');
      const room = { join: (n) => g.chan(String(n || '')), on: top.on.bind(top), emit: top.emit.bind(top), presence: top.presence.bind(top), onPeers: top.onPeers.bind(top), leave() { }, connected: () => g.state === 'on' };
      const user = { id: async () => g.uid, profiles: async (ids) => { const o = cl ? await cl.names(ids || []) : {}; const n = g.names(); for (const id of ids || []) if (!o[id] || !o[id].name) o[id] = { id, name: n[id] || '' }; return o; }, name: () => g.name };
      return { use: async (cap) => (cap === 'db' ? db : cap === 'room' ? room : cap === 'user' ? user : null), sasanet: true };
    },
  };
  window.SasaNet = SasaNet;
})();
