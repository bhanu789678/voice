// Hinterkaifeck renderer: WebGL2 scenes -> composite (cuts, flashes, shake) -> FXAA -> final grade
// with sharpening -> canvas -> WebCodecs H.264.  Page URL: index.html?part=p1
import { Overlay } from './text.js';
import { buildTextures } from './textures.js';

const W = 1080, H = 1920, FPS = 30;
const PART = new URLSearchParams(location.search).get('part') || 'p1';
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
  for (let guard = 0; guard < 12; guard++) {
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
  // "file#N" compiles file.glsl with MODE N (one small program per room)
  const [file, mode] = name.split('#');
  const fsrc = '#version 300 es\n' + (mode !== undefined ? `#define MODE ${mode}\n` : '') + COMMON + '\n' + (await loadShaderSource(file));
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
  if (kind === 'rgba8') tex = makeTexture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  else tex = makeTexture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, texture: tex, w, h };
}
const pool = {};
function target(key, w, h, kind) {
  const k = `${key}_${w}x${h}_${kind || 'rgba16f'}`;
  if (!pool[k]) pool[k] = makeTarget(w, h, kind);
  return pool[k];
}

function draw(name, tgt, uniforms) {
  const p = progs[name];
  if (!p) throw new Error('no program ' + name);
  gl.useProgram(p.prog);
  gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.fb : null);
  const w = tgt ? tgt.w : W, h = tgt ? tgt.h : H;
  gl.viewport(0, 0, w, h);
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

// ------------------------------------------------------------------ timeline
let TL = null;          // { SHOTS, DURATION, camFx(t), flash(t), pictureFade(t), TITLES, END }
const R = { tex: {} };
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// shots are back to back. A shot may set `in`: { type: 'cross'|'dip'|'flash'|'cut', dur }
function frameState(t) {
  const S = TL.SHOTS;
  let i = S.findIndex((s) => t >= s.t0 && t < s.t1);
  if (i < 0) i = t < S[0].t0 ? 0 : S.length - 1;
  const st = { a: i, b: -1, mix: 0, fade: 1, flash: 0 };
  const cur = S[i], nxt = S[i + 1];
  const tin = cur.in || { type: 'cut' }, tout = nxt ? (nxt.in || { type: 'cut' }) : null;
  if (tout && tout.type === 'cross' && t > cur.t1 - tout.dur / 2) { st.b = i + 1; st.mix = smooth((t - (cur.t1 - tout.dur / 2)) / tout.dur); }
  if (tin.type === 'cross' && i > 0 && t < cur.t0 + tin.dur / 2) { st.a = i - 1; st.b = i; st.mix = smooth((t - (cur.t0 - tin.dur / 2)) / tin.dur); }
  if (tin.type === 'dip' && t - cur.t0 < tin.dur / 2) st.fade = Math.min(st.fade, smooth((t - cur.t0) / (tin.dur / 2)));
  if (tout && tout.type === 'dip' && cur.t1 - t < tout.dur / 2) st.fade = Math.min(st.fade, smooth((cur.t1 - t) / (tout.dur / 2)));
  if (tin.type === 'flash') st.flash = Math.max(st.flash, (tin.amt || 1.4) * Math.exp(-(t - cur.t0) * 9));
  return st;
}

function renderShot(idx, slot, t) {
  const shot = TL.SHOTS[idx];
  const sc = shot.scale || 1;
  const w = Math.round(W * sc / 2) * 2, h = Math.round(H * sc / 2) * 2;
  const tgt = target('shot' + slot, w, h);
  const lt = t - shot.t0;
  draw(shot.prog, tgt, Object.assign({ uT: lt, uDur: shot.t1 - shot.t0, uG: t }, shot.uniforms(lt, t, R)));
  return tgt;
}

