// 沙沙桌寵的角色動畫引擎：多格立繪（不重畫、不變形臉）＋彈簧擠壓伸展＋拋物線跳躍＋傾斜＋眨眼＋嘴型。
// 規則：任何移動、縮放都不准線性，一律彈簧或拋物線。
// ActorCore 只算數字、不碰 DOM（node 可測，見 actor.test.js）；ActorView 把數字套到畫面上。
(function (root) {
  'use strict';

  // 臨界阻尼附近的彈簧：x 追著目標 t 跑，kick 給它一個速度
  class Spring {
    constructor(k = 260, d = 15, x = 0) { this.k = k; this.d = d; this.x = x; this.t = x; this.v = 0; }
    kick(v) { this.v += v; }
    step(dt) { const a = -this.k * (this.x - this.t) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }
  }

  const G = 2400;                       // 重力（px/s²）：落地要俐落
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  class Cancel extends Error {}

  class ActorCore {
    // frames：這個角色有哪些格（名稱集合）；face：{ idle, blink, mouths[] } 可眨眼、動嘴的那一組
    constructor({ frames, base = 'idle', face = null, rng = Math.random } = {}) {
      this.frames = new Set(frames || [base]);
      this.rng = rng;
      this.t = 0;                               // 內部時鐘（秒），只由 update() 推進
      this.sq = new Spring(300, 14, 1);         // 擠壓伸展：1＝原形，<1 壓扁、>1 拉長
      this.rot = new Spring(150, 11, 0);        // 傾斜（度）
      this.ox = new Spring(190, 19, 0);         // 左右位移（px）
      this.y = 0; this.vy = 0; this.air = false; // 離地高度（px，往上為正）
      this.base = base; this.over = null; this.overUntil = 0; // over：暫時蓋過 base 的格（眨眼、嘴型、瞇眼笑）
      this.face = face;
      this.breath = { amp: 0.013, hz: 0.36 };   // 呼吸的目標值；實際振幅會慢慢靠過去，換姿勢時不會跳一下
      this.bph = 0; this.bamp = this.breath.amp;
      this.sway = 0.5; this.swayA = this.sway;  // 待機時身體很慢的左右晃（度）
      this.held = false;                        // 被拎起來：位置由外面決定，不套重力
      this.pivot = null;                        // 被拎著的那一點（相對腳底，px）：身體繞著它晃，像被拎著後頸
      this.calm = false;                        // 使用者要求減少動態：不跳、不搖
      this.nextBlink = 1.2 + this.rng() * 2;
      this.talkUntil = 0; this.talkStep = 0; this.nextMouth = 0;
      this.waiters = []; this.gen = 0;
      this.onLand = null; this.onFrame = null;
    }

    // ---- 劇本：run(async (a) => { await a.sleep(.2); ... })；新的劇本開始，舊的在下一個 sleep 自動結束 ----
    run(script) {
      const g = ++this.gen;
      this.waiters = [];
      const p = Promise.resolve().then(() => script(this, g)).catch((e) => { if (!(e instanceof Cancel)) throw e; });
      return p;
    }
    stop() { this.gen++; this.waiters = []; }
    sleep(sec, g = this.gen) {
      return new Promise((res, rej) => {
        if (g !== this.gen) { rej(new Cancel()); return; }
        this.waiters.push({ at: this.t + sec, g, res, rej });
      });
    }
    // 等到落地（或逾時）
    async landed(g = this.gen, max = 2) { const end = this.t + max; while (this.air && this.t < end) await this.sleep(0.016, g); }

    // ---- 動作零件 ----
    setBase(name) { if (this.frames.has(name)) { this.base = name; this.over = null; } }
    // 換姿勢：先縮一下（預備），在最扁的那一刻換圖，再彈開
    async pose(name, g = this.gen) {
      if (name === this.base || !this.frames.has(name)) return;
      this.sq.kick(-3.4);
      await this.sleep(0.07, g);
      this.setBase(name);
      this.sq.kick(4.6);
    }
    show(name, sec) { if (this.frames.has(name)) { this.over = name; this.overUntil = this.t + sec; } }
    squash(v = 3) { this.sq.kick(-v); }
    nod() { this.sq.kick(-1.6); }
    lean(deg) { this.rot.t = deg; }
    shove(px) { this.ox.kick(px); }
    // 跳：h＝高度（px）。先蹲（預備動作），再彈出去；落地會壓扁、觸發 onLand
    async hop(h = 30, g = this.gen, crouch = 0.09) {
      if (this.air) return;
      if (this.calm) { this.sq.kick(-2); return; }
      this.sq.t = 0.86; await this.sleep(crouch, g);
      this.sq.t = 1; this.sq.kick(3.2);
      this.vy = Math.sqrt(2 * G * h); this.air = true;
    }
    // 左右搖（揮手、搖頭）：n 下，每下 beat 秒
    async wiggle(n = 3, deg = 5, beat = 0.13, g = this.gen) {
      if (this.calm) { await this.sleep(n * beat * 2, g); return; }
      for (let i = 0; i < n * 2; i++) { this.rot.t = (i % 2 ? -deg : deg); await this.sleep(beat, g); }
      this.rot.t = 0;
    }
    // 說話：嘴型動 sec 秒（只有待機那組臉有嘴型；其他姿勢改成小點頭）
    talk(sec) { this.talkUntil = this.t + clamp(sec, 0.3, 1.8); this.nextMouth = this.t; }
    // 從高處掉下來（進場、被放開）
    dropFrom(h) { this.y = h; this.vy = 0; this.air = true; }
    // 放開：把「繞著被拎的那一點轉」換回「繞著腳底轉」，畫面位置不跳
    release() {
      const P = this.pivot; this.held = false; this.pivot = null;
      if (!P) return;
      const th = this.rot.x * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
      this.ox.x += P.x - (P.x * c - P.y * s);
      this.y = Math.max(0, this.y - (P.y - (P.x * s + P.y * c)));
    }
    get canFace() { return !!this.face && this.base === this.face.idle; }
    get frame() { return (this.over && this.t < this.overUntil) ? this.over : this.base; }

    update(dt) {
      dt = clamp(dt, 0, 0.05);
      this.t += dt;
      this.bph += dt * Math.PI * 2 * this.breath.hz;
      const ease = 1 - Math.exp(-dt * 3);
      this.bamp += (this.breath.amp - this.bamp) * ease; this.swayA += (this.sway - this.swayA) * ease;
      // 到時間的等待
      if (this.waiters.length) {
        const due = this.waiters.filter((w) => w.at <= this.t);
        if (due.length) { this.waiters = this.waiters.filter((w) => w.at > this.t); for (const w of due) (w.g === this.gen ? w.res() : w.rej(new Cancel())); }
      }
      // 跳躍：拋物線；上升下降都沿著速度方向拉長一點
      if (this.air && !this.held) {
        this.vy -= G * dt; this.y += this.vy * dt;
        if (this.y <= 0 && this.vy < 0) {
          const hit = -this.vy; this.y = 0; this.vy = 0; this.air = false;
          this.sq.t = 1; this.sq.kick(-clamp(hit * 0.011, 1.5, 7));
          if (this.onLand) this.onLand(hit);
        } else this.sq.t = 1 + clamp(Math.abs(this.vy) / 5200, 0, 0.09);
      }
      this.sq.step(dt); this.rot.step(dt); this.ox.step(dt);
      // 眨眼與嘴型（只有待機那組臉）
      if (this.canFace && !(this.over && this.t < this.overUntil)) {
        if (this.t < this.talkUntil) {
          if (this.t >= this.nextMouth) {
            const m = this.face.mouths; this.talkStep++;
            const rest = m.length === 1 ? this.talkStep % 2 === 0 : this.talkStep % 3 === 0;   // 只有一種嘴型的朋友：一開一合
            this.over = rest ? this.face.idle : m[Math.floor(this.rng() * m.length)];
            this.overUntil = this.nextMouth = this.t + 0.085 + this.rng() * 0.05;
            if (this.talkStep % 2) this.sq.kick(-0.5);
          }
        } else if (this.face.blink && this.t >= this.nextBlink) {
          this.over = this.face.blink; this.overUntil = this.t + 0.11;
          this.nextBlink = this.t + (this.rng() < 0.18 ? 0.26 : 2.4 + this.rng() * 3.4); // 偶爾連眨兩下
        }
      } else if (!this.canFace && this.t < this.talkUntil && this.t >= this.nextMouth) {
        this.nextMouth = this.t + 0.22; this.sq.kick(-0.9);
      }
      const f = this.frame;
      if (f !== this._last) { this._last = f; if (this.onFrame) this.onFrame(f); }
      return this.state();
    }

    state() {
      const b = Math.sin(this.bph) * this.bamp;
      const s = clamp(this.sq.x, 0.55, 1.45);
      const sy = s * (1 + b), sx = (1 + (1 - s) * 0.78) * (1 - b * 0.55);
      const rot = this.rot.x + (this.held ? 0 : Math.sin(this.t * 1.05) * this.swayA);
      const skew = clamp(-this.ox.v * 0.02, -7, 7);   // 橫向移動時上半身慢半拍（腳先到、頭後到）
      const P = this.pivot;
      return { frame: this.frame, sx, sy, rot, skew, x: this.ox.x, y: this.y, px: P ? P.x : 0, py: P ? P.y : 0 };
    }
  }

  // ---- 畫面：一個容器（原點＝腳底中央）裡疊著每一格的 <img>，只顯示目前那一格 ----
  class ActorView {
    // el：容器；sprites：{ 格名: {w,h,ax,ay} }；src(name)→圖檔路徑；height：idle 那一格要顯示多高（CSS px）
    constructor({ el, sprites, src, ref = 'idle', height = 190, core, alt = '' }) {
      this.el = el; this.core = core; this.sprites = sprites; this.imgs = {}; this.ref = ref;
      el.classList.add('actor');
      const doc = el.ownerDocument;
      this.shadow = doc.createElement('i'); this.shadow.className = 'actor-shadow'; el.appendChild(this.shadow);
      this.body = doc.createElement('div'); this.body.className = 'actor-body'; el.appendChild(this.body);
      for (const [name, m] of Object.entries(sprites)) {
        const img = doc.createElement('img'); img.alt = name === ref ? alt : ''; img.draggable = false; img.decoding = 'sync';
        img.dataset.f = name; img.src = src(name); img.hidden = name !== core.frame;
        this.body.appendChild(img); this.imgs[name] = img;
        if (img.decode) img.decode().catch(() => {});   // 先解好，第一次換到這一格才不會頓
      }
      this.setHeight(height);
      this.cur = core.frame;
    }
    setHeight(h) {
      this.k = h / this.sprites[this.ref].h; this.h = h;
      for (const [name, m] of Object.entries(this.sprites)) {
        const s = this.imgs[name].style;
        s.width = `${(m.w * this.k).toFixed(2)}px`; s.height = `${(m.h * this.k).toFixed(2)}px`;
        s.left = `${(-m.ax * this.k).toFixed(2)}px`; s.top = `${(-m.ay * this.k).toFixed(2)}px`;
      }
      const w = this.sprites[this.ref].w * this.k;
      this.shadow.style.width = `${(w * 0.62).toFixed(1)}px`; this.shadow.style.height = `${(w * 0.11).toFixed(1)}px`;
      this.shadow.style.left = `${(-w * 0.31).toFixed(1)}px`; this.shadow.style.top = `${(-w * 0.075).toFixed(1)}px`;
    }
    // 目前這一格在畫面上的位置（給特效、點擊區用）
    rect() { return (this.imgs[this.cur] || this.body).getBoundingClientRect(); }
    render(st) {
      if (st.frame !== this.cur && this.imgs[st.frame]) {
        const next = this.imgs[st.frame];
        const swap = () => { if (this.core.frame !== st.frame) return; this.imgs[this.cur].hidden = true; next.hidden = false; this.cur = st.frame; };
        // 圖還沒載好就先不換，免得閃一下空白
        if (next.complete && next.naturalWidth) swap(); else next.decode().then(swap).catch(() => {});
      }
      const lift = Math.max(0, st.y);
      const r = `rotate(${st.rot.toFixed(3)}deg)`;
      const turn = (st.px || st.py) ? `translate(${st.px.toFixed(1)}px, ${st.py.toFixed(1)}px) ${r} translate(${(-st.px).toFixed(1)}px, ${(-st.py).toFixed(1)}px)` : r;
      this.body.style.transform = `translate(${st.x.toFixed(2)}px, ${(-st.y).toFixed(2)}px) ${turn} skewX(${(st.skew || 0).toFixed(3)}deg) scale(${st.sx.toFixed(4)}, ${st.sy.toFixed(4)})`;
      const k = 1 / (1 + lift / (this.h * 0.55));
      this.shadow.style.transform = `translateX(${st.x.toFixed(2)}px) scale(${(k * (0.92 + st.sx * 0.08)).toFixed(3)})`;
      this.shadow.style.opacity = (0.26 * k + 0.06).toFixed(3);
    }
  }

  root.SasaActor = { Spring, ActorCore, ActorView, Cancel, G };
})(typeof window !== 'undefined' ? window : globalThis);
