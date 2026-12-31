// Check an MP4 end to end in Chrome: metadata, decoded frames at several times, decoded audio.
//   node verify.cjs <file.mp4> [t1,t2,...]
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const G = execSync('npm root -g').toString().trim();
const { chromium } = require(G + '/@playwright/mcp/node_modules/playwright-core');

const file = path.resolve(process.argv[2]);
let DATA = null;
const times = (process.argv[3] || '0.5,10,25,40,49.5').split(',').map(Number);
(async () => {
  const srv = http.createServer((q, s) => {
    if (q.method === 'POST') {
      const parts = []; q.on('data', (c) => parts.push(c));
      q.on('end', () => { const nm = new URL(q.url, 'http://x').searchParams.get('name'); fs.writeFileSync(path.join(__dirname, 'preview', path.basename(nm)), Buffer.concat(parts)); s.end('ok'); });
      return;
    }
    if (q.url.startsWith('/v.mp4')) {
      const d = DATA || (DATA = fs.readFileSync(file));
      const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
      if (m) {
        const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Math.min(Number(m[2]), d.length - 1) : d.length - 1;
        s.writeHead(206, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${d.length}`, 'content-length': end - start + 1 });
        s.end(d.subarray(start, end + 1));
      } else {
        s.writeHead(200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': d.length });
        s.end(d);
      }
      return;
    }
    s.setHeader('content-type', 'text/html');
    s.end('<!doctype html><body><video id=v muted playsinline preload=auto src="/v.mp4"></video></body>');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({
    executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--disable-crash-reporter', '--autoplay-policy=no-user-gesture-required'],
  });
  const p = await b.newPage();
  p.on('console', (m) => console.log('[page]', m.text()));
  p.on('crash', () => console.log('PAGE CRASH'));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(async ([times, DUMP]) => {
    const v = document.getElementById('v');
    await new Promise((res, rej) => {
      if (v.readyState >= 2) return res();
      v.onloadeddata = res;
      v.onerror = () => rej(new Error('video error ' + (v.error && v.error.message)));
    });
    const out = { duration: v.duration, w: v.videoWidth, h: v.videoHeight, frames: [] };
    const c = document.createElement('canvas');
    c.width = 108; c.height = 192;
    const x = c.getContext('2d', { willReadFrequently: true });
    for (const t of times) {
      if (t > v.duration) continue;
      await new Promise((res) => { v.onseeked = res; v.currentTime = t; });
      await new Promise((res) => setTimeout(res, 150));
      x.drawImage(v, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      if (DUMP) {
        const fc = document.createElement('canvas'); fc.width = v.videoWidth; fc.height = v.videoHeight;
        fc.getContext('2d').drawImage(v, 0, 0);
        const blob = await new Promise((r) => fc.toBlob(r, 'image/png'));
        await fetch('/dump?name=dec_' + t.toFixed(2) + '.png', { method: 'POST', body: blob });
      }
      out.frames.push({ t, at: +v.currentTime.toFixed(3), meanLuma: +(s / (d.length / 4)).toFixed(1) });
    }
    // audio through the browser's own demuxer + decoder
    const buf = await (await fetch('/v.mp4')).arrayBuffer();
    try {
      const ac = new OfflineAudioContext(2, 48000, 48000);
      const ab = await ac.decodeAudioData(buf);
      const ch = ab.getChannelData(0);
      let s2 = 0, pk = 0, last = 0;
      for (let i = 0; i < ch.length; i++) { s2 += ch[i] * ch[i]; pk = Math.max(pk, Math.abs(ch[i])); if (Math.abs(ch[i]) > 1e-4) last = i; }
      out.audio = { channels: ab.numberOfChannels, rate: ab.sampleRate, seconds: +(ab.length / ab.sampleRate).toFixed(3), rms: +Math.sqrt(s2 / ch.length).toFixed(4), peak: +pk.toFixed(3), lastSound: +(last / ab.sampleRate).toFixed(2) };
    } catch (e) { out.audio = 'decode failed: ' + e.message; }
    return out;
  }, [times, !!process.env.DUMP]);
  console.log(JSON.stringify(r, null, 1));
  await b.close();
  srv.close();
})().catch((e) => { console.error('FAIL', e.message.slice(0, 2000)); process.exit(1); });