let overlay = null, overlayTex = null;
function uploadOverlay() {
  if (!overlayTex) overlayTex = { texture: makeTexture(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR) };
  gl.bindTexture(gl.TEXTURE_2D, overlayTex.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, overlay.canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}
function lerpGrade(a, b, m) { const o = {}; for (const k of Object.keys(a)) o[k] = a[k] + (b[k] - a[k]) * m; return o; }

function renderFrame(t, opts = {}) {
  const st = frameState(t);
  const ta = renderShot(st.a, 'A', t);
  const tb = st.b >= 0 ? renderShot(st.b, 'B', t) : ta;
  const comp = target('comp', W, H), aa = target('aa', W, H);
  const fno = Math.round(t * FPS);
  const fx = TL.camFx(t);   // { zoom, sx, sy, rot }
  const flash = Math.max(st.flash, TL.flash(t));
  draw('compose', comp, { uSA: ta, uSB: tb, uA: [st.b >= 0 ? st.mix : 0, st.fade, flash, 0], uB: [fx.sx, fx.sy, fx.zoom, fx.rot || 0] });
  draw('fxaa', aa, { uSrc: comp });
  const b1 = target('bloom1', W / 4, H / 4), b1t = target('bloom1t', W / 4, H / 4);
  const b2 = target('bloom2', W / 8, H / 8), b2t = target('bloom2t', W / 8, H / 8);
  const ga = TL.SHOTS[st.a].grade, gb = st.b >= 0 ? TL.SHOTS[st.b].grade : ga;
  const g = lerpGrade(ga, gb, st.b >= 0 ? st.mix : 0);
  draw('bright', b1, { uSrc: aa, uA: [g.knee, 0, 0, 0] });
  draw('blur', b1t, { uSrc: b1, uA: [4 / W, 0, 1.0, 0] });
  draw('blur', b1, { uSrc: b1t, uA: [0, 4 / H, 1.0, 0] });
  draw('bright', b2, { uSrc: b1, uA: [0.0001, 0, 0, 0] });
  draw('blur', b2t, { uSrc: b2, uA: [8 / W, 0, 1.6, 0] });
  draw('blur', b2, { uSrc: b2t, uA: [0, 8 / H, 1.6, 0] });
  if (opts.noOverlay) { overlay.ctx.clearRect(0, 0, W, H); uploadOverlay(); }
  else { overlay.draw(t); uploadOverlay(); }
  draw('final', null, {
    uScene: aa, uBloom1: b1, uBloom2: b2, uOverlay: overlayTex,
    uA: [g.exposure, g.bloom, g.grain, g.vignette],
    uB: [fno % 977, g.sat, g.warmth, g.contrast],
    uC: [g.ca, g.lift, TL.pictureFade(t), opts.noOverlay ? 0.0 : 1.0],
    uD: [g.cool || 0, g.sharpen ?? 0.55, g.tint || 0, 0],
  });
}

// ------------------------------------------------------------------ IO helpers
async function post(path, body) { const r = await fetch(path, { method: 'POST', body }); if (!r.ok) throw new Error('post failed ' + path); }
const px1 = new Uint8Array(4);
function syncGPU() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); }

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
window.previewFrames = async (times, name) => {
  for (const t of times) {
    const t0 = performance.now();
    renderFrame(t); syncGPU();
    log(`frame t=${t.toFixed(2)} ${(performance.now() - t0).toFixed(0)}ms`);
    await post(`/preview?name=${name}_${t.toFixed(2)}.jpg`, await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92)));
  }
};

// ------------------------------------------------------------------ thumbnail
function thumbText(x, text, family, size, color, cx, base, spEm, strokeW) {
  x.save();
  x.font = `${size}px ${family}`;
  x.letterSpacing = `${(spEm * size).toFixed(1)}px`;
  const w = x.measureText(text).width - spEm * size;
  const left = cx - w / 2;
  x.lineJoin = 'round';
  x.filter = `drop-shadow(0px ${(size * 0.035).toFixed(1)}px ${(size * 0.05).toFixed(1)}px rgba(0,0,0,0.85)) drop-shadow(0px 0px ${(size * 0.2).toFixed(1)}px rgba(0,0,0,0.65))`;
  x.strokeStyle = 'rgba(3,5,8,0.92)'; x.lineWidth = strokeW;
  x.strokeText(text, left, base);
  x.filter = 'none';
  x.fillStyle = color; x.fillText(text, left, base);
  x.restore();
}
function fitSize(x, text, family, spEm, width) {
  x.font = `100px ${family}`; x.letterSpacing = `${spEm * 100}px`;
  return (100 * width) / (x.measureText(text).width - spEm * 100);
}
window.makeThumb = async (t, name, o) => {
  renderFrame(t, { noOverlay: true }); syncGPU();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.drawImage(canvas, 0, 0);
  const g = x.createLinearGradient(0, 0, 0, 1100);
  g.addColorStop(0, 'rgba(2,4,8,0.9)'); g.addColorStop(0.55, 'rgba(2,4,8,0.6)'); g.addColorStop(1, 'rgba(2,4,8,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, 1100);
  const HL = 'rgb(232,199,108)';
  const kBase = o.kicker ?? 360;
  x.save(); x.fillStyle = HL; x.filter = 'drop-shadow(0px 2px 3px rgba(0,0,0,0.8))'; x.fillRect(W / 2 - 70, kBase - 74, 140, 5); x.restore();
  thumbText(x, o.k, 'SemiBold', 50, HL, W / 2, kBase, 0.32, 6);
  const s1 = fitSize(x, o.l1, 'TitleBlack', 0.03, o.w1 || 900), s2 = fitSize(x, o.l2, 'TitleBlack', 0.03, o.w2 || 900);
  const b1 = kBase + 40 + s1 * 0.72, b2 = b1 + 30 + s2 * 0.72;
  thumbText(x, o.l1, 'TitleBlack', s1, 'rgb(247,247,244)', W / 2, b1, 0.03, s1 * 0.075);
  thumbText(x, o.l2, 'TitleBlack', s2, HL, W / 2, b2, 0.03, s2 * 0.075);
  x.save(); x.fillStyle = HL; x.filter = 'drop-shadow(0px 2px 4px rgba(0,0,0,0.85))'; x.fillRect(W / 2 - 95, b2 + 42, 190, 7); x.restore();
  log(`thumb ${name}: text y ${kBase - 80}-${(b2 + 49).toFixed(0)}`);
  await post(`/preview?name=${name}.jpg`, await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)));
};

