// 音效與配樂：全部程式合成，不載音檔。
let ac = null, out, mus, noise, on = true, song = 'title', nt = 0, n = 0; const KEY = 'sasa-nosun-sound';
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* 無痕 */ }
export const soundOn = () => on;
export function setSound(v) { on = v; if (out) out.gain.setTargetAtTime(v ? 0.7 : 0, ac.currentTime, 0.03); try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 無痕 */ } }
export function unlock() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = on ? 0.7 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); mus = ac.createGain(); mus.gain.value = 0.16; mus.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.4; g.gain.value = 0.03; s.connect(f); f.connect(g); g.connect(out); s.start(); setInterval(tick, 60);
  }
  if (ac.state === 'suspended') ac.resume();
}
function T(f, t, d, { type = 'sine', v = 0.2, to = 0, dst = out } = {}) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(dst); o.start(t); o.stop(t + d + 0.02); }
function H(t, d, { f = 1000, to = 0, q = 0.8, v = 0.2, type = 'bandpass', dst = out } = {}) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b); b.connect(g); g.connect(dst); s.start(t, Math.random() * 0.4, d + 0.05); }
const FX = {
  tap: (t) => T(560, t, 0.08, { to: 840, v: 0.1 }), no: (t) => { T(220, t, 0.1, { to: 170, v: 0.12, type: 'triangle' }); },
  drop: (t) => T(900, t, 0.5, { to: 260, v: 0.07 }), land: (t) => { T(190, t, 0.16, { to: 70, v: 0.26 }); H(t, 0.1, { f: 700, v: 0.14 }); },
  shoot: (t) => T(720 + Math.random() * 80, t, 0.05, { to: 420, v: 0.03, type: 'triangle' }), hit: (t) => H(t, 0.04, { f: 1900, v: 0.06 }),
  kill: (t) => { T(420, t, 0.12, { to: 900, v: 0.07 }); H(t, 0.08, { f: 1200, v: 0.07 }); },
  gem: (t) => T(1175 + Math.random() * 200, t, 0.09, { v: 0.04, type: 'triangle' }), steal: (t) => [784, 1047, 1319].forEach((f, i) => T(f, t + i * 0.045, 0.14, { v: 0.09, type: 'triangle' })),
  hurt: (t) => { T(330, t, 0.2, { to: 110, v: 0.26, type: 'triangle' }); H(t, 0.12, { f: 480, v: 0.26 }); [659, 988].forEach((f, i) => T(f, t + 0.04 + i * 0.05, 0.16, { v: 0.08, type: 'triangle' })); },
  aim: (t) => T(300, t, 0.5, { to: 900, v: 0.05, type: 'triangle' }), rush: (t) => H(t, 0.35, { f: 500, to: 2600, q: 1.2, v: 0.2 }),
  bolt: (t) => { H(t, 0.09, { f: 3400, v: 0.3, q: 0.4 }); H(t + 0.02, 0.4, { f: 240, to: 60, v: 0.4, type: 'lowpass' }); }, zap: (t) => { H(t, 0.12, { f: 2600, v: 0.18 }); T(1300, t, 0.12, { to: 500, v: 0.06, type: 'square' }); },
  heal: (t) => [523, 659, 784].forEach((f, i) => T(f, t + i * 0.07, 0.3, { v: 0.08 })), mush: (t) => T(400, t, 0.18, { to: 800, v: 0.08 }), dash: (t) => H(t, 0.18, { f: 700, to: 2200, q: 1.4, v: 0.1 }),
  level: (t) => [523, 659, 784, 1047].forEach((f, i) => T(f, t + i * 0.07, 0.3, { v: 0.1, type: 'triangle' })), rip: (t) => { for (let i = 0; i < 7; i++) H(t + i * 0.028, 0.05, { f: 2200 + i * 420, v: 0.34, q: 1.2 }); T(140, t + 0.2, 0.2, { to: 70, v: 0.3 }); },
  mine: (t) => [392, 587, 784, 1175].forEach((f, i) => T(f, t + i * 0.06, 0.35, { v: 0.11, type: 'triangle' })), ready: (t) => [294, 392, 587].forEach((f, i) => T(f, t + i * 0.09, 0.5, { v: 0.12, type: 'triangle' })),
  eye: (t) => { T(70, t, 1.4, { to: 170, v: 0.4, type: 'triangle' }); H(t, 1.4, { f: 240, to: 1100, v: 0.4 }); },
  win: (t) => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T(f, t + i * 0.12, 0.7, { v: 0.13, type: 'triangle' })), lose: (t) => [523, 466, 392, 330].forEach((f, i) => T(f, t + i * 0.17, 0.6, { v: 0.12, type: 'triangle' })),
};
const last = {};
export function play(k) { if (!ac || !on || !FX[k]) return; const t = ac.currentTime; if (t - (last[k] ?? -9) < (k === 'hit' || k === 'gem' || k === 'shoot' ? 0.05 : 0.03)) return; last[k] = t; FX[k](t); }
// 配樂：低音走路的小壞蛋調子，最後三十秒加鼓
const P = [330, 392, 440, 494, 587, 659, 784, 880], SONG = { title: { b: 92, m: [4, -1, 2, -1, 3, 2, 0, -1, 1, -1, 2, 3, -1, 2, -1, -1] }, play: { b: 118, m: [0, -1, 2, 3, -1, 2, 0, -1, 4, -1, 3, 2, -1, 1, 0, -1], d: 1 }, last: { b: 146, m: [5, 4, 5, -1, 4, 2, 3, -1, 5, 4, 5, 7, -1, 5, 4, 2], d: 2 } }, BASS = [82, 82, 98, 73];
export const music = (k) => { if (k !== song) { song = k; n = 0; } };
function tick() { const S = SONG[song]; if (!ac || ac.state !== 'running' || document.hidden || !S) { nt = 0; return; } if (!nt || nt < ac.currentTime - 0.3) nt = ac.currentTime + 0.05; while (nt < ac.currentTime + 0.2) { const s = 30 / S.b, b = n % 16, bar = Math.floor(n / 16); if (b % 4 === 0 || b % 8 === 3) T(BASS[bar % 4] * (b % 8 === 4 ? 1.5 : 1), nt, s * 1.4, { type: 'triangle', v: 0.7, dst: mus }); const m = S.m[(b + (bar % 2) * 3) % 16]; if (m >= 0 && bar % 4 !== 3) T(P[m], nt, s * 2, { type: 'triangle', v: 0.3, dst: mus }); if (S.d) { if (b % 8 === 0 || S.d > 1 && b % 4 === 0) T(120, nt, 0.13, { to: 44, v: 0.8, dst: mus }); if (b % 8 === 4) H(nt, 0.09, { f: 1900, v: 0.35, dst: mus }); if (b % 2) H(nt, 0.03, { f: 7000, v: 0.08, dst: mus }); } nt += s; n++; } }
