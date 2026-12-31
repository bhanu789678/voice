// Soundtrack + mix for the Hinterkaifeck Shorts (48 kHz stereo). Runs in headless Chrome (audio.cjs).
// Score: sub drone, dissonant string swells, low piano, heartbeat, synth booms and risers, written here;
// plus ElevenLabs sound effects / drone / music box (hk/sfx) and the voice lines (hk/vo).
import * as D from './audio_dsp.js';
const { SR, midiHz, dbA, clamp, smooth } = D;
const log = (m) => console.log(m);
async function post(path, body) { const r = await fetch(path, { method: 'POST', body }); if (!r.ok) throw new Error('post ' + path); }

let N = 0, DUR = 0;
const S = (t) => Math.round(t * SR);
let seed = 7000;
const newRng = () => D.rng(seed++);

class Bus {
  constructor() { this.L = new Float32Array(N); this.R = new Float32Array(N); }
  add(m, t0, g = 1, pan = 0) {
    const a = (clamp(pan, -1, 1) + 1) * Math.PI / 4, gl = g * Math.cos(a) * Math.SQRT2, gr = g * Math.sin(a) * Math.SQRT2;
    const o = S(t0);
    for (let i = Math.max(0, -o); i < m.length && o + i < N; i++) { this.L[o + i] += m[i] * gl; this.R[o + i] += m[i] * gr; }
  }
  addLR(l, r, t0, g = 1) { const o = S(t0); for (let i = Math.max(0, -o); i < l.length && o + i < N; i++) { this.L[o + i] += l[i] * g; this.R[o + i] += r[i] * g; } }
}

async function decode(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(2, SR, SR);
  const ab = await ctx.decodeAudioData(buf);
  const l = ab.getChannelData(0).slice(), r = (ab.numberOfChannels > 1 ? ab.getChannelData(1) : ab.getChannelData(0)).slice();
  return [l, r];
}
// a clip from a stereo buffer with fades, optionally looped with crossfades to length len
function clip([l, r], len, fin = 0.05, fout = 0.3, from = 0) {
  const n = S(len), L = new Float32Array(n), R = new Float32Array(n);
  const src = l.length - S(from), xf = S(1.0);
  let pos = S(from), w = 0;
  for (let i = 0; i < n; i++) {
    let j = pos + w;
    if (j >= l.length - xf && src > 3 * xf) { w -= (src - xf); j = pos + w; }
    const k = Math.min(l.length - 1, Math.max(0, j));
    L[i] = l[k]; R[i] = r[k];
    w++;
    const t = i / SR;
    const e = Math.min(1, t / Math.max(fin, 1e-4)) * Math.min(1, (len - t) / Math.max(fout, 1e-4));
    L[i] *= Math.max(0, e); R[i] *= Math.max(0, e);
  }
  return [L, R];
}
function envSmooth(n, pts) {
  const e = new Float32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [ta, va] = pts[k], [tb, vb] = pts[Math.min(k + 1, pts.length - 1)];
    e[i] = t <= pts[0][0] ? pts[0][1] : t >= pts[pts.length - 1][0] ? pts[pts.length - 1][1] : va + (vb - va) * smooth((t - ta) / Math.max(1e-6, tb - ta));
  }
  return e;
}
function saw(n, f, ph0 = 0) {
  const out = new Float32Array(n);
  let ph = ph0;
  for (let i = 0; i < n; i++) {
    const dt = (typeof f === 'function' ? f(i) : f) / SR;
    let v = 2 * ph - 1;
    if (ph < dt) { const x = ph / dt; v -= x + x - x * x - 1; } else if (ph > 1 - dt) { const x = (ph - 1) / dt; v -= x * x + x + x + 1; }
    out[i] = v; ph += dt; if (ph >= 1) ph -= 1;
  }
  return out;
}
function smoothRandom(n, rate, r) {
  const step = SR / rate, kv = Array.from({ length: Math.ceil(n / step) + 3 }, () => r()), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / step, k = Math.floor(x), u = x - k; out[i] = kv[k] + (kv[k + 1] - kv[k]) * u * u * (3 - 2 * u); }
  return out;
}

