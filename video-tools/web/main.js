// Rendering engine: WebGL2 scenes -> composite -> post -> canvas -> WebCodecs.
import { Overlay } from './text.js';
import { SHOTS, TRANSITIONS, sceneGrade, pictureFade, globalFlash } from './timeline.js';
import { buildTextures } from './textures.js';

const W = 1080, H = 1920, FPS = 30;
const log = (...a) => console.log(...a);

const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
document.body.appendChild(canvas);
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('no webgl2');
gl.getExtension('EXT_color_buffer_float');
const FLOAT_LINEAR = !!gl.getExtension('OES_texture_float_linear');
const vao = gl.createVertexArray();

const VS = `#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

async function fetchText(url) { const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + url); return r.text(); }
let COMMON = '';
async function loadShaderSource(name) {
  let src = await fetchText(`shaders/${name}.glsl`);
  for (let guard = 0; guard < 8; guard++) {
    const m = src.match(/#include "([^"]+)"/);
    if (!m) break;
    src = src.replace(m[0], await fetchText(`shaders/${m[1]}`));
  }
  return src;
}
function compile(type, src, name) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const logTxt = gl.getShaderInfoLog(s);
    const lines = src.split('\n');
    const m = logTxt.match(/0:(\d+)/);
    const ln = m ? Number(m[1]) : 0;
    const ctx = lines.slice(Math.max(0, ln - 3), ln + 2).map((l, i) => `${ln - 2 + i}: ${l}`).join('\n');
    throw new Error(`shader ${name}: ${logTxt}\n${ctx}`);
  }
  return s;
}
const progs = {};
async function makeProgram(name) {
  const fsrc = '#version 300 es\n' + COMMON + '\n' + (await loadShaderSource(name));
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VS, 'vs'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsrc, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link ${name}: ${gl.getProgramInfoLog(p)}`);
  progs[name] = { prog: p, locs: {} };
}

function makeTexture(w, h, ifmt, fmt, type, filter, data = null, wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
function makeTarget(w, h, kind = 'rgba16f') {
  let tex;
  if (kind === 'r32f') tex = makeTexture(w, h, gl.R32F, gl.RED, gl.FLOAT, FLOAT_LINEAR ? gl.LINEAR : gl.NEAREST);
  else if (kind === 'rgba8') tex = makeTexture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  else tex = makeTexture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete ' + kind + ' ' + st);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, texture: tex, w, h };
}
const pool = {};
function target(key, w, h, kind) {
  const k = `${key}_${w}x${h}_${kind || 'rgba16f'}`;
  if (!pool[k]) pool[k] = makeTarget(w, h, kind);
  return pool[k];
}

// optional output-row band [y0, y1) (top-down): full-res and shot passes only shade those rows
let SCISSOR = null;
function draw(name, tgt, uniforms) {
  const p = progs[name];
  if (!p) throw new Error('no program ' + name);
  gl.useProgram(p.prog);
  gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.fb : null);
  const w = tgt ? tgt.w : W, h = tgt ? tgt.h : H;
  gl.viewport(0, 0, w, h);
  if (SCISSOR && w >= W * 0.6) {
    const s = h / H;
    const y0 = Math.max(0, Math.floor((H - SCISSOR[1]) * s) - 2), y1 = Math.min(h, Math.ceil((H - SCISSOR[0]) * s) + 2);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, y0, w, y1 - y0);
  } else gl.disable(gl.SCISSOR_TEST);
  const all = { uRes: [w, h], ...uniforms };
  let unit = 0;
  for (const [k, v] of Object.entries(all)) {
    let loc = p.locs[k];
    if (loc === undefined) loc = p.locs[k] = gl.getUniformLocation(p.prog, k);
    if (loc === null || v === undefined) continue;
    if (v && v.texture) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, v.texture);
      gl.uniform1i(loc, unit++);
    } else if (typeof v === 'number') gl.uniform1f(loc, v);
    else if (v.length === 2) gl.uniform2fv(loc, v);
    else if (v.length === 3) gl.uniform3fv(loc, v);
    else if (v.length === 4) gl.uniform4fv(loc, v);
    else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
    else if (v.length % 4 === 0) gl.uniform4fv(loc, v);
  }
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ------------------------------------------------------------------ assets
const R = { tex: {} };
async function precomputeTerrain() {
  const hm = makeTarget(2048, 2048, 'r32f');
  draw('heightgen', hm, {});
  const small = target('hb', 512, 512, 'rgba16f');
  const small2 = target('hb2', 512, 512, 'rgba16f');
  draw('down4', small, { uSrc: hm });
  for (const rad of [1.0, 2.0, 3.0]) {
    draw('blur', small2, { uSrc: small, uA: [1 / 512, 0, rad, 0] });
    draw('blur', small, { uSrc: small2, uA: [0, 1 / 512, rad, 0] });
  }
  R.tex.height = hm;
  R.tex.hblur = small;
}

