// Burn the watermark (web/text.js drawWatermark) onto the clean segments in backup/segments_v2,
// writing new out/video_<tag>.bin/.json that mux.cjs can use unchanged.
//   node burn.cjs <tag1,tag2,...> [bitrate]
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const WEB = path.join(ROOT, 'web');
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(ROOT, 'out');   // OUT, SRC, NOMARK=1 (re-encode only)
const SRC = process.env.SRC ? path.resolve(process.env.SRC) : path.join(ROOT, 'backup', 'segments_v2');
const FONTS = '/inner_container/usr/share/fonts/google-noto';
const CHROME = '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome';
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.json': 'application/json' };
const openFiles = {};

const tags = (process.argv[2] || '').split(',').filter(Boolean);
const bitrate = Number(process.argv[3] || 14_000_000);
if (!tags.length) { console.error('usage: node burn.cjs <tag1,tag2,...> [bitrate]'); process.exit(2); }

const srv = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const file = path.join(OUT, path.basename(url.searchParams.get('name') || 'blob.bin'));
      const body = Buffer.concat(chunks);
      if (url.searchParams.get('append') === '1') {
        if (!openFiles[file]) openFiles[file] = fs.openSync(file, 'w');
        fs.writeSync(openFiles[file], body);
      } else fs.writeFileSync(file, body);
      res.end('ok');
    });
    return;
  }
  let file;
  if (url.pathname.startsWith('/fonts/')) file = path.join(FONTS, path.basename(url.pathname));
  else if (url.pathname.startsWith('/src/')) file = path.join(SRC, path.basename(url.pathname));
  else file = path.join(WEB, url.pathname === '/' ? 'burn.html' : url.pathname.slice(1));
  if (![WEB, FONTS, SRC].some((d) => file.startsWith(d))) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    res.end(data);
  });
});

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-crash-reporter',
      '--disable-renderer-backgrounding', '--js-flags=--max-old-space-size=8192'],
  });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/burn.html${process.env.NOMARK ? '?nomark=1' : ''}`);
  await page.waitForFunction(() => window.BURN_READY === true || window.BURN_ERROR, null, { timeout: 60000 });
  const e = await page.evaluate(() => window.BURN_ERROR);
  if (e) throw new Error(e);
  const t0 = Date.now();
  for (const tag of tags) {
    await page.evaluate(async ([t, b]) => window.burnSegment(t, b), [tag, bitrate]);
    const f = path.join(OUT, `video_${tag}.bin`);
    if (openFiles[f]) { fs.closeSync(openFiles[f]); delete openFiles[f]; }
  }
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
  srv.close();
})().catch((err) => { console.error('FAIL', err.stack || err.message); process.exit(1); });
