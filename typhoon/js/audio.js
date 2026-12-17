// 音效全部用 WebAudio 即時合成（不用外部音檔）：引擎、雨、風、喇叭、叮咚、警笛、打雷
export class Sfx {
  constructor() { this.ctx = null; this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.7 : 0; this.master.connect(ctx.destination);
    // 引擎：鋸齒波＋低通
    this.eng = ctx.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 40;
    this.eng2 = ctx.createOscillator(); this.eng2.type = 'square'; this.eng2.frequency.value = 20;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    this.engG = ctx.createGain(); this.engG.gain.value = 0;
    this.eng.connect(lp); this.eng2.connect(lp); lp.connect(this.engG); this.engG.connect(this.master);
    this.eng.start(); this.eng2.start();
    // 雨與風：白噪音分兩路
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1400;
    this.rainG = ctx.createGain(); this.rainG.gain.value = 0; noise().connect(rf); rf.connect(this.rainG); this.rainG.connect(this.master);
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.8;
    this.windG = ctx.createGain(); this.windG.gain.value = 0; noise().connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
    this.noiseBuf = buf;
  }
  setMute(m) { this.on = !m; if (this.master) this.master.gain.value = this.on ? 0.7 : 0; }
  update(speed, throttle, rain, wind, gust) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = Math.abs(speed);
    this.eng.frequency.setTargetAtTime(38 + s * 5.5 + throttle * 12, t, 0.08);
    this.eng2.frequency.setTargetAtTime(19 + s * 2.7, t, 0.08);
    this.engG.gain.setTargetAtTime(0.05 + throttle * 0.06 + s * 0.003, t, 0.1);
    this.rainG.gain.setTargetAtTime(rain * 0.22, t, 0.4);
    this.windG.gain.setTargetAtTime(wind * (0.15 + gust * 0.35), t, 0.3);
    this.windF.frequency.setTargetAtTime(300 + gust * 500, t, 0.3);
  }
  tone(freqs, dur = 0.12, type = 'sine', vol = 0.25, gap = 0.09) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = f;
      const t = t0 + i * gap; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  horn() { this.tone([392, 330], 0.32, 'square', 0.12, 0.0); }
  ding() { this.tone([784, 988, 1319], 0.25, 'sine', 0.22); }
  pickup() { this.tone([660, 880], 0.18, 'triangle', 0.22); }
  bump() { this.tone([110, 80], 0.16, 'square', 0.18, 0.05); }
  bad() { this.tone([330, 262, 196], 0.22, 'triangle', 0.2, 0.12); }
  siren(on) {
    if (!this.ctx) return;
    if (on && !this.sir) {
      const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = 760; lfo.frequency.value = 1.6; lg.gain.value = 180; g.gain.value = 0.05;
      lfo.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(this.master); o.start(); lfo.start();
      this.sir = { o, lfo, g };
    } else if (!on && this.sir) { this.sir.o.stop(); this.sir.lfo.stop(); this.sir = null; }
  }
  thunder() {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    const g = this.ctx.createGain(), t = this.ctx.currentTime + 0.4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 2.5);
  }
}