// ------------------------------------------------------------------ timeline
function frameState(t) {
  // locate shot index
  let i = SHOTS.findIndex((s) => t >= s.t0 && t < s.t1);
  if (i < 0) i = t < SHOTS[0].t0 ? 0 : SHOTS.length - 1;
  const st = { a: i, b: -1, mix: 0, fade: 1, flash: 0, white: 0 };
  // transitions at the start and end of this shot
  const tin = TRANSITIONS[i - 1];   // boundary between i-1 and i
  const tout = TRANSITIONS[i];      // boundary between i and i+1
  if (tout && tout.type === 'cross' && t > SHOTS[i].t1 - tout.dur / 2) {
    st.b = i + 1;
    st.mix = smooth((t - (SHOTS[i].t1 - tout.dur / 2)) / tout.dur);
  }
  if (tin && tin.type === 'cross' && t < SHOTS[i].t0 + tin.dur / 2) {
    st.a = i - 1; st.b = i;
    st.mix = smooth((t - (SHOTS[i].t0 - tin.dur / 2)) / tin.dur);
  }
  for (const [tr, b, sign] of [[tin, SHOTS[i].t0, 1], [tout, SHOTS[i].t1, -1]]) {
    if (!tr) continue;
    const d = Math.abs(t - b);
    if (tr.type === 'dip' && d < tr.dur / 2) st.fade = Math.min(st.fade, smooth(d / (tr.dur / 2)));
    if (tr.type === 'flash' && sign === 1 && t - b < 0.35) st.flash = Math.max(st.flash, 0.9 * Math.exp(-(t - b) * 12));
    if (tr.type === 'fog' && d < tr.dur / 2) st.white = Math.max(st.white, 1 - smooth(d / (tr.dur / 2)));
  }
  return st;
}
function smooth(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }

function shotUniforms(shot, t) {
  const lt = t - shot.t0;
  const base = { uT: lt, uDur: shot.t1 - shot.t0, uG: t };
  return Object.assign(base, shot.uniforms(lt, t, R));
}

function renderShot(idx, slot, t) {
  const shot = SHOTS[idx];
  const w = Math.round(W * shot.scale / 2) * 2, h = Math.round(H * shot.scale / 2) * 2;
  const tgt = target('shot' + slot, w, h);
  draw(shot.prog, tgt, shotUniforms(shot, t));
  return tgt;
}

