// 沙沙麵包坊的音效與背景音樂：WebAudio 即時合成（原型階段不放音檔）
// 音樂：F 大調、帶搖擺的手風琴感小調子；剩 30 秒時加快，讓大家更手忙腳亂。
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const MEL = [
  [77, 0, 81, 84, 86, 84, 81, 0], [82, 0, 81, 79, 77, 0, 0, 0], [79, 0, 82, 86, 84, 82, 79, 0], [81, 0, 79, 77, 79, 0, 0, 0],
  [77, 0, 81, 84, 89, 0, 88, 86], [84, 0, 82, 81, 82, 84, 86, 0], [84, 0, 81, 77, 79, 0, 81, 79], [77, 0, 72, 0, 77, 0, 0, 0],
];
const BASS = [53, 58, 55, 60, 53, 58, 60, 53];
const CH = [[65, 69, 72], [70, 74, 77], [67, 70, 74], [72, 76, 79], [65, 69, 72], [70, 74, 77], [72, 76, 79], [65, 69, 72]];
const MV = 0.4;

// 手機震動回饋（2026-12-12 稽查 P3-01）：只在觸控裝置、短短一下；不支援的瀏覽器（iPhone Safari）自動略過
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
function buzz(p) { if (!coarse || !p) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* 無妨 */ } }
const BUZZ = { served: 30, fire: [30, 40, 30], bump: 18, burnt: 20, timeUp: 60, star: 20 };

