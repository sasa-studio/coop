// 小檢定測試用的假雲端：把 Firebase 匿名登入和資料庫換成記憶體裡的假伺服器（容器連不到真的，也不該拿測試去灌真資料）。
// 只照 firebase/database.rules.json 裡小檢定會用到的兩條規則檢查：
//   mini/plays/<作品 [a-z0-9]{1,16}>/<YYYYMMDD>：一次只能 +1
//   mini/rally/<YYYYwNN>/<縣市>：一次 +1～20，誰都可以讀
// 用法：const cloud = fakeCloud(); await cloud.attach(context); 之後看 cloud.plays、cloud.rally、cloud.denied。
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const COUNTY = /^(klu|tpe|ntpc|tyn|hsz|hsq|mia|txg|cha|nan|yun|cyi|cyq|tnn|khh|pif|ila|hua|ttt|peh|kin|lie)$/;
function fakeCloud(seed = {}) {
  const cloud = { plays: {}, rally: { ...(seed.rally || {}) }, denied: [], signUps: 0, down: false };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,OPTIONS' };
  const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let n = 0;
  cloud.attach = async (ctx) => {
    await ctx.route(/identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (cloud.down) return route.abort();
      cloud.signUps++;
      const tok = `h.${b64({ user_id: `testuser${++n}xxxxxxxxxxxxxxxxxxxx` })}.s`;
      return json(route, 200, { idToken: tok, refreshToken: 'rt', id_token: tok, refresh_token: 'rt' });
    });
    await ctx.route(/firebasedatabase\.app/, (route) => {
      const req = route.request(), u = new URL(req.url()), m = req.method();
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (cloud.down) return route.abort();
      const p = u.pathname.replace(/\.json$/, '').split('/').filter(Boolean);
      const deny = (why) => { cloud.denied.push(`${m} ${p.join('/')}：${why}`); return json(route, 401, { error: 'Permission denied' }); };
      if (m === 'GET') {
        if (p[0] === 'mini' && p[1] === 'rally' && p.length === 3) return json(route, 200, cloud.rally[p[2]] || null);
        return deny('這條不能讀');
      }
      if (m !== 'PUT') return deny('小檢定只會用 PUT');
      if (!u.searchParams.get('auth')) return deny('沒有身分');
      let inc; try { inc = JSON.parse(req.postData() || 'null')['.sv'].increment; } catch { return deny('不是遞增'); }
      if (p[0] === 'mini' && p[1] === 'plays' && p.length === 4) {
        if (!/^[a-z0-9]{1,16}$/.test(p[2]) || !/^[0-9]{8}$/.test(p[3])) return deny('作品代號或日期格式不對');
        if (inc !== 1) return deny('一次只能 +1');
        const v = (cloud.plays[p[2]] = (cloud.plays[p[2]] || 0) + 1);
        return json(route, 200, v);
      }
      if (p[0] === 'mini' && p[1] === 'rally' && p.length === 4) {
        if (!/^[0-9]{4}w[0-9]{2}$/.test(p[2]) || !COUNTY.test(p[3])) return deny('週或縣市不對');
        if (!Number.isInteger(inc) || inc < 1 || inc > 20) return deny(`加分量不對：${inc}`);
        const w = (cloud.rally[p[2]] ||= {});
        w[p[3]] = (w[p[3]] || 0) + inc;
        return json(route, 200, w[p[3]]);
      }
      return deny('不認得的路徑');
    });
  };
  return cloud;
}
module.exports = { fakeCloud };
