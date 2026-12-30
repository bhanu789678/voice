// node hk/audio.cjs <part>  -> hk/out_<part>/final_mix.wav, audio_opus.*, mix_report.json
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const ROOT = __dirname, WEB = path.join(ROOT, 'web');
const CHROME = '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome';
const { chromium } = require(execSync('npm root -g').toString().trim() + '/@playwright/mcp/node_modules/playwright-core');
const part = process.argv[2];
const OUT = path.join(ROOT, `out_${part}`);
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => { fs.writeFileSync(path.join(OUT, path.basename(url.searchParams.get('name'))), Buffer.concat(c)); res.end('ok'); }); return; }
  const p = decodeURIComponent(url.pathname);
  const file = p.startsWith('/sfx/') ? path.join(ROOT, 'sfx', path.basename(p)) : p.startsWith('/vo/') ? path.join(ROOT, 'vo', path.basename(p)) : path.join(WEB, p.slice(1));
  fs.readFile(file, (e, d) => { if (e) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream'); res.end(d); });
});
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-crash-reporter', '--js-flags=--max-old-space-size=8192'] });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/audio.html`);
  await page.waitForFunction(() => window.AUDIO_READY === true, null, { timeout: 60000 });
  await page.evaluate(async (p) => window.renderPart(p), part);
  await browser.close(); srv.close();
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