// ------------------------------------------------------------------ score pieces
function subDrone(music, env, rootHz) {
  const parts = [[1, 0.8], [1.003, 0.45], [2, 0.4], [2.997, 0.12], [1.5, 0.1], [4.02, 0.05]];
  const lfo = smoothRandom(N, 0.25, newRng());
  for (let ch = 0; ch < 2; ch++) {
    const out = ch ? music.R : music.L;
    for (const [m, a] of parts) {
      const w = 2 * Math.PI * rootHz * m * (ch ? 1.0015 : 1) / SR;
      let ph = newRng()() * 6.283;
      for (let i = 0; i < N; i++) { out[i] += Math.sin(ph) * a * 0.06 * env[i] * (0.75 + 0.5 * lfo[i]); ph += w; }
    }
  }
}
// dissonant string cluster swell (saw ensemble through a slow filter), t0..t1
function strings(music, hall, notes, t0, t1, amp, cut = 900, att = 1.5, rel = 1.2) {
  const n = S(t1 - t0), L = new Float32Array(n), R = new Float32Array(n);
  for (const m of notes) for (const [det, pan] of [[-8, -0.7], [0, 0], [7, 0.7]]) {
    const vr = 5 + newRng()() * 0.8;
    const f = midiHz(m) * Math.pow(2, det / 1200);
    const s = saw(n, (i) => f * (1 + 0.004 * Math.sin(2 * Math.PI * vr * i / SR)), newRng()());
    const a = (pan + 1) * Math.PI / 4;
    for (let i = 0; i < n; i++) { L[i] += s[i] * Math.cos(a); R[i] += s[i] * Math.sin(a); }
  }
  const lfo = smoothRandom(n, 0.3, newRng());
  const fc = (i) => cut * (0.6 + 0.6 * lfo[i]) * (0.5 + 0.5 * smooth(i / S(att)));
  const yl = D.svf(L, fc, 0.8, 'lp'), yr = D.svf(R, fc, 0.8, 'lp');
  for (let i = 0; i < n; i++) { const t = i / SR; const e = smooth(t / att) * smooth((t1 - t0 - t) / rel) * amp; yl[i] *= e; yr[i] *= e; }
  music.addLR(yl, yr, t0, 1); hall.addLR(yl, yr, t0, 0.5);
}
// high glassy tremolo (bowed-glass / harmonic) for unease
function glass(music, hall, midi, t0, t1, amp) {
  const n = S(t1 - t0), d = new Float32Array(n);
  let ph = 0; const f = midiHz(midi);
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * f * (1 + 0.003 * Math.sin(t * 6.1)) / SR; d[i] = (Math.sin(ph) + 0.3 * Math.sin(2.01 * ph)) * (0.65 + 0.35 * Math.sin(t * 2 * Math.PI * 7)) * smooth(t / 1.2) * smooth((t1 - t0 - t) / 1.0) * amp; }
  music.add(d, t0, 1, 0.3); hall.add(d, t0, 0.9, 0.3);
}
function piano(midi, vel, dur) {
  const r = newRng();
  const f0 = midiHz(midi), n = S(dur), d = new Float32Array(n);
  for (let k = 1; k <= 14; k++) {
    const fk = f0 * k * Math.sqrt(1 + 0.0004 * k * k);
    if (fk > 7000) break;
    const amp = Math.pow(k, -1.25) / (1 + Math.pow(fk / 2200, 2));
    const tau = 3.5 * Math.pow(262 / f0, 0.35) / (1 + 0.45 * (k - 1));
    D.addMode(d, 0, fk, amp * 0.6, tau, r() * 6.283);
    D.addMode(d, 0, fk * 1.0011, amp * 0.4, tau * 0.85, r() * 6.283);
  }
  for (let i = 0; i < n; i++) { const t = i / SR; d[i] *= (1 - Math.exp(-t / 0.002)) * smooth((dur - t) / 0.4); }
  return D.normalizeTo(D.onePoleLP(d, 3200), vel);
}
function boom(len, f0, f1, tau) {
  const r = newRng(), n = S(len), d = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / 0.1)) / SR; d[i] = Math.tanh(2.4 * Math.sin(ph) * (1 - Math.exp(-t / 0.003)) * Math.exp(-t / tau)); }
  const nz = D.svf(D.noise(n, 'pink', r), 600, 0.7, 'lp');
  for (let i = 0; i < n; i++) { const t = i / SR; d[i] += 1.6 * nz[i] * Math.exp(-t / 0.15) * smooth((len - t) / 0.3); }
  return D.normalizeTo(d, 1);
}
function riser(len, lo = 300, hi = 6000) {
  const n = S(len), b = D.svf(D.noise(n, 'pink', newRng()), (i) => lo * Math.pow(hi / lo, Math.pow(i / n, 1.4)), 1.4, 'bp');
  for (let i = 0; i < n; i++) { const u = i / n; b[i] *= Math.pow(u, 2.4) * (1 - smooth((u - 0.985) / 0.015)); }
  return D.normalizeTo(b, 1);
}
const reversed = (d) => { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d[d.length - 1 - i]; return o; };
function thump(f0 = 60, f1 = 40, tau = 0.12) {
  const n = S(0.45), d = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / 0.03)) / SR; d[i] = Math.tanh(1.6 * Math.sin(ph) * (1 - Math.exp(-t / 0.004)) * Math.exp(-t / tau)); }
  return D.normalizeTo(d, 1);
}
function heartbeat(fx, t0, t1, g0, g1, bpm0 = 62, bpm1 = 84) {
  let t = t0;
  while (t < t1) {
    const u = (t - t0) / (t1 - t0);
    const g = dbA(g0 + (g1 - g0) * u);
    fx.add(thump(), t, g, 0); fx.add(thump(52, 36, 0.09), t + 0.27, g * 0.55, 0);
    t += 60 / (bpm0 + (bpm1 - bpm0) * u);
  }
}
function makeIR(len, rt60, damp) {
  const r = newRng(), n = S(len), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const y = D.svf(D.noise(n, 'white', r), (i) => Math.max(400, damp * Math.exp(-i / SR / (rt60 * 0.45))), 0.7, 'lp');
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; d[i] = y[i] * Math.exp(-6.91 * t / rt60) * (1 - Math.exp(-t / 0.015)); }
    let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i];
    const s = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= s;
    out.push(d);
  }
  return out;
}
async function convolve(bus, ir) {
  const ctx = new OfflineAudioContext(2, N + ir[0].length, SR);
  const b = ctx.createBuffer(2, N, SR); b.copyToChannel(bus.L, 0); b.copyToChannel(bus.R, 1);
  const src = ctx.createBufferSource(); src.buffer = b;
  const conv = ctx.createConvolver(); conv.normalize = false;
  const ib = ctx.createBuffer(2, ir[0].length, SR); ib.copyToChannel(ir[0], 0); ib.copyToChannel(ir[1], 1);
  conv.buffer = ib; src.connect(conv); conv.connect(ctx.destination); src.start();
  const o = await ctx.startRendering();
  return [o.getChannelData(0).slice(0, N), o.getChannelData(1).slice(0, N)];
}