const overlay = new Overlay(W, H);
let overlayTex = null;
function uploadOverlay() {
  if (!overlayTex) overlayTex = { texture: makeTexture(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR) };
  gl.bindTexture(gl.TEXTURE_2D, overlayTex.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, overlay.canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

function lerpGrade(a, b, m) {
  const o = {};
  for (const k of Object.keys(a)) o[k] = a[k] + (b[k] - a[k]) * m;
  return o;
}

let frameCounter = 0;
function renderFrame(t, opts = {}) {
  const st = frameState(t);
  const ta = renderShot(st.a, 'A', t);
  const tb = st.b >= 0 ? renderShot(st.b, 'B', t) : ta;
  const comp = target('comp', W, H);
  const fno = Math.round(t * FPS);
  const weave = [Math.sin(fno * 1.7) * 0.00025 + Math.sin(fno * 0.37) * 0.0002, Math.cos(fno * 1.3) * 0.0002];
  const flash = Math.max(st.flash, globalFlash(t));
  draw('compose', comp, { uSA: ta, uSB: tb, uA: [st.b >= 0 ? st.mix : 0, st.fade, flash, st.white], uB: [weave[0], weave[1], 0, 0] });
  const b1 = target('bloom1', W / 4, H / 4), b1t = target('bloom1t', W / 4, H / 4);
  const b2 = target('bloom2', W / 8, H / 8), b2t = target('bloom2t', W / 8, H / 8);
  const ga = sceneGrade(SHOTS[st.a]), gb = st.b >= 0 ? sceneGrade(SHOTS[st.b]) : ga;
  const g = lerpGrade(ga, gb, st.b >= 0 ? st.mix : 0);
  draw('bright', b1, { uSrc: comp, uA: [g.knee, 0, 0, 0] });
  draw('blur', b1t, { uSrc: b1, uA: [4 / W, 0, 1.0, 0] });
  draw('blur', b1, { uSrc: b1t, uA: [0, 4 / H, 1.0, 0] });
  draw('bright', b2, { uSrc: b1, uA: [0.0001, 0, 0, 0] });
  draw('blur', b2t, { uSrc: b2, uA: [8 / W, 0, 1.6, 0] });
  draw('blur', b2, { uSrc: b2t, uA: [0, 8 / H, 1.6, 0] });
  if (opts.noOverlay) { if (!overlayTex) { overlay.ctx.clearRect(0, 0, W, H); uploadOverlay(); } }
  else { overlay.draw(t); uploadOverlay(); }
  draw('final', null, {
    uScene: comp, uBloom1: b1, uBloom2: b2, uOverlay: overlayTex,
    uA: [g.exposure, g.bloom, g.grain, g.vignette],
    uB: [fno % 977, g.sat, g.warmth, g.contrast],
    uC: [g.ca, g.lift, pictureFade(t), opts.noOverlay ? 0.0 : 1.0],
    uD: [g.cool || 0, 0, 0, 0],
  });
  frameCounter++;
}

// ------------------------------------------------------------------ IO helpers
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', body });
  if (!r.ok) throw new Error('post failed ' + path);
}
function canvasBlob(scale) {
  let src = canvas;
  if (scale !== 1) {
    const c2 = document.createElement('canvas');
    c2.width = Math.round(W * scale); c2.height = Math.round(H * scale);
    const x = c2.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(canvas, 0, 0, c2.width, c2.height);
    src = c2;
  }
  return new Promise((r) => src.toBlob(r, 'image/png'));
}

window.previewFrames = async (times, scale = 1) => {
  for (const t of times) {
    const t0 = performance.now();
    renderFrame(t);
    syncGPU();
    const ms = performance.now() - t0;
    await post(`/preview?name=f_${t.toFixed(2)}.png`, await canvasBlob(scale));
    log(`preview t=${t.toFixed(2)} ${ms.toFixed(0)}ms`);
  }
};

window.previewSheet = async (times, scale, cols, name, clean = false) => {
  const w = Math.round(W * scale), h = Math.round(H * scale);
  const rows = Math.ceil(times.length / cols);
  const sheet = document.createElement('canvas');
  sheet.width = w * cols; sheet.height = h * rows;
  const sx = sheet.getContext('2d');
  sx.imageSmoothingQuality = 'high';
  sx.font = '20px Medium';
  for (let i = 0; i < times.length; i++) {
    const t0 = performance.now();
    renderFrame(times[i], clean ? { noOverlay: true } : {});
    syncGPU();
    const x0 = (i % cols) * w, y0 = Math.floor(i / cols) * h;
    sx.drawImage(canvas, x0, y0, w, h);
    sx.fillStyle = 'rgba(0,0,0,0.6)'; sx.fillRect(x0, y0 + h - 28, 90, 28);
    sx.fillStyle = '#ff0'; sx.fillText(times[i].toFixed(2), x0 + 6, y0 + h - 7);
    log(`sheet t=${times[i].toFixed(2)} ${(performance.now() - t0).toFixed(0)}ms`);
  }
  await post(`/preview?name=${name}.png`, await new Promise((r) => sheet.toBlob(r, 'image/png')));
};

window.previewCrop = async (t, x, y, w, h, name) => {
  renderFrame(t);
  syncGPU();
  const c2 = document.createElement('canvas');
  c2.width = w; c2.height = h;
  c2.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
  await post(`/preview?name=${name}.png`, await new Promise((r) => c2.toBlob(r, 'image/png')));
};

const px1 = new Uint8Array(4);
function syncGPU() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); }

