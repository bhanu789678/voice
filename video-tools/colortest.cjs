// Which RGB->YUV matrix does Chrome's H.264 encoder use for canvas frames, and is it signalled?
const { chromium } = require(process.env.G + '/@playwright/mcp/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({
    executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--disable-crash-reporter'],
  });
  const http = require('http');
  const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><title>t</title>'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const p = await b.newPage();
  p.on('console', (m) => console.log('[page]', m.text()));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(async () => {
    const W = 1080, H = 1920;
    const run = async (mode) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d');
      // four bars: red, green, blue, mid grey
      const cols = ['#ff0000', '#00ff00', '#0000ff', '#808080'];
      cols.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * H / 4, W, H / 4); });
      const chunks = []; let desc = null;
      const enc = new VideoEncoder({
        output: (ch, md) => { const u = new Uint8Array(ch.byteLength); ch.copyTo(u); chunks.push({ u, type: ch.type, ts: ch.timestamp }); if (md && md.decoderConfig && md.decoderConfig.description) desc = new Uint8Array(md.decoderConfig.description); },
        error: (e) => console.log('enc err ' + e.message),
      });
      enc.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 8e6, framerate: 30, avc: { format: 'avc' } });
      let vf;
      if (mode === 'canvas') vf = new VideoFrame(c, { timestamp: 0 });
      else {
        // our own BT.709 limited-range I420
        const img = x.getImageData(0, 0, W, H).data;
        const buf = new Uint8Array(W * H * 3 / 2);
        for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
          const i = (yy * W + xx) * 4; const R = img[i] / 255, G = img[i + 1] / 255, B = img[i + 2] / 255;
          buf[yy * W + xx] = Math.round(16 + 219 * (0.2126 * R + 0.7152 * G + 0.0722 * B));
        }
        for (let yy = 0; yy < H / 2; yy++) for (let xx = 0; xx < W / 2; xx++) {
          const i = ((yy * 2) * W + xx * 2) * 4; const R = img[i] / 255, G = img[i + 1] / 255, B = img[i + 2] / 255;
          const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
          buf[W * H + yy * W / 2 + xx] = Math.round(128 + 224 * (B - Y) / 1.8556);
          buf[W * H * 5 / 4 + yy * W / 2 + xx] = Math.round(128 + 224 * (R - Y) / 1.5748);
        }
        vf = new VideoFrame(buf, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: 0,
          colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
      }
      const inCS = vf.colorSpace.toJSON();
      enc.encode(vf, { keyFrame: true }); vf.close();
      await enc.flush(); enc.close();
      // decode it back
      const out = {};
      const dec = new VideoDecoder({
        output: async (f) => {
          const n = f.allocationSize(); const u = new Uint8Array(n); await f.copyTo(u);
          out.fmt = f.format; out.cs = f.colorSpace.toJSON();
          const ys = [0, 1, 2, 3].map((k) => u[(Math.floor((k + 0.5) * H / 4)) * W + W / 2]);
          const uo = W * H, vo = W * H * 5 / 4;
          const us = [0, 1, 2, 3].map((k) => u[uo + Math.floor((k + 0.5) * H / 8) * W / 2 + W / 4]);
          const vs = [0, 1, 2, 3].map((k) => u[vo + Math.floor((k + 0.5) * H / 8) * W / 2 + W / 4]);
          out.Y = ys; out.U = us; out.V = vs; f.close();
        }, error: (e) => console.log('dec err ' + e.message),
      });
      dec.configure({ codec: 'avc1.640028', description: desc, codedWidth: W, codedHeight: H });
      dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: chunks[0].u }));
      await dec.flush();
      return { mode, inCS, desc: Array.from(desc), ...out };
    };
    return [await run('canvas'), await run('i420')];
  });
  console.log(JSON.stringify(r));
  await b.close();
  srv.close();
})().catch((e) => { console.error('FAIL', e.message.slice(0, 1500)); process.exit(1); });
