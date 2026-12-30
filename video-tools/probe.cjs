// Probe: which encoders and GPU features does the bundled Chrome expose?
const { chromium } = require(process.env.G + '/@playwright/mcp/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({
    executablePath: '/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--disable-crash-reporter'],
  });
  const http = require('http');
  const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><title>probe</title>'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const p = await b.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(async () => {
    const out = { ua: navigator.userAgent };
    const v = async (codec, extra = {}) => {
      try {
        const s = await VideoEncoder.isConfigSupported({ codec, width: 1080, height: 1920, bitrate: 12e6, framerate: 30, ...extra });
        return s.supported;
      } catch (e) { return 'ERR ' + e.message; }
    };
    const a = async (codec) => {
      try {
        const s = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
        return s.supported;
      } catch (e) { return 'ERR ' + e.message; }
    };
    out.h264_high = await v('avc1.640033');
    out.h264_main = await v('avc1.4d0033');
    out.h264_base = await v('avc1.42003e');
    out.h264_high_sw = await v('avc1.640033', { hardwareAcceleration: 'prefer-software' });
    out.vp9 = await v('vp09.00.40.08');
    out.av1 = await v('av01.0.08M.08');
    out.aac = await a('mp4a.40.2');
    out.opus = await a('opus');
    out.mr_mp4 = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2');
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    out.webgl2 = !!gl;
    if (gl) {
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      out.renderer = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      out.floatRT = !!gl.getExtension('EXT_color_buffer_float');
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
  srv.close();
})().catch((e) => { console.error('FAIL', e.message.slice(0, 1500)); process.exit(1); });