window.bench = async (t, n) => {
  const res = [];
  for (let k = 0; k < n; k++) { const t0 = performance.now(); renderFrame(t + k / FPS); syncGPU(); res.push(Math.round(performance.now() - t0)); }
  return res;
};

// ------------------------------------------------------------------ video
window.renderVideo = async (from, to, bitrate) => {
  const f0 = Math.max(0, Math.round(from * FPS)), f1 = Math.min(TL.FRAMES, Math.round(to * FPS));
  const tag = `${String(f0).padStart(4, '0')}_${String(f1).padStart(4, '0')}`;
  const meta = { f0, f1, fps: FPS, width: W, height: H, frames: [], description: null, codec: 'avc1.640028' };
  let parts = [], bytes = 0;
  const flush = async () => { if (!parts.length) return; const blob = new Blob(parts); parts = []; bytes = 0; await post(`/out?name=video_${tag}.bin&append=1`, blob); };
  let encErr = null;
  const enc = new VideoEncoder({
    output: (chunk, md) => {
      const buf = new Uint8Array(chunk.byteLength); chunk.copyTo(buf);
      if (md && md.decoderConfig && md.decoderConfig.description && !meta.description) meta.description = Array.from(new Uint8Array(md.decoderConfig.description));
      meta.frames.push({ ts: chunk.timestamp, key: chunk.type === 'key', size: buf.length });
      parts.push(buf); bytes += buf.length;
    },
    error: (e) => { encErr = e; log('ENCODER ERROR ' + e.message); },
  });
  const cfg = { codec: meta.codec, width: W, height: H, bitrate: bitrate || 18_000_000, framerate: FPS, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
  if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error('encoder config unsupported');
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
      const el = (performance.now() - tStart) / 1000, done = f - f0 + 1;
      log(`frame ${f + 1}/${f1}  ${(el / done).toFixed(2)}s/f  eta ${((f1 - f - 1) * el / done / 60).toFixed(1)}min`);
    }
  }
  await enc.flush(); enc.close();
  await flush();
  await post(`/out?name=video_${tag}.json`, JSON.stringify(meta));
  log(`video segment ${tag} done: ${meta.frames.length} frames`);
};

// ------------------------------------------------------------------ init
(async () => {
  try {
    TL = await import(`./timeline_${PART}.js`);
    COMMON = await fetchText('shaders/common.glsl');
    const names = new Set(['compose', 'fxaa', 'bright', 'blur', 'final', ...TL.SHOTS.map((s) => s.prog)]);
    for (const n of names) await makeProgram(n);
    overlay = new Overlay(W, H, { titles: TL.TITLES, label: TL.LABEL, endCard: TL.END });
    await overlay.loadFonts(`plan_${PART}.json`);
    Object.assign(R.tex, await buildTextures(gl, makeTexture));
    // AI stills (web/img/<name>.jpg) as sRGB textures with mipmaps, so shaders read linear light
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const n of new Set(TL.IMAGES || [])) {
      const r = await fetch(`img/${n}.jpg`);
      if (!r.ok) throw new Error('missing image ' + n);
      const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
      const t = makeTexture(bmp.width, bmp.height, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      bmp.close();
      R.tex['img:' + n] = { texture: t };
    }
    gl.finish();
    window.ENGINE_READY = true;
    log(`engine ready: ${PART}, ${TL.SHOTS.length} shots, ${TL.FRAMES} frames`);
  } catch (e) {
    window.ENGINE_ERROR = String(e && e.stack ? e.stack : e);
  }
})();
window.prof = async (t) => {
  const st = frameState(t); const r = {};
  let t0 = performance.now(); renderShot(st.a, 'A', t); syncGPU(); r.shot = Math.round(performance.now() - t0);
  t0 = performance.now(); overlay.draw(t); uploadOverlay(); syncGPU(); r.overlay = Math.round(performance.now() - t0);
  t0 = performance.now(); renderFrame(t); syncGPU(); r.full = Math.round(performance.now() - t0);
  return r;
};
