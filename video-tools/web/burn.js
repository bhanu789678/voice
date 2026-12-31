// Burn the channel watermark onto already-encoded segments: decode, draw, re-encode.
// Much faster than re-rendering the scenes when only a static overlay changes.
import { Overlay } from './text.js';

const W = 1080, H = 1920;
const log = (m) => console.log(m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', body });
  if (!r.ok) throw new Error('post failed ' + path);
}

const NOMARK = new URLSearchParams(location.search).has('nomark');
const overlay = new Overlay(W, H);
const cvs = document.createElement('canvas');
cvs.width = W; cvs.height = H;
const ctx = cvs.getContext('2d', { alpha: false });

window.burnSegment = async (tag, bitrate) => {
  const meta = await (await fetch(`/src/video_${tag}.json`)).json();
  const bin = new Uint8Array(await (await fetch(`/src/video_${tag}.bin`)).arrayBuffer());
  const out = { f0: meta.f0, f1: meta.f1, fps: meta.fps, width: W, height: H, frames: [], description: null, codec: meta.codec };
  const dur = Math.round(1e6 / meta.fps);

  // watermark layer, drawn by the same code the render path uses
  overlay.ctx.setTransform(1, 0, 0, 1, 0, 0);
  overlay.ctx.clearRect(0, 0, W, H);
  overlay.drawWatermark();

  let parts = [], bytes = 0, err = null;
  const flush = async () => {
    if (!parts.length) return;
    const b = new Blob(parts);
    parts = []; bytes = 0;
    await post(`/out?name=video_${tag}.bin&append=1`, b);
  };
  const enc = new VideoEncoder({
    output: (chunk, md) => {
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      if (md && md.decoderConfig && md.decoderConfig.description && !out.description) {
        out.description = Array.from(new Uint8Array(md.decoderConfig.description));
      }
      out.frames.push({ ts: chunk.timestamp, key: chunk.type === 'key', size: buf.length });
      parts.push(buf); bytes += buf.length;
    },
    error: (e) => { err = e; },
  });
  const cfg = { codec: meta.codec, width: W, height: H, bitrate, framerate: meta.fps, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
  if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error('encoder config unsupported');
  enc.configure(cfg);

  const pending = [];
  const dec = new VideoDecoder({ output: (f) => pending.push(f), error: (e) => { err = e; } });
  dec.configure({ codec: meta.codec, description: Uint8Array.from(meta.description), codedWidth: W, codedHeight: H });

  const total = meta.frames.length;
  let next = 0, off = 0, done = 0, cs = null, flushP = null;
  const t0 = performance.now();
  while (done < total) {
    if (err) throw err;
    while (next < total && dec.decodeQueueSize < 3 && pending.length < 3) {
      const fr = meta.frames[next];
      dec.decode(new EncodedVideoChunk({ type: fr.key ? 'key' : 'delta', timestamp: fr.ts, duration: dur, data: bin.subarray(off, off + fr.size) }));
      off += fr.size; next++;
    }
    if (next === total && !flushP) flushP = dec.flush();
    if (!pending.length) { await sleep(1); continue; }
    const f = pending.shift();
    if (!cs) cs = f.colorSpace && f.colorSpace.toJSON ? f.colorSpace.toJSON() : null;
    ctx.drawImage(f, 0, 0, W, H);
    const ts = f.timestamp;
    f.close();
    if (!NOMARK) ctx.drawImage(overlay.canvas, 0, 0);
    const vf = new VideoFrame(cvs, { timestamp: ts, duration: dur });
    enc.encode(vf, { keyFrame: done % 60 === 0 });
    vf.close();
    done++;
    while (enc.encodeQueueSize > 2) await sleep(1);
    if (bytes > 4e6) await flush();
    if (done % 100 === 0) log(`${tag}: ${done}/${total} ${((performance.now() - t0) / done).toFixed(0)} ms/f`);
  }
  await flushP;
  dec.close();
  await enc.flush();
  enc.close();
  await flush();
  if (err) throw err;
  if (out.frames.length !== total) throw new Error(`${tag}: encoded ${out.frames.length}/${total} frames`);
  await post(`/out?name=video_${tag}.json`, JSON.stringify(out));
  log(`${tag} done: ${total} frames in ${((performance.now() - t0) / 1000).toFixed(1)} s, source colorSpace ${JSON.stringify(cs)}`);
};

(async () => {
  try {
    await overlay.loadFonts();
    window.BURN_READY = true;
  } catch (e) {
    window.BURN_ERROR = String((e && e.stack) || e);
  }
})();
