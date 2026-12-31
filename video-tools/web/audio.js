// Procedural soundtrack: a dark minimal score in D minor, ambience and foley, synced to the
// picture. Mixed as a bed for voice-over (well under a -14 LUFS narration). 48 kHz stereo.
import * as D from './audio_dsp.js';

const { SR, midiHz, dbA, clamp, smooth } = D;
const DUR = 1541 / 30;   // video length (1541 frames)
const N = Math.round(DUR * SR);
const S = (t) => Math.round(t * SR);
const END_SHIFT = 1.35;   // end card moved to follow the voice-over
const SILENCE_FROM = 49.0 + END_SHIFT;   // the last second is digital silence
const TARGET_LUFS = -24;
const CEIL_DBTP = -2;

let seed = 1000;
const newRng = () => D.rng(seed++);
const R = newRng();
const rr = (a, b) => a + (b - a) * R();

class Bus {
  constructor(name) { this.name = name; this.L = new Float32Array(N); this.R = new Float32Array(N); }
  add(m, t0, g = 1, pan = 0) {
    const a = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
    const gl = g * Math.cos(a), gr = g * Math.sin(a);
    const o = S(t0), i0 = Math.max(0, -o), i1 = Math.min(m.length, N - o);
    for (let i = i0; i < i1; i++) { this.L[o + i] += m[i] * gl; this.R[o + i] += m[i] * gr; }
  }
  addLR(l, r, t0, g = 1) {
    const o = S(t0), i0 = Math.max(0, -o), i1 = Math.min(l.length, N - o);
    for (let i = i0; i < i1; i++) { this.L[o + i] += l[i] * g; this.R[o + i] += r[i] * g; }
  }
  addMoving(m, t0, gain, pan) {
    const o = S(t0), i0 = Math.max(0, -o), i1 = Math.min(m.length, N - o);
    for (let i = i0; i < i1; i++) {
      const a = (clamp(pan[i], -1, 1) + 1) * Math.PI / 4;
      this.L[o + i] += m[i] * gain[i] * Math.cos(a);
      this.R[o + i] += m[i] * gain[i] * Math.sin(a);
    }
  }
}

// ------------------------------------------------------------------ building blocks
// Smoothly interpolated envelope through [time, value] points (times relative to buffer start).
function envSmooth(n, pts, t0 = 0) {
  const e = new Float32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i / SR;
    while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [ta, va] = pts[k], [tb, vb] = pts[Math.min(k + 1, pts.length - 1)];
    const u = tb > ta ? smooth((t - ta) / (tb - ta)) : 1;
    e[i] = t <= pts[0][0] ? pts[0][1] : va + (vb - va) * u;
  }
  return e;
}
// Smooth random curve in [0, 1] with knots at `rate` per second.
function smoothRandom(n, rate, r) {
  const step = SR / rate;
  const kv = Array.from({ length: Math.ceil(n / step) + 3 }, () => r());
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / step, k = Math.floor(x), u = x - k;
    out[i] = kv[k] + (kv[k + 1] - kv[k]) * u * u * (3 - 2 * u);
  }
  return out;
}
// Band-limited sawtooth (polyBLEP); f is Hz or a per-sample function.
function saw(n, f, ph0 = 0) {
  const out = new Float32Array(n);
  let ph = ph0;
  const fn = typeof f === 'function';
  for (let i = 0; i < n; i++) {
    const dt = (fn ? f(i) : f) / SR;
    let v = 2 * ph - 1;
    if (ph < dt) { const x = ph / dt; v -= x + x - x * x - 1; }
    else if (ph > 1 - dt) { const x = (ph - 1) / dt; v -= x * x + x + x + 1; }
    out[i] = v;
    ph += dt;
    if (ph >= 1) ph -= 1;
  }
  return out;
}
function mulEnv(d, fn) { for (let i = 0; i < d.length; i++) d[i] *= fn(i / SR); return d; }
function burst(len, kind, r, fc, q, mode, tau, att = 0.0015) {
  const nz = D.noise(S(len), kind, r);
  const y = fc ? D.svf(nz, fc, q, mode) : nz;
  return mulEnv(y, (t) => (1 - Math.exp(-t / att)) * Math.exp(-t / tau));
}
function addInto(d, src, o, g = 1) {
  for (let i = 0; i < src.length && o + i < d.length; i++) if (o + i >= 0) d[o + i] += src[i] * g;
}