// ------------------------------------------------------------------ per-part cue sheets
// sfx: [name, start, length, gain dB, pan, fadeIn, fadeOut, from]
const CUES = {
  p1: {
    root: 36.71,   // D1
    drone: [[0, 0.0], [1.0, 0.8], [6.1, 1.0], [6.2, 0.55], [15, 0.8], [24, 0.9], [36.5, 1.0], [44.8, 1.15], [44.9, 0.0], [45.5, 0.7], [47.7, 1.1], [49.5, 0.9], [49.97, 0]],
    strings: [[[50, 51, 57], 0.4, 6.2, 0.010, 700], [[50, 53, 56], 8.8, 15.0, 0.009, 800], [[62, 63, 69], 17.7, 24.0, 0.006, 1200], [[45, 46, 52], 31.9, 36.5, 0.010, 700],
      [[57, 58, 64, 65], 40.0, 44.85, 0.008, 1400], [[38, 44, 50], 45.4, 49.97, 0.012, 600]],
    glass: [[86, 17.8, 23.9, 0.006], [84, 33.8, 36.4, 0.005]],
    piano: [[0.35, 38, 0.5], [0.35, 50, 0.32], [6.15, 37, 0.6], [6.15, 49, 0.4], [8.8, 50, 0.32], [8.8, 57, 0.22], [11.8, 53, 0.25], [15.0, 44, 0.35], [24.05, 50, 0.28], [24.05, 56, 0.2], [31.95, 49, 0.3], [36.55, 45, 0.35], [36.55, 52, 0.25], [45.4, 38, 0.55], [45.4, 44, 0.4]],
    booms: [[6.15, -7], [44.85, -4], [47.75, -5]],
    heart: [[40.0, 44.8, -22, -13, 60, 92]],
    revSwell: [[6.15, 1.6], [44.85, 1.4], [47.75, 1.2]],
    sfx: [
      ['wind', 0, 15.2, -16, 0, 0.2, 1.0], ['wind', 34.1, 6.0, -18, 0, 0.3, 0.6, 3], ['wind', 45.3, 4.67, -15, 0, 0.3, 0.6, 6],
      ['steps_snow', 0.1, 3.2, -26, 0.2, 0.3, 0.8], ['steps_snow', 36.5, 3.5, -22, -0.2, 0.3, 0.6],
      ['crows', 9.0, 3.5, -30, -0.4, 0.2, 1.0], ['dog', 12.3, 2.5, -31, 0.5, 0.1, 0.8],
      ['impact', 6.15, 3.5, -9, 0, 0, 1.5], ['impact', 44.85, 3.5, -5, 0, 0, 0.6], ['impact', 47.75, 2.2, -7, 0, 0, 1.0],
      ['whoosh', 5.85, 1.5, -15, -0.3, 0, 0.3], ['whoosh', 14.75, 1.5, -17, 0.3, 0, 0.3], ['whoosh', 17.5, 1.5, -18, -0.2, 0, 0.3], ['whoosh', 42.85, 1.5, -17, 0.2, 0, 0.3], ['whoosh', 47.45, 1.5, -14, 0, 0, 0.3],
      ['riser', 2.15, 4.0, -19, 0, 0.5, 0.05], ['riser', 40.85, 4.0, -20, 0, 0.5, 0.05], ['riser', 43.75, 4.0, -22, 0, 0.5, 0.05],
      ['creak_above', 15.6, 4.2, -10, 0, 0.05, 0.6], ['attic', 17.75, 6.3, -18, 0, 0.3, 0.5], ['ladder', 19.85, 2.5, -15, 0.2, 0.05, 0.4],
      ['stove', 24.05, 7.9, -25, -0.3, 0.3, 0.5], ['paper', 24.6, 2.0, -20, 0.1, 0.02, 0.3], ['paper', 27.1, 2.0, -24, -0.1, 0.02, 0.3],
      ['keys', 29.7, 2.0, -17, -0.3, 0.02, 0.4], ['door_creak', 32.15, 3.4, -13, 0, 0.05, 0.5], ['sting', 35.45, 2.0, -21, 0.2, 0.01, 0.6],
      ['barn_door', 34.3, 2.2, -28, -0.5, 0.2, 0.5], ['musicbox', 40.0, 4.85, -17, 0.15, 0.6, 0.15], ['candle_out', 44.45, 1.4, -10, 0, 0.01, 0.2],
      ['drone', 0, 22, -21, 0, 1.0, 1.0], ['drone', 21, 22, -21, 0, 1.0, 1.0], ['drone', 42.0, 2.85, -21, 0, 1.0, 0.05, 3], ['drone', 45.4, 4.57, -18, 0, 0.2, 0.6, 5],
    ],
    silence: [[44.86, 45.35, 0.12]],   // [t0, t1, level] dips everything but the impact
  },
  p2: {
    root: 34.65,   // C#1
    drone: [[0, 0], [0.8, 0.8], [10.3, 1.1], [10.4, 0.6], [15, 0.85], [22, 0.8], [29.3, 1.0], [33.5, 0.7], [42.6, 0.9], [46.9, 1.15], [47.0, 0.0], [47.3, 0.9], [49.27, 0]],
    strings: [[[49, 50, 56], 0.3, 10.4, 0.010, 800], [[61, 62, 68], 12.45, 15.0, 0.006, 1300], [[44, 45, 51], 15.0, 22.0, 0.009, 700],
      [[49, 52, 55, 56], 26.6, 33.4, 0.010, 900], [[42, 49, 50], 37.9, 42.6, 0.009, 700], [[56, 57, 63], 42.6, 47.0, 0.009, 1300], [[37, 43, 49], 47.0, 49.27, 0.012, 600]],
    glass: [[85, 12.5, 15.0, 0.006], [83, 29.3, 33.4, 0.006]],
    piano: [[0.3, 37, 0.5], [0.3, 49, 0.32], [3.9, 44, 0.35], [10.35, 36, 0.6], [10.35, 48, 0.4], [15.0, 42, 0.32], [18.6, 49, 0.25], [18.6, 56, 0.18], [26.6, 45, 0.3], [33.5, 44, 0.3], [37.9, 37, 0.35], [42.6, 49, 0.3], [47.0, 37, 0.55], [47.0, 43, 0.4]],
    booms: [[10.35, -4], [32.4, -7], [41.3, -8], [47.0, -4]],
    heart: [[26.6, 33.4, -21, -13, 64, 90]],
    revSwell: [[10.35, 1.6], [32.4, 1.2], [47.0, 1.4]],
    sfx: [
      ['wind', 0, 7.5, -16, 0, 0.2, 0.6], ['wind', 15.0, 3.7, -18, 0, 0.3, 0.5, 4], ['wind', 18.6, 3.5, -26, 0, 0.2, 0.5, 9], ['wind', 26.6, 2.8, -17, 0, 0.2, 0.3, 2],
      ['wind', 33.5, 4.5, -24, 0, 0.3, 0.6, 6], ['wind', 42.6, 6.67, -15, 0, 0.3, 0.8, 11],
      ['steps_snow', 0.1, 3.5, -26, 0.2, 0.3, 0.6], ['steps_snow', 33.6, 4.2, -22, 0, 0.3, 0.6],
      ['barn_door', 4.1, 3.4, -15, 0.3, 0.1, 0.4], ['impact', 10.35, 3.0, -5, 0, 0, 0.8], ['impact', 32.4, 3.0, -8, 0, 0, 1.0], ['impact', 41.3, 2.2, -9, 0, 0, 0.8], ['impact', 47.0, 2.27, -5, 0, 0, 0.6],
      ['whoosh', 3.6, 1.5, -16, 0.2, 0, 0.3], ['whoosh', 10.65, 1.5, -15, -0.2, 0, 0.3], ['whoosh', 14.7, 1.5, -18, 0.2, 0, 0.3], ['whoosh', 29.0, 1.5, -16, 0, 0, 0.3], ['whoosh', 42.3, 1.5, -17, 0, 0, 0.3],
      ['riser', 6.35, 4.0, -19, 0, 0.5, 0.05], ['riser', 43.0, 4.0, -19, 0, 0.5, 0.05],
      ['door_creak', 11.0, 1.5, -14, 0.2, 0.02, 0.3], ['cradle', 12.45, 2.6, -14, 0, 0.1, 0.4], ['musicbox', 12.45, 2.6, -19, -0.2, 0.3, 0.6, 3],
      ['crows', 18.7, 3.3, -24, 0.4, 0.2, 0.6], ['cattle', 22.05, 2.1, -15, 0, 0.1, 0.4], ['stove', 24.1, 2.5, -26, -0.3, 0.2, 0.3],
      ['sting', 29.35, 2.0, -19, 0.2, 0.01, 0.5], ['creak_above', 30.3, 3.2, -15, 0, 0.1, 0.5], ['door_creak', 35.2, 2.7, -14, 0, 0.05, 0.5], ['dog', 36.0, 1.9, -32, -0.5, 0.1, 0.5],
      ['paper', 38.0, 2.0, -22, 0.1, 0.02, 0.3],
      ['drone', 0, 22, -21, 0, 1.0, 1.0], ['drone', 21, 22, -21, 0, 1.0, 1.0], ['drone', 42.0, 5.0, -21, 0, 1.0, 0.05, 3], ['drone', 47.0, 2.27, -18, 0, 0.1, 0.5, 5],
    ],
    silence: [[10.36, 10.9, 0.15], [46.95, 47.0, 0.2]],
  },
};

