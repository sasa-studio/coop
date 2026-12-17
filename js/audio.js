// 音效與背景音樂：全部用 WebAudio 即時合成（原型階段不放音檔）。
// 規範：每個互動都要有聲音；沙沙的聲音高而輕、呼嚕的聲音低而厚，閉著眼也聽得出是誰。
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];
// 背景音樂：112 BPM、C 大調，木琴主旋律＋撥弦低音＋沙鈴。一小節 8 個八分音符（0＝休止）
const MELODY = [
  [72, 0, 76, 79, 81, 0, 79, 76], [77, 0, 76, 74, 72, 0, 0, 0], [74, 0, 77, 81, 79, 0, 77, 74], [76, 0, 74, 72, 74, 0, 0, 0],
  [72, 0, 76, 79, 84, 0, 83, 81], [79, 0, 77, 76, 77, 79, 81, 0], [79, 0, 76, 72, 74, 0, 76, 74], [72, 0, 67, 0, 72, 0, 0, 0],
];
const BASS = [48, 53, 50, 55, 48, 53, 55, 48];
const CHORDS = [[60, 64, 67], [65, 69, 72], [62, 65, 69], [67, 71, 74], [60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];
const MUSIC_VOL = 0.42;

// 手機震動回饋（2026-12-12 稽查 P3-01）：只在觸控裝置、短短一下；不支援的瀏覽器（iPhone Safari）自動略過
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
function buzz(p) { if (!coarse || !p) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* 無妨 */ } }
const BUZZ = { smash: 25, kick: 30, splash: 30, plateDown: 15, gateOpen: 25, bridgeOn: 25, fall: 50, bonk: 20, checkpoint: 20, clear: 60, serve: 30, star: 20 };

