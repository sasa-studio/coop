// 音效：WebAudio 即時合成（原型階段不放音檔），每個動作都有聲音
// 手機震動回饋（2026-12-12 稽查 P3-01）：只在觸控裝置、短短一下；不支援的瀏覽器（iPhone Safari）自動略過
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
function buzz(p) { if (!coarse || !p) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* 無妨 */ } }

export class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }
  tone(f0, f1, dur, type = 'sine', vol = 0.3, delay = 0) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(freq, dur, vol = 0.25, q = 1) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
  }
  play(e) {
    buzz(e.type === 'hit' && e.big ? 30 : e.type === 'ko' ? 80 : e.type === 'net' ? 30 : 0);
    switch (e.type) {
      case 'hit': this.tone(e.big ? 220 : 320, 60, e.big ? 0.28 : 0.14, 'triangle', 0.45); this.hiss(e.big ? 900 : 1600, e.big ? 0.22 : 0.1, 0.35); if (e.big) this.tone(90, 40, 0.3, 'sine', 0.5); break;
      case 'move': this.hiss(2400, 0.12, 0.12, 0.6); break;
      case 'jump': this.tone(e.air ? 520 : 380, e.air ? 980 : 760, 0.16, 'sine', 0.22); break;
      case 'land': this.tone(160, 70, 0.12, 'sine', e.hard ? 0.35 : 0.18); break;
      case 'proj': this.tone(600, 300, 0.1, 'triangle', 0.2); this.hiss(1800, 0.15, 0.12); break;
      case 'wave': this.tone(110, 40, 0.5, 'sawtooth', 0.18); this.hiss(400, 0.5, 0.3, 0.5); break;
      case 'smoke': this.hiss(3000, 0.45, 0.2, 0.4); break;
      case 'dropMark': this.tone(900, 300, 0.8, 'sine', 0.12); break;
      case 'drop': this.tone(120, 30, 0.5, 'sine', 0.6); this.hiss(500, 0.5, 0.35, 0.4); break;
      case 'grab': this.tone(300, 200, 0.12, 'square', 0.12); break;
      case 'ult': [0, 4, 7, 12].forEach((n, i) => this.tone(523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.18, 'triangle', 0.2, i * 0.06)); break;
      case 'net': this.tone(330, 990, 0.35, 'sine', 0.22); this.hiss(1200, 0.3, 0.15, 0.5); break;
      case 'dodge': this.tone(1200, 1600, 0.1, 'sine', 0.12); break;
      case 'ko': this.tone(880, 110, 0.9, 'triangle', 0.3); break;
      case 'fight': this.tone(660, 660, 0.12, 'square', 0.15); this.tone(990, 990, 0.25, 'square', 0.15, 0.12); break;
      case 'matchEnd': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(392 * 2 ** (n / 12), 392 * 2 ** (n / 12), 0.3, 'triangle', 0.22, i * 0.11)); break;
    }
  }
}