// ------------------------------------------------------------------ caption re-time burn
// Decode a finished segment (old captions burned in), re-render only the caption strip without text,
// paste it over the old captions with feathered edges, draw the new captions + watermark, re-encode.
// Frames after the picture has faded to black are rebuilt from scratch (black + full overlay).
const BAND = [1060, 1476], FEATHER = 24, MARGIN = 100, BLACK_FROM = 48.35;
let oldOverlay = null;
window.retimeSegment = async (tag, bitrate) => {
  if (!oldOverlay) { oldOverlay = new Overlay(W, H); await oldOverlay.loadFonts('captions_orig.json'); }
  const [f0, f1] = tag.split('_').map(Number);
  const dur = Math.round(1e6 / FPS);
  let meta = null, bin = null;
  const hasSrc = f0 < 1500;
  if (hasSrc) {
    meta = await (await fetch(`/src/video_${tag}.json`)).json();
    bin = new Uint8Array(await (await fetch(`/src/video_${tag}.bin`)).arrayBuffer());
  }
  const out = { f0, f1, fps: FPS, width: W, height: H, frames: [], description: null, codec: 'avc1.640028' };
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { alpha: false });
  const bandH = BAND[1] - BAND[0] + 2 * FEATHER;
  const strip = document.createElement('canvas'); strip.width = W; strip.height = bandH;
  const sx = strip.getContext('2d');
  const mask = sx.createLinearGradient(0, 0, 0, bandH);
  mask.addColorStop(0, 'rgba(0,0,0,0)'); mask.addColorStop(FEATHER / bandH, 'rgba(0,0,0,1)');
  mask.addColorStop(1 - FEATHER / bandH, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');

  let parts = [], bytes = 0, err = null;
  const flush = async () => { if (!parts.length) return; const b = new Blob(parts); parts = []; bytes = 0; await post(`/out?name=video_${tag}.bin&append=1`, b); };
  const enc = new VideoEncoder({
    output: (chunk, md) => {
      const buf = new Uint8Array(chunk.byteLength); chunk.copyTo(buf);
      if (md && md.decoderConfig && md.decoderConfig.description && !out.description) out.description = Array.from(new Uint8Array(md.decoderConfig.description));
      out.frames.push({ ts: chunk.timestamp, key: chunk.type === 'key', size: buf.length });
      parts.push(buf); bytes += buf.length;
    },
    error: (e) => { err = e; },
  });
  enc.configure({ codec: out.codec, width: W, height: H, bitrate, framerate: FPS, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } });

  const pending = [];
  let dec = null, next = 0, off = 0, flushP = null;
  if (hasSrc) {
    dec = new VideoDecoder({ output: (f) => pending.push(f), error: (e) => { err = e; } });
    dec.configure({ codec: meta.codec, description: Uint8Array.from(meta.description), codedWidth: W, codedHeight: H });
  }
  const total = f1 - f0;
  let done = 0, plates = 0;
  const tStart = performance.now();
  while (done < total) {
    if (err) throw err;
    const f = f0 + done, t = f / FPS;
    let src = null;
    if (hasSrc) {
      while (next < total && dec.decodeQueueSize < 3 && pending.length < 3) {
        const fr = meta.frames[next];
        dec.decode(new EncodedVideoChunk({ type: fr.key ? 'key' : 'delta', timestamp: fr.ts, duration: dur, data: bin.subarray(off, off + fr.size) }));
        off += fr.size; next++;
      }
      if (next === total && !flushP) flushP = dec.flush();
      if (!pending.length) { await new Promise((r) => setTimeout(r, 1)); continue; }
      src = pending.shift();
    }
    if (t >= BLACK_FROM || !src) {
      cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
      overlay.draw(t);
      cx.drawImage(overlay.canvas, 0, 0);
    } else {
      cx.drawImage(src, 0, 0, W, H);
      if (oldOverlay.chunks.some((c) => oldOverlay.chunkVisible(c, t, 1.5 / FPS))) {
        SCISSOR = [BAND[0] - FEATHER - MARGIN, BAND[1] + FEATHER + MARGIN];
        renderFrame(t, { noOverlay: true });
        SCISSOR = null;
        sx.globalCompositeOperation = 'copy';
        sx.drawImage(canvas, 0, BAND[0] - FEATHER, W, bandH, 0, 0, W, bandH);
        sx.globalCompositeOperation = 'destination-in';
        sx.fillStyle = mask; sx.fillRect(0, 0, W, bandH);
        sx.globalCompositeOperation = 'source-over';
        cx.drawImage(strip, 0, BAND[0] - FEATHER);
        plates++;
      }
      overlay.draw(t, { captions: true, watermark: true });
      cx.drawImage(overlay.canvas, 0, 0);
    }
    if (src) src.close();
    const vf = new VideoFrame(cv, { timestamp: Math.round((f * 1e6) / FPS), duration: dur });
    enc.encode(vf, { keyFrame: done % 60 === 0 });
    vf.close();
    done++;
    while (enc.encodeQueueSize > 2) await new Promise((r) => setTimeout(r, 1));
    if (bytes > 4e6) await flush();
    if (done % 30 === 0) log(`${tag}: ${done}/${total}  ${((performance.now() - tStart) / done / 1000).toFixed(2)} s/f  eta ${(((total - done) * (performance.now() - tStart)) / done / 60000).toFixed(1)} min`);
  }
  if (flushP) await flushP;
  if (dec) dec.close();
  await enc.flush(); enc.close();
  await flush();
  if (err) throw err;
  if (out.frames.length !== total) throw new Error(`${tag}: ${out.frames.length}/${total} frames`);
  await post(`/out?name=video_${tag}.json`, JSON.stringify(out));
  log(`${tag} done: ${total} frames (${plates} strip renders) in ${((performance.now() - tStart) / 1000).toFixed(0)} s`);
};

