// 音效與配樂：全部用程式合成，不載音檔。
let ac = null, out, mus, amb, noise, bandF, on = true, vol = 1, nextT = 0, n = 0, mood = 'title', step = 0;
try { on = localStorage.getItem('sasa-return-sound') !== '0'; } catch { /* 無痕 */ }
export const soundOn = () => on;
export function setSound(v) { on = v; if (out) out.gain.setTargetAtTime(v ? 0.8 : 0, ac.currentTime, 0.03); try { localStorage.setItem('sasa-return-sound', v ? '1' : '0'); } catch { /* 無痕 */ } }
export function unlock() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = on ? 0.8 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); mus = ac.createGain(); mus.gain.value = 0.22; mus.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); amb = ac.createGain(); bandF = f; s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.35; amb.gain.value = 0.028; s.connect(f); f.connect(amb); amb.connect(out); s.start(); // 雨聲
    setInterval(tick, 60);
  }
  if (ac.state === 'suspended') ac.resume();
}
let air0 = 'rain'; export function air(k) { if (!ac || k === air0) return; air0 = k; const t = ac.currentTime; bandF.frequency.setTargetAtTime({ sand: 420, snow: 760, dusk: 520, cave: 300, market: 380, festival: 460, amber: 900, mirror: 820, thunder: 340, dawn: 1050, aurora: 640 }[k] || 1500, t, 0.6); bandF.Q.value = { sand: 1.1, snow: 0.8, dusk: 0.7, cave: 0.8, market: 0.5, festival: 0.6, amber: 1.4, mirror: 1.2, thunder: 0.7, aurora: 1 }[k] || 0.35; } // 雨聲換成風聲
export function rain(v) { if (amb) amb.gain.setTargetAtTime(0.028 + v * 0.045, ac.currentTime, 0.6); }
export function hush(v) { if (mus) mus.gain.setTargetAtTime(v ? (SONG[mood]?.sync ? 0.18 : 0.07) : 0.22, ac.currentTime, 0.05); } // 畫圈慢動作時音樂退後
function T(f, t, d, { type = 'sine', v = 0.2, to = 0, dst = out, a = 0.005 } = {}) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(dst); o.start(t); o.stop(t + d + 0.02); }
function H(t, d, { f = 1000, to = 0, q = 0.8, v = 0.2, type = 'bandpass', a = 0.01, dst = out } = {}) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b); b.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + d + 0.02); }
const PEN = [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637]; // 五聲音階：連續命中一路往上爬
const PHR = [330, 349, 415, 440, 494, 523, 587, 659, 698];
const FX = {
  pen: (t, i = 0) => T(PEN[i % 10] * 1.5, t, 0.12, { v: 0.028, type: 'triangle' }),
  capture: (t, i = 1) => { H(t, 0.32, { f: 500, to: 3200, q: 1.6, v: 0.24, a: 0.1 }); for (let k = 0; k < Math.min(5, 2 + i / 4); k++) T(PEN[4 + k * 2], t + k * 0.035, 0.4, { v: 0.09, type: 'triangle' }); },
  empty: (t) => T(330, t, 0.16, { to: 250, v: 0.07 }),
  hit: (t, i = 0) => { T(PEN[Math.min(14, i)], t, 0.2, { v: 0.12, type: 'triangle' }); H(t, 0.05, { f: 1700, v: 0.14 }); T(180, t, 0.08, { to: 80, v: 0.16 }); },
  bighit: (t) => { H(t, 0.7, { f: 300, to: 50, v: 0.9, type: 'lowpass' }); T(110, t, 0.6, { to: 34, v: 0.5 }); [784, 1047, 1568].forEach((f, k) => T(f, t + k * 0.06, 0.5, { v: 0.1, type: 'triangle' })); },
  wall: (t) => { [1047, 1568, 2093].forEach((f, k) => T(f, t + k * 0.03, 0.35, { v: 0.07 })); H(t, 0.2, { f: 5000, v: 0.05 }); },
  block: (t) => { T(1568, t, 0.12, { to: 1000, v: 0.09, type: 'triangle' }); H(t, 0.06, { f: 4200, v: 0.1 }); },
  dash: (t) => H(t, 0.22, { f: 600, to: 2400, q: 1.4, v: 0.2 }), evade: (t) => [1319, 1760].forEach((f, k) => T(f, t + k * 0.05, 0.2, { v: 0.09 })),
  ram: (t) => { H(t, 0.9, { f: 260, to: 1100, q: 1.2, v: 0.5, a: 0.12 }); T(70, t, 0.8, { to: 150, v: 0.4, type: 'triangle' }); },
  smash: (t) => { H(t, 0.5, { f: 260, to: 50, v: 0.9, type: 'lowpass' }); [2093, 2637, 3136, 2349, 1760, 3520].forEach((f, k) => T(f, t + k * 0.035, 0.3, { v: 0.08, type: 'triangle' })); H(t + 0.03, 0.35, { f: 6000, to: 2500, v: 0.25 }); T(98, t, 0.5, { to: 36, v: 0.5 }); },
  chain: (t) => { H(t, 0.5, { f: 500, to: 1500, q: 2.4, v: 0.16, a: 0.12 }); [0, 1, 2, 3].forEach((k) => T(520 - k * 60, t + k * 0.06, 0.09, { to: 300, v: 0.06, type: 'triangle' })); },
  // 存聲音：泛音往上收；唱回去：直線一個長音、V 兩個音、W 四個音
  listen: (t, i = 0) => { [[523], [523, 784], [523, 784, 659, 1047]][i || 0].forEach((f, k) => { T(f, t + k * 0.09, 0.5, { v: 0.1, type: 'triangle' }); T(f * 2, t + k * 0.09, 0.4, { v: 0.04 }); }); H(t, 0.3, { f: 900, to: 3600, q: 3, v: 0.12, a: 0.1 }); },
  sing: (t, i = 0) => { [[784], [784, 1175], [784, 1175, 988, 1568]][i || 0].forEach((f, k) => { for (const m of [0.5, 1, 1.5]) T(f * m, t + k * 0.08, 0.9, { v: 0.09, type: 'triangle' }); }); T(98, t, 0.5, { to: 60, v: 0.35 }); H(t, 0.6, { f: 700, to: 3000, q: 1.2, v: 0.25, a: 0.12 }); },
  orb: (t, n = 1) => { const f = [523, 659, 784, 1047][n - 1] || 523; [1, 2, 3].forEach((m, k) => T(f * m, t + k * 0.03, 0.7, { v: 0.12 / m, type: 'triangle' })); H(t, 0.25, { f: 5200, v: 0.05 }); },
  rainbow: (t) => { [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568].forEach((f, k) => { T(f, t + k * 0.055, 0.8, { v: 0.12, type: 'triangle' }); T(f * 2, t + k * 0.055, 0.5, { v: 0.04 }); }); H(t, 0.9, { f: 700, to: 6500, q: 1.1, v: 0.22, a: 0.3 }); T(131, t, 1, { v: 0.26, type: 'triangle' }); },
  // 太鼓：每一拍一聲；大王戰更低更重。準拍是兩聲清脆的木邊加上往上爬的音
  don: (t, big) => { T(big ? 118 : 140, t, 0.26, { to: big ? 44 : 60, v: big ? 0.42 : 0.3 }); H(t, 0.05, { f: 900, v: 0.12 }); },
  ontime: (t, n = 1) => { const f = PEN[Math.min(12, 3 + n)]; H(t, 0.04, { f: 3200, q: 2, v: 0.3 }); H(t + 0.07, 0.04, { f: 3800, q: 2, v: 0.22 }); [1, 1.5, 2].forEach((m, k) => T(f * m, t + k * 0.05, 0.34, { v: 0.11, type: 'triangle' })); },
  encore: (t) => { [0, 0.09, 0.18, 0.24, 0.3].forEach((d, k) => { T(150 + k * 14, t + d, 0.16, { to: 60, v: 0.34 }); H(t + d, 0.04, { f: 1200, v: 0.14 }); }); [784, 1047, 1319, 1568].forEach((f, k) => T(f, t + 0.3 + k * 0.05, 0.5, { v: 0.1, type: 'triangle' })); },
  both: (t) => { [784, 988, 1175, 1568].forEach((f, k) => { T(f, t + k * 0.055, 0.32, { v: 0.11, type: 'triangle' }); T(f * 2.01, t + k * 0.055, 0.22, { v: 0.045 }); }); },
  swap: (t) => { for (let k = 0; k < 7; k++) T(2400 - k * 210, t + k * 0.035, 0.16, { v: 0.055, type: 'triangle' }); H(t, 0.4, { f: 6200, to: 2400, q: 1.6, v: 0.1 }); T(330, t + 0.1, 0.22, { to: 660, v: 0.12 }); },
  store: (t, n = 3) => { const f = 300 * 1.05 ** Math.min(14, n); T(f, t, 0.13, { to: f * 1.9, v: 0.17 }); T(f * 1.5, t + 0.07, 0.12, { to: f * 2.4, v: 0.11 }); H(t, 0.12, { f: 700, to: 1500, q: 1.4, v: 0.08 }); },
  pour: (t, n = 6) => { H(t, 0.5, { f: 420, to: 1500, q: 0.8, v: 0.24 }); for (let k = 0; k < 4; k++) T(230 * 1.26 ** k, t + k * 0.05, 0.16, { to: 330 * 1.26 ** k, v: 0.1 + n * 0.006, type: 'triangle' }); },
  glop: (t, n = 6) => { H(t, 0.34, { f: 260, to: 90, v: 0.42, type: 'lowpass' }); T(190, t, 0.3, { to: 62, v: 0.3 }); for (let k = 0; k < 3; k++) T(420 - k * 70, t + 0.08 + k * 0.07, 0.12, { to: 640 - k * 90, v: 0.12 }); if (n > 9) T(784, t + 0.1, 0.5, { v: 0.1, type: 'triangle' }); },
  splat: (t) => { H(t, 0.14, { f: 520, to: 180, v: 0.09, type: 'lowpass' }); T(250, t, 0.12, { to: 130, v: 0.07 }); },
  fuse: (t) => { H(t, 0.5, { f: 5200, to: 7400, q: 1.6, v: 0.13 }); T(1500, t, 0.05, { to: 2300, v: 0.09, type: 'triangle' }); },
  huddle: (t, n = 3) => { for (let k = 0; k < Math.min(6, n); k++) T(330 * 1.12 ** k, t + k * 0.045, 0.1, { to: 250 * 1.12 ** k, v: 0.15, type: 'triangle' }); },
  whistle: (t, i = 0) => { const f = 620 * 1.0595 ** [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, i)]; T(f, t, 0.2, { to: f * 2.1, v: 0.12 }); T(f / 2, t, 0.09, { v: 0.12, type: 'triangle' }); },
  boomfw: (t, i = 0) => { H(t, 0.42, { f: 210, to: 55, v: 0.5, type: 'lowpass' }); H(t + 0.05, 0.6, { f: 5200, to: 2600, q: 0.8, v: 0.15, a: 0.03 }); const f = 523 * 1.0595 ** [0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(8, i)]; T(f, t, 0.35, { v: 0.1, type: 'triangle' }); },
  pole: (t, p = 1) => { const f = p > 0 ? 440 : 294; T(f, t, 0.22, { to: f * 1.5, v: 0.13, type: 'square' }); T(f * 2, t + 0.1, 0.35, { v: 0.09, type: 'triangle' }); H(t, 0.3, { f: 5200, to: 1800, q: 2, v: 0.14 }); },
  // 泡泡：併起來一聲「啵」，越大聲音越低；飛出去往上滑；打中是汽水噴開
  bloop: (t, m = 2) => { const f = 620 / Math.sqrt(Math.max(1, m)); T(f, t, 0.16, { to: f * 2.1, v: 0.2 }); T(f * 1.5, t + 0.08, 0.14, { to: f * 2.8, v: 0.12 }); },
  launch: (t, m = 5) => { const f = 520 / Math.sqrt(Math.max(1, m)) * 2; T(f * 0.6, t, 0.34, { to: f * 2.4, v: 0.24 }); [784, 1047, 1319, 1568].forEach((q, k) => T(q, t + 0.06 + k * 0.05, 0.4, { v: 0.09, type: 'triangle' })); H(t, 0.4, { f: 600, to: 2600, q: 1.4, v: 0.18, a: 0.08 }); },
  popb: (t) => { T(900, t, 0.06, { to: 300, v: 0.16 }); H(t, 0.07, { f: 2600, v: 0.18 }); },
  splash: (t) => { T(900, t, 0.07, { to: 260, v: 0.22 }); H(t, 0.55, { f: 3800, to: 900, q: 0.7, v: 0.34 }); H(t + 0.05, 0.4, { f: 240, to: 60, v: 0.5, type: 'lowpass' }); [0, 1, 2, 3, 4].forEach((k) => T(1200 + Math.random() * 1400, t + 0.08 + k * 0.05, 0.07, { to: 2600, v: 0.05 })); },
  reverse: (t, i = 6) => { H(t, 0.45, { f: 3000, to: 500, q: 2, v: 0.26, a: 0.2 }); for (let k = 0; k < Math.min(9, i); k++) T(PEN[4 + k], t + k * 0.04, 0.22, { v: 0.09, type: 'triangle' }); },
  fire: (t) => { T(300 + Math.random() * 60, t, 0.13, { to: 150, v: 0.1 }); H(t, 0.09, { f: 700, v: 0.12 }); },
  hail: (t) => { H(t, 0.14, { f: 3800, to: 1500, v: 0.16 }); T(1200, t, 0.1, { to: 700, v: 0.06, type: 'square' }); },
  wind: (t) => { T(90, t, 0.6, { to: 190, v: 0.16, type: 'triangle', a: 0.3 }); H(t, 0.6, { f: 300, to: 900, v: 0.14, a: 0.4 }); },
  bigshot: (t) => { T(80, t, 0.7, { to: 150, v: 0.4 }); H(t, 0.6, { f: 240, to: 700, v: 0.4 }); },
  bolt: (t) => { H(t, 0.1, { f: 3400, v: 0.45, q: 0.4 }); H(t + 0.02, 0.6, { f: 240, to: 60, v: 0.6, type: 'lowpass' }); }, strike: (t) => { H(t, 0.12, { f: 4000, v: 0.4, q: 0.3 }); T(1000, t, 0.2, { to: 130, v: 0.14, type: 'sawtooth' }); },
  ouch: (t) => { T(420, t, 0.25, { to: 130, v: 0.24, type: 'triangle' }); H(t, 0.14, { f: 500, v: 0.3 }); }, heal: (t) => [659, 880, 1319].forEach((f, k) => T(f, t + k * 0.07, 0.4, { v: 0.11 })),
  die: (t) => { T(500, t, 0.18, { to: 1300, v: 0.12 }); H(t, 0.16, { f: 900, v: 0.14 }); }, dizzy: (t) => [880, 784, 880, 698, 784].forEach((f, k) => T(f, t + k * 0.1, 0.18, { v: 0.09 })),
  charged: (t) => [784, 1175, 1568].forEach((f, k) => T(f, t + k * 0.05, 0.4, { v: 0.08 })), tap: (t) => T(660, t, 0.08, { to: 990, v: 0.1 }), pick: (t) => [523, 659, 784, 1047, 1319].forEach((f, k) => T(f, t + k * 0.06, 0.45, { v: 0.11, type: 'triangle' })), whoosh: (t) => H(t, 0.45, { f: 400, to: 1600, q: 1, v: 0.14, a: 0.15 }),
  roar: (t) => { T(130, t, 0.9, { to: 62, v: 0.4, type: 'triangle' }); T(196, t, 0.9, { to: 98, v: 0.16, type: 'sawtooth' }); H(t, 0.8, { f: 300, v: 0.3 }); }, clear: (t) => [523, 659, 784, 1047].forEach((f, k) => T(f, t + k * 0.08, 0.5, { v: 0.12, type: 'triangle' })),
  win: (t) => [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, k) => T(f, t + k * 0.13, 0.8, { v: 0.14, type: 'triangle' })), lose: (t) => [523, 466, 392, 311].forEach((f, k) => T(f, t + k * 0.18, 0.5, { v: 0.13 })), nope: (t) => T(240, t, 0.12, { to: 200, v: 0.08, type: 'square' }),
};
const last = {};
export function play(k, i) { globalThis.__fxlog?.push([k, i]); /* 拍預告時記下來，之後重做一條乾淨的聲音 */ if (!ac || !on || !FX[k]) return; const t = ac.currentTime, gap = { hit: 0.035, fire: 0.09, pen: 0.05, block: 0.05, die: 0.05 }[k] || 0.03; if (t - (last[k] || -1) < gap) return; last[k] = t; try { FX[k](t + 0.005, i); } catch { /* 太多聲音就跳過 */ } }
// 配樂：雨夜音樂盒。標題只有音樂盒，小怪加低音，大王加鼓、加快
const SONG = {
  title: { bpm: 76, ch: [[196, 294, 392, 494], [165, 247, 330, 494], [131, 196, 330, 392], [147, 220, 294, 440]], mel: [7, -1, 5, -1, 4, 5, -1, 2, 4, -1, 5, 7, -1, 5, 4, -1] },
  wave: { bpm: 104, ch: [[165, 247, 330, 392], [131, 196, 330, 392], [196, 247, 294, 392], [147, 220, 294, 370]], mel: [4, -1, 5, 7, -1, 5, 4, 2, -1, 4, 5, -1, 2, -1, 1, 2], bass: 1, hat: 1 },
  // 狐王：沙漠小調（E 弗里吉安），音樂盒換成跳躍的節奏
  wavefox: { bpm: 112, ch: [[165, 247, 330, 415], [175, 262, 349, 440], [165, 247, 330, 415], [147, 220, 294, 349]], mel: [3, -1, 4, 3, -1, 2, 3, -1, 4, 5, -1, 4, 3, 2, -1, 0], pen: 1, bass: 1, hat: 1 },
  bossfox: { bpm: 146, ch: [[165, 247, 330, 415], [175, 262, 349, 440], [147, 220, 294, 349], [165, 208, 247, 330]], mel: [4, -1, 5, 4, 3, -1, 2, 3, 6, 5, -1, 4, 3, 4, 2, 0], pen: 1, bass: 1, drum: 1, hat: 1 },
  // 海象王：搖搖晃晃的船歌，暴走時踩著重拍
  wavewalrus: { bpm: 100, ch: [[147, 220, 294, 370], [165, 247, 330, 392], [196, 247, 294, 392], [220, 277, 330, 440]], mel: [5, -1, 4, 5, 7, -1, 5, -1, 4, 2, -1, 4, 5, -1, -1, 4], bass: 1, hat: 1 },
  bosswalrus: { bpm: 132, ch: [[147, 220, 294, 349], [131, 196, 262, 330], [117, 175, 233, 294], [110, 165, 220, 277]], mel: [5, -1, 5, 4, 5, 7, -1, 5, 4, -1, 2, 4, 5, 4, 2, 1], bass: 1, drum: 1, hat: 1 },
  // 鐘鴞王：滴答滴答的發條圓舞曲，大王戰加快
  waveowl: { bpm: 108, ch: [[175, 262, 349, 440], [147, 220, 294, 349], [196, 294, 392, 466], [131, 196, 330, 392]], mel: [5, -1, 7, -1, 6, 5, -1, 3, 5, -1, 6, -1, 5, 3, -1, 2], bass: 1, hat: 1 },
  bossowl: { bpm: 140, ch: [[147, 220, 294, 349], [117, 175, 233, 294], [131, 196, 262, 330], [110, 165, 220, 277]], mel: [5, 7, 5, -1, 4, 5, 4, -1, 2, 4, 5, -1, 7, 5, 4, 2], bass: 1, drum: 1, hat: 1 },
  // 蝠王：洞窟裡的回聲，大王戰像在合唱
  wavebat: { bpm: 96, ch: [[139, 208, 277, 330], [110, 165, 220, 277], [123, 185, 247, 311], [139, 208, 277, 415]], mel: [7, -1, -1, 7, 5, -1, -1, 5, 4, -1, 5, -1, 2, -1, -1, 4], pen: 1, bass: 1, hat: 1 },
  bossbat: { bpm: 142, ch: [[139, 208, 277, 330], [123, 185, 247, 311], [110, 165, 220, 277], [104, 156, 208, 262]], mel: [7, 5, 7, -1, 7, 5, 4, -1, 5, 4, 5, -1, 4, 2, 4, 5], bass: 1, drum: 1, hat: 1 },
  // 企鵝王：發電站的電子拍，大王戰紅藍兩段音階輪流
  // 虎王：由遊戲的拍子推著走（sync），不是照固定速度放
  wavetiger: { bpm: 104, sync: 1, ch: [[147, 220, 294, 349], [131, 196, 262, 330], [147, 220, 294, 349], [175, 262, 349, 440]], mel: [5, -1, 5, 7, 8, -1, 7, -1, 5, -1, 4, 5, 2, -1, 4, -1], bass: 1, hat: 1 },
  bosstiger: { bpm: 104, sync: 1, ch: [[147, 220, 294, 349], [117, 175, 233, 294], [131, 196, 262, 330], [110, 165, 220, 277]], mel: [7, 7, 5, 7, 8, -1, 7, 5, 4, 4, 5, 4, 2, -1, 4, 5], bass: 1, drum: 1, hat: 1 },
  wavedragon: { bpm: 104, sync: 1, ch: [[131, 196, 262, 330], [147, 220, 294, 349], [175, 262, 349, 440], [196, 247, 294, 392]], mel: [7, -1, 5, 4, 5, -1, 7, 8, 9, -1, 8, 7, 5, -1, 7, -1], bass: 1, hat: 1 },
  bossdragon: { bpm: 104, sync: 1, ch: [[165, 247, 330, 392], [131, 196, 262, 330], [147, 220, 294, 370], [175, 262, 349, 440]], mel: [9, 8, 7, 5, 7, -1, 8, 9, 10, 9, 8, 7, 5, 7, 4, 5], bass: 1, drum: 1, hat: 1 },
  wavepeacock: { bpm: 108, ch: [[165, 247, 330, 392], [147, 220, 294, 370], [131, 196, 262, 330], [123, 185, 247, 311]], mel: [7, -1, 5, -1, 4, 5, -1, 7, 8, -1, 7, -1, 5, 4, -1, -1], bass: 1, hat: 1 },
  bosspeacock: { bpm: 150, ch: [[165, 247, 330, 392], [156, 233, 311, 370], [147, 220, 294, 349], [185, 247, 311, 440]], mel: [7, 8, 7, 5, -1, 4, 5, 7, 8, 7, 5, 4, -1, 2, 4, -1], bass: 1, drum: 1, hat: 1 },
  wavebear: { bpm: 116, ch: [[131, 196, 262, 330], [175, 262, 349, 440], [147, 220, 294, 349], [196, 247, 294, 392]], mel: [4, -1, 5, 7, -1, 5, 4, -1, 2, -1, 4, 5, -1, 4, 2, -1], bass: 1, hat: 1 },
  bossbear: { bpm: 146, ch: [[131, 196, 262, 311], [117, 175, 233, 294], [104, 156, 208, 262], [147, 196, 247, 349]], mel: [7, -1, 7, 5, 4, -1, 5, -1, 4, 4, 2, -1, 4, 5, 2, -1], bass: 1, drum: 1, hat: 1 },
  wavetanuki: { bpm: 126, ch: [[147, 220, 294, 440], [165, 247, 330, 494], [196, 294, 392, 494], [147, 220, 294, 370]], mel: [5, 5, -1, 4, 5, -1, 7, 8, -1, 7, 5, -1, 4, 2, 4, -1], bass: 1, hat: 1 },
  bosstanuki: { bpm: 156, ch: [[147, 220, 294, 349], [131, 196, 262, 330], [117, 175, 233, 349], [165, 247, 330, 415]], mel: [7, 7, 8, 7, -1, 5, 4, -1, 5, 5, 7, 5, -1, 4, 2, -1], bass: 1, drum: 1, hat: 1 },
  wavepenguin: { bpm: 120, ch: [[165, 247, 330, 494], [139, 208, 277, 415], [110, 165, 220, 330], [123, 185, 247, 370]], mel: [7, -1, 5, 7, -1, -1, 5, 4, -1, 5, -1, 7, 8, -1, 7, -1], bass: 1, hat: 1 },
  bosspenguin: { bpm: 150, ch: [[165, 247, 330, 392], [131, 196, 262, 330], [147, 220, 294, 370], [123, 185, 247, 311]], mel: [7, 7, -1, 5, 7, -1, 8, 7, 4, 4, -1, 2, 4, -1, 5, 4], bass: 1, drum: 1, hat: 1 },
  // 河馬王：水上市集的輕快小調，大王戰像汽水在冒泡
  wavehippo: { bpm: 116, ch: [[175, 262, 349, 440], [196, 294, 392, 466], [131, 196, 330, 392], [175, 262, 330, 440]], mel: [5, -1, 4, 5, -1, 7, -1, 5, 4, -1, 2, 4, -1, 5, -1, -1], bass: 1, hat: 1 },
  bosshippo: { bpm: 144, ch: [[147, 220, 294, 349], [175, 262, 349, 440], [117, 175, 233, 294], [131, 196, 262, 330]], mel: [5, 5, -1, 7, -1, 5, 7, -1, 8, -1, 7, 5, 4, -1, 5, 4], bass: 1, drum: 1, hat: 1 },
  boss: { bpm: 138, ch: [[165, 247, 330, 392], [156, 247, 311, 370], [131, 196, 262, 330], [123, 185, 247, 311]], mel: [4, 4, -1, 7, 5, -1, 4, 5, 8, -1, 7, 5, -1, 4, 2, 4], bass: 1, drum: 1, hat: 1 },
};
export function music(m) { if (m !== mood) { mood = m; n = 0; } }
function tick() {
  if (!ac || ac.state !== 'running' || document.hidden || !mood) { nextT = 0; return; } const S = SONG[mood]; if (!S || (S.sync && ac.currentTime - pulsed < 1.4)) { nextT = 0; return; } if (!nextT || nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.2) { const s = 60 / S.bpm / 2; note(S, nextT, s, n); nextT += s; n++; }
}
let pulsed = -9; export function pulse(i, s) { const S = SONG[mood]; if (!ac || ac.state !== 'running' || !S?.sync) return; pulsed = ac.currentTime; n = i + 1; note(S, pulsed + 0.005, s, i); }
function note(S, nextT, s, n) {
  const box = (f, t, d, v) => { T(f, t, d, { dst: mus, v, type: 'triangle' }); T(f * 3, t, d * 0.4, { dst: mus, v: v * 0.18 }); };
  const b = n % 16, bar = Math.floor(n / 16), c = S.ch[bar % 4], pat = [0, 2, 1, 3, 2, 1, 3, 2];
  box(c[pat[b % 8]], nextT, s * 2.6, 0.2); const m = S.mel[(b + (bar % 2) * 5) % 16]; if (m >= 0 && bar % 8 !== 7) box((S.pen ? PHR : PEN)[m] * (mood.startsWith('boss') ? 1 : 1.5), nextT, s * 3, 0.3);
  if (S.bass && (b % 8 === 0 || b % 8 === 3 || b % 8 === 6)) T(c[0] / 2, nextT, s * 1.7, { dst: mus, v: 0.6, type: 'triangle', a: 0.01 });
  if (S.hat && b % 2) H(nextT, 0.04, { f: 7000, v: 0.09, dst: mus });
  if (S.drum) { if (b % 4 === 0) T(130, nextT, 0.15, { to: 42, dst: mus, v: 1 }); if (b % 8 === 4) H(nextT, 0.12, { f: 1900, v: 0.5, dst: mus }); }
}
