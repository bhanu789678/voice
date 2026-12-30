// Voice-over tools in headless Chrome (decode MP3, analyse, align, mix, encode Opus).
//   node vo.cjs analyze            -> out/vo_analysis.json + preview/vo_wave.png
//   node vo.cjs mix                -> out/audio_opus.bin/.json, out/final_mix.wav, out/vo_mix_report.json
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const WEB = path.join(ROOT, 'web');
const OUT = path.join(ROOT, 'out');
const PREVIEW = path.join(ROOT, 'preview');
const VOICE = path.join(ROOT, '..', 'voice');
const FONTS = '/inner_container/usr/share/fonts/google-noto';
const CHROME = '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome';
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.json': 'application/json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

const cmd = process.argv[2];
const srv = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const dir = url.pathname === '/preview' ? PREVIEW : OUT;
      fs.writeFileSync(path.join(dir, path.basename(url.searchParams.get('name') || 'blob.bin')), Buffer.concat(chunks));
      res.end('ok');
    });
    return;
  }
  let file;
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/fonts/')) file = path.join(FONTS, path.basename(p));
  else if (p.startsWith('/voice/')) file = path.join(VOICE, path.basename(p));
  else if (p.startsWith('/outfile/')) file = path.join(OUT, path.basename(p));
  else file = path.join(WEB, p === '/' ? 'vo.html' : p.slice(1));
  if (![WEB, FONTS, VOICE, OUT].some((d) => file.startsWith(d))) { res.statusCode = 403; return res.end(); }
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
    args: ['--no-sandbox', '--disable-crash-reporter', '--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=8192'],
  });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/vo.html`);
  await page.waitForFunction(() => window.VO_READY === true || window.VO_ERROR, null, { timeout: 60000 });
  const e = await page.evaluate(() => window.VO_ERROR);
  if (e) throw new Error(e);
  const files = fs.readdirSync(VOICE).filter((f) => /\.mp3$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const t0 = Date.now();
  if (cmd === 'analyze') await page.evaluate(async (f) => window.analyze(f), files);
  else if (cmd === 'plan') await page.evaluate(async (f) => window.plan(f), files);
  else if (cmd === 'mix') await page.evaluate(async (f) => window.mix(f), files);
  else console.log('unknown command', cmd);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
  srv.close();
})().catch((err) => { console.error('FAIL', err.stack || err.message); process.exit(1); });
