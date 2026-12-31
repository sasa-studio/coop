// 放招動作：每一招都有「蓄力 → 出手 → 收回」，不是整張圖抖一抖。
// 只算姿勢（位移、旋轉、壓扁、換哪張圖），不碰畫布，所以可以直接用 node 測。
// 角色的臉一律不變形：只移動、旋轉、整隻輕輕壓扁，姿勢靠換官方的另一張圖。
import { clamp, ease } from '../../rts/js/util.js';

// 每一招用哪一套動作
export const MOVES = {
  sasaQ: 'dash', sasaW: 'shake', sasaR: 'whirl',
  mimiQ: 'snack', mimiW: 'dash', mimiR: 'spray',
  guadiQ: 'throw', guadiW: 'raise', guadiR: 'toss',
  shaishaiQ: 'hop', shaishaiW: 'toss', shaishaiR: 'raise',
  huluQ: 'hug', huluW: 'puff', huluR: 'slam',
  gagaQ: 'fly', gagaW: 'shout', gagaR: 'throw',
  shishiQ: 'sneak', shishiW: 'pounce', shishiR: 'pounce',
  dangdangQ: 'toss', dangdangW: 'raise', dangdangR: 'bell',
  liliQ: 'roll', liliW: 'puff', liliR: 'slam',
  mianmianQ: 'fly', mianmianW: 'hug', mianmianR: 'whirl',
};
// 出手之後，動作還要演多久
const AFTER = { dash: 0.34, shake: 0.5, whirl: 0.5, snack: 0.9, spray: 0.5, throw: 0.36, raise: 0.5, toss: 0.4, hop: 0.34, hug: 0.55, puff: 0.6, slam: 0.42, fly: 0.36, shout: 0.6, sneak: 0.35, pounce: 0.4, bell: 0.75, roll: 0.3 };
export const castLife = (kind, ct) => ct + (AFTER[kind] || 0.4);

const S = Math.sin, PI = Math.PI;
const spring = (t, f = 22, d = 9) => Math.exp(-d * t) * Math.cos(f * t); // 1 → 晃幾下 → 0