export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.tempo = 1; try { this.muted = localStorage.getItem('sasa-bakery-mute') === '1'; } catch { /* 無 */ } }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(ctx.destination);
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.musicLp = ctx.createBiquadFilter(); this.musicLp.type = 'lowpass'; this.musicLp.frequency.value = 3200;
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0; this.musicLp.connect(this.musicGain); this.musicGain.connect(this.master);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    this.startMusic();
  }
  setMuted(m) { this.muted = m; try { localStorage.setItem('sasa-bakery-mute', m ? '1' : '0'); } catch { /* 無 */ } if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05); }
  music(on, vol = MV) { if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? vol : 0, this.ctx.currentTime, 0.3); }

  tone(freq, t, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005, dest = null, q = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g; if (q) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = q; g.connect(f); out = f; }
    o.connect(g); out.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(t, dur, { freq = 3000, q = 1, vol = 0.2, type = 'bandpass', sweep = 0, dest = null } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // 角色音高：每位玩家一個音高倍率，閉眼也聽得出是誰
  play(name, arg = {}) {
    buzz(BUZZ[name]);
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.005, pp = [1, 0.8, 1.2, 0.9][arg.p || 0] || 1;
    switch (name) {
      case 'pick': this.tone(520 * pp, t, 0.08, { type: 'triangle', slide: 1.4, vol: 0.13 }); break;
      case 'drop': this.tone(420 * pp, t, 0.08, { type: 'triangle', slide: 0.7, vol: 0.12 }); this.hiss(t, 0.05, { freq: 1500, vol: 0.04 }); break;
      case 'knead': this.tone(140 + Math.random() * 30, t, 0.07, { type: 'sine', slide: 0.6, vol: 0.16 }); this.hiss(t, 0.05, { freq: 900, q: 2, vol: 0.05 }); break;
      case 'kneaded': [72, 79].forEach((n, i) => this.tone(midi(n), t + i * 0.07, 0.2, { type: 'triangle', vol: 0.14 })); break;
      case 'wash': this.hiss(t, 0.1, { freq: 2400 + Math.random() * 800, q: 3, vol: 0.06 }); this.tone(800 + Math.random() * 600, t, 0.05, { type: 'sine', slide: 1.6, vol: 0.05 }); break;
      case 'washed': [84, 88].forEach((n, i) => this.tone(midi(n), t + i * 0.05, 0.18, { type: 'sine', vol: 0.12 })); break;
      case 'ovenIn': this.tone(200, t, 0.12, { type: 'square', vol: 0.07, q: 900 }); this.hiss(t, 0.3, { freq: 600, q: 0.8, vol: 0.06 }); break;
      case 'baked': this.tone(midi(91), t, 0.1, { type: 'sine', vol: 0.2 }); this.tone(midi(91), t + 0.16, 0.25, { type: 'sine', vol: 0.18 }); break; // 叮叮
      case 'ovenOut': this.hiss(t, 0.18, { freq: 1200, q: 0.8, vol: 0.08, sweep: 1.6 }); break;
      case 'burnt': [0, 0.14, 0.28].forEach((d) => this.tone(880, t + d, 0.09, { type: 'square', vol: 0.06, q: 2500 })); break;
      case 'fire': this.hiss(t, 0.7, { freq: 500, q: 0.6, vol: 0.2, sweep: 0.6 }); this.tone(110, t, 0.5, { type: 'sawtooth', slide: 0.7, vol: 0.06, q: 500 }); break;
      case 'sand': this.hiss(t, 0.12, { freq: 4200, q: 0.7, vol: 0.08 }); break;
      case 'fireOut': this.hiss(t, 0.5, { freq: 2500, q: 0.5, vol: 0.14, sweep: 0.4 }); [79, 84].forEach((n, i) => this.tone(midi(n), t + 0.2 + i * 0.07, 0.2, { type: 'triangle', vol: 0.12 })); break;
      case 'throw': this.hiss(t, 0.25, { freq: 700, sweep: 4, vol: 0.14 }); this.tone(300 * pp, t, 0.2, { type: 'triangle', slide: 2.2, vol: 0.12 }); break;
      case 'catch': this.tone(660 * pp, t, 0.1, { type: 'triangle', slide: 1.3, vol: 0.15 }); break;
      case 'land': this.tone(240, t, 0.07, { type: 'sine', slide: 0.6, vol: 0.12 }); break;
      case 'dash': this.hiss(t, 0.16, { freq: 1200, sweep: 2.5, vol: 0.1 }); break;
      case 'bump': this.tone(180 * pp, t, 0.1, { type: 'square', slide: 0.6, vol: 0.12, q: 1200 }); this.tone(520, t + 0.05, 0.3, { type: 'sine', slide: 0.5, vol: 0.1 }); break;
      case 'belt': this.tone(330, t, 0.04, { type: 'triangle', slide: 1.2, vol: 0.05 }); this.hiss(t, 0.04, { freq: 2000, q: 2, vol: 0.025 }); break;
      case 'thud': this.tone(110, t, 0.08, { type: 'sine', vol: 0.12 }); break;
      case 'nope': this.tone(196, t, 0.08, { type: 'triangle', vol: 0.1 }); this.tone(165, t + 0.08, 0.1, { type: 'triangle', vol: 0.1 }); break;
      case 'served': [72, 76, 79, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.05, 0.26, { type: 'triangle', vol: 0.15 })); if (arg.tip > 0) this.tone(midi(91 + Math.min(4, arg.combo || 1)), t + 0.24, 0.45, { type: 'sine', vol: 0.11 }); break;
      case 'order': this.tone(midi(84), t, 0.1, { type: 'sine', vol: 0.12 }); this.tone(midi(89), t + 0.09, 0.18, { type: 'sine', vol: 0.12 }); break;
      case 'expired': this.tone(330, t, 0.4, { type: 'triangle', slide: 0.5, vol: 0.14 }); break;
      case 'plateBack': this.tone(1300, t, 0.05, { type: 'sine', vol: 0.06 }); break;
      case 'trash': this.tone(140, t, 0.12, { type: 'square', vol: 0.08, q: 700 }); this.hiss(t, 0.15, { freq: 800, vol: 0.08 }); break;
      case 'parade': if (arg.on) [79, 84, 79, 86].forEach((n, i) => this.tone(midi(n), t + i * 0.12, 0.2, { type: 'square', vol: 0.05, q: 2400 })); break;
      case 'tick': this.tone(1600, t, 0.03, { type: 'square', vol: 0.04, q: 3000 }); break;
      case 'timeUp': [84, 79, 76, 72].forEach((n, i) => this.tone(midi(n), t + i * 0.1, 0.3, { type: 'triangle', vol: 0.16 })); this.tone(midi(84), t + 0.45, 0.8, { type: 'sine', vol: 0.12 }); break;
      case 'star': this.tone(midi(84 + (arg.i || 0) * 4), t, 0.35, { type: 'triangle', vol: 0.17 }); this.tone(midi(96 + (arg.i || 0) * 4), t + 0.04, 0.3, { type: 'sine', vol: 0.06 }); break;
      case 'join': this.tone(520 * pp, t, 0.12, { type: 'triangle', slide: 1.5, vol: 0.18 }); this.tone(780 * pp, t + 0.08, 0.16, { type: 'sine', vol: 0.12 }); break;
      case 'ui': this.tone(660, t, 0.06, { type: 'triangle', vol: 0.12 }); break;
      case 'go': [72, 77, 81, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.08, 0.3, { type: 'triangle', vol: 0.15 })); break;
    }
  }

  startMusic() {
    const ctx = this.ctx; let step = 0, next = ctx.currentTime + 0.1;
    const tick = () => {
      while (next < ctx.currentTime + 0.25) {
        const spb = 60 / 128 / 2 / this.tempo;
        const swing = step % 2 ? -0.06 : 0.06; // 搖擺：前長後短
        const bar = Math.floor(step / 8) % 8, i = step % 8, dest = this.musicLp, at = next;
        const n = MEL[bar][i];
        if (n) { this.tone(midi(n), at, spb * 1.5, { type: 'square', vol: 0.035, dest, q: 2200 }); this.tone(midi(n), at, spb * 1.6, { type: 'triangle', vol: 0.07, dest }); }
        if (i === 0 || i === 4) this.tone(midi(BASS[bar] - 12), at, spb * 1.6, { type: 'triangle', vol: 0.17, dest, q: 600 });
        if (i === 2 || i === 6) CH[bar].forEach((c) => this.tone(midi(c), at, spb * 0.45, { type: 'square', vol: 0.014, dest, q: 1600 }));
        this.hiss(at, 0.04, { freq: 7000, type: 'highpass', vol: i % 2 ? 0.015 : 0.03, dest });
        step++; next += spb * (1 + swing);
      }
    };
    this.musicTimer = setInterval(tick, 60); tick();
  }
}
