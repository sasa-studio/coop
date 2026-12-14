// 簡單難度的「沙雲安全網」（2026-12-12 稽查 P1-06：新手常自己跳出場外，對簡單 3 場 0 勝）
// 只用在「玩家 vs 電腦、簡單難度」的玩家那一邊；不進引擎 step()，所以線上對戰與 Unity 版完全不受影響。
// 每回合第一次掉到救不回來的深度時，沙雲把角色彈回場上一次。
export const NET_DEPTH_EXTRA = 20;   // 比「空中跳救不回來」再深一點才出手，讓玩家先有機會自己救

export function safetyNet(G, side, st) {
  if (G.state !== 'fight') return false;
  if (st.round !== G.round) { st.round = G.round; st.left = 1; }
  const f = G.fighters[side];
  if (!f || f.ko || !f.falling || st.left <= 0) return false;
  if (f.z > -(G.rules.recoverDepth + NET_DEPTH_EXTRA)) return false;
  st.left--;
  const W = 1200, inward = f.x < W / 2 ? 1 : -1;
  const edge = f.x < W / 2 ? 0 : W, gap = Math.abs(f.x - edge) + 140;   // 落點：場內 140 像素
  Object.assign(f, { falling: false, air: true, act: null, stun: 0, grabbedBy: null, vx: 0, ky: 0, jumpsLeft: f.def.airJumps });
  f.vz = Math.sqrt(2 * G.rules.gravity * (-f.z + 160));   // 彈到地面上方 160 的高度
  const up = f.vz / G.rules.gravity, down = Math.sqrt(2 * 160 / G.rules.gravity);
  f.kx = inward * gap / Math.max(0.3, up + down) * 1.35;   // 空中擊退會衰減，多給一點
  f.stun = up + down;   // 彈回來的途中不吃方向鍵（不然按住往外會自己又飛出去）
  f.inv = Math.max(f.inv || 0, up + down + 0.3);
  G.events.push({ type: 'net', t: G.t, side, x: f.x, y: f.y });
  return true;
}