// ------------------------------------------------------------------ score
function padNote(midi, fin0, fin1, fout0, fout1, cut, amp) {
  const s0 = Math.max(0, fin0), s1 = Math.min(DUR, fout1);
  const n = S(s1 - s0);
  const L = new Float32Array(n), Rr = new Float32Array(n);
  const f = midiHz(midi);
  const det = [-7, 0.5, 7.5], pans = [-0.75, 0.05, 0.75];
  for (let v = 0; v < 3; v++) {
    const s = saw(n, f * Math.pow(2, det[v] / 1200), R());
    const a = (pans[v] + 1) * Math.PI / 4, gl = Math.cos(a), gr = Math.sin(a);
    for (let i = 0; i < n; i++) { L[i] += s[i] * gl; Rr[i] += s[i] * gr; }
  }
  const lfo = smoothRandom(n, 0.15, newRng());
  const fc = (i) => cut * (0.68 + 0.42 * lfo[i]);
  const yl = D.svf(L, fc, 0.75, 'lp'), yr = D.svf(Rr, fc, 0.75, 'lp');
  const lowBoost = midi < 40 ? 1.25 : 1;
  for (let i = 0; i < n; i++) {
    const t = s0 + i / SR;
    const e = smooth((t - fin0) / (fin1 - fin0)) * smooth((fout1 - t) / (fout1 - fout0)) * amp * lowBoost;
    yl[i] *= e; yr[i] *= e;
  }
  return { L: yl, R: yr, t: s0 };
}
const CHORDS = [
  // fade-in start/end, fade-out start/end, MIDI notes, low-pass cutoff, level
  [0.3, 3.4, 7.6, 8.8, [38, 45, 50, 53], 460, 1.0],     // Dm
  [7.6, 8.8, 11.4, 12.6, [38, 43, 46, 50], 500, 1.0],   // Gm/D
  [11.4, 12.6, 15.6, 16.8, [38, 45, 53, 57], 540, 1.0], // Dm
  [15.6, 16.8, 19.9, 21.1, [34, 41, 50, 53], 580, 1.0], // Bb
  [19.9, 21.1, 24.6, 25.8, [33, 40, 45, 49], 620, 1.05], // A
  [24.6, 25.8, 28.9, 30.1, [31, 38, 46, 50], 600, 1.05], // Gm
  [28.9, 30.1, 33.5, 34.5, [39, 46, 55], 660, 1.1],     // Eb over the D pedal
  [33.5, 34.5, 37.4, 38.6, [38, 45, 52, 53], 580, 1.1], // Dm(add9)
  [37.4, 38.6, 40.4, 42.2, [33, 40, 46], 460, 1.0],     // A(b9) under the train
  [42.6, 44.4, 48.35 + END_SHIFT, 48.95 + END_SHIFT, [38, 45, 50, 53], 500, 1.0], // Dm
];
function score(music, hallSend) {
  for (const [a, b, c, d, notes, cut, amp] of CHORDS) {
    for (const m of notes) {
      const p = padNote(m, a, b, c, d, cut, 0.042 * amp);
      music.addLR(p.L, p.R, p.t, 1);
      hallSend.addLR(p.L, p.R, p.t, 0.35);
    }
  }
  // sub drone on D with slow beating, present almost throughout
  const env = envSmooth(N, [[0, 0], [0.6, 0.0], [3.5, 1.0], [8, 0.85], [16, 0.9], [25, 1.0], [34, 1.1], [38.6, 0.9], [39.6, 0.5],
    [41.8, 0.6], [43, 1.0], [48.3 + END_SHIFT, 1.05], [48.95 + END_SHIFT, 0]]);
  const parts = [[36.71, 0.8], [36.84, 0.5], [73.42, 0.55], [73.21, 0.35], [110.0, 0.14], [146.83, 0.13], [220.0, 0.05]];
  const lfo = smoothRandom(N, 0.2, newRng());
  for (let ch = 0; ch < 2; ch++) {
    const out = ch === 0 ? music.L : music.R;
    for (const [f0, a] of parts) {
      const f = f0 * (ch === 0 ? 1 : 1.0012);
      const w = 2 * Math.PI * f / SR;
      let ph = R() * 6.283;
      for (let i = 0; i < N; i++) { out[i] += Math.sin(ph) * a * 0.05 * env[i] * (0.8 + 0.4 * lfo[i]); ph += w; }
    }
  }
}
function piano(midi, vel, dur, r) {
  const f0 = midiHz(midi), n = S(dur);
  const d = new Float32Array(n);
  const B = 0.0004;
  for (let k = 1; k <= 16; k++) {
    const fk = f0 * k * Math.sqrt(1 + B * k * k);
    if (fk > 7000) break;
    const amp = Math.pow(k, -1.3) / (1 + Math.pow(fk / 2400, 2));
    const tau = 3.2 * Math.pow(262 / f0, 0.35) / (1 + 0.45 * (k - 1));
    D.addMode(d, 0, fk, amp * 0.6, tau, r() * 6.283);
    D.addMode(d, 0, fk * 1.0009, amp * 0.4, tau * 0.85, r() * 6.283);
  }
  const th = D.svf(D.noise(S(0.03), 'pink', r), 900, 0.7, 'lp');
  for (let i = 0; i < th.length; i++) d[i] += th[i] * 0.4 * Math.exp(-i / SR / 0.006);
  for (let i = 0; i < n; i++) { const t = i / SR; d[i] *= (1 - Math.exp(-t / 0.002)) * smooth((dur - t) / 0.4); }
  return D.normalizeTo(D.onePoleLP(d, 3000), vel);
}
const PIANO = [
  // time, MIDI, level, pan
  [1.1, 69, 0.5, -0.15], [2.35, 65, 0.45, 0.1], [3.6, 64, 0.45, -0.05], [5.1, 62, 0.55, 0.1], [5.1, 50, 0.3, 0.1],
  [8.4, 74, 0.32, 0.2], [8.4, 62, 0.24, 0.2],
  [12.05, 72, 0.28, -0.2], [12.05, 65, 0.2, -0.2],
  [16.4, 70, 0.3, 0.15], [16.4, 58, 0.24, 0.15],
  [20.6, 69, 0.28, -0.15], [20.6, 61, 0.2, -0.15],
  [25.35, 67, 0.3, 0.2], [25.35, 58, 0.22, 0.2],
  [29.6, 70, 0.28, -0.2], [29.6, 63, 0.2, -0.2],
  [34.35, 76, 0.26, 0.1], [34.35, 77, 0.22, -0.1],
  [43.6, 69, 0.5, -0.15], [44.85, 65, 0.45, 0.1], [46.1, 64, 0.45, -0.05], [47.3, 61, 0.5, 0.1],
  [48.3 + END_SHIFT, 62, 0.5, 0.0], [48.3 + END_SHIFT, 50, 0.42, 0.0], [48.3 + END_SHIFT, 38, 0.36, 0.0],
];
function pianoPart(music, hallSend) {
  for (const [t, m, v, pan] of PIANO) {
    const d = piano(m, v * 0.42, t > 48 + END_SHIFT ? 0.7 : 7.0, newRng());
    music.add(d, t, 1, pan);
    hallSend.add(d, t, 0.6, pan);
  }
}