export class Sfx {
  constructor() {
    this.ctx = null; this.muted = false; this.musicOn = true;
    try { this.muted = localStorage.getItem('sasa-coop-mute') === '1'; } catch { /* 不能存 */ }
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(ctx.destination);
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.musicLp = ctx.createBiquadFilter(); this.musicLp.type = 'lowpass'; this.musicLp.frequency.value = 3600;
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = MUSIC_VOL;
    this.musicLp.connect(this.musicGain); this.musicGain.connect(this.master);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('sasa-coop-mute', m ? '1' : '0'); } catch { /* 不能存 */ }
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  // 過關時音樂讓開
  duck(on) { if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? MUSIC_VOL * 0.25 : MUSIC_VOL, this.ctx.currentTime, 0.15); }

  // ---------- 小積木 ----------
  tone(freq, t, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005, dest = null, q = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (q) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = q; g.connect(f); out = f; }
    o.connect(g); out.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(t, dur, { freq = 3000, q = 1, vol = 0.2, type = 'bandpass', sweep = 0, dest = null } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // ---------- 音效 ----------
  play(name, arg = {}) {
    buzz(BUZZ[name]);
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.005, who = arg.p, big = who === 1;
    switch (name) {
      case 'jump': this.tone(big ? 170 : 420, t, big ? 0.2 : 0.15, { type: 'triangle', slide: big ? 1.9 : 2.1, vol: 0.22 }); break;
      case 'land': this.tone(big ? 90 : 160, t, 0.1, { type: 'sine', slide: 0.5, vol: Math.min(0.35, 0.08 + (arg.v || 0) / 60) }); this.hiss(t, 0.09, { freq: big ? 900 : 1600, vol: 0.06 }); break;
      case 'hop': this.tone(520, t, 0.12, { type: 'triangle', slide: 1.8, vol: 0.2 }); break;
      case 'grab': this.tone(330, t, 0.08, { type: 'square', vol: 0.08, q: 1800 }); this.tone(495, t + 0.06, 0.12, { type: 'triangle', vol: 0.18 }); break;
      case 'throw': this.hiss(t, 0.28, { freq: 700, sweep: 4, vol: 0.18 }); this.tone(220, t, 0.3, { type: 'triangle', slide: 3, vol: 0.18 }); break;
      case 'roll': this.hiss(t, 0.24, { freq: 2600, q: 0.8, vol: 0.2, sweep: 0.6 }); this.tone(300, t, 0.2, { type: 'sine', slide: 1.6, vol: 0.1 }); break;
      case 'bonk': this.tone(180, t, 0.09, { type: 'square', vol: 0.12, q: 900 }); break;
      case 'bump': this.tone(big ? 140 : 260, t, 0.06, { type: 'square', vol: 0.06, q: 1200 }); break;
      case 'nope': this.tone(196, t, 0.07, { type: 'triangle', vol: 0.1 }); this.tone(165, t + 0.07, 0.09, { type: 'triangle', vol: 0.1 }); break;
      case 'strain': this.tone(120 + Math.random() * 20, t, 0.12, { type: 'sawtooth', vol: 0.04, q: 500 }); break;
      case 'push': this.hiss(t, 0.1, { freq: 500, q: 2, vol: 0.05 }); break;
      case 'gold': { const n = (arg.n || 1) - 1, note = 72 + PENTA[n % 5] + 12 * Math.floor((n % 15) / 5); this.tone(midi(note), t, 0.16, { type: 'triangle', vol: 0.16 }); this.tone(midi(note + 12), t + 0.03, 0.12, { type: 'sine', vol: 0.07 }); break; }
      case 'bottle': [79, 83, 86, 91].forEach((n, i) => this.tone(midi(n), t + i * 0.07, 0.35, { type: 'triangle', vol: 0.15 })); this.hiss(t, 0.5, { freq: 7000, vol: 0.04, type: 'highpass' }); break;
      case 'plateDown': this.tone(arg.heavy ? 110 : 180, t, 0.12, { type: 'square', vol: 0.1, q: 800 }); this.tone(arg.heavy ? 220 : 330, t + 0.05, 0.1, { type: 'triangle', vol: 0.1 }); break;
      case 'plateUp': this.tone(arg.heavy ? 160 : 240, t, 0.08, { type: 'triangle', vol: 0.07 }); break;
      case 'gateOpen': this.hiss(t, 0.3, { freq: 400, q: 3, vol: 0.12, sweep: 2.5 }); this.tone(196, t, 0.25, { type: 'triangle', slide: 1.5, vol: 0.12 }); break;
      case 'gateClose': this.hiss(t, 0.22, { freq: 900, q: 3, vol: 0.1, sweep: 0.4 }); this.tone(130, t + 0.18, 0.12, { type: 'square', vol: 0.08, q: 700 }); break;
      case 'bridgeOn': [0, 0.07, 0.14, 0.21].forEach((d, i) => this.tone(260 + i * 40, t + d, 0.09, { type: 'square', vol: 0.07, q: 1100 })); break;
      case 'switch': [76, 81, 88].forEach((n, i) => this.tone(midi(n), t + i * 0.06, 0.4, { type: 'sine', vol: 0.16 })); break;
      case 'fall': this.tone(700, t, 0.5, { type: 'sine', slide: 0.3, vol: 0.14 }); break;
      case 'bubble': this.tone(400, t, 0.18, { type: 'sine', slide: 2, vol: 0.14 }); break;
      case 'pop': this.tone(900, t, 0.05, { type: 'sine', slide: 0.5, vol: 0.2 }); this.hiss(t, 0.05, { freq: 5000, vol: 0.1 }); break;
      case 'respawn': this.tone(midi(67), t, 0.15, { type: 'triangle', vol: 0.12 }); this.tone(midi(72), t + 0.1, 0.2, { type: 'triangle', vol: 0.12 }); break;
      case 'checkpoint': [72, 79].forEach((n, i) => this.tone(midi(n), t + i * 0.09, 0.4, { type: 'sine', vol: 0.15 })); break;
      // 米米挖軟沙：沙沙的一鏟（高、短）＋碎沙落下的細響
      case 'dig': this.hiss(t, 0.14, { freq: 2200, q: 1.2, vol: 0.2, sweep: 0.45 }); this.tone(330, t, 0.08, { type: 'triangle', slide: 0.7, vol: 0.08 }); break;
      case 'dug': this.hiss(t + 0.04, 0.2, { freq: 900, q: 0.6, vol: 0.07, type: 'lowpass', sweep: 0.5 }); break;
      // 呱滴吐舌頭：「啾」一聲往外伸；黏到東西多一個「啵」，什麼都沒黏到就只有咻
      case 'tongue':
        this.tone(260, t, 0.1, { type: 'sine', slide: 2.6, vol: 0.2 });
        if (arg.hit) this.tone(arg.hit === 'partner' ? 520 : 880, t + 0.09, 0.09, { type: 'sine', slide: 0.6, vol: 0.18 });
        else this.hiss(t + 0.05, 0.08, { freq: 2400, vol: 0.05 });
        break;
      // 嘎嘎拍翅膀：短促的「撲」風聲＋往上滑的輕音；放下沙沙：往下的小音
      case 'flap': this.hiss(t, 0.12, { freq: 1100, q: 0.6, vol: 0.14, type: 'lowpass', sweep: 1.8 }); this.tone(440, t + 0.02, 0.1, { type: 'triangle', slide: 1.5, vol: 0.1 }); break;
      case 'stick': this.tone(620, t, 0.05, { type: 'triangle', vol: 0.12 }); this.hiss(t, 0.05, { freq: 2400, q: 1, vol: 0.08, type: 'bandpass' }); break;
      case 'mantle': this.tone(523, t, 0.07, { type: 'triangle', slide: 1.4, vol: 0.13 }); this.tone(784, t + 0.06, 0.08, { type: 'triangle', vol: 0.1 }); break;
      case 'unstick': this.tone(440, t, 0.07, { type: 'triangle', slide: 0.8, vol: 0.1 }); break;
      case 'release': this.tone(495, t, 0.1, { type: 'triangle', slide: 0.7, vol: 0.14 }); break;
      // 棉棉衝刺：腳步「噠噠」加速＋風聲；撞開雪堆：鬆軟的「噗沙」
      case 'dash':
        [0, 0.05, 0.1].forEach((d, k) => this.tone(220 + k * 70, t + d, 0.05, { type: 'triangle', vol: 0.1 }));
        this.hiss(t, 0.3, { freq: 1800, q: 0.7, vol: 0.09, sweep: 1.6 });
        break;
      case 'smash': this.hiss(t, 0.22, { freq: 700, q: 0.5, vol: 0.18, type: 'lowpass', sweep: 0.5 }); this.hiss(t + 0.03, 0.12, { freq: 3200, vol: 0.05 }); break;
      // 水花：低通的「嘩」＋兩顆小氣泡（呱滴下水輕、沙沙掉水重一點）
      case 'splash':
        this.hiss(t, big ? 0.3 : 0.38, { freq: 1400, q: 0.5, vol: big ? 0.16 : 0.22, type: 'lowpass', sweep: 0.4 });
        this.tone(big ? 300 : 420, t + 0.06, 0.1, { type: 'sine', slide: 1.8, vol: 0.09 });
        this.tone(big ? 380 : 540, t + 0.15, 0.08, { type: 'sine', slide: 1.8, vol: 0.07 });
        break;
      case 'crack': this.hiss(t, 0.25, { freq: 600, q: 0.7, vol: 0.25 }); this.tone(90, t, 0.25, { type: 'square', slide: 0.5, vol: 0.12, q: 600 }); break;
      case 'regrow': case 'crateBack': this.tone(midi(76), t, 0.08, { type: 'triangle', vol: 0.1 }); this.tone(midi(83), t + 0.06, 0.1, { type: 'triangle', vol: 0.08 }); break;
      case 'crateLand': this.tone(120, t, 0.1, { type: 'square', vol: 0.08, q: 600 }); break;
      // 棉棉撞飛木箱：低沉的「砰」＋木頭響；木箱滑去撞牆：短短的「叩」
      case 'kick': this.tone(90, t, 0.16, { type: 'square', slide: 0.6, vol: 0.16, q: 500 }); this.tone(330, t + 0.02, 0.07, { type: 'triangle', vol: 0.1 }); this.hiss(t, 0.18, { freq: 1500, vol: 0.06, sweep: 1.4 }); break;
      case 'crateBump': this.tone(140, t, 0.09, { type: 'square', vol: 0.1, q: 700 }); break;
      case 'door': this.tone(midi(arg.both ? 79 : 74), t, 0.25, { type: 'sine', vol: 0.12 }); break;
      case 'clear': [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => this.tone(midi(n), t + i * 0.09, i === 6 ? 0.7 : 0.18, { type: 'triangle', vol: 0.18 })); break;
      case 'join': this.tone(big ? 220 : 520, t, 0.14, { type: 'triangle', slide: 1.5, vol: 0.2 }); this.tone(big ? 330 : 780, t + 0.08, 0.18, { type: 'sine', vol: 0.14 }); break;
      case 'ui': this.tone(660, t, 0.06, { type: 'triangle', vol: 0.12 }); break;
      case 'swap': this.tone(440, t, 0.08, { type: 'triangle', slide: big ? 0.7 : 1.4, vol: 0.14 }); break;
      case 'whoosh': this.hiss(t, 0.35, { freq: 500, sweep: 6, vol: 0.12 }); break;
      case 'liftEnd': this.tone(arg.up ? 330 : 220, t, 0.1, { type: 'square', vol: 0.08, q: 900 }); this.hiss(t, 0.12, { freq: 700, vol: 0.06 }); break;
      // 沙瓶小舖
      case 'pick': this.tone(big ? 300 : 560, t, 0.08, { type: 'triangle', slide: 1.4, vol: 0.14 }); break;
      case 'put': this.tone(big ? 240 : 440, t, 0.08, { type: 'triangle', slide: 0.7, vol: 0.13 }); this.hiss(t, 0.05, { freq: 1500, vol: 0.04 }); break;
      case 'fill': this.hiss(t, 0.22, { freq: 3500, q: 0.7, vol: 0.12, sweep: 0.5 }); this.tone(midi(76), t + 0.12, 0.18, { type: 'sine', vol: 0.12 }); break;
      case 'work': this.hiss(t, 0.06, { freq: arg.s !== undefined && big ? 900 : 2800, q: 1.5, vol: 0.06 }); break;
      case 'sieved': [72, 79].forEach((n, i) => this.tone(midi(n), t + i * 0.07, 0.2, { type: 'triangle', vol: 0.14 })); break;
      case 'sealed': this.tone(900, t, 0.05, { type: 'sine', slide: 0.4, vol: 0.25 }); [79, 84].forEach((n, i) => this.tone(midi(n), t + 0.06 + i * 0.07, 0.22, { type: 'triangle', vol: 0.14 })); break;
      case 'dyed': [76, 81, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.06, 0.25, { type: 'sine', vol: 0.13 })); break;
      case 'burn': this.hiss(t, 0.5, { freq: 400, q: 0.6, vol: 0.18, sweep: 0.5 }); this.tone(160, t, 0.4, { type: 'sawtooth', slide: 0.6, vol: 0.06, q: 600 }); break;
      case 'trash': this.tone(140, t, 0.12, { type: 'square', vol: 0.08, q: 700 }); this.hiss(t, 0.15, { freq: 800, vol: 0.08 }); break;
      case 'serve': [72, 76, 79, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.055, 0.28, { type: 'triangle', vol: 0.15 })); if (arg.tip > 0) this.tone(midi(91), t + 0.25, 0.4, { type: 'sine', vol: 0.1 }); break;
      case 'wrong': this.tone(196, t, 0.1, { type: 'triangle', vol: 0.12 }); this.tone(147, t + 0.1, 0.16, { type: 'triangle', vol: 0.12 }); break;
      case 'order': this.tone(midi(84), t, 0.12, { type: 'sine', vol: 0.12 }); this.tone(midi(88), t + 0.1, 0.2, { type: 'sine', vol: 0.12 }); break;
      case 'expire': this.tone(330, t, 0.35, { type: 'triangle', slide: 0.5, vol: 0.14 }); break;
      case 'timeUp': [84, 79, 76, 72].forEach((n, i) => this.tone(midi(n), t + i * 0.1, 0.3, { type: 'triangle', vol: 0.16 })); this.tone(midi(84), t + 0.45, 0.8, { type: 'sine', vol: 0.12 }); break;
      case 'drop': this.tone(500, t, 0.25, { type: 'sine', slide: 0.4, vol: 0.1 }); break;
      case 'star': this.tone(midi(84 + (arg.i || 0) * 4), t, 0.3, { type: 'triangle', vol: 0.16 }); break;
    }
  }

  setTempo(k) { this.tempo = k; }

  // ---------- 背景音樂 ----------
  startMusic() {
    const ctx = this.ctx;
    this.tempo = this.tempo || 1;
    let step = 0, next = ctx.currentTime + 0.1;
    const tick = () => {
      while (next < ctx.currentTime + 0.25) {
        const spb = 60 / 112 / 2 / this.tempo; // 每個八分音符秒數（小舖最後 10 秒會加快）
        const bar = Math.floor(step / 8) % 8, i = step % 8, dest = this.musicLp;
        const n = MELODY[bar][i];
        if (n) { this.tone(midi(n), next, spb * 1.6, { type: 'triangle', vol: 0.1, dest }); this.tone(midi(n + 12), next, spb * 0.6, { type: 'sine', vol: 0.025, dest }); }
        if (i === 0 || i === 4) this.tone(midi(BASS[bar] - (i === 4 ? 0 : 0)), next, spb * 1.7, { type: 'triangle', vol: 0.16, dest, q: 700 });
        if (i === 2 || i === 6) CHORDS[bar].forEach((c) => this.tone(midi(c), next, spb * 0.5, { type: 'sine', vol: 0.025, dest }));
        this.hiss(next, 0.05, { freq: 8000, type: 'highpass', vol: i % 2 ? 0.02 : 0.035, dest });
        step++; next += spb;
      }
    };
    this.musicTimer = setInterval(tick, 60);
    tick();
  }
}
