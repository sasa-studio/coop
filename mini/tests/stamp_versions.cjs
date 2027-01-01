// 小檢定各作品的頁面與程式互相引用時帶的 ?v= 版本號：一律用「被引用那個檔的內容雜湊前 8 碼」，由這支程式蓋上去。
// 為什麼：主機讓瀏覽器把 JS／CSS 留五分鐘。網址沒變的話，剛逛過的人在改版後那幾分鐘會拿到「新頁面配舊模組」，
//   例如新的 <作品>.js 配到舊的 grades.js（少了新欄位），玩到最後結果頁出不來。版本號跟著內容走，檔案一改網址就變。
//   手動改版本號遲早會漏，所以改成程式蓋、測試擋（quiz_suite.cjs 一開始就會檢查，不對就不往下跑）。
// 管哪些引用（每件作品 mini/<作品>/，有 grades.js 的資料夾就算）：
//   <作品>.js  裡 import 的 ./grades.js、../quiz.js
//   <作品>.js  裡的 ../scene.js 和同資料夾的 .webp 背景圖（有用手繪背景的作品才有）
//   index.html 裡的 ../quiz.css、<作品>.js，以及 grades.js、../quiz.js 的 modulepreload（要跟 import 寫得一模一樣，不然會下載兩次）
// 不管的：rally.js、share.js、card.js、compat.js、js/feel.js 這些大家共用的模組（拔河和首頁也在用，同一頁不能有兩種網址）。
//   它們改了 export 的時候，照 README「上線注意」處理。
// 用法：改了 mini/quiz.js、mini/quiz.css、mini/<作品>/grades.js 或 <作品>.js 之後跑
//   node mini/tests/stamp_versions.cjs           把版本號改成現在的內容雜湊
//   node mini/tests/stamp_versions.cjs --check   只檢查不改檔，不對就列出來並以失敗結束
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const MINI = path.resolve(__dirname, '..');

// 圖檔（手繪背景）直接算位元組
const hashBin = (...p) => crypto.createHash('sha1').update(fs.readFileSync(path.join(MINI, ...p))).digest('hex').slice(0, 8);
const hashOf = (text) => crypto.createHash('sha1').update(text.replace(/\r\n/g, '\n')).digest('hex').slice(0, 8); // 換行統一成 LF 再算，Windows 上取出來的檔也算得一樣
const read = (...p) => fs.readFileSync(path.join(MINI, ...p), 'utf8');
const quizIds = () => fs.readdirSync(MINI).filter((d) => fs.existsSync(path.join(MINI, d, 'grades.js')) && fs.existsSync(path.join(MINI, d, `${d}.js`))).sort();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// 把 text 裡所有「引號＋檔名＋可有可無的 ?v=…＋引號」換成帶新版本號的；一個都找不到就記一筆（少了該有的引用）
function setRef(text, ref, v, where, problems) {
  const re = new RegExp(`(["'])${esc(ref)}(?:\\?v=[\\w.-]*)?\\1`, 'g');
  if (!re.test(text)) { problems.push(`${where} 找不到對 ${ref} 的引用`); return text; }
  return text.replace(re, `$1${ref}?v=${v}$1`);
}

// 算出一件作品「應該長怎樣」的 <作品>.js 和 index.html。回傳 { js, html, problems }
function stamped(id) {
  const problems = [];
  const vQuizJs = hashOf(read('quiz.js')), vQuizCss = hashOf(read('quiz.css')), vGrades = hashOf(read(id, 'grades.js'));
  let js = read(id, `${id}.js`);
  js = setRef(js, './grades.js', vGrades, `${id}/${id}.js`, problems);
  js = setRef(js, '../quiz.js', vQuizJs, `${id}/${id}.js`, problems);
  // 有用手繪背景的作品：共用場景工具和圖檔也要帶版本號（圖片主機留一天，換圖不換網址會看到舊圖）
  const scene = js.includes('../scene.js'), vScene = scene ? hashOf(read('scene.js')) : '';
  if (scene) js = setRef(js, '../scene.js', vScene, `${id}/${id}.js`, problems);
  for (const [, pic] of js.matchAll(/'([\w-]+\.webp)\?v=/g)) js = setRef(js, pic, hashBin(id, pic), `${id}/${id}.js`, problems);
  let html = read(id, 'index.html');
  if (scene) html = setRef(html, '../scene.js', vScene, `${id}/index.html`, problems);
  html = setRef(html, 'grades.js', vGrades, `${id}/index.html`, problems);
  html = setRef(html, '../quiz.js', vQuizJs, `${id}/index.html`, problems);
  html = setRef(html, '../quiz.css', vQuizCss, `${id}/index.html`, problems);
  html = setRef(html, `${id}.js`, hashOf(js), `${id}/index.html`, problems);
  return { js, html, problems };
}

// 檢查一件作品：回傳哪裡不對（空陣列＝都對）
function checkVersions(id) {
  const { js, html, problems } = stamped(id);
  if (js !== read(id, `${id}.js`)) problems.push(`${id}/${id}.js 裡 grades.js 或 quiz.js 的版本號不是現在的內容雜湊`);
  if (html !== read(id, 'index.html')) problems.push(`${id}/index.html 裡的版本號（quiz.css、${id}.js、grades.js、quiz.js）不是現在的內容雜湊`);
  return problems;
}

function stampAll() {
  let changed = 0;
  for (const id of quizIds()) {
    const { js, html, problems } = stamped(id);
    if (problems.length) throw new Error(problems.join('\n'));
    for (const [file, text] of [[`${id}.js`, js], ['index.html', html]]) {
      if (text === read(id, file)) continue;
      fs.writeFileSync(path.join(MINI, id, file), text);
      console.log(`蓋了新版本號：mini/${id}/${file}`);
      changed++;
    }
  }
  if (!changed) console.log('版本號都已經是最新的');
}

module.exports = { checkVersions, quizIds, hashOf };

if (require.main === module) {
  if (process.argv.includes('--check')) {
    const bad = quizIds().flatMap(checkVersions);
    console.log(bad.length ? `版本號不對：\n- ${bad.join('\n- ')}\n請跑 node mini/tests/stamp_versions.cjs` : `版本號都對（${quizIds().join('、')}）`);
    if (bad.length) process.exit(1);
  } else stampAll();
}