// ------------------------------------------------------------------ hits and risers
function boom(len, f0, f1, tau, noiseAmt, r) {
  const n = S(len), d = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = f1 + (f0 - f1) * Math.exp(-t / 0.12);
    ph += 2 * Math.PI * f / SR;
    d[i] = Math.tanh(2.2 * Math.sin(ph) * (1 - Math.exp(-t / 0.003)) * Math.exp(-t / tau)) / Math.tanh(2.2);
  }
  const nz = D.svf(D.noise(n, 'pink', r), 700, 0.7, 'lp');
  for (let i = 0; i < n; i++) { const t = i / SR; d[i] += noiseAmt * 3 * nz[i] * Math.exp(-t / 0.18) * (1 - Math.exp(-t / 0.002)); }
  const ck = burst(0.02, 'white', r, 3000, 0.7, 'hp', 0.003);
  addInto(d, ck, 0, 0.2);
  for (let i = 0; i < n; i++) d[i] *= smooth((len - i / SR) / 0.3);
  return D.normalizeTo(d, 1);
}
function riser(len, r, lo = 400, hi = 5200) {
  const n = S(len);
  const nz = D.noise(n, 'pink', r);
  const b = D.svf(nz, (i) => lo * Math.pow(hi / lo, Math.pow(i / n, 1.4)), 1.3, 'bp');
  for (let i = 0; i < n; i++) { const u = i / n; b[i] *= Math.pow(u, 2.6) * (1 - smooth((u - 0.988) / 0.012)); }
  return D.normalizeTo(b, 1);
}
function reversed(d) { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d[d.length - 1 - i]; return o; }
function braam(len, notes, r) {
  const n = S(len), mix = new Float32Array(n);
  for (const m of notes) for (const c of [-9, 0, 9]) {
    const s = saw(n, midiHz(m) * Math.pow(2, c / 1200), r());
    for (let i = 0; i < n; i++) mix[i] += s[i] * 0.3;
  }
  const y = D.svf(mix, (i) => { const t = i / SR; return 140 + 1500 * (1 - Math.exp(-t / 0.12)) * Math.exp(-t / 0.7) + 160 * Math.exp(-t / 2); }, 1.1, 'lp');
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    y[i] = Math.tanh(1.8 * y[i] * (1 - Math.exp(-t / 0.04)) * Math.exp(-t / 1.6)) * smooth((len - t) / 0.4);
  }
  return D.normalizeTo(y, 1);
}
function sting(len, notes, r) {
  const n = S(len), mix = new Float32Array(n);
  for (const m of notes) {
    const f = midiHz(m), vp = r() * 6.283, vr = 5.2 + r();
    const s = saw(n, (i) => f * (1 + 0.006 * Math.sin(vp + 2 * Math.PI * vr * i / SR)), r());
    for (let i = 0; i < n; i++) mix[i] += s[i];
  }
  const y = D.svf(D.svf(mix, 1900, 0.9, 'bp'), 300, 0.7, 'hp');
  for (let i = 0; i < n; i++) { const t = i / SR; y[i] *= smooth(t / 0.35) * Math.exp(-Math.max(0, t - 0.35) / 1.1) * smooth((len - t) / 0.3); }
  return D.normalizeTo(y, 1);
}
function hits(fx, hallSend) {
  const put = (d, t, g, wet, pan = 0) => { fx.add(d, t, g, pan); hallSend.add(d, t, g * wet, pan); };
  // opening impact with the flash
  put(boom(4.0, 72, 26, 1.3, 0.55, newRng()), 0.0, dbA(-3), 0.5);
  // IDENTITY ERASED: reversed swell into a hit
  put(riser(1.05, newRng()), 7.3, dbA(-17), 0.4);
  put(reversed(piano(62, 1, 1.0, newRng())), 7.35, dbA(-20), 0.6);
  put(boom(3.0, 62, 30, 0.8, 0.45, newRng()), 8.35, dbA(-8), 0.55);
  // TWO SUITCASES: thud with a metallic ring
  put(riser(0.95, newRng(), 300, 3500), 15.4, dbA(-18), 0.4);
  const th = boom(2.5, 95, 42, 0.35, 0.6, newRng());
  const ring = new Float32Array(S(2.5));
  for (const [f, a, tau] of [[223, 0.5, 0.9], [347, 0.4, 0.7], [512, 0.3, 0.5], [781, 0.2, 0.35]]) D.addMode(ring, 0, f, a, tau, R() * 6.28);
  put(th, 16.35, dbA(-9), 0.45);
  put(D.normalizeTo(ring, 1), 16.35, dbA(-24), 0.7);
  // MULTIPLE NAMES: low brass swell
  put(riser(1.0, newRng(), 250, 3000), 24.3, dbA(-19), 0.4);
  put(braam(3.4, [26, 38, 45], newRng()), 25.3, dbA(-10), 0.45);
  // ESPIONAGE?: hit and a dissonant high string cluster
  put(riser(1.1, newRng()), 33.2, dbA(-16), 0.4);
  put(boom(3.5, 58, 28, 1.0, 0.5, newRng()), 34.3, dbA(-7), 0.55);
  put(sting(3.0, [76, 77, 82], newRng()), 34.3, dbA(-23), 0.7);
  // WHO WAS SHE?: long swell, final hit, then silence
  put(riser(1.4, newRng(), 300, 6000), 46.9 + END_SHIFT, dbA(-15), 0.35);
  put(reversed(piano(50, 1, 1.4, newRng())), 46.9 + END_SHIFT, dbA(-19), 0.6);
  put(boom(0.75, 66, 25, 0.45, 0.6, newRng()), 48.3 + END_SHIFT, dbA(-3), 0.25);
}

