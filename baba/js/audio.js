// 音效：全部用 WebAudio 即時合成（原型階段不放音檔）。
// 規範：每個互動都要有聲音；沙流聲音量跟著「正在流動的顆粒數」走；瓜子進倉一顆一個音、越來越高。
const PENTA = [0, 2, 4, 7, 9]; // 五聲音階，連續升高也不刺耳
const MUSIC_VOL = 0.55;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// 旋律（MIDI 音高，0＝休止），一小節 8 個八分音符；和弦 F–Dm–B♭–C
const MELODY = [
  [72, 0, 69, 72, 74, 0, 72, 0], [69, 0, 65, 69, 72, 0, 69, 0], [70, 0, 69, 65, 62, 0, 65, 0], [67, 0, 69, 0, 72, 0, 0, 0],
  [77, 0, 76, 72, 74, 0, 72, 69], [74, 0, 72, 69, 65, 0, 69, 0], [65, 0, 67, 69, 70, 0, 69, 67], [67, 0, 64, 0, 65, 0, 0, 0],
];
const BASS = [41, 38, 34, 36];
const CHORDS = [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]];

export class Sfx {
  constructor() { this.ctx = null; this.muted = false; try { this.muted = localStorage.getItem('sasa-mute') === '1'; } catch { /* 不能存 */ } this.flowLevel = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(ctx.destination);
    // 沙流：粉紅噪音過帶通，音量由 setFlow 控制
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    this.noiseBuf = buf;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
    this.flowGain = ctx.createGain(); this.flowGain.gain.value = 0;
    this.flowFilter = bp;
    src.connect(bp); bp.connect(this.flowGain); this.flowGain.connect(this.master); src.start();
    // 背景音樂：自己一條匯流排，過一點低通讓它退到後面，不跟音效搶
    this.musicLp = ctx.createBiquadFilter(); this.musicLp.type = 'lowpass'; this.musicLp.frequency.value = 3200;
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = MUSIC_VOL;
    this.musicLp.connect(this.musicGain); this.musicGain.connect(this.master);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
    this.startMusic();
  }

