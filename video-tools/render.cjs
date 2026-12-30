// Driver: serves ./web to the bundled headless Chrome, runs render commands,
// and receives frames / encoded chunks over HTTP POST.
//
//   node render.cjs preview <t1,t2,...> [scale]   -> preview/<t>.png
//   node render.cjs sheet <t1,t2,...> [scale] [cols] [name] -> preview/<name>.png contact sheet
//   node render.cjs crop <t> <x> <y> <w> <h> [name]       -> full-res crop
//   node render.cjs crops <t1,t2,...> <x> <y> <w> <h> [prefix] -> full-res crops, one session
//   node render.cjs bench <t> [n]                  -> timing for n frames at time t
//   node render.cjs audio                          -> out/audio.f32 (+ opus packets)
//   node render.cjs video [from] [to]              -> out/video.h264chunks + meta
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const WEB = path.join(ROOT, 'web');
const OUT = path.join(ROOT, 'out');
const PREVIEW = path.join(ROOT, 'preview');
const SRC = path.join(ROOT, 'backup', 'segments_v2');
const FONTS = '/inner_container/usr/share/fonts/google-noto';
const CHROME = '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome';
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREVIEW, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glsl': 'text/plain', '.ttf': 'font/ttf', '.json': 'application/json' };
const openFiles = {};

function startServer() {
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const name = url.searchParams.get('name') || 'blob.bin';
        const dir = url.pathname === '/preview' ? PREVIEW : OUT;
        const file = path.join(dir, path.basename(name));
        if (url.searchParams.get('append') === '1') {
          if (!openFiles[file]) openFiles[file] = fs.openSync(file, 'w');
          fs.writeSync(openFiles[file], body);
        } else {
          fs.writeFileSync(file, body);
        }
        res.end('ok');
      });
      return;
    }
    let file;
    if (url.pathname.startsWith('/fonts/')) file = path.join(FONTS, path.basename(url.pathname));
    else if (url.pathname.startsWith('/src/')) file = path.join(SRC, path.basename(url.pathname));
    else file = path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (!file.startsWith(WEB) && !file.startsWith(FONTS) && !file.startsWith(SRC)) { res.statusCode = 403; return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.statusCode = 404; return res.end('not found'); }
      res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
      res.setHeader('cache-control', 'no-store');
      res.end(data);
    });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

(async () => {
  const [cmd, a1, a2] = process.argv.slice(2);
  const srv = await startServer();
  const port = srv.address().port;
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--disable-crash-reporter', '--disable-gpu-watchdog', '--disable-renderer-backgrounding',
      '--js-flags=--max-old-space-size=8192'],
  });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.ENGINE_READY === true || window.ENGINE_ERROR, null, { timeout: 0 });
  const err = await page.evaluate(() => window.ENGINE_ERROR);
  if (err) { console.error('ENGINE ERROR', err); process.exit(1); }

  const t0 = Date.now();
  if (cmd === 'preview') {
    const times = a1.split(',').map(Number);
    await page.evaluate(async ([times, scale]) => window.previewFrames(times, scale), [times, a2 ? Number(a2) : 1]);
  } else if (cmd === 'sheet') {
    const times = a1.split(',').map(Number);
    const [, , sc, cols, name] = process.argv.slice(2);
    await page.evaluate(async ([times, sc, cols, name]) => window.previewSheet(times, sc, cols, name), [times, Number(sc || 0.25), Number(cols || 4), name || 'sheet']);
  } else if (cmd === 'crop') {
    const [, , x, y, w, h, name] = process.argv.slice(2).map((v, i) => (i < 6 ? Number(v) : v));
    await page.evaluate(async (a) => window.previewCrop(...a), [Number(a1), x, y, w, h, name || 'crop']);
  } else if (cmd === 'crops') {
    // node render.cjs crops <t1,t2,...> <x> <y> <w> <h> [prefix] -> preview/<prefix>_<t>.png
    const times = a1.split(',').map(Number);
    const [, , x, y, w, h, prefix] = process.argv.slice(2);
    for (const t of times) {
      await page.evaluate(async (a) => window.previewCrop(...a), [t, Number(x), Number(y), Number(w), Number(h), `${prefix || 'crop'}_${t.toFixed(2)}`]);
    }
  } else if (cmd === 'cleansheet') {
    // like sheet, but without any text overlay
    const times = a1.split(',').map(Number);
    const [, , sc, cols, name] = process.argv.slice(2);
    await page.evaluate(async ([times, sc, cols, name]) => window.previewSheet(times, sc, cols, name, true), [times, Number(sc || 0.25), Number(cols || 4), name || 'clean']);
  } else if (cmd === 'thumb') {
    // node render.cjs thumb <t> <name> ['{"dy":200,...}']
    await page.evaluate(async ([t, n, o]) => window.makeThumb(t, n, o), [Number(a1), a2 || 'thumb', JSON.parse(process.argv[5] || '{}')]);
  } else if (cmd === 'retime') {
    // node render.cjs retime <tag1,tag2,...> [bitrate]
    for (const tag of a1.split(',')) {
      await page.evaluate(async ([t, b]) => window.retimeSegment(t, b), [tag, Number(a2 || 14000000)]);
      const f = path.join(OUT, `video_${tag}.bin`);
      if (openFiles[f]) { fs.closeSync(openFiles[f]); delete openFiles[f]; }
    }
  } else if (cmd === 'retimeprev') {
    await page.evaluate(async ([ts, p]) => window.retimePreview(ts, p), [a1.split(',').map(Number), a2 || 'rt']);
  } else if (cmd === 'prof') {
    for (const t of a1.split(',').map(Number)) {
      const r = await page.evaluate(async (t) => window.profFrame(t), t);
      console.log('prof', t, JSON.stringify(r));
    }
  } else if (cmd === 'bench') {
    const r = await page.evaluate(async ([t, n]) => window.bench(t, n), [Number(a1), Number(a2 || 3)]);
    console.log('bench', JSON.stringify(r));
  } else if (cmd === 'audio') {
    await page.evaluate(async () => window.renderAudio());
  } else if (cmd === 'video') {
    await page.evaluate(async ([from, to]) => window.renderVideo(from, to), [Number(a1 || 0), Number(a2 || 50)]);
  } else {
    console.log('unknown command', cmd);
  }
  for (const f of Object.values(openFiles)) fs.closeSync(f);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
  srv.close();
})().catch((e) => { console.error('FAIL', e.stack || e.message); process.exit(1); });
