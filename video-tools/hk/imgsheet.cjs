// node hk/imgsheet.cjs <prefix> [cols] -> hk/preview/imgs_<prefix>.jpg  (contact sheet of hk/web/img stills)
'use strict';
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const { chromium } = require(execSync('npm root -g').toString().trim() + '/@playwright/mcp/node_modules/playwright-core');
const DIR = process.env.IMGDIR || path.join(__dirname, 'web', 'img'), PRE = process.argv[2] || 'p1', COLS = Number(process.argv[3] || 6);
const files = fs.readdirSync(DIR).filter((f) => f.startsWith(PRE) && f.endsWith('.jpg')).sort();
const w = 216, h = 384;
const html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${COLS},${w}px);font:14px sans-serif;color:#ff0">` +
  files.map((f) => `<div style="position:relative;width:${w}px;height:${h}px"><img src="data:image/jpeg;base64,${fs.readFileSync(path.join(DIR, f)).toString('base64')}" style="width:${w}px;height:${h}px"><span style="position:absolute;left:4px;bottom:4px;background:#000a">${f.slice(0, -4)}</span></div>`).join('') + '</body>';
(async () => {
  const b = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: w * COLS, height: h * Math.ceil(files.length / COLS) } });
  await p.setContent(html); await p.waitForTimeout(500);
  fs.mkdirSync(path.join(__dirname, 'preview'), { recursive: true });
  await p.screenshot({ path: path.join(__dirname, 'preview', `imgs_${PRE}.jpg`), type: 'jpeg', quality: 85, fullPage: true });
  await b.close();
})();
