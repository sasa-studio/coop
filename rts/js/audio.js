// 音效與背景音樂：全部用 WebAudio 即時合成（木琴、沙沙聲、小鼓），不用外部音檔
export class Sfx {
  constructor() { this.ctx = null; this.on = localStorage.getItem('rts-mute') !== '1'; this.musicOn = localStorage.getItem('rts-music') !== '0'; this.last = {}; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(ctx.destination);
    this.musicG = ctx.createGain(); this.musicG.gain.value = this.musicOn ? 0.32 : 0; this.musicG.connect(this.master);
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.beat = 0; this.nextT = ctx.currentTime + 0.3;
    this.tension = 0;
  }
  setMute(m) { this.on = !m; localStorage.setItem('rts-mute', m ? '1' : '0'); if (this.master) this.master.gain.value = this.on ? 0.8 : 0; }
  setMusic(on) { this.musicOn = on; localStorage.setItem('rts-music', on ? '1' : '0'); if (this.musicG) this.musicG.gain.value = on ? 0.32 : 0; }

  // 一個木琴音
  pluck(f, t, vol = 0.2, dur = 0.5, dest = this.master, type = 'triangle') {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4.02;
    const g2 = c.createGain(); g2.gain.value = 0.18;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  noise(t, dur, vol, freq = 1800, type = 'bandpass', q = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  thump(t, f0 = 160, vol = 0.35) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.16);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.22);
  }
  // 同一種聲音太密就跳過
  ok(k, gap) { const n = this.ctx.currentTime; if (n - (this.last[k] || 0) < gap) return false; this.last[k] = n; return true; }

  play(k, x) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const v = x ?? 1;
    switch (k) {
      case 'select': if (this.ok(k, 0.06)) { this.pluck(880, t, 0.12, 0.18); this.pluck(1320, t + 0.04, 0.08, 0.15); } break;
      case 'selectHero': if (this.ok(k, 0.1)) { [784, 988, 1175].forEach((f, i) => this.pluck(f, t + i * 0.05, 0.13, 0.3)); } break;
      case 'selectEnemy': if (this.ok(k, 0.1)) { this.pluck(330, t, 0.12, 0.2, undefined, 'square'); } break;
      case 'move': if (this.ok(k, 0.08)) { this.pluck(660, t, 0.1, 0.12); this.pluck(990, t + 0.05, 0.08, 0.14); } break;
      case 'attack': if (this.ok(k, 0.08)) { this.pluck(440, t, 0.12, 0.12, undefined, 'square'); this.pluck(660, t + 0.05, 0.1, 0.14, undefined, 'square'); } break;
      case 'work': if (this.ok(k, 0.08)) { this.pluck(587, t, 0.12, 0.15); this.pluck(880, t + 0.06, 0.1, 0.2); } break;
      case 'place': if (this.ok(k, 0.05)) { this.thump(t, 220, 0.3); this.noise(t, 0.12, 0.2, 900); } break;
      case 'chop': if (this.ok(k, 0.18)) { this.noise(t, 0.06, 0.08 * v, 2200, 'bandpass', 3); } break;
      case 'deposit': if (this.ok(k, 0.12)) { this.pluck(1568, t, 0.06 * v, 0.2); this.pluck(2093, t + 0.05, 0.05 * v, 0.25); } break;
      case 'hit': if (this.ok(k, 0.05)) { this.noise(t, 0.07, 0.12 * v, 1200 + Math.random() * 800, 'bandpass', 2); this.thump(t, 140, 0.12 * v); } break;
      case 'shoot': if (this.ok(k, 0.06)) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(400, t + 0.1); g.gain.setValueAtTime(0.06 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.13); } break;
      case 'die': if (this.ok(k, 0.08)) { this.noise(t, 0.3, 0.12 * v, 600, 'lowpass'); this.pluck(220, t, 0.08 * v, 0.3, undefined, 'sine'); } break;
      case 'collapse': this.noise(t, 0.9, 0.35, 400, 'lowpass'); this.thump(t, 120, 0.4); this.thump(t + 0.15, 90, 0.3); break;
      case 'built': [523, 659, 784, 1047].forEach((f, i) => this.pluck(f, t + i * 0.07, 0.14, 0.5)); break;
      case 'trained': if (this.ok(k, 0.15)) { this.pluck(784, t, 0.12, 0.25); this.pluck(1175, t + 0.08, 0.12, 0.35); } break;
      case 'research': [523, 784, 1047, 1568].forEach((f, i) => this.pluck(f, t + i * 0.09, 0.15, 0.7)); break;
      case 'age': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.pluck(f, t + i * 0.1, 0.16, 0.9)); this.thump(t + 0.5, 120, 0.3); break;
      case 'skill': this.noise(t, 0.6, 0.3, 700, 'bandpass', 0.7); this.thump(t, 200, 0.35); [659, 880, 1175].forEach((f, i) => this.pluck(f, t + 0.1 + i * 0.05, 0.1, 0.4)); break;
      case 'error': if (this.ok(k, 0.2)) { this.pluck(220, t, 0.12, 0.15, undefined, 'square'); this.pluck(196, t + 0.09, 0.12, 0.2, undefined, 'square'); } break;
      case 'click': if (this.ok(k, 0.03)) this.pluck(1200, t, 0.07, 0.08); break;
      case 'alarm': [0, 0.28].forEach((d) => { this.pluck(587, t + d, 0.16, 0.25, undefined, 'square'); this.pluck(440, t + d + 0.12, 0.16, 0.25, undefined, 'square'); }); break;
      case 'horn': { const c = this.ctx; for (const [f, d] of [[196, 0], [233, 0.35], [196, 0.7]]) { const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 700; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.42); o.connect(lp); lp.connect(g); g.connect(this.master); o.start(t + d); o.stop(t + d + 0.45); } break; }
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => this.pluck(f, t + i * 0.12, 0.16, 0.8)); break;
      case 'lose': [523, 466, 415, 392].forEach((f, i) => this.pluck(f, t + i * 0.25, 0.14, 0.9, undefined, 'sine')); break;
      case 'goal': [880, 1175, 1568].forEach((f, i) => this.pluck(f, t + i * 0.08, 0.12, 0.5)); break;
    }
  }

  // 背景音樂：五聲音階木琴＋低音，戰鬥時加一點鼓
  music(tension) {
    if (!this.ctx || !this.musicOn) return;
    this.tension += (tension - this.tension) * 0.02;
    const c = this.ctx, bpm = 92 + this.tension * 18, step = 60 / bpm / 2;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const prog = [[0, 4], [-3, 1], [-5, 2], [-7, 0]]; // 根音（半音）
    while (this.nextT < c.currentTime + 0.25) {
      const b = this.beat, bar = Math.floor(b / 8) % 4, root = 220 * Math.pow(2, prog[bar][0] / 12);
      if (b % 8 === 0) this.pluck(root / 2, this.nextT, 0.22, 1.6, this.musicG, 'sine');
      if (b % 8 === 4) this.pluck(root / 2 * 1.5, this.nextT, 0.14, 1.0, this.musicG, 'sine');
      const pat = [0, -1, 2, 4, -1, 3, 1, -1, 0, 2, -1, 5, 4, -1, 2, -1];
      const n = pat[(b + bar * 3) % 16];
      if (n >= 0 && (b * 7 + bar) % 5 !== 0) this.pluck(root * Math.pow(2, (scale[(n + prog[bar][1]) % 8]) / 12) * 2, this.nextT, 0.08, 0.6, this.musicG);
      if (this.tension > 0.3) {
        if (b % 4 === 0) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, this.nextT); o.frequency.exponentialRampToValueAtTime(45, this.nextT + 0.12); g.gain.setValueAtTime(0.25 * this.tension, this.nextT); g.gain.exponentialRampToValueAtTime(0.0001, this.nextT + 0.15); o.connect(g); g.connect(this.musicG); o.start(this.nextT); o.stop(this.nextT + 0.16); }
        if (b % 4 === 2) { const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000; const g = c.createGain(); g.gain.setValueAtTime(0.08 * this.tension, this.nextT); g.gain.exponentialRampToValueAtTime(0.0001, this.nextT + 0.05); s.connect(f); f.connect(g); g.connect(this.musicG); s.start(this.nextT); s.stop(this.nextT + 0.06); }
      }
      this.beat++; this.nextT += step;
    }
  }
}
