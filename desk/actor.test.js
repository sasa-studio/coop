// node desk/actor.test.js：角色動畫引擎的數學與排程（不碰 DOM）
const assert = require('node:assert/strict');
require('./actor.js');
const { Spring, ActorCore, G } = globalThis.SasaActor;

// 固定亂數，結果才可重現
function rngOf(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const FACE = { idle: 'idle', blink: 'blink', mouths: ['m1', 'm2', 'm3', 'm4'] };
const FRAMES = ['idle', 'blink', 'm1', 'm2', 'm3', 'm4', 'wave', 'cheer', 'work'];
const mk = () => new ActorCore({ frames: FRAMES, face: FACE, rng: rngOf(7) });
// 一格一格跑：每格之間讓 Promise 有機會接續（劇本用 await）
async function run(a, sec, each) { for (let t = 0; t < sec; t += 1 / 60) { const st = a.update(1 / 60); if (each) each(st); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); } }

(async () => {
  // 彈簧：被推一下會超過再回來（Q 彈），最後停在目標
  { const s = new Spring(300, 14, 1); s.kick(-4); let min = 1, max = 1;
    for (let i = 0; i < 240; i++) { s.step(1 / 60); min = Math.min(min, s.x); max = Math.max(max, s.x); }
    assert.ok(min < 0.9, '會壓扁'); assert.ok(max > 1.005, '會回彈超過原形'); assert.ok(Math.abs(s.x - 1) < 0.002 && Math.abs(s.v) < 0.02, '最後停住'); }

  // 跳：先蹲再離地，最高點接近指定高度，落地後回到地面並壓扁一下
  { const a = mk(); let top = 0, minSq = 1, landed = 0, crouchSeen = false;
    a.onLand = () => landed++;
    a.run(async (x, g) => { await x.hop(36, g); });
    await run(a, 1.2, (st) => { top = Math.max(top, st.y); if (st.y === 0 && !landed && st.sy < 0.97) crouchSeen = true; if (landed) minSq = Math.min(minSq, st.sy); });
    assert.ok(crouchSeen, '起跳前有蹲下的預備動作');
    assert.ok(top > 30 && top < 40, `最高點約 36px（實際 ${top.toFixed(1)}）`);
    assert.equal(landed, 1); assert.equal(a.y, 0); assert.ok(!a.air);
    assert.ok(minSq < 0.95, '落地有壓扁'); }

  // 換姿勢：先縮、在縮的時候才換圖
  { const a = mk(); const seen = [];
    a.onFrame = (f) => seen.push([f, a.sq.x]);
    a.run(async (x, g) => { await x.pose('cheer', g); });
    await run(a, 0.6);
    const sw = seen.find((s) => s[0] === 'cheer');
    assert.ok(sw && sw[1] < 0.99, '換圖的那一刻是縮著的'); assert.equal(a.base, 'cheer'); }

  // 眨眼：待機 20 秒會眨好幾次，每次很短；換成別的姿勢就不眨
  { const a = mk(); let blinkFrames = 0, blinks = 0, prev = 'idle';
    await run(a, 20, (st) => { if (st.frame === 'blink') { blinkFrames++; if (prev !== 'blink') blinks++; } prev = st.frame; });
    assert.ok(blinks >= 3 && blinks <= 12, `20 秒眨 ${blinks} 次`); assert.ok(blinkFrames / blinks < 12, '每次眨眼不到 0.2 秒');
    a.setBase('work'); let any = false; await run(a, 8, (st) => { if (st.frame !== 'work') any = true; }); assert.ok(!any, '工作姿勢不會跳出眨眼圖'); }

  // 說話：嘴型會動，講完回到閉嘴
  { const a = mk(); a.nextBlink = 99; const mouths = new Set();
    a.talk(1); await run(a, 1.0, (st) => { if (/^m\d$/.test(st.frame)) mouths.add(st.frame); });
    assert.ok(mouths.size >= 2, '至少出現兩種嘴型'); await run(a, 0.4); assert.equal(a.frame, 'idle'); }

  // 劇本：新的開始，舊的就停（不會兩個劇本搶著換姿勢）
  { const a = mk(); let oldDone = false;
    a.run(async (x, g) => { await x.sleep(0.5, g); oldDone = true; x.setBase('work'); });
    await run(a, 0.2);
    a.run(async (x, g) => { await x.pose('wave', g); });
    await run(a, 1); assert.equal(oldDone, false); assert.equal(a.base, 'wave'); }

  // 被拎著：不套重力
  { const a = mk(); a.held = true; a.air = true; a.y = 50; await run(a, 0.5); assert.equal(a.y, 50); a.held = false; await run(a, 1); assert.equal(a.y, 0); }

  // 任何時候輸出的數字都在合理範圍（不會翻面、不會爆掉）
  { const a = mk(); const r = rngOf(3);
    for (let i = 0; i < 3000; i++) { if (r() < 0.02) a.squash(r() * 8); if (r() < 0.01) a.run(async (x, g) => { await x.hop(10 + r() * 60, g); }); if (r() < 0.01) a.lean((r() - 0.5) * 30);
      const st = a.update(1 / 60); await Promise.resolve();
      assert.ok(st.sx > 0.5 && st.sx < 1.5 && st.sy > 0.5 && st.sy < 1.5 && st.y >= 0 && st.y < 200 && Math.abs(st.rot) < 40, JSON.stringify(st)); } }
  assert.ok(G > 0);
  console.log('actor: 全部通過');
})().catch((e) => { console.error(e); process.exit(1); });