// ------------------------------------------------------------------ foley
function modes(len, list, r, trans = 0.4) {
  const d = new Float32Array(S(len));
  for (const [f, a, tau] of list) D.addMode(d, 0, f, a, tau, r() * 6.28);
  addInto(d, burst(0.01, 'white', r, 0, 0, 'lp', 0.0012, 0.0002), 0, trans);
  return d;
}
const tick = (p, r) => D.normalizeTo(modes(0.08, [[2900 * p, 0.5, 0.006], [4700 * p, 0.35, 0.004], [7300 * p, 0.2, 0.003], [1300 * p, 0.25, 0.01]], r), 1);
function snip(r) {
  const d = new Float32Array(S(0.2));
  const slide = D.svf(D.noise(S(0.07), 'white', r), 5200, 2.0, 'bp');
  for (let i = 0; i < slide.length; i++) slide[i] *= smooth(i / slide.length) * 0.6;
  addInto(d, slide, 0);
  addInto(d, modes(0.12, [[3400, 0.5, 0.006], [5600, 0.4, 0.005], [8100, 0.25, 0.003], [900, 0.3, 0.004]], r, 0.6), S(0.068));
  return D.normalizeTo(d, 1);
}
function shutter(r) {
  const d = new Float32Array(S(0.6));
  addInto(d, modes(0.1, [[1100, 0.5, 0.008], [2400, 0.4, 0.006], [3900, 0.3, 0.004], [300, 0.4, 0.012]], r, 0.5), 0);
  addInto(d, modes(0.1, [[1250, 0.4, 0.007], [2700, 0.35, 0.005], [4300, 0.2, 0.004]], r, 0.4), S(0.045), 0.8);
  // film advance: ratcheting whirr
  const wr = D.svf(D.noise(S(0.3), 'white', r), 1800, 1.4, 'bp');
  for (let i = 0; i < wr.length; i++) { const t = i / SR; wr[i] *= (0.5 + 0.5 * Math.sin(2 * Math.PI * 55 * t)) ** 3 * Math.sin(Math.PI * t / 0.3) * 0.5; }
  addInto(d, wr, S(0.16));
  return D.normalizeTo(d, 1);
}
const latch = (f, r) => D.normalizeTo(modes(0.15, [[1500 * f, 0.5, 0.02], [2600 * f, 0.4, 0.014], [4100 * f, 0.3, 0.008], [6200 * f, 0.15, 0.005], [260 * f, 0.45, 0.018]], r, 0.6), 1);
function rustle(len, r, rate = 90, center = 3200) {
  const n = S(len), env = new Float32Array(n);
  // crinkle grains (Poisson) shaping white noise, plus soft friction
  let t = 0;
  while (t < len) {
    t += -Math.log(1 - r()) / rate;
    const o = S(t), a = 0.3 + 0.7 * r(), tau = 0.002 + 0.008 * r();
    for (let i = 0; i < S(tau * 5) && o + i < n; i++) env[o + i] += a * Math.exp(-i / SR / tau);
  }
  const nz = D.noise(n, 'white', r);
  const g = D.svf(nz, center, 0.9, 'bp'), f = D.svf(nz, 1200, 0.7, 'bp');
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = i / n; d[i] = (g[i] * env[i] + f[i] * 0.12) * Math.sin(Math.PI * u) ** 0.6; }
  return D.normalizeTo(d, 1);
}
function cardSlide(r) {
  const n = S(0.75), d = new Float32Array(n);
  const nz = D.noise(n, 'white', r);
  const a = D.svf(nz, 2600, 0.9, 'bp'), b = D.svf(nz, 850, 1.2, 'bp');
  for (let i = 0; i < n; i++) { const t = i / SR, u = t / 0.75; const e = (1 - Math.exp(-t / 0.03)) * (1 - u) ** 2; d[i] = (a[i] * 0.6 + b[i] * 0.35) * e; }
  addInto(d, modes(0.1, [[380, 0.5, 0.02], [860, 0.3, 0.012], [2100, 0.15, 0.006]], r, 0.3), S(0.42), 0.55);
  return D.normalizeTo(d, 1);
}
function pageTurn(r) {
  const len = 1.05, n = S(len), d = new Float32Array(n);
  const rs = rustle(len, r, 140, 3600);
  const air = D.svf(D.noise(n, 'pink', r), 650, 0.7, 'lp');
  for (let i = 0; i < n; i++) { const u = i / n; d[i] = rs[i] * 0.55 + air[i] * 1.6 * Math.sin(Math.PI * u) ** 2; }
  addInto(d, burst(0.09, 'pink', r, 1500, 0.8, 'lp', 0.03, 0.004), S(0.78), 1.0);
  return D.normalizeTo(d, 1);
}
function heelStep(r, wet = 1) {
  const d = new Float32Array(S(0.35));
  const f = 1 + (r() - 0.5) * 0.12;
  addInto(d, modes(0.1, [[1850 * f, 0.5, 0.010], [2900 * f, 0.4, 0.007], [4300 * f, 0.25, 0.005], [640 * f, 0.35, 0.012], [160 * f, 0.6, 0.02]], r, 0.5), 0);
  addInto(d, burst(0.12, 'white', r, 3800, 1.2, 'bp', 0.035, 0.002), 0, 0.35 * wet);
  addInto(d, burst(0.1, 'pink', r, 1400, 0.8, 'lp', 0.018, 0.003), S(0.075), 0.5);
  return D.normalizeTo(d, 1);
}
function drip(r) {
  const n = S(0.15), d = new Float32Array(n);
  const f0 = 1300 + 1300 * r();
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * f0 * (1 + 0.6 * Math.exp(-t / 0.01)) / SR; d[i] = Math.sin(ph) * Math.exp(-t / 0.022) * (1 - Math.exp(-t / 0.0008)); }
  return D.normalizeTo(d, 1);
}
function thump(r, f0 = 62, f1 = 41, tau = 0.13) {
  const n = S(0.5), d = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / 0.03)) / SR; d[i] = Math.tanh(1.6 * Math.sin(ph) * (1 - Math.exp(-t / 0.004)) * Math.exp(-t / tau)); }
  return D.normalizeTo(d, 1);
}
// smoothstep inverse (for the map route timing)
function invSmooth(p) { let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (smooth(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }

function foley(fx, roomSend, hallSend) {
  const put = (d, t, db, pan = 0, room = 0.3, hall = 0) => {
    fx.add(d, t, dbA(db), pan);
    if (room) roomSend.add(d, t, dbA(db) * room, pan);
    if (hall) hallSend.add(d, t, dbA(db) * hall, pan);
  };
  // scene 2: a clock ticking in the evidence room
  for (let k = 0; k < 8; k++) put(tick(k % 2 ? 0.86 : 1, newRng()), 8.5 + k, -26 + (k > 5 ? -2 : 0), 0.35, 0.45);
  put(snip(newRng()), 9.05, -24, -0.1, 0.25);                    // "labels had been cut"
  put(D.normalizeTo(modes(0.05, [[5200, 0.5, 0.003], [7900, 0.3, 0.002]], newRng()), 1), 11.2, -33, 0.1, 0.2);   // tweezers
  put(shutter(newRng()), 13.38, -22, 0.15, 0.3);                 // police camera
  const whine = new Float32Array(S(0.9));
  { let ph = 0; for (let i = 0; i < whine.length; i++) { const t = i / SR; ph += 2 * Math.PI * (2400 + 4200 * t / 0.9) / SR; whine[i] = Math.sin(ph) * Math.sin(Math.PI * t / 0.9) ** 2; } }
  put(whine, 13.55, -48, 0.15, 0.2);
  // scene 3: suitcase latches, then banknotes
  put(latch(1.0, newRng()), 19.25, -22, -0.15, 0.3);
  put(latch(0.93, newRng()), 19.46, -23, 0.15, 0.3);
  put(rustle(0.9, newRng(), 60, 2400), 19.75, -31, 0, 0.3);        // lid and fabric
  put(rustle(0.8, newRng(), 110, 3400), 22.3, -28, -0.1, 0.3);
  put(rustle(0.55, newRng(), 90, 3000), 23.55, -30, 0.1, 0.3);
  // scene 4: four registration cards slide in, a page turns, the route is drawn
  for (let k = 0; k < 4; k++) put(cardSlide(newRng()), 24.9 + 0.62 * k, -26 - k * 0.5, 0.3 - 0.2 * k, 0.3);
  put(pageTurn(newRng()), 28.75, -24, 0.05, 0.3);
  for (let i = 0; i < 7; i++) {
    const lt = 2.85 * invSmooth(clamp((i - 0.2) / 6, 0, 1));
    put(D.normalizeTo(modes(0.06, [[1150, 0.5, 0.006], [2300, 0.3, 0.004]], newRng(), 0.3), 1), 31.0 + lt + 0.04, -32, -0.3 + 0.1 * i, 0.3);
  }
  const scr = D.svf(D.noise(S(2.9), 'white', newRng()), 2600, 1.1, 'bp');
  const am = smoothRandom(scr.length, 14, newRng());
  for (let i = 0; i < scr.length; i++) { const t = i / SR; scr[i] *= am[i] ** 2 * smooth(t / 0.2) * smooth((2.9 - t) / 0.3) * 0.9; }
  put(scr, 31.05, -40, 0, 0.3);
  // heartbeat under the identity clues, slowly rising
  for (let t = 20.8; t < 33.9; t += 0.95) {
    const g = -16 + 7 * smooth((t - 20.8) / 12.5);
    put(thump(newRng()), t, g, 0, 0, 0.15);
    put(thump(newRng(), 55, 38, 0.1), t + 0.28, g - 5, 0, 0, 0.15);
  }
}

// ------------------------------------------------------------------ ambience
function wind(len, r, bright = 1) {
  const n = S(len), out = [new Float32Array(n), new Float32Array(n)];
  for (let ch = 0; ch < 2; ch++) {
    const nz = D.noise(n, 'pink', r);
    const g1 = smoothRandom(n, 0.35, r), g2 = smoothRandom(n, 0.22, r), g3 = smoothRandom(n, 0.5, r);
    const howl = D.svf(nz, (i) => 360 + 420 * g1[i], 5.0, 'bp');
    const howl2 = D.svf(nz, (i) => 760 + 600 * g2[i], 8.0, 'bp');
    const body = D.svf(nz, (i) => 240 + 480 * g3[i] * bright, 0.7, 'lp');
    const hiss = D.svf(nz, 3500, 0.7, 'hp');
    for (let i = 0; i < n; i++) {
      const gust = 0.35 + 0.65 * g3[i] * g3[i];
      out[ch][i] = gust * (body[i] * 0.9 + howl[i] * 0.5 * g1[i] + howl2[i] * 0.25 * g2[i] + hiss[i] * 0.035 * bright);
    }
  }
  return out;
}
function ambience(amb, stationSend) {
  // the valley at the start and the end
  const w1 = wind(8.9, newRng());
  const e1 = (t) => smooth(t / 0.25) * smooth((8.9 - t) / 0.75);
  amb.addLR(mulEnv(w1[0], e1), mulEnv(w1[1], e1), 0, dbA(-8));
  const w2 = wind(6.6, newRng(), 1.2);
  const e2 = (t) => smooth(t / 1.4) * smooth((6.4 - t) / 0.5);
  amb.addLR(mulEnv(w2[0], e2), mulEnv(w2[1], e2), 42.4, dbA(-7));
  // fog swell carrying the cut from the platform to the valley
  const fs = D.svf(D.noise(S(1.6), 'pink', newRng()), (i) => 400 + 1100 * Math.sin(Math.PI * i / S(1.6)), 1.0, 'bp');
  mulEnv(fs, (t) => Math.sin(Math.PI * t / 1.6) ** 2);
  amb.add(D.normalizeTo(fs, 1), 42.2, dbA(-18), 0);
  // indoor room tone for the evidence scenes
  const rt = D.svf(D.noise(S(26.4), 'brown', newRng()), 220, 0.7, 'lp');
  mulEnv(rt, (t) => smooth(t / 0.5) * smooth((26.4 - t) / 0.5));
  amb.add(D.normalizeTo(rt, 1), 7.9, dbA(-33), 0);
  // fluorescent buzz in the luggage room
  const bz = new Float32Array(S(3.5));
  for (const [f, a] of [[100, 0.5], [200, 0.3], [300, 0.25], [400, 0.12], [500, 0.1], [700, 0.05]]) {
    for (let i = 0; i < bz.length; i++) bz[i] += a * Math.sin(2 * Math.PI * f * i / SR);
  }
  mulEnv(bz, (t) => smooth(t / 0.4) * smooth((3.5 - t) / 0.4));
  amb.add(D.normalizeTo(bz, 1), 15.95, dbA(-41), 0.2);
  // station at night: distant town rumble, drizzle, drips
  const len = 9.4, n = S(len);
  const town = [D.svf(D.noise(n, 'brown', newRng()), 260, 0.7, 'lp'), D.svf(D.noise(n, 'brown', newRng()), 260, 0.7, 'lp')];
  const drz = [D.svf(D.noise(n, 'white', newRng()), 5200, 0.6, 'bp'), D.svf(D.noise(n, 'white', newRng()), 5200, 0.6, 'bp')];
  const es = (t) => smooth((t - 0.0) / 0.6) * smooth((len - t) / 1.2);
  const tl = new Float32Array(n), tr = new Float32Array(n);
  const nt = D.peak(town[0]) || 1;
  for (let i = 0; i < n; i++) { const e = es(i / SR); tl[i] = (town[0][i] / nt * 0.5 + drz[0][i] * 0.05) * e; tr[i] = (town[1][i] / nt * 0.5 + drz[1][i] * 0.05) * e; }
  amb.addLR(tl, tr, 33.8, dbA(-17));
  const rd = newRng();
  for (let t = 34.3; t < 42.8; t += 0.35 + rd() * 0.9) {
    const d = drip(rd);
    const pan = rd() * 1.6 - 0.8, g = dbA(-33 - rd() * 8);
    amb.add(d, t, g, pan);
    stationSend.add(d, t, g * 0.8, pan);
  }
}

// ------------------------------------------------------------------ the station: footsteps and the train
function station(st, stationSend) {
  // her heels on wet concrete (heel strikes from the gait phase in timeline.js)
  for (let k = 0; ; k++) {
    const t = 34.0 + (Math.PI / 2 + Math.PI * k - 0.4) / (2 * Math.PI * 0.9);
    if (t > 37.95) break;
    const d = heelStep(newRng());
    const g = dbA(-21 - 1.2 * (t - 34) / 3.9 + (R() - 0.5) * 1.5);
    const pan = (k % 2 ? 0.08 : 0.16);
    st.add(d, t, g, pan);
    stationSend.add(d, t, g * 0.55, pan);
  }
  // across the tracks, walking to the waiting room
  for (let k = 0; k < 3; k++) {
    const t = 37.9 + (Math.PI / 2 + Math.PI * k - 1.3) / (2 * Math.PI * 0.85);
    const d = heelStep(newRng(), 0.6);
    st.add(D.onePoleLP(d, 2500), t, dbA(-33), -0.05);
    stationSend.add(d, t, dbA(-30), -0.05);
  }
  // the train: two cars at 17.5 m/s, front at z = 2.04 at 39.5 s; camera at z = 3.1, 5.3 m from the near rail
  const tE = 39.5, v = 17.5, camZ = 3.1, lat = 5.3, c = 343;
  const t0 = 36.2, t1 = 45.2, n = S(t1 - t0);
  const front = (t) => 2.04 + v * (t - tE);
  const axles = [2.2, 4.7, 14.3, 16.8, 22.0, 24.5, 34.1, 36.6];
  const gRoll = new Float32Array(n), pRoll = new Float32Array(n), gLow = new Float32Array(n), bright = new Float32Array(n);
  const fade = (t) => smooth((t - t0) / 1.5) * smooth((t1 - 0.4 - t) / 2.2);
  for (let i = 0; i < n; i++) {
    const t = t0 + i / SR, fz = front(t);
    let sum = 0, ps = 0, dmin = 1e9;
    for (const u of axles) {
      const dz = fz - u - camZ, d = Math.hypot(lat, dz), g = 1 / d;
      sum += g; ps += g * clamp(-dz / d, -1, 1); dmin = Math.min(dmin, d);
    }
    const zr = fz - 38.8;
    const db = Math.hypot(lat, camZ > fz ? camZ - fz : camZ < zr ? zr - camZ : 0);
    const f = fade(t);
    gRoll[i] = sum * f; pRoll[i] = 0.85 * ps / sum; gLow[i] = f / (db + 2); bright[i] = lat / dmin;
  }
  const roll = D.svf(D.svf(D.noise(n, 'pink', newRng()), 750, 0.55, 'bp'), (i) => 900 + 5200 * bright[i] * bright[i], 0.7, 'lp');
  const nr = D.peak(roll) || 1;
  for (let i = 0; i < n; i++) roll[i] /= nr;
  st.addMoving(roll, t0, Array.from(gRoll, (g) => g * dbA(1)), pRoll);
  stationSend.addMoving(roll, t0, Array.from(gRoll, (g) => g * dbA(-9)), pRoll);
  const low = [D.svf(D.noise(n, 'brown', newRng()), 120, 0.8, 'lp'), D.svf(D.noise(n, 'brown', newRng()), 120, 0.8, 'lp')];
  const nl = D.peak(low[0]) || 1;
  for (let i = 0; i < n; i++) { low[0][i] *= gLow[i] / nl * 2.2; low[1][i] *= gLow[i] / nl * 2.2; }
  st.addLR(low[0], low[1], t0, dbA(-1));
  // wheel clacks at rail joints every 18 m
  for (let j = -3; j <= 4; j++) {
    const zj = 3.0 + 18 * j;
    const dj = Math.hypot(lat, zj - camZ), pan = clamp(-(zj - camZ) / dj, -1, 1) * 0.85;
    for (const u of axles) {
      const tc = tE + (zj + u - 2.04) / v + dj / c;
      if (tc < t0 || tc > t1 - 0.5) continue;
      const r = newRng();
      const ck = modes(0.25, [[900 * (0.95 + 0.1 * r()), 0.4, 0.03], [1900, 0.25, 0.015], [3400, 0.12, 0.008], [72, 0.8, 0.045], [140, 0.5, 0.025]], r, 0.5);
      const g = 2.4 / dj * fade(tc) * dbA(-4);
      st.add(D.normalizeTo(ck, 1), tc, g, pan);
      stationSend.add(D.normalizeTo(ck, 1), tc, g * 0.35, pan);
    }
  }
  // two-tone horn as the front approaches (Doppler from the front's radial speed)
  {
    const h0 = 38.45, hl = 0.85, hn = S(hl);
    const ph = [0, 0];
    const out = new Float32Array(hn), gain = new Float32Array(hn), pan = new Float32Array(hn);
    for (let i = 0; i < hn; i++) {
      const t = h0 + i / SR, fz = front(t), dz = camZ - fz, d = Math.hypot(lat, dz);
      const k = c / (c - v * dz / d);
      let s = 0;
      [349.2, 415.3].forEach((f, q) => {
        ph[q] += f * k * (1 + 0.002 * Math.sin(2 * Math.PI * 5.5 * t + q)) / SR;
        ph[q] -= Math.floor(ph[q]);
        const x = ph[q];
        s += (x < 0.5 ? 4 * x - 1 : 3 - 4 * x) + 0.35 * Math.sin(2 * Math.PI * x * 3);
      });
      const u = i / SR;
      out[i] = s * smooth(u / 0.04) * smooth((hl - u) / 0.09);
      gain[i] = 12 / d;
      pan[i] = clamp(dz / d, -1, 1) * 0.85;
    }
    const hb = D.svf(D.svf(out, 1150, 1.1, 'bp'), 4200, 0.7, 'lp');
    D.normalizeTo(hb, 1);
    st.addMoving(hb, h0, Array.from(gain, (g) => g * dbA(-12)), pan);
    stationSend.addMoving(hb, h0, Array.from(gain, (g) => g * dbA(-16)), pan);
  }
  // traction motor whine from the leading car
  {
    const mn = S(t1 - t0), out = new Float32Array(mn), gain = new Float32Array(mn), pan = new Float32Array(mn);
    let ph = 0;
    for (let i = 0; i < mn; i++) {
      const t = t0 + i / SR, z = front(t) - 9.5, dz = camZ - z, d = Math.hypot(lat, dz);
      const k = c / (c - v * dz / d);
      ph += 2 * Math.PI * 410 * k / SR;
      out[i] = Math.sin(ph) + 0.4 * Math.sin(2 * ph + 0.5) + 0.15 * Math.sin(3 * ph);
      gain[i] = fade(t) * 5 / d;
      pan[i] = clamp(dz / d, -1, 1) * 0.85;
    }
    st.addMoving(out, t0, Array.from(gain, (g) => g * dbA(-30)), pan);
  }
  // air pushed by the cab and the wake behind the last car
  for (const [t, g, pl] of [[tE + (camZ - 2.04) / v - 0.05, -9, 0.6], [tE + (camZ - 2.04 + 38.8) / v, -15, -0.3]]) {
    const len = 0.9, wn = S(len);
    const w = D.svf(D.noise(wn, 'pink', newRng()), (i) => 300 + 2200 * Math.exp(-i / SR / 0.25), 0.8, 'lp');
    mulEnv(w, (x) => smooth(x / 0.05) * Math.exp(-x / 0.3) * smooth((len - x) / 0.2));
    D.normalizeTo(w, 1);
    st.add(w, t, dbA(g), pl);
  }
}

// ------------------------------------------------------------------ reverb
function makeIR(len, rt60, pre, damp, r, early = []) {
  const n = S(len), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const nz = D.noise(n, 'white', r);
    const y = D.svf(nz, (i) => Math.max(400, damp * Math.exp(-i / SR / (rt60 * 0.45))), 0.7, 'lp');
    const o = S(pre);
    const d = new Float32Array(n);
    for (let i = 0; i + o < n; i++) {
      const t = i / SR;
      d[i + o] = y[i] * Math.exp(-6.91 * t / rt60) * (1 - Math.exp(-t / 0.012));
    }
    for (const [et, eg] of early) { const k = S(et + (ch ? 0.0013 : 0)); if (k < n) d[k] += eg * (r() > 0.5 ? 1 : -1); }
    let e = 0;
    for (let i = 0; i < n; i++) e += d[i] * d[i];
    const s = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) d[i] *= s;
    out.push(d);
  }
  return out;
}
async function convolve(bus, ir) {
  const ctx = new OfflineAudioContext(2, N + ir[0].length, SR);
  const src = ctx.createBufferSource();
  const b = ctx.createBuffer(2, N, SR);
  b.copyToChannel(bus.L, 0); b.copyToChannel(bus.R, 1);
  src.buffer = b;
  const conv = ctx.createConvolver();
  conv.normalize = false;
  const ib = ctx.createBuffer(2, ir[0].length, SR);
  ib.copyToChannel(ir[0], 0); ib.copyToChannel(ir[1], 1);
  conv.buffer = ib;
  src.connect(conv);
  conv.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return [out.getChannelData(0).slice(0, N), out.getChannelData(1).slice(0, N)];
}

