// Driver for the Hinterkaifeck renderer (serves hk/web to headless Chrome).
//   node hk/render.cjs <part> sheet <t1,t2,...> [scale] [cols] [name]   -> hk/preview/<name>.png
//   node hk/render.cjs <part> frames <t1,t2,...> [name]                  -> full-res JPGs
//   node hk/render.cjs <part> bench <t> [n]
//   node hk/render.cjs <part> video <from> <to> [bitrate]                -> hk/out_<part>/video_*.bin/json
//   node hk/render.cjs <part> thumb <t> <name> '<json>'
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = __dirname;
const WEB = path.join(ROOT, process.env.WEBDIR || 'web');
const PREVIEW = path.join(ROOT, 'preview');
const FONTS = '/inner_container/usr/share/fonts/google-noto';
const CHROME = '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome';
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');
const [part, cmd, a1, a2, a3, a4] = process.argv.slice(2);
const OUT = path.join(ROOT, `out_${part}`);
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREVIEW, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glsl': 'text/plain', '.ttf': 'font/ttf', '.json': 'application/json', '.jpg': 'image/jpeg' };
const openFiles = {};
const srv = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const dir = url.pathname === '/preview' ? PREVIEW : OUT;
      const file = path.join(dir, path.basename(url.searchParams.get('name') || 'blob.bin'));
      if (url.searchParams.get('append') === '1') { if (!openFiles[file]) openFiles[file] = fs.openSync(file, 'w'); fs.writeSync(openFiles[file], body); }
      else fs.writeFileSync(file, body);
      res.end('ok');
    });
    return;
  }
  const file = url.pathname.startsWith('/fonts/') ? path.join(FONTS, path.basename(url.pathname)) : path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (!file.startsWith(WEB) && !file.startsWith(FONTS)) { res.statusCode = 403; return res.end(); }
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
      '--disable-gpu-watchdog', '--disable-renderer-backgrounding', '--js-flags=--max-old-space-size=8192'],
  });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?part=${part}`);
  await page.waitForFunction(() => window.ENGINE_READY === true || window.ENGINE_ERROR, null, { timeout: 0 });
  const err = await page.evaluate(() => window.ENGINE_ERROR);
  if (err) { console.error('ENGINE ERROR', err); process.exit(1); }
  const t0 = Date.now();
  const times = (s) => s.split(',').map(Number);
  if (cmd === 'sheet') await page.evaluate(async (a) => window.previewSheet(...a), [times(a1), Number(a2 || 0.25), Number(a3 || 4), a4 || 'sheet']);
  else if (cmd === 'frames') await page.evaluate(async (a) => window.previewFrames(...a), [times(a1), a2 || 'f']);
  else if (cmd === 'prof') { for (const t of times(a1)) console.log('prof', t, JSON.stringify(await page.evaluate(async (x) => window.prof(x), t))); }
  else if (cmd === 'bench') console.log('bench', JSON.stringify(await page.evaluate(async (a) => window.bench(...a), [Number(a1), Number(a2 || 3)])));
  else if (cmd === 'video') await page.evaluate(async (a) => window.renderVideo(...a), [Number(a1), Number(a2), Number(a3 || 18000000)]);
  else if (cmd === 'thumb') await page.evaluate(async (a) => window.makeThumb(...a), [Number(a1), a2, JSON.parse(a3 || '{}')]);
  else console.log('unknown command', cmd);
  for (const f of Object.values(openFiles)) fs.closeSync(f);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
  srv.close();
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
