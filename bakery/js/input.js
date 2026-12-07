// 輸入：每個「控制器」是一個鍵盤區、一支手把，或手機觸控。加入後各自控制一位玩家。
// 鍵盤 1：WASD 走、F 拿放、G 動作（按住揉麵／洗盤，拿著食材＝丟）、左 Shift 衝刺
// 鍵盤 2：方向鍵走、K 拿放（或 Enter）、L 動作（或右 Shift）、J 衝刺（或 /）
// 手把：左搖桿／十字鍵走、A 拿放、X 動作、B 衝刺
import { BTN } from './sim.js';

export const KEYSETS = [
  { id: 'kb1', name: '鍵盤左', up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], grab: ['KeyF', 'Space'], act: ['KeyG'], dash: ['ShiftLeft', 'KeyQ'], hint: 'WASD 走　F 拿放　G 動作　左 Shift 衝刺' },
  { id: 'kb2', name: '鍵盤右', up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], grab: ['KeyK', 'Enter', 'Numpad0'], act: ['KeyL', 'ShiftRight', 'NumpadDecimal'], dash: ['KeyJ', 'Slash', 'NumpadEnter'], hint: '方向鍵走　K 拿放　L 動作　J 衝刺' },
];
const ALL_KEYS = new Set(KEYSETS.flatMap((k) => [...k.up, ...k.down, ...k.left, ...k.right, ...k.grab, ...k.act, ...k.dash]).concat(['Tab', 'Escape']));

export class Input {
  constructor() {
    this.down = new Set(); this.tap = new Set(); this.pressed = [];
    this.padPrev = new Map(); this.padPressed = new Map();
    this.touch = { mx: 0, my: 0, b: 0, tapB: 0, active: false };
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT')) return;
      if (ALL_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.push(e.code);
      this.down.add(e.code); this.tap.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.tap.clear(); });
  }
  isDown(codes) { return codes.some((c) => this.down.has(c) || this.tap.has(c)); }
  pads() { return navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : []; }

  poll() {
    for (const p of this.pads()) {
      const b = (i) => p.buttons[i] && p.buttons[i].pressed;
      const m = (b(0) ? 1 : 0) | (b(1) ? 2 : 0) | (b(2) ? 4 : 0) | (b(3) ? 8 : 0) | (b(9) ? 16 : 0) | (b(14) ? 32 : 0) | (b(15) ? 64 : 0) | (b(4) || b(5) ? 128 : 0);
      const prev = this.padPrev.get(p.index) || 0;
      this.padPressed.set(p.index, m & ~prev);
      this.padPrev.set(p.index, m);
    }
  }
  endFrame() { this.pressed.length = 0; this.tap.clear(); this.touch.tapB = 0; }

  // 某個控制器現在的搖桿與按鍵
  read(ctrl) {
    if (ctrl.startsWith('kb')) {
      const k = KEYSETS[ctrl === 'kb1' ? 0 : 1];
      let mx = (this.isDown(k.right) ? 1 : 0) - (this.isDown(k.left) ? 1 : 0);
      let my = (this.isDown(k.down) ? 1 : 0) - (this.isDown(k.up) ? 1 : 0);
      if (mx && my) { mx *= 0.7071; my *= 0.7071; }
      const b = (this.isDown(k.grab) ? BTN.GRAB : 0) | (this.isDown(k.act) ? BTN.ACT : 0) | (this.isDown(k.dash) ? BTN.DASH : 0);
      return { mx, my, b };
    }
    if (ctrl.startsWith('pad')) {
      const p = this.pads().find((q) => 'pad' + q.index === ctrl);
      if (!p) return { mx: 0, my: 0, b: 0 };
      let mx = p.axes[0] || 0, my = p.axes[1] || 0;
      const bt = (i) => p.buttons[i] && p.buttons[i].pressed;
      if (bt(14)) mx = -1; if (bt(15)) mx = 1; if (bt(12)) my = -1; if (bt(13)) my = 1;
      const l = Math.hypot(mx, my);
      if (l < 0.22) { mx = 0; my = 0; } else if (l > 1) { mx /= l; my /= l; }
      const b = (bt(0) ? BTN.GRAB : 0) | (bt(2) ? BTN.ACT : 0) | (bt(1) ? BTN.DASH : 0);
      return { mx, my, b };
    }
    if (ctrl === 'touch') { const t = this.touch; return { mx: t.mx, my: t.my, b: t.b | t.tapB }; }
    return { mx: 0, my: 0, b: 0 };
  }

  // 選單：哪個控制器按了「拿放」（加入）／左右（換角色）／確認／返回
  joinPresses() {
    const out = [];
    if (this.pressed.some((c) => KEYSETS[0].grab.includes(c))) out.push('kb1');
    if (this.pressed.some((c) => KEYSETS[1].grab.includes(c))) out.push('kb2');
    for (const [i, m] of this.padPressed) if (m & 1) out.push('pad' + i);
    return out;
  }
  menuDir(ctrl) {
    if (ctrl.startsWith('kb')) {
      const k = KEYSETS[ctrl === 'kb1' ? 0 : 1];
      if (this.pressed.some((c) => k.left.includes(c))) return -1;
      if (this.pressed.some((c) => k.right.includes(c))) return 1;
      return 0;
    }
    if (ctrl.startsWith('pad')) { const m = this.padPressed.get(+ctrl.slice(3)) || 0; return m & 32 ? -1 : m & 64 ? 1 : 0; }
    return 0;
  }
  backPressed(ctrl) {
    if (ctrl.startsWith('kb')) { const k = KEYSETS[ctrl === 'kb1' ? 0 : 1]; return this.pressed.some((c) => k.dash.includes(c)); }
    if (ctrl.startsWith('pad')) return ((this.padPressed.get(+ctrl.slice(3)) || 0) & 2) !== 0;
    return false;
  }
  swapPressed() { return this.pressed.includes('Tab') || [...this.padPressed.values()].some((m) => m & 128); }
  pausePressed() { return this.pressed.includes('Escape') || this.pressed.includes('KeyP') || [...this.padPressed.values()].some((m) => m & 16); }
  confirmPressed() { return this.pressed.includes('Enter') || this.pressed.includes('Space') || this.pressed.includes('KeyF') || this.pressed.includes('KeyK') || [...this.padPressed.values()].some((m) => m & 1); }
}

// 手機觸控：左半邊浮動搖桿，右下三顆鈕
export function setupTouch(input, el) {
  const stick = el.querySelector('.stick'), knob = el.querySelector('.knob');
  let sid = null, sx = 0, sy = 0;
  const R = 56;
  el.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-b]');
    if (btn) {
      const b = +btn.dataset.b; input.touch.b |= b; input.touch.tapB |= b; btn.classList.add('on');
      btn.setPointerCapture(e.pointerId);
      const up = () => { input.touch.b &= ~b; btn.classList.remove('on'); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up); };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
      e.preventDefault(); return;
    }
    if (e.clientX > innerWidth * 0.55 || sid !== null) return;
    sid = e.pointerId; sx = e.clientX; sy = e.clientY;
    stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on');
    el.setPointerCapture(e.pointerId); e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, l / R);
    input.touch.mx = l > 8 ? dx / R : 0; input.touch.my = l > 8 ? dy / R : 0;
    if (m < 0.15) { input.touch.mx = 0; input.touch.my = 0; }
  });
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; input.touch.mx = 0; input.touch.my = 0; knob.style.transform = ''; stick.classList.remove('on'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