// ------------------------------------------------------------------ analysis plots
const CUES = [0.0, 8.0, 16.0, 25.0, 34.0, 37.9, 43.0, 49.0 + END_SHIFT];
function spectrogram(L, R, ms, name, post) {
  const W = 1250, H = 400, PH = 200;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H + PH;
  const x = cv.getContext('2d');
  const img = x.createImageData(W, H);
  const nfft = 4096, hop = Math.floor(N / W);
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let col = 0; col < W; col++) {
    const o = col * hop;
    for (let i = 0; i < nfft; i++) {
      const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / nfft);
      re[i] = o + i < N ? 0.5 * (L[o + i] + R[o + i]) * w : 0;
      im[i] = 0;
    }
    D.fft(re, im);
    for (let row = 0; row < H; row++) {
      const f = 20 * Math.pow(1000, 1 - row / (H - 1));
      const bin = Math.min(nfft / 2 - 1, Math.max(1, Math.round(f / SR * nfft)));
      const db = 20 * Math.log10(Math.hypot(re[bin], im[bin]) / (nfft / 4) + 1e-9);
      const v = clamp((db + 100) / 95, 0, 1);
      const p = (row * W + col) * 4;
      img.data[p] = 255 * clamp(v * 1.7, 0, 1);
      img.data[p + 1] = 255 * clamp(v * 1.7 - 0.6, 0, 1);
      img.data[p + 2] = 255 * clamp(0.35 + v * 0.8 - (v > 0.5 ? (v - 0.5) * 1.6 : 0), 0, 1) * (v > 0.02 ? 1 : 0.2);
      img.data[p + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  x.fillStyle = '#111'; x.fillRect(0, H, W, PH);
  x.font = '12px Medium';
  for (const f of [50, 100, 500, 1000, 5000, 10000]) {
    const y = (1 - Math.log(f / 20) / Math.log(1000)) * (H - 1);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(0, y, 8, 1); x.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), 10, y + 4);
  }
  const yL = (l) => H + PH - 10 - clamp((l + 50) / 45, 0, 1) * (PH - 20);
  for (const l of [-40, -30, -24, -20, -14]) { x.fillStyle = l === -24 ? '#555' : '#2a2a2a'; x.fillRect(0, yL(l), W, 1); x.fillStyle = '#888'; x.fillText(String(l), W - 30, yL(l) - 2); }
  const mom = D.momentary(ms), st = D.shortTerm(ms);
  for (const [arr, col] of [[mom, '#e94'], [st, '#4cf']]) {
    x.strokeStyle = col; x.beginPath();
    arr.forEach((l, i) => { const px = (i + 0.5) / arr.length * W; i ? x.lineTo(px, yL(l)) : x.moveTo(px, yL(l)); });
    x.stroke();
  }
  for (const t of CUES) { x.fillStyle = 'rgba(255,255,0,0.6)'; x.fillRect(t / DUR * W, 0, 1, H + PH); x.fillText(t.toFixed(1), t / DUR * W + 3, H + 14); }
  return new Promise((res) => cv.toBlob(async (b) => { await post(`/preview?name=${name}.png`, b); res(); }, 'image/png'));
}

