// 生日（"MM-DD"）換算星座。沒填生日就回傳空字串，頁面不會顯示那一行。
const START = [[120, '水瓶座'], [219, '雙魚座'], [321, '牡羊座'], [420, '金牛座'], [521, '雙子座'], [622, '巨蟹座'], [723, '獅子座'], [823, '處女座'], [923, '天秤座'], [1024, '天蠍座'], [1123, '射手座'], [1222, '摩羯座']];
const num = (d) => { const m = /^(\d\d)-(\d\d)$/.exec(d || ''); return m ? +m[1] * 100 + +m[2] : 0; };
export function zodiacOf(d) {
  const n = num(d);
  if (!n) return '';
  return (START.filter(([s]) => n >= s).pop() || START[11])[1];
}
export function birthdayText(d) { const n = num(d); return `${Math.floor(n / 100)} 月 ${n % 100} 日`; }