// preview of the re-time composite at given times (full frame PNGs)
window.retimePreview = async (times, prefix) => {
  if (!oldOverlay) { oldOverlay = new Overlay(W, H); await oldOverlay.loadFonts('captions_orig.json'); }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d');
  for (const t of times) {
    const t0 = performance.now();
    SCISSOR = [BAND[0] - FEATHER - MARGIN, BAND[1] + FEATHER + MARGIN];
    renderFrame(t, { noOverlay: true });
    SCISSOR = null;
    const ms = performance.now() - t0;
    cx.clearRect(0, 0, W, H);
    cx.drawImage(canvas, 0, 0);
    overlay.draw(t, { captions: true, watermark: true });
    cx.drawImage(overlay.canvas, 0, 0);
    await post(`/preview?name=${prefix}_${t.toFixed(2)}.png`, await new Promise((r) => cv.toBlob(r, 'image/png')));
    log(`retime preview t=${t.toFixed(2)} strip render ${ms.toFixed(0)} ms`);
  }
};

// ------------------------------------------------------------------ thumbnail / cover
// One clean frame (no captions), shifted / zoomed, a top darkening, then big title text.
// Text stays inside the centre 3:4 area (y 240-1680) that profile grids crop to.
function thumbText(x, text, family, size, color, cx, base, spEm, strokeW) {
  x.save();
  x.font = `${size}px ${family}`;
  x.letterSpacing = `${(spEm * size).toFixed(1)}px`;
  x.textAlign = 'left';
  x.textBaseline = 'alphabetic';
  const w = x.measureText(text).width - spEm * size;
  const left = cx - w / 2;
  x.lineJoin = 'round';
  x.filter = `drop-shadow(0px ${(size * 0.035).toFixed(1)}px ${(size * 0.05).toFixed(1)}px rgba(0,0,0,0.85)) drop-shadow(0px 0px ${(size * 0.2).toFixed(1)}px rgba(0,0,0,0.65))`;
  x.strokeStyle = 'rgba(3,5,8,0.92)';
  x.lineWidth = strokeW;
  x.strokeText(text, left, base);
  x.filter = 'none';
  x.fillStyle = color;
  x.fillText(text, left, base);
  x.restore();
  return w;
}
function fitSize(x, text, family, spEm, width) {
  x.font = `100px ${family}`;
  x.letterSpacing = `${spEm * 100}px`;
  return (100 * width) / (x.measureText(text).width - spEm * 100);
}
window.makeThumb = async (t, name, o = {}) => {
  renderFrame(t, { noOverlay: true });
  syncGPU();
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#05070a'; x.fillRect(0, 0, W, H);
  const zoom = o.zoom || 1, dx = o.dx || 0, dy = o.dy || 0;
  x.save();
  x.translate(W / 2 + dx, H / 2 + dy); x.scale(zoom, zoom);
  x.drawImage(canvas, -W / 2, -H / 2);
  x.restore();
  // a band left uncovered at the top (dy > 0) is filled with the frame's own top rows, stretched
  const topCovered = H / 2 + dy - (H / 2) * zoom;
  if (topCovered > 0) x.drawImage(canvas, 0, 0, W, 2, W / 2 + dx - (W / 2) * zoom, 0, W * zoom, topCovered + 1);
  const gEnd = o.gradEnd || 1050;
  const g = x.createLinearGradient(0, 0, 0, gEnd);
  g.addColorStop(0, 'rgba(2,4,8,0.88)'); g.addColorStop(0.5, 'rgba(2,4,8,0.62)'); g.addColorStop(1, 'rgba(2,4,8,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, gEnd);
  const HL = 'rgb(232,199,108)';
  // kicker: gold rule + NORWAY • 1970
  const kBase = o.kicker ?? 352;
  x.save();
  x.fillStyle = HL; x.filter = 'drop-shadow(0px 2px 3px rgba(0,0,0,0.8))';
  x.fillRect(W / 2 - 70, kBase - 74, 140, 5);
  x.restore();
  thumbText(x, 'NORWAY • 1970', 'SemiBold', 50, HL, W / 2, kBase, 0.32, 6);
  // WHO WAS / SHE?
  const s1 = fitSize(x, 'WHO WAS', 'TitleBlack', 0.03, o.w1 || 900);
  const s2 = fitSize(x, 'SHE?', 'TitleBlack', 0.03, o.w2 || 640);
  const b1 = kBase + 40 + s1 * 0.72, b2 = b1 + (o.lineGap || 34) + s2 * 0.72;
  thumbText(x, 'WHO WAS', 'TitleBlack', s1, 'rgb(247,247,244)', W / 2, b1, 0.03, s1 * 0.075);
  thumbText(x, 'SHE?', 'TitleBlack', s2, HL, W / 2, b2, 0.03, s2 * 0.075);
  x.save();
  x.fillStyle = HL; x.filter = 'drop-shadow(0px 2px 4px rgba(0,0,0,0.85))';
  x.fillRect(W / 2 - 95, b2 + 42, 190, 7);
  x.restore();
  log(`thumb ${name}: t=${t} sizes ${s1.toFixed(0)} / ${s2.toFixed(0)} px, text block y ${kBase - 80}-${(b2 + 49).toFixed(0)}`);
  await post(`/preview?name=${name}.png`, await new Promise((r) => c.toBlob(r, 'image/png')));
  await post(`/preview?name=${name}.jpg`, await new Promise((r) => c.toBlob(r, 'image/jpeg', o.q || 0.9)));
};

// per-stage timing of one frame
window.profFrame = async (t) => {
  const r = {};
  let t0 = performance.now();
  const st = frameState(t);
  renderShot(st.a, 'A', t); syncGPU(); r.shot = Math.round(performance.now() - t0);
  t0 = performance.now(); overlay.draw(t); r.overlayDraw = Math.round(performance.now() - t0);
  t0 = performance.now(); uploadOverlay(); syncGPU(); r.upload = Math.round(performance.now() - t0);
  t0 = performance.now(); renderFrame(t); syncGPU(); r.full = Math.round(performance.now() - t0);
  return r;
};

window.bench = async (t, n) => {
  const res = [];
  for (let k = 0; k < n; k++) {
    const t0 = performance.now();
    renderFrame(t + k / FPS);
    syncGPU();
    res.push(Math.round(performance.now() - t0));
  }
  // isolate the scene shader cost
  const st = frameState(t);
  const t1 = performance.now();
  const tg = renderShot(st.a, 'A', t);
  gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb);
  syncGPU();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { floatLinear: FLOAT_LINEAR, ms: res, sceneOnly: Math.round(performance.now() - t1) };
};

