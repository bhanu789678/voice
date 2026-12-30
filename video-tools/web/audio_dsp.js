// DSP helpers for the soundtrack: deterministic noise, filters, FFT, loudness (BS.1770), WAV.
export const SR = 48000;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbA = (db) => Math.pow(10, db / 20);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// White / pink / brown noise into a Float32Array.
export function noise(n, kind, r) {
  const d = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    } else { br = (br + 0.02 * w) / 1.02; d[i] = br * 3.5; }
  }
  return d;
}

// Zavalishin TPT state-variable filter. fc: number or per-sample function/array. mode: lp|bp|hp
export function svf(x, fc, q, mode = 'lp') {
  const y = new Float32Array(x.length);
  let ic1 = 0, ic2 = 0;
  const k = 1 / q;
  const fcAt = typeof fc === 'number' ? () => fc : typeof fc === 'function' ? fc : (i) => fc[i];
  let g = 0, a1 = 0, a2 = 0, a3 = 0, last = -1;
  for (let i = 0; i < x.length; i++) {
    const f = Math.min(fcAt(i), SR * 0.45);
    if (f !== last) { g = Math.tan(Math.PI * f / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; last = f; }
    const v3 = x[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    y[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return y;
}
export function onePoleLP(x, fc) {
  const a = Math.exp(-2 * Math.PI * fc / SR);
  const y = new Float32Array(x.length);
  let s = 0;
  for (let i = 0; i < x.length; i++) { s = (1 - a) * x[i] + a * s; y[i] = s; }
  return y;
}
export function dcBlock(x) {
  const y = new Float32Array(x.length);
  let xm = 0, ym = 0;
  for (let i = 0; i < x.length; i++) { ym = x[i] - xm + 0.9995 * ym; xm = x[i]; y[i] = ym; }
  return y;
}
export function peak(x) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; }
export function normalizeTo(x, p) { const m = peak(x) || 1; for (let i = 0; i < x.length; i++) x[i] *= p / m; return x; }

// Damped sine partial added into buffer d at sample offset o.
export function addMode(d, o, f, amp, tau, phase = 0) {
  const n = Math.min(d.length - o, Math.round(tau * SR * 7));
  const w = 2 * Math.PI * f / SR;
  const dec = Math.exp(-1 / (tau * SR));
  let e = amp;
  for (let i = 0; i < n; i++) { d[o + i] += e * Math.sin(w * i + phase); e *= dec; }
}

// In-place radix-2 complex FFT.
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ar = re[i + j], ai = im[i + j];
        const br = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const bi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ar + br; im[i + j] = ai + bi;
        re[i + j + len / 2] = ar - br; im[i + j + len / 2] = ai - bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// ITU-R BS.1770-4 K-weighting (48 kHz coefficients), returns filtered copy.
function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
export function kWeight(x) {
  const s1 = biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
  return biquad(s1, 1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621);
}
// Mean-square per 100 ms step of K-weighted stereo, used for all loudness measures.
export function loudnessProfile(L, R) {
  const kl = kWeight(L), kr = kWeight(R);
  const step = SR / 10;
  const n = Math.floor(L.length / step);
  const ms = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    let s = 0;
    for (let i = b * step; i < (b + 1) * step; i++) s += kl[i] * kl[i] + kr[i] * kr[i];
    ms[b] = s / step;
  }
  return ms;   // 100 ms mean squares (sum of channels)
}
const lufs = (ms) => -0.691 + 10 * Math.log10(Math.max(ms, 1e-12));
// window of w steps (100 ms each) ending at step i
function winMS(ms, i, w) { let s = 0, c = 0; for (let k = Math.max(0, i - w + 1); k <= i; k++) { s += ms[k]; c++; } return s / Math.max(c, 1); }
export function integratedLUFS(ms) {
  const blocks = [];
  for (let i = 3; i < ms.length; i++) blocks.push(winMS(ms, i, 4));   // 400 ms, 75 % overlap
  const abs = blocks.filter((b) => lufs(b) > -70);
  if (!abs.length) return -70;
  const m1 = abs.reduce((a, b) => a + b, 0) / abs.length;
  const rel = abs.filter((b) => lufs(b) > lufs(m1) - 10);
  return lufs(rel.reduce((a, b) => a + b, 0) / rel.length);
}
export function shortTerm(ms) { return Array.from(ms, (_, i) => lufs(winMS(ms, i, 30))); }   // 3 s
export function momentary(ms) { return Array.from(ms, (_, i) => lufs(winMS(ms, i, 4))); }    // 400 ms
// Approximate true peak with 4x windowed-sinc oversampling.
export function truePeak(x) {
  const taps = 16, os = 4;
  const kern = [];
  for (let p = 1; p < os; p++) {
    const frac = p / os, k = [];
    for (let j = -taps / 2 + 1; j <= taps / 2; j++) {
      const t = j - frac;
      const sinc = Math.abs(t) < 1e-9 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
      const win = 0.5 + 0.5 * Math.cos(Math.PI * t / (taps / 2));
      k.push(sinc * win);
    }
    kern.push(k);
  }
  let m = peak(x);
  for (let i = taps; i < x.length - taps; i++) {
    if (Math.abs(x[i]) < m * 0.5) continue;
    for (const k of kern) {
      let s = 0;
      for (let j = 0; j < k.length; j++) s += k[j] * x[i - taps / 2 + 1 + j];
      if (Math.abs(s) > m) m = Math.abs(s);
    }
  }
  return m;
}

// Linked stereo peak limiter: the gain needed at each peak is held for +-holdMs (so the gain
// is already down when the peak arrives), released smoothly forward and eased in backward.
export function limit(L, R, ceiling, holdMs = 4, relMs = 150) {
  const n = L.length, h = Math.max(1, Math.round(holdMs * SR / 1000)), w = 2 * h + 1;
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    need[i] = p > ceiling ? ceiling / p : 1;
  }
  // running minimum over [i-h, i+h] (van Herk / Gil-Werman block prefix/suffix minima)
  const pre = new Float32Array(n), suf = new Float32Array(n);
  for (let i = 0; i < n; i++) pre[i] = i % w === 0 ? need[i] : Math.min(pre[i - 1], need[i]);
  for (let i = n - 1; i >= 0; i--) suf[i] = (i % w === w - 1 || i === n - 1) ? need[i] : Math.min(suf[i + 1], need[i]);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = Math.min(suf[Math.max(0, i - h)], pre[Math.min(n - 1, i + h)]);
  const rel = Math.exp(-1 / (relMs * SR / 1000)), att = Math.exp(-1 / (h * 0.7));
  let cur = 1;
  for (let i = 0; i < n; i++) { cur = g[i] < cur ? g[i] : rel * cur + (1 - rel) * g[i]; g[i] = cur; }
  cur = 1;
  for (let i = n - 1; i >= 0; i--) { cur = g[i] < cur ? g[i] : att * cur + (1 - att) * g[i]; g[i] = Math.min(g[i], cur); }
  let red = 1;
  for (let i = 0; i < n; i++) {
    L[i] = clamp(L[i] * g[i], -ceiling, ceiling);
    R[i] = clamp(R[i] * g[i], -ceiling, ceiling);
    red = Math.min(red, g[i]);
  }
  return red;   // deepest gain reduction (linear)
}
// Second-order Butterworth high-pass (bilinear), in place.
export function highpass(x, fc) {
  const w = Math.tan(Math.PI * fc / SR), q = Math.SQRT1_2;
  const nrm = 1 / (1 + w / q + w * w);
  const b0 = nrm, b1 = -2 * nrm, b2 = nrm, a1 = 2 * (w * w - 1) * nrm, a2 = (1 - w / q + w * w) * nrm;
  const y = biquad(x, b0, b1, b2, a1, a2);
  x.set(y);
  return x;
}

// 16-bit PCM WAV with TPDF dither.
export function wav16(L, R, r) {
  const n = L.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (const ch of [L, R]) {
      const s = ch[i] === 0 ? 0 : clamp(Math.round(ch[i] * 32767 + (r() - r())), -32768, 32767);
      v.setInt16(o, s, true); o += 2;
    }
  }
  return buf;
}