  // ---------- 背景音樂 ----------
  // 96 BPM、F 大調、I–vi–IV–V 八小節循環。木琴音色旋律＋軟低音＋很輕的沙鈴。
  // 用「往前排 0.25 秒」的排程器，主執行緒卡一下也不會掉拍。
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 50);
  }

  scheduleMusic() {
    const ctx = this.ctx, spb = 60 / 96 / 2; // 每個八分音符的秒數
    while (this.nextAt < ctx.currentTime + 0.25) {
      const bar = Math.floor(this.step / 8) % 8, i = this.step % 8, t = this.nextAt;
      const m = MELODY[bar][i];
      if (m) this.mallet(midi(m), t, 0.5);
      if (i === 0 || i === 4) this.tone(midi(BASS[bar % 4]), spb * 3.2, { type: 'triangle', vol: 0.16, at: t, attack: 0.02, out: this.musicLp });
      if (i === 0) for (const c of CHORDS[bar % 4]) this.tone(midi(c), spb * 7, { type: 'sine', vol: 0.035, at: t, attack: 0.12, out: this.musicLp });
      if (i % 2 === 1) this.shaker(t);
      this.nextAt += spb; this.step++;
    }
  }

  // 木琴：基音＋4 倍泛音，泛音衰減得比較快
  mallet(f, t, dur) {
    this.tone(f, dur, { type: 'sine', vol: 0.13, at: t, attack: 0.004, out: this.musicLp });
    this.tone(f * 4, dur * 0.25, { type: 'sine', vol: 0.025, at: t, attack: 0.002, out: this.musicLp });
  }

  shaker(t) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f); f.connect(g); g.connect(this.musicGain); s.start(t, Math.random()); s.stop(t + 0.08);
  }

  // 過關音效時音樂先讓開，再慢慢回來
  duck(sec = 1.6) {
    if (!this.musicGain) return;
    const t = this.ctx.currentTime, g = this.musicGain.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC_VOL * 0.2, t, 0.05); g.setTargetAtTime(MUSIC_VOL, t + sec, 0.4);
  }

  setMuted(m) {
    this.muted = m; try { localStorage.setItem('sasa-mute', m ? '1' : '0'); } catch { /* 不能存 */ }
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }

  // n＝這一幀正在移動的顆粒數
  setFlow(n) {
    if (!this.ctx) return;
    const target = Math.min(0.22, Math.sqrt(n) * 0.035);
    this.flowGain.gain.setTargetAtTime(target, this.ctx.currentTime, target > this.flowLevel ? 0.03 : 0.12);
    this.flowFilter.frequency.setTargetAtTime(2000 + Math.min(n, 40) * 40, this.ctx.currentTime, 0.1);
    this.flowLevel = target;
  }

  tone(freq, dur, { type = 'sine', vol = 0.25, slide = 0, delay = 0, attack = 0.005, at = 0, out = null } = {}) {
    if (!this.ctx) return;
    const t = at || this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, { freq = 1200, q = 1, vol = 0.2, delay = 0, sweep = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  play(name, n = 0) {
    switch (name) {
      case 'tap': this.tone(740, 0.07, { type: 'triangle', vol: 0.18, slide: 1.3 }); break;
      case 'press': this.tone(420, 0.06, { type: 'triangle', vol: 0.12, slide: 0.8 }); break;
      case 'pin': // 啵！拔出來
        this.tone(980, 0.16, { type: 'square', vol: 0.07, slide: 0.35 });
        this.tone(520, 0.12, { type: 'sine', vol: 0.22, slide: 1.8 });
        this.noise(0.05, { freq: 3000, vol: 0.12 }); break;
      case 'gateOpen': this.tone(190, 0.14, { type: 'sine', vol: 0.3, slide: 1.4 }); this.noise(0.08, { freq: 900, vol: 0.1 }); break;
      case 'gateClose': this.tone(240, 0.14, { type: 'sine', vol: 0.3, slide: 0.6 }); this.noise(0.08, { freq: 700, vol: 0.12 }); break;
      case 'fill': { // 填滿音階：n＝完成度 0~1，音高沿五聲音階爬兩個八度，填滿那顆加一個亮和弦
        const idx = Math.round(Math.max(0, Math.min(1, n)) * 10);
        const f = 523.25 * Math.pow(2, (PENTA[idx % 5] + 12 * Math.floor(idx / 5)) / 12);
        this.tone(f, 0.22, { type: 'triangle', vol: 0.13 });
        this.tone(f * 2, 0.08, { type: 'sine', vol: 0.05 });
        if (n >= 1) [0, 4, 7].forEach((st, i) => this.tone(f * Math.pow(2, st / 12), 0.4, { type: 'sine', vol: 0.07, delay: 0.06 + i * 0.05 }));
        break;
      }
      case 'lost': this.tone(330, 0.25, { type: 'sine', vol: 0.12, slide: 0.5 }); break;
      case 'land': this.noise(0.04, { freq: 1800, vol: 0.04 }); break;
      case 'star': this.tone(880 * Math.pow(2, PENTA[n] / 12), 0.35, { type: 'triangle', vol: 0.2 }); this.tone(1760 * Math.pow(2, PENTA[n] / 12), 0.2, { vol: 0.06 }); break;
      case 'win': this.duck(1.8); [0, 4, 7, 12].forEach((s, i) => this.tone(523.25 * Math.pow(2, s / 12), 0.3, { type: 'triangle', vol: 0.18, delay: i * 0.09 })); break;
      case 'fail': this.tone(392, 0.25, { type: 'triangle', vol: 0.15 }); this.tone(311, 0.4, { type: 'triangle', vol: 0.15, delay: 0.18 }); break;
      case 'pop': this.tone(300, 0.18, { type: 'sine', vol: 0.25, slide: 2.4 }); break;
      case 'whoosh': this.noise(0.4, { freq: 400, q: 0.8, vol: 0.18, sweep: 6 }); break;
      case 'undo': this.tone(660, 0.1, { type: 'triangle', vol: 0.15, slide: 0.7 }); break;
    }
  }
}