window.renderVideo = async (from, to) => {
  const f0 = Math.round(from * FPS), f1 = Math.round(to * FPS);
  const tag = `${String(f0).padStart(4, '0')}_${String(f1).padStart(4, '0')}`;
  const meta = { f0, f1, fps: FPS, width: W, height: H, frames: [], description: null, codec: 'avc1.640028' };
  let parts = [], bytes = 0, first = true;
  const flush = async () => {
    if (!parts.length) return;
    const blob = new Blob(parts);
    parts = []; bytes = 0;
    await post(`/out?name=video_${tag}.bin&append=1`, blob);
  };
  let encErr = null;
  const enc = new VideoEncoder({
    output: (chunk, md) => {
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      if (md && md.decoderConfig && md.decoderConfig.description && !meta.description) {
        meta.description = Array.from(new Uint8Array(md.decoderConfig.description));
      }
      meta.frames.push({ ts: chunk.timestamp, key: chunk.type === 'key', size: buf.length });
      parts.push(buf); bytes += buf.length;
    },
    error: (e) => { encErr = e; log('ENCODER ERROR ' + e.message); },
  });
  const cfg = { codec: meta.codec, width: W, height: H, bitrate: 11_000_000, framerate: FPS, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
  const sup = await VideoEncoder.isConfigSupported(cfg);
  if (!sup.supported) throw new Error('encoder config unsupported');
  enc.configure(cfg);
  const tStart = performance.now();
  for (let f = f0; f < f1; f++) {
    if (encErr) throw encErr;
    renderFrame(f / FPS);
    const vf = new VideoFrame(canvas, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    enc.encode(vf, { keyFrame: (f - f0) % 60 === 0 });
    vf.close();
    while (enc.encodeQueueSize > 2) await new Promise((r) => setTimeout(r, 2));
    if (bytes > 4e6) await flush();
    if ((f - f0) % 30 === 29) {
      const el = (performance.now() - tStart) / 1000;
      const done = f - f0 + 1;
      log(`frame ${f + 1}/${f1}  ${(el / done).toFixed(2)}s/f  eta ${((f1 - f - 1) * el / done / 60).toFixed(1)}min`);
    }
  }
  await enc.flush();
  enc.close();
  await flush();
  await post(`/out?name=video_${tag}.json`, JSON.stringify(meta));
  log(`video segment ${tag} done: ${meta.frames.length} frames`);
};

window.renderAudio = async () => {
  const { renderSoundtrack } = await import('./audio.js');
  await renderSoundtrack(post, log);
};

// ------------------------------------------------------------------ init
(async () => {
  try {
    COMMON = await fetchText('shaders/common.glsl');
    const names = new Set(['heightgen', 'down4', 'blur', 'compose', 'bright', 'final', ...SHOTS.map((s) => s.prog)]);
    for (const n of names) await makeProgram(n);
    await overlay.loadFonts();
    await precomputeTerrain();
    Object.assign(R.tex, await buildTextures(gl, makeTexture));
    gl.finish();
    window.ENGINE_READY = true;
    log(`engine ready (float linear: ${FLOAT_LINEAR})`);
  } catch (e) {
    window.ENGINE_ERROR = String(e && e.stack ? e.stack : e);
  }
})();
