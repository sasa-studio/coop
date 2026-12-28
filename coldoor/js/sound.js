// 音效全部即時合成（不用音檔）。第一次點按才開聲音，靜音設定記在瀏覽器。
let ctx = null, out = null;
const KEY = 'coldoor-mute';
export let muted = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
export function setMuted(v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 無痕 */ } if (out) out.gain.value = v ? 0 : 0.5; }
export function wake() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(f, at, d, peak = 0.3, type = 'sine', to = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  env(g, t, 0.006, peak, d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(at, d, freq, q, peak, to = 0) {
  const t = ctx.currentTime + at, n = Math.ceil(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + d); f.Q.value = q;
  env(g, t, 0.01, peak, d); s.connect(f).connect(g).connect(out); s.start(t);
}
const S = {
  tap: () => tone(520, 0, 0.06, 0.12, 'triangle'),
  knock: () => { for (const a of [0, 0.15]) { tone(170, a, 0.09, 0.5, 'sine', 90); noise(a, 0.05, 900, 1.2, 0.35); } },
  no: () => { tone(150, 0, 0.12, 0.4, 'sine', 95); noise(0, 0.06, 500, 1, 0.3); },
  tick: () => tone(1250, 0, 0.035, 0.09, 'square'),
  shut: () => { noise(0, 0.16, 300, 0.8, 0.9); tone(85, 0, 0.22, 0.7, 'sine', 48); },
  // 五種門的開門聲
  open0: () => { noise(0, 0.06, 2600, 4, 0.4); tone(320, 0.05, 0.5, 0.07, 'sawtooth', 210); noise(0.05, 0.45, 700, 3, 0.16, 420); },
  open1: () => { tone(620, 0, 0.42, 0.05, 'sawtooth', 380); noise(0, 0.3, 1400, 5, 0.12, 800); },
  open2: () => { for (let i = 0; i < 12; i++) noise(i * 0.045, 0.05, 1500 + (i % 2) * 500, 2.5, 0.35); },
  open3: () => { noise(0, 0.4, 480, 1.4, 0.4, 900); tone(130, 0.38, 0.1, 0.35, 'sine', 80); },
  open4: () => { tone(95, 0, 0.12, 0.6, 'square', 60); noise(0.1, 0.9, 5200, 0.7, 0.22, 2200); },
  // 門後：人越多越吵，越冷越清
  tier1: () => { for (let i = 0; i < 9; i++) tone(210 + Math.random() * 260, i * 0.03, 0.22, 0.09, 'sawtooth', 200 + Math.random() * 200); },
  tier2: () => { [392, 440, 523].forEach((f, i) => tone(f, i * 0.06, 0.2, 0.14, 'triangle')); },
  tier3: () => { [440, 587, 659].forEach((f, i) => tone(f, i * 0.09, 0.32, 0.18, 'triangle')); },
  tier4: () => { [587, 740, 880, 1175].forEach((f, i) => tone(f, i * 0.09, 0.42, 0.18, 'triangle')); },
  tier5: () => { [1175, 1480, 1760, 2349, 2960].forEach((f, i) => { tone(f, i * 0.11, 1.1, 0.14); tone(f * 2.01, i * 0.11, 0.6, 0.04); }); noise(0, 1.6, 6500, 0.5, 0.07); },
  end: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.12, 0.5, 0.18, 'triangle')); },
};
export function play(name) { if (!ctx || muted) return; try { S[name](); } catch { /* 聲音壞掉不影響遊戲 */ } }
