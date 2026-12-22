// 週戰報頁自動測試（?mock）：python3 -m http.server 8765 後 node mini/tests/tug_report_test.cjs，戰報卡存到 /tmp/report.png
const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:8765/mini/tug/report.html?mock');await p.waitForSelector('#card:not([hidden])',{timeout:10000});
const src=await p.getAttribute('#card','src');require('fs').writeFileSync('/tmp/report.png',Buffer.from(src.split(',')[1],'base64'));console.log(await p.textContent('#msg'),errs);await b.close();if(errs.length)process.exit(1);})();
