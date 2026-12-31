// crop a region of a decoded frame PNG using the headless browser canvas
const { execSync } = require('child_process');
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');
const fs = require('fs'), path = require('path'), http = require('http');
const [src, x, y, w, h, out] = process.argv.slice(2);
(async () => {
  const srv = http.createServer((q, s) => {
    if (q.method === 'POST') { const p = []; q.on('data', (c) => p.push(c)); q.on('end', () => { fs.writeFileSync(path.join(__dirname, 'preview', out + '.png'), Buffer.concat(p)); s.end('ok'); }); return; }
    if (q.url === '/img.png') { s.setHeader('content-type', 'image/png'); return s.end(fs.readFileSync(src)); }
    s.setHeader('content-type', 'text/html'); s.end('<!doctype html><body></body>');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox', '--disable-crash-reporter'] });
  const p = await b.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(async ([x, y, w, h]) => {
    const img = new Image(); img.src = '/img.png'; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/save', { method: 'POST', body: blob });
  }, [x, y, w, h].map(Number));
  await b.close(); srv.close();
})();
