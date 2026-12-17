// 用 canvas 手繪的貼圖：外牆窗戶（鋁窗＋鐵窗＋冷氣）、直立招牌、店面、鐵捲門、人行道磚。
// 全部是程式畫的平塗插畫風，不用 AI 圖，保持跟卡通三階光影一致。
import * as THREE from 'three';
import { SIGNS } from './citydata.js';

const INK = '#3b2f2f';
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 外牆：一張貼圖＝兩個開間（6 公尺寬）× 一層樓。白色部分會被每棟樓的頂點色染成磁磚色。
export function facadeTextures() {
  const W = 512, H = 256;
  const [c, g] = canvas(W, H), [e, ge] = canvas(W, H);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  // 二丁掛磁磚縫
  g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 2;
  for (let y = 6; y < H; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let y = 6, k = 0; y < H; y += 16, k++) for (let x = (k % 2) * 24; x < W; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); }
  // 樓板線
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, H - 14, W, 14);
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, H - 14, W, 3);
  for (let b = 0; b < 2; b++) {
    const ox = b * 256;
    const wx = ox + 44, wy = 50, ww = 168, wh = 120;
    // 窗框＋玻璃
    g.fillStyle = '#c9ccc9'; rr(g, wx - 8, wy - 8, ww + 16, wh + 16, 6); g.fill();
    const gl = g.createLinearGradient(0, wy, 0, wy + wh); gl.addColorStop(0, '#5f7f95'); gl.addColorStop(1, '#3d566a');
    g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(wx + 20, wy + wh); g.lineTo(wx + 70, wy); g.lineTo(wx + 100, wy); g.lineTo(wx + 50, wy + wh); g.fill();
    g.fillStyle = '#c9ccc9'; g.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    // 夜間亮燈（暖黃，偶數窗亮）
    const lit = b === 0;
    const eg = ge.createLinearGradient(0, wy, 0, wy + wh); eg.addColorStop(0, lit ? '#ffd98a' : '#2a2a40'); eg.addColorStop(1, lit ? '#ffb85c' : '#1a1a28');
    ge.fillStyle = eg; ge.fillRect(wx, wy, ww, wh);
    if (lit) { ge.fillStyle = '#c98a4a'; ge.fillRect(wx + 12, wy + 10, 60, 50); }
    // 鐵窗（凸出的鐵籠，白漆）
    g.strokeStyle = '#f4f2ec'; g.lineWidth = 5;
    g.strokeRect(wx - 14, wy - 14, ww + 28, wh + 22);
    g.lineWidth = 3;
    for (let x = wx - 2; x < wx + ww + 10; x += 15) { g.beginPath(); g.moveTo(x, wy - 14); g.lineTo(x, wy + wh + 8); g.stroke(); }
    g.beginPath(); g.moveTo(wx - 14, wy + wh * 0.55); g.lineTo(wx + ww + 14, wy + wh * 0.55); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(wx - 16, wy - 16, ww + 32, wh + 26);
    // 冷氣室外機（第二個開間）
    if (b === 1) {
      g.fillStyle = '#e9e7e1'; rr(g, ox + 160, 190, 70, 44, 5); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
      g.strokeStyle = '#9a9a96'; g.lineWidth = 2; g.beginPath(); g.arc(ox + 210, 212, 14, 0, 7); g.stroke();
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(ox + 168, 198 + k * 9); g.lineTo(ox + 190, 198 + k * 9); g.stroke(); }
    }
  }
  return { map: tex(c), emissive: tex(e) };
}

// 直立招牌圖集：16 欄 × 2 列，每格 128×512
export const SIGN_COLS = 16;
export function signTexture() {
  const CW = 128, CH = 512;
  const [c, g] = canvas(CW * SIGN_COLS, CH * 2);
  SIGNS.forEach((s, i) => {
    const x = (i % SIGN_COLS) * CW, y = Math.floor(i / SIGN_COLS) * CH;
    g.fillStyle = s.c; g.fillRect(x, y, CW, CH);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6; rr(g, x + 10, y + 10, CW - 20, CH - 20, 10); g.stroke();
    const chars = [...s.t];
    const fs = Math.min(92, (CH - 60) / chars.length * 0.86);
    g.font = `900 ${fs}px "Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (CH - 50) / chars.length;
    chars.forEach((ch, k) => {
      const cy = y + 25 + step * (k + 0.5);
      g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.25)'; g.strokeText(ch, x + CW / 2, cy + 3);
      g.fillStyle = i % 3 === 1 ? '#fff3b0' : '#ffffff'; g.fillText(ch, x + CW / 2, cy);
    });
  });
  const t = tex(c, false); t.generateMipmaps = true;
  return t;
}
export function signUV(i) {
  const u0 = (i % SIGN_COLS) / SIGN_COLS, v1 = 1 - Math.floor(i / SIGN_COLS) * 0.5;
  return { u0, u1: u0 + 1 / SIGN_COLS, v0: v1 - 0.5, v1 };
}

// 店面（一樓內部，晚上會亮）
export function shopTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#fbe6bf'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#e6c48e'; g.fillRect(0, 86, 256, 42);
  for (let k = 0; k < 3; k++) { g.fillStyle = '#c98f55'; g.fillRect(14 + k * 80, 24, 64, 6); g.fillRect(14 + k * 80, 52, 64, 6);
    for (let j = 0; j < 5; j++) { g.fillStyle = ['#e8574a', '#5b8fb9', '#f2c14e', '#7fb77e', '#c27ba0'][(j + k) % 5]; g.fillRect(18 + k * 80 + j * 12, 12, 9, 12); g.fillRect(18 + k * 80 + j * 12, 40, 9, 12); } }
  g.fillStyle = '#8a5a3a'; g.fillRect(60, 78, 136, 50);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 6);
  return tex(c, false);
}

// 鐵捲門
export function shutterTexture() {
  const [c, g] = canvas(64, 128);
  g.fillStyle = '#b8bcbf'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 8) { g.fillStyle = '#8e9396'; g.fillRect(0, y, 64, 2); g.fillStyle = '#d4d7d9'; g.fillRect(0, y + 2, 64, 1); }
  g.fillStyle = '#6c7174'; g.fillRect(0, 122, 64, 6);
  return tex(c);
}

// 人行道磚（紅磚與灰磚交錯）
export function sidewalkTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#c9a596'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 3 === 0 ? '#b98d7e' : (x * 7 + y) % 5 === 0 ? '#d2c0b4' : '#c49b8b';
    g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
  }
  return tex(c);
}

// 柏油：一點點顆粒感
export function asphaltTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#6c6f74'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 2400; k++) { const v = 95 + Math.random() * 30; g.fillStyle = `rgba(${v},${v},${v + 4},.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  return tex(c);
}

// 圓形柔光（雨滴濺起、水窪反光、光束）
export function glowTexture() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, false);
}

// 夜市攤車招牌（橫式）：8 格 × 4 列，每格 256×64
export function stallSignTexture() {
  const [c, g] = canvas(1024, 512);
  SIGNS.forEach((s, i) => {
    if (i >= 32) return;
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 64;
    g.fillStyle = '#fff6e4'; g.fillRect(x, y, 256, 64);
    g.fillStyle = s.c; rr(g, x + 6, y + 6, 244, 52, 10); g.fill();
    g.font = '900 38px "Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(s.t, x + 128, y + 34);
  });
  return tex(c, false);
}
export function stallUV(i) { const u0 = (i % 4) / 4, v1 = 1 - Math.floor(i / 4) / 8; return { u0, u1: u0 + 0.25, v0: v1 - 1 / 8, v1 }; }