// ------------------------------------------------------------------ encode
async function encodeOpus(L, R, post, log) {
  const packets = [];
  let desc = null, err = null;
  const enc = new AudioEncoder({
    output: (chunk, md) => {
      const u = new Uint8Array(chunk.byteLength);
      chunk.copyTo(u);
      packets.push({ ts: chunk.timestamp, dur: chunk.duration, u });
      if (md && md.decoderConfig && md.decoderConfig.description && !desc) desc = Array.from(new Uint8Array(md.decoderConfig.description));
    },
    error: (e) => { err = e; },
  });
  const cfg = { codec: 'opus', sampleRate: SR, numberOfChannels: 2, bitrate: 192000, opus: { frameDuration: 20000, complexity: 10 } };
  const sup = await AudioEncoder.isConfigSupported(cfg);
  if (!sup.supported) throw new Error('opus config unsupported');
  enc.configure(cfg);
  const block = 4800;
  const total = N + 2 * block;   // trailing silence flushes the encoder look-ahead
  for (let o = 0; o < total; o += block) {
    const data = new Float32Array(block * 2);
    for (let i = 0; i < block; i++) {
      const j = o + i;
      data[i] = j < N ? L[j] : 0;
      data[block + i] = j < N ? R[j] : 0;
    }
    const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: block, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / SR), data });
    enc.encode(ad);
    ad.close();
    if (err) throw err;
  }
  await enc.flush();
  enc.close();
  const blob = new Blob(packets.map((p) => p.u));
  await post('/out?name=audio_opus.bin', blob);
  const meta = { sampleRate: SR, channels: 2, totalSamples: N, description: desc, packets: packets.map((p) => ({ ts: p.ts, dur: p.dur, size: p.u.length })) };
  await post('/out?name=audio_opus.json', JSON.stringify(meta));
  log(`opus: ${packets.length} packets, ${(blob.size / 1024).toFixed(0)} KiB, description ${desc ? desc.length + ' bytes' : 'none'}`);
}