// kind 動作、t 開始多久、ct 起手時間、(dx,dy) 出招方向、ctx 角色狀態
// 回傳 x,y 位移（世界單位，往上是負）、rot 往前傾（面向哪邊由畫的人處理）、sx,sy 伸縮、cast 用出招圖、turn 左右翻面
export function castPose(kind, t, ct, dx = 1, dy = 0) {
  const o = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, cast: false, turn: 1, up: 0 };
  const life = castLife(kind, ct);
  if (t < 0 || t >= life) return o;
  const push = (d) => { o.x += dx * d; o.y += dy * d * 0.7; };
  if (t < ct) { // ---- 蓄力
    const u = t / ct, e = ease.outCubic(u);
    if (kind === 'slam') { // 先蹲、再跳起來，落地的那一刻就是出手
      const j = clamp((u - 0.22) / 0.78, 0, 1);
      o.up = S(j * PI) * 74; o.cast = j > 0;
      const q = j > 0 ? 0 : S(u / 0.22 * PI);
      o.sy = 1 - 0.2 * q + (j > 0 && j < 0.6 ? 0.1 : 0); o.sx = 1 + 0.14 * q; o.rot = j * 0.12;
      return o;
    }
    // 往後拉、壓低
    push(-13 * e); o.rot = (kind === 'raise' || kind === 'bell' || kind === 'shout' ? 0.05 : -0.24) * e;
    o.sy = 1 - 0.15 * e; o.sx = 1 + 0.11 * e;
    return o;
  }
  const r = t - ct, k = r / (life - ct), fade = 1 - ease.outCubic(clamp((k - 0.55) / 0.45, 0, 1)); // 最後慢慢收回原本站姿
  o.cast = k < 0.8;
  switch (kind) {
    case 'throw': case 'toss': { // 整個人往前甩出去
      const out = ease.outCubic(clamp(r / 0.07, 0, 1));
      push((-13 + 37 * out) * fade); o.rot = (-0.24 + 0.54 * out) * fade;
      if (kind === 'toss') o.up = S(clamp(r / 0.24, 0, 1) * PI) * 22;
      o.sx = 1 + 0.12 * spring(r); o.sy = 1 - 0.1 * spring(r); break;
    }
    case 'spray': { // 連射：每一發都往後頂一下
      const n = S(clamp(r / 0.36, 0, 1) * PI * 9);
      push((12 - 7 * Math.abs(n)) * fade); o.rot = (0.1 - 0.07 * Math.abs(n)) * fade; o.sx = 1 + 0.05 * n * fade; o.sy = 1 - 0.05 * n * fade; break;
    }
    case 'raise': { // 舉高：往上彈一下再落回來
      o.up = S(clamp(r / 0.3, 0, 1) * PI) * 26; o.sy = 1 + 0.16 * spring(r, 16, 7); o.sx = 1 - 0.1 * spring(r, 16, 7); break;
    }
    case 'bell': { // 左右大力搖鐘
      const w = S(r * 19) * Math.exp(-r * 2.4); o.rot = w * 0.3; o.x = w * 9; o.up = S(clamp(r / 0.2, 0, 1) * PI) * 16; break;
    }
    case 'shout': { // 往前一挺，連叫幾聲
      const p = Math.abs(S(r * 16)) * (1 - k); push(9 * (1 - k)); o.rot = -0.05 + 0.2 * p; o.sx = 1 + 0.12 * p; o.sy = 1 + 0.08 * p; break;
    }
    case 'slam': { // 落地壓扁再彈回
      const s = spring(r, 20, 8); o.sy = 1 - 0.3 * s; o.sx = 1 + 0.26 * s; o.rot = 0.12 * fade * (1 - k); break;
    }
    case 'shake': { // 像甩水一樣快速左右翻
      const w = Math.cos(r * 42); o.turn = k < 0.75 ? (w < 0 ? -1 : 1) * Math.max(0.35, Math.abs(w)) : 1;
      o.rot = S(r * 42) * 0.14 * (1 - k); o.up = 6 * (1 - k); break;
    }
    case 'whirl': { // 起跳開始轉，之後由旋轉狀態接手
      o.up = S(clamp(r / 0.4, 0, 1) * PI) * 34; o.sy = 1 + 0.12 * spring(r, 14, 6); break;
    }
    case 'hug': { // 撲上去抱緊
      const out = ease.outCubic(clamp(r / 0.09, 0, 1)); push((-13 + 39 * out) * fade); o.rot = (-0.2 + 0.42 * out) * fade;
      const sq = r > 0.12 && r < 0.42 ? S((r - 0.12) / 0.1 * PI) * 0.07 : 0; o.sx = 1 - sq; o.sy = 1 + sq * 0.6; break;
    }
    case 'puff': { // 鼓起來
      const s = 0.24 * ease.outBack(clamp(r / 0.18, 0, 1)) * fade; o.sx = 1 + s; o.sy = 1 + s * 0.8; o.up = S(clamp(r / 0.22, 0, 1) * PI) * 14; break;
    }
    case 'snack': { // 低頭咬幾口
      const b = Math.max(0, S(r * 21)) * (1 - k); o.rot = 0.2 * b; o.sy = 1 - 0.13 * b; o.sx = 1 + 0.09 * b; o.cast = k > 0.5 && k < 0.92; break;
    }
    case 'sneak': { // 伏低
      const s = S(clamp(k, 0, 1) * PI); o.sy = 1 - 0.3 * s; o.sx = 1 + 0.16 * s; o.rot = 0.12 * s; o.cast = false; break;
    }
    case 'dash': o.rot = 0.34 * fade; o.sx = 1 + 0.16 * fade; o.sy = 1 - 0.08 * fade; break;
    case 'fly': o.rot = 0.42 * fade; o.up = S(clamp(r / 0.28, 0, 1) * PI) * 56; o.sx = 1 + 0.1 * fade; break;
    case 'roll': o.rot = r < 0.26 ? r / 0.26 * PI * 2 : 0; o.up = S(clamp(r / 0.26, 0, 1) * PI) * 8; o.cast = false; o.ball = r < 0.26; if (o.ball) { o.sx = o.sy = 0.84; } break;
    case 'hop': { const s = spring(r, 20, 9); o.sy = 1 + 0.24 * s; o.sx = 1 - 0.18 * s; break; }
    case 'pounce': { const s = r > 0.16 ? spring(r - 0.16, 22, 10) : 0; o.rot = (r < 0.16 ? 0.4 : 0.26 * fade); o.sy = 1 - 0.18 * s; o.sx = 1 + 0.16 * s; break; }
  }
  return o;
}

// 普攻：手往後收 → 打出去 → 彈回來。melee 整隻往前撲，遠程是往後頂一下
export function hitPose(t, w, dx, dy, melee, size = 1) {
  const o = { x: 0, y: 0, rot: 0, sx: 1, sy: 1 };
  if (t < 0 || t > w + 0.3) return o;
  let d;
  if (t < w) { const e = ease.outCubic(t / w); d = -8 * e; o.rot = -0.13 * e; o.sy = 1 - 0.07 * e; o.sx = 1 + 0.05 * e; }
  else {
    const r = t - w, e = r < 0.05 ? r / 0.05 : 1 - ease.outCubic((r - 0.05) / 0.25);
    d = (melee ? 24 : 7) * e; o.rot = (melee ? 0.22 : 0.1) * e; o.sx = 1 + 0.08 * e; o.sy = 1 - 0.05 * e;
  }
  o.x = dx * d * size; o.y = dy * d * size * 0.7;
  return o;
}
