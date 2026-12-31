// contact sheet of decoded frame PNGs using the headless browser canvas
// usage: node decsheet.cjs <name> <scale> <cols> <png> [png...]
const { execSync } = require('child_process');
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');
const fs = require('fs'), path = require('path'), http = require('http');
const [name, scale, cols, ...srcs] = process.argv.slice(2);
(async () => {
  const srv = http.createServer((q, s) => {
    if (q.method === 'POST') { const p = []; q.on('data', (c) => p.push(c)); q.on('end', () => { fs.writeFileSync(path.join(__dirname, 'preview', name + '.png'), Buffer.concat(p)); s.end('ok'); }); return; }
    const m = q.url.match(/^\/img\/(\d+)\.png$/);
    if (m && srcs[+m[1]]) { s.setHeader('content-type', 'image/png'); return s.end(fs.readFileSync(srcs[+m[1]])); }
    s.setHeader('content-type', 'text/html'); s.end('<!doctype html><body></body>');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome', args: ['--no-sandbox', '--disable-crash-reporter'] });
  const p = await b.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(async ([n, sc, nc, labels]) => {
    const imgs = [];
    for (let i = 0; i < n; i++) { const im = new Image(); im.src = `/img/${i}.png`; await im.decode(); imgs.push(im); }
    const w = Math.round(imgs[0].width * sc), h = Math.round(imgs[0].height * sc);
    const rows = Math.ceil(n / nc);
    const c = document.createElement('canvas'); c.width = w * Math.min(nc, n); c.height = h * rows;
    const x = c.getContext('2d');
    imgs.forEach((im, i) => {
      const px = (i % nc) * w, py = Math.floor(i / nc) * h;
      x.drawImage(im, px, py, w, h);
      x.fillStyle = 'rgba(0,0,0,0.75)'; x.fillRect(px, py + h - 28, 120, 28);
      x.fillStyle = '#ff0'; x.font = '20px sans-serif'; x.fillText(labels[i], px + 6, py + h - 8);
    });
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/save', { method: 'POST', body: blob });
  }, [srcs.length, Number(scale), Number(cols), srcs.map((s) => path.basename(s, '.png').replace('dec_', ''))]);
  await b.close(); srv.close();
  console.log(`wrote preview/${name}.png from ${srcs.length} frames`);
})();