// ------------------------------------------------------------------ main
export async function renderSoundtrack(post, log) {
  const tStart = performance.now();
  const music = new Bus('music'), fx = new Bus('fx'), amb = new Bus('amb'), st = new Bus('station');
  const hallSend = new Bus('hallSend'), roomSend = new Bus('roomSend'), stationSend = new Bus('stationSend');
  score(music, hallSend);
  pianoPart(music, hallSend);
  log(`score ${((performance.now() - tStart) / 1000).toFixed(1)}s`);
  hits(fx, hallSend);
  foley(fx, roomSend, hallSend);
  ambience(amb, stationSend);
  station(st, stationSend);
  log(`sources ${((performance.now() - tStart) / 1000).toFixed(1)}s`);
  const hall = await convolve(hallSend, makeIR(4.5, 3.6, 0.03, 5200, newRng(), [[0.019, 0.25], [0.031, 0.18], [0.047, 0.14]]));
  const room = await convolve(roomSend, makeIR(1.2, 0.6, 0.006, 6500, newRng(), [[0.004, 0.3], [0.009, 0.2], [0.014, 0.15]]));
  const stv = await convolve(stationSend, makeIR(3.0, 2.1, 0.018, 4800, newRng(), [[0.011, 0.3], [0.024, 0.22], [0.037, 0.16]]));
  log(`reverbs ${((performance.now() - tStart) / 1000).toFixed(1)}s`);
  const stems = {
    music: [music.L, music.R], fx: [fx.L, fx.R], amb: [amb.L, amb.R], station: [st.L, st.R],
    hall: hall, room: room, stationVerb: stv,
  };
  const wetGain = { hall: dbA(-9), room: dbA(-3), stationVerb: dbA(-6) };
  const L = new Float32Array(N), Rr = new Float32Array(N);
  const report = {};
  for (const [k, [a, b]] of Object.entries(stems)) {
    const g = wetGain[k] || 1;
    for (let i = 0; i < N; i++) { L[i] += a[i] * g; Rr[i] += b[i] * g; }
    const sa = Float32Array.from(a, (v) => v * g), sb = Float32Array.from(b, (v) => v * g);
    report[k] = D.integratedLUFS(D.loudnessProfile(sa, sb)).toFixed(1);
  }
  D.highpass(L, 26); D.highpass(Rr, 26);
  // loudness to target, then a peak limiter and the silent ending
  let ms = D.loudnessProfile(L, Rr);
  const pre = D.integratedLUFS(ms);
  const g0 = dbA(TARGET_LUFS - pre);
  for (let i = 0; i < N; i++) { L[i] *= g0; Rr[i] *= g0; }
  const red = D.limit(L, Rr, dbA(CEIL_DBTP - 0.6));
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = smooth((SILENCE_FROM - t) / 0.45) * smooth(t / 0.004);
    L[i] *= e; Rr[i] *= e;
    if (t >= SILENCE_FROM) { L[i] = 0; Rr[i] = 0; }
  }
  ms = D.loudnessProfile(L, Rr);
  const integ = D.integratedLUFS(ms);
  const tp = Math.max(D.truePeak(L), D.truePeak(Rr));
  const st3 = D.shortTerm(ms), mom = D.momentary(ms);
  const maxMom = Math.max(...mom), maxSt = Math.max(...st3);
  let tail = 0;
  for (let i = S(SILENCE_FROM); i < N; i++) tail = Math.max(tail, Math.abs(L[i]), Math.abs(Rr[i]));
  log(`stems LUFS ${JSON.stringify(report)}`);
  log(`master: pre ${pre.toFixed(1)} LUFS -> integrated ${integ.toFixed(1)} LUFS, max short-term ${maxSt.toFixed(1)}, max momentary ${maxMom.toFixed(1)}, true peak ${(20 * Math.log10(tp)).toFixed(2)} dBTP, limiter ${(20 * Math.log10(red)).toFixed(2)} dB, tail peak ${tail}`);
  const sec = [];
  for (let s = 0; s < DUR; s += 2) sec.push(`${s}:${st3[Math.min(st3.length - 1, s * 10 + 19)].toFixed(0)}`);
  log(`short-term by 2 s: ${sec.join(' ')}`);
  await spectrogram(L, Rr, ms, 'spectrogram', post);
  await post('/out?name=soundtrack.wav', new Blob([D.wav16(L, Rr, D.rng(5))]));
  await encodeOpus(L, Rr, post, log);
  log(`audio done in ${((performance.now() - tStart) / 1000).toFixed(1)}s`);
}
