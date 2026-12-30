// 畫面座標的大小：高固定 720，寬跟著螢幕比例變（手機橫拿比較寬，左右才不會留白邊）。只影響看得到多寬，規則不受影響。
export let VW = 1280;
export const VH = 720;
export function setVW(w) { VW = Math.round(Math.max(1280, Math.min(1600, w))); }
