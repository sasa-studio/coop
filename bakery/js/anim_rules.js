// 綁骨 3D 朋友在廚房裡要播哪個動作（純邏輯，node 測試直接跑）
// sp：移動速度（格／秒）；dash：衝刺中；busy：正在跳或揮手（播完才換回走路／待機）
// rate：走路動作的播放倍速，跟移動速度對上，腳步不滑；衝刺加快
export const WALK_REF = 2.4; // 這個速度剛好是走路動作 1 倍速
export function pickAnim(sp, dash = false, busy = false) {
  const moving = sp > 0.3;
  const rate = moving ? Math.max(0.6, Math.min(dash ? 2.8 : 2.0, sp / WALK_REF)) : 1;
  if (busy) return { name: null, rate };
  return { name: moving ? 'Walk' : 'Idle', rate };
}