window.renderPart = async (part) => {
  const plan = await (await fetch(`plan_${part}.json`)).json();
  DUR = plan.duration; N = S(DUR);
  const C = CUES[part];
  const music = new Bus(), fx = new Bus(), hall = new Bus();
  const t0 = performance.now();
  subDrone(music, envSmooth(N, C.drone), C.root);
  for (const [notes, a, b, amp, cut] of C.strings) strings(music, hall, notes, a, b, amp, cut);
  for (const [m, a, b, amp] of C.glass) glass(music, hall, m, a, b, amp);
  for (const [t, m, v] of C.piano) { const p = piano(m, v * 0.4, 6.0); music.add(p, t, 1, (m % 7) / 10 - 0.3); hall.add(p, t, 0.7, 0); }
  for (const [t, g] of C.booms) { const b = boom(3.5, 70, 28, 1.0); fx.add(b, t, dbA(g), 0); hall.add(b, t, dbA(g) * 0.4, 0); }
  for (const [t, len] of C.revSwell) { const r = reversed(piano(38, 1, len)); fx.add(r, t - len, dbA(-18), 0); hall.add(r, t - len, dbA(-18), 0); const rs = riser(len * 0.8); fx.add(rs, t - len * 0.8, dbA(-24), 0); }
  for (const h of C.heart) heartbeat(fx, ...h);
  log(`score ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  const cache = {};
  for (const [name, st, len, g, pan, fin, fout, from] of C.sfx) {
    if (!cache[name]) cache[name] = await decode(`/sfx/${name}.mp3`);
    const [l, r] = clip(cache[name], len, fin, fout, from || 0);
    const gl = dbA(g);
    const bus = name === 'drone' || name === 'musicbox' ? music : fx;
    if (pan) { const a = (pan + 1) * Math.PI / 4; bus.addLR(Float32Array.from(l, (v, i) => (v * 0.5 + r[i] * 0.5) * Math.cos(a) * Math.SQRT2), Float32Array.from(r, (v, i) => (l[i] * 0.5 + v * 0.5) * Math.sin(a) * Math.SQRT2), st, gl); }
    else bus.addLR(l, r, st, gl);
    if (name !== 'wind' && name !== 'drone' && name !== 'stove') hall.addLR(l, r, st, gl * 0.25);
  }
  const verb = await convolve(hall, makeIR(4.0, 3.2, 5000));
  // bed = music + fx + reverb; silence dips
  const bL = new Float32Array(N), bR = new Float32Array(N);
  const wv = dbA(-8);
  for (let i = 0; i < N; i++) { bL[i] = music.L[i] + fx.L[i] + verb[0][i] * wv; bR[i] = music.R[i] + fx.R[i] + verb[1][i] * wv; }
  for (const [a, b, lev] of C.silence) {
    for (let i = S(a - 0.05); i < S(b + 0.3) && i < N; i++) {
      const t = i / SR;
      const e = 1 - (1 - lev) * smooth((t - (a - 0.05)) / 0.05) * smooth((b + 0.3 - t) / 0.3);
      // keep the impact transient: only dip after 0.12 s
      bL[i] *= e; bR[i] *= e;
    }
  }
  D.highpass(bL, 28); D.highpass(bR, 28);
  // voice
  const V = new Float32Array(N);
  for (const ln of plan.lines) {
    const [l, r] = await decode(`/vo/${ln.file}`);
    const x = Float32Array.from(l, (v, i) => 0.5 * (v + r[i]));
    D.highpass(x, 80);
    const o = S(ln.clip);
    for (let i = 0; i < x.length; i++) { const j = o + i; if (j >= 0 && j < N) V[j] += x[i] * Math.min(1, i / 240, (x.length - 1 - i) / 2400); }
  }
  const vl = D.integratedLUFS(D.loudnessProfile(V, V));
  const gv = dbA(-15 - vl);
  for (let i = 0; i < N; i++) V[i] *= gv;
  const Vr = V.slice();
  D.limit(V, Vr, dbA(-3.5), 2, 60);
  // bed level: integrated bed around -24 LUFS before ducking
  const bl = D.integratedLUFS(D.loudnessProfile(bL, bR));
  const gb = dbA(-23 - bl);
  for (let i = 0; i < N; i++) { bL[i] *= gb; bR[i] *= gb; }
  // ducking from voice activity
  const act = new Float32Array(N);
  {
    const aE = Math.exp(-1 / (0.015 * SR)); let ms = 0;
    for (let i = 0; i < N; i++) { ms = aE * ms + (1 - aE) * V[i] * V[i]; act[i] = 10 * Math.log10(ms + 1e-12) > -40 ? 1 : 0; }
    const look = S(0.04), aA = Math.exp(-1 / (0.05 * SR)), aR = Math.exp(-1 / (0.5 * SR));
    let s = 0;
    for (let i = 0; i < N; i++) { const t = act[Math.min(N - 1, i + look)]; s = t > s ? aA * s + (1 - aA) * t : aR * s + (1 - aR) * t; act[i] = s; }
  }
  const L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i++) { const d = dbA(-6.5 * act[i]); L[i] = bL[i] * d + V[i]; R[i] = bR[i] * d + V[i]; }
  // check voice over bed (short-term), then master
  const pre = D.integratedLUFS(D.loudnessProfile(L, R));
  const g0 = dbA(-14.5 - pre);
  for (let i = 0; i < N; i++) { L[i] *= g0; R[i] *= g0; }
  const lim = D.limit(L, R, dbA(-2.1));
  for (let i = N - S(0.25); i < N; i++) { const e = (N - i) / S(0.25); L[i] *= e; R[i] *= e; }
  const integ = D.integratedLUFS(D.loudnessProfile(L, R));
  const tp = Math.max(D.truePeak(L), D.truePeak(R));
  const vm = Float32Array.from(V, (v) => v * g0);
  const bdL = Float32Array.from(bL, (v, i) => v * dbA(-6.5 * act[i]) * g0), bdR = Float32Array.from(bR, (v, i) => v * dbA(-6.5 * act[i]) * g0);
  // per voice line: loudness of the voice vs the ducked bed over the same span
  let minDiff = 99, at = 0; const diffs = [];
  for (const ln of plan.lines) {
    const a = S(ln.t0), b = S(ln.t1);
    const v = vm.slice(a, b), l = bdL.slice(a, b), r = bdR.slice(a, b);
    const dv = D.integratedLUFS(D.loudnessProfile(v, v)) - D.integratedLUFS(D.loudnessProfile(l, r));
    diffs.push(+dv.toFixed(1));
    if (dv < minDiff) { minDiff = dv; at = ln.id; }
  }
  log('voice over bed per line: ' + diffs.join(' '));
  const rep = { part, duration: DUR, integrated: +integ.toFixed(2), truePeakDb: +(20 * Math.log10(tp)).toFixed(2), limiterDb: +(20 * Math.log10(lim)).toFixed(2), voiceOverBedMinDb: +minDiff.toFixed(1), at };
  log('mix ' + JSON.stringify(rep));
  await post(`/out?name=mix_report.json`, JSON.stringify(rep, null, 1));
  await post(`/out?name=final_mix.wav`, new Blob([D.wav16(L, R, D.rng(3))]));
  await encodeOpus(L, R);
};

async function encodeOpus(L, R) {
  const packets = []; let desc = null, err = null;
  const enc = new AudioEncoder({
    output: (chunk, md) => { const u = new Uint8Array(chunk.byteLength); chunk.copyTo(u); packets.push({ ts: chunk.timestamp, dur: chunk.duration, u }); if (md && md.decoderConfig && md.decoderConfig.description && !desc) desc = Array.from(new Uint8Array(md.decoderConfig.description)); },
    error: (e) => { err = e; },
  });
  enc.configure({ codec: 'opus', sampleRate: SR, numberOfChannels: 2, bitrate: 192000, opus: { frameDuration: 20000, complexity: 10 } });
  const block = 4800, total = N + 2 * block;
  for (let o = 0; o < total; o += block) {
    const data = new Float32Array(block * 2);
    for (let i = 0; i < block; i++) { const j = o + i; data[i] = j < N ? L[j] : 0; data[block + i] = j < N ? R[j] : 0; }
    const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: block, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / SR), data });
    enc.encode(ad); ad.close();
    if (err) throw err;
  }
  await enc.flush(); enc.close();
  await post('/out?name=audio_opus.bin', new Blob(packets.map((p) => p.u)));
  await post('/out?name=audio_opus.json', JSON.stringify({ sampleRate: SR, channels: 2, totalSamples: N, description: desc, packets: packets.map((p) => ({ ts: p.ts, dur: p.dur, size: p.u.length })) }));
  log(`opus ${packets.length} packets`);
}
window.AUDIO_READY = true;
