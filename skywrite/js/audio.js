// 全部用程式合成，不載音檔。
let ac = null, master, music, noise, on = true, timer = 0, stepN = 0, mood = 'calm', nextT = 0;
export const soundOn = () => on;
export function setSound(v) { on = v; if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, ac.currentTime, 0.03); try { localStorage.setItem('skywrite-sound', v ? '1' : '0'); } catch { /* 無痕 */ } }
try { on = localStorage.getItem('skywrite-sound') !== '0'; } catch { /* 無痕 */ }
export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = on ? 0.8 : 0;
    const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
    music = ac.createGain(); music.gain.value = 0.22; music.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
function tone(f, t, dur, { type = 'sine', vol = 0.2, to = 0, out = master, a = 0.005 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(t, dur, { f = 1000, to = 0, q = 0.8, vol = 0.2, type = 'bandpass', a = 0.01 } = {}) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b); b.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
const FX = {
  火: (t) => { hiss(t, 0.7, { f: 300, to: 1400, vol: 0.5 }); hiss(t + 0.1, 0.6, { f: 2600, vol: 0.1 }); tone(150, t, 0.4, { to: 60, vol: 0.3 }); },
  雨: (t) => { hiss(t, 1.7, { f: 5200, q: 0.4, vol: 0.2, a: 0.2 }); for (let i = 0; i < 12; i++) tone(900 + Math.random() * 1300, t + i * 0.1 + Math.random() * 0.06, 0.08, { to: 600, vol: 0.05 }); },
  雷: (t) => { hiss(t, 0.12, { f: 3500, vol: 0.7, q: 0.3 }); hiss(t + 0.05, 1.3, { f: 240, to: 60, vol: 0.9, type: 'lowpass' }); tone(90, t, 0.7, { to: 34, vol: 0.5, type: 'triangle' }); },
  風: (t) => { hiss(t, 1.1, { f: 350, to: 1300, q: 3, vol: 0.55, a: 0.25 }); hiss(t + 0.2, 0.9, { f: 800, to: 400, q: 4, vol: 0.25, a: 0.2 }); },
  冰: (t) => { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, t + i * 0.055, 0.5, { vol: 0.11, type: 'triangle' })); hiss(t, 0.25, { f: 6500, vol: 0.18 }); },
  日: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.9, { vol: 0.13, a: 0.04 })); },
  tap: (t) => tone(620, t, 0.07, { to: 900, vol: 0.12 }),
  squeak: (t) => tone(1500 + Math.random() * 500, t, 0.05, { to: 1900 + Math.random() * 500, vol: 0.018, a: 0.02 }),
  hit: (t) => { tone(220, t, 0.12, { to: 90, vol: 0.25, type: 'triangle' }); },
  weak: (t) => { tone(420, t, 0.12, { to: 160, vol: 0.3, type: 'square' }); hiss(t, 0.09, { f: 1800, vol: 0.25 }); },
  die: (t) => { tone(500, t, 0.16, { to: 1200, vol: 0.16 }); tone(1300, t + 0.09, 0.12, { vol: 0.07 }); },
  ouch: (t) => { tone(330, t, 0.3, { to: 110, vol: 0.32, type: 'sawtooth' }); },
  huh: (t) => { tone(400, t, 0.12, { vol: 0.13 }); tone(330, t + 0.12, 0.2, { vol: 0.13 }); },
  combo: (t) => [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.05, 0.3, { vol: 0.13, type: 'triangle' })),
  heal: (t) => [659, 880, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.4, { vol: 0.13 })),
  clear: (t) => [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.09, 0.35, { vol: 0.13, type: 'triangle' })),
  won: (t) => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.13, 0.5, { vol: 0.16, type: 'triangle' })),
  lost: (t) => [523, 466, 392, 330].forEach((f, i) => tone(f, t + i * 0.2, 0.5, { vol: 0.14, type: 'triangle' })),
  boss: (t) => { tone(70, t, 1.4, { to: 45, vol: 0.5, type: 'sawtooth' }); hiss(t, 1.5, { f: 200, to: 900, q: 2, vol: 0.5, a: 0.5 }); },
};
export function play(n) { if (ac && on && ac.state === 'running' && FX[n]) FX[n](ac.currentTime + 0.005); }

// 配樂：木琴撥奏的五聲音階，魔王戰換成小調、快一點
const SONG = {
  calm: { bpm: 96, bass: [131, 131, 110, 110, 147, 147, 98, 98], mel: [523, 0, 659, 784, 0, 659, 0, 587, 523, 0, 440, 0, 523, 587, 0, 0, 587, 0, 659, 880, 0, 784, 0, 659, 587, 0, 440, 494, 0, 392, 0, 0] },
  boss: { bpm: 138, bass: [110, 110, 87, 87, 98, 98, 82, 82], mel: [440, 0, 440, 523, 0, 659, 0, 587, 523, 0, 440, 0, 349, 440, 523, 0, 392, 0, 494, 587, 0, 494, 0, 392, 330, 0, 415, 0, 494, 0, 659, 0] },
};
function tick() {
  if (!ac) return;
  const S = SONG[mood], d = 60 / S.bpm / 2;
  if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.25) {
    const n = stepN % 32, m = S.mel[n];
    if (m) { tone(m, nextT, 0.32, { vol: 0.35, type: 'triangle', out: music }); tone(m * 3, nextT, 0.06, { vol: 0.07, out: music }); }
    if (n % 4 === 0) tone(S.bass[n >> 2], nextT, 0.45, { vol: 0.5, out: music, type: 'triangle' });
    if (mood === 'boss' && n % 2 === 0) tone(1800, nextT, 0.03, { vol: 0.05, out: music, type: 'square' });
    nextT += d; stepN++;
  }
}
export function startMusic(m = 'calm') { if (m !== mood) { mood = m; stepN = 0; } if (!timer) timer = setInterval(tick, 80); }
export function stopMusic() { clearInterval(timer); timer = 0; }
