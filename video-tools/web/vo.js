// Voice-over analysis and mixing (see vo.cjs).
import * as D from './audio_dsp.js';

const SR = D.SR;
const log = (m) => console.log(m);
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', body });
  if (!r.ok) throw new Error('post failed ' + path);
}

// decode to mono float at 48 kHz
export async function decodeMono(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(1, SR * 30, SR);
  const ab = await ctx.decodeAudioData(buf);
  const n = ab.length, x = new Float32Array(n);
  for (let c = 0; c < ab.numberOfChannels; c++) {
    const d = ab.getChannelData(c);
    for (let i = 0; i < n; i++) x[i] += d[i] / ab.numberOfChannels;
  }
  return x;
}

const WIN = 480;   // 10 ms
export function envelope(x) {
  const n = Math.floor(x.length / WIN), e = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    let s = 0;
    for (let i = b * WIN; i < (b + 1) * WIN; i++) s += x[i] * x[i];
    e[b] = 10 * Math.log10(s / WIN + 1e-12);
  }
  return e;
}

// speech runs above a threshold relative to the loudest 10 ms, gaps < 60 ms merged
export function speechRuns(e, relDb = 35, floorDb = -55) {
  let mx = -200;
  for (const v of e) mx = Math.max(mx, v);
  const thr = Math.max(floorDb, mx - relDb);
  const runs = [];
  let s = -1;
  for (let i = 0; i <= e.length; i++) {
    const on = i < e.length && e[i] > thr;
    if (on && s < 0) s = i;
    if (!on && s >= 0) { runs.push([s, i]); s = -1; }
  }
  const merged = [];
  for (const r of runs) {
    if (merged.length && r[0] - merged[merged.length - 1][1] < 6) merged[merged.length - 1][1] = r[1];
    else merged.push([...r]);
  }
  return { runs: merged.filter((r) => r[1] - r[0] >= 3), thr, mx };
}

window.analyze = async (files) => {
  const res = [];
  const rows = [];
  for (const f of files) {
    const x = await decodeMono('/voice/' + encodeURIComponent(f));
    const e = envelope(x);
    const { runs, thr, mx } = speechRuns(e);
    const pauses = [];
    for (let k = 1; k < runs.length; k++) {
      const a = runs[k - 1][1], b = runs[k][0];
      if (b - a >= 8) {
        let mn = 0;
        for (let i = a; i < b; i++) mn = Math.min(mn, e[i]);
        pauses.push({ t0: +(a / 100).toFixed(2), t1: +(b / 100).toFixed(2), dur: +((b - a) / 100).toFixed(2), minDb: +mn.toFixed(0) });
      }
    }
    const lu = D.integratedLUFS(D.loudnessProfile(x, x));
    const r = {
      file: f, dur: +(x.length / SR).toFixed(3), start: runs[0][0] / 100, end: runs[runs.length - 1][1] / 100,
      speech: +((runs[runs.length - 1][1] - runs[0][0]) / 100).toFixed(2), thrDb: +thr.toFixed(1), maxDb: +mx.toFixed(1),
      lufsCenter: +lu.toFixed(1), peakDb: +(20 * Math.log10(D.peak(x))).toFixed(1), pauses,
    };
    res.push(r);
    rows.push({ f, e, pauses, start: r.start, end: r.end });
    log(`${f}: ${r.dur}s file, speech ${r.start}-${r.end} (${r.speech}s), ${lu.toFixed(1)} LUFS, peak ${r.peakDb} dBFS, pauses ${pauses.map((p) => `${p.t0}-${p.t1}`).join(' ')}`);
  }
  await post('/out?name=vo_analysis.json', JSON.stringify(res, null, 1));

  // waveform sheet: 160 px per second, pauses shaded
  const pxs = 160, left = 120, rowH = 130, W = left + 10.5 * pxs, H = rows.length * rowH;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
  rows.forEach((r, k) => {
    const y0 = k * rowH;
    g.fillStyle = '#1b1b22'; g.fillRect(left, y0 + 8, W - left, rowH - 16);
    for (const p of r.pauses) { g.fillStyle = 'rgba(220,60,60,0.35)'; g.fillRect(left + p.t0 * pxs, y0 + 8, (p.t1 - p.t0) * pxs, rowH - 16); }
    g.fillStyle = 'rgba(80,200,120,0.25)';
    g.fillRect(left + r.start * pxs - 1, y0 + 8, 2, rowH - 16); g.fillRect(left + r.end * pxs - 1, y0 + 8, 2, rowH - 16);
    g.strokeStyle = '#8cf'; g.beginPath();
    for (let i = 0; i < r.e.length; i++) {
      const v = Math.max(0, (r.e[i] + 70) / 70);
      const xx = left + (i / 100) * pxs, yy = y0 + rowH - 8 - v * (rowH - 16);
      if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    }
    g.stroke();
    g.fillStyle = '#ddd'; g.font = '16px sans-serif';
    g.fillText(r.f, 8, y0 + rowH / 2);
    for (let s = 0; s <= 10; s += 0.5) {
      g.fillStyle = s % 1 === 0 ? '#888' : '#444';
      g.fillRect(left + s * pxs, y0 + rowH - 14, 1, 6);
      if (s % 1 === 0) { g.fillStyle = '#888'; g.font = '12px sans-serif'; g.fillText(String(s), left + s * pxs + 2, y0 + rowH - 16); }
    }
  });
  await post('/preview?name=vo_wave.png', await new Promise((r) => c.toBlob(r, 'image/png')));
};

// ------------------------------------------------------------------ alignment plan
// same syllable model as text.js
function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^\d+$/.test(w)) return w === '1970' ? 5 : w.length;
  const groups = w.replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}
const punctOf = (w) => { const s = w.replace(/\*/g, ''); return /[.?!]$/.test(s) ? '.' : /:$/.test(s) ? ':' : /,$/.test(s) ? ',' : ''; };
const GAP_CAP = { '.': 0.45, ':': 0.55, ',': 0.24, '': 0.18 };
// desired voice onset of each part (keeps the scene / title structure)
const PART_ONSET = [0.58, 8.45, 16.30, 25.40, 34.30, 43.30];
const MIN_GAP = 0.15;
const OLD_TITLE_END = 48.30;

function alignPart(x, chunks) {
  const e = envelope(x);
  let { runs, mx } = speechRuns(e);
  // drop breath / click blips: short and quiet runs become part of the pause
  runs = runs.filter((r) => {
    let pk = -200;
    for (let i = r[0]; i < r[1]; i++) pk = Math.max(pk, e[i]);
    return !(r[1] - r[0] < 12 && pk < mx - 18);
  });
  // merge again across gaps < 80 ms
  const R = [];
  for (const r of runs) {
    if (R.length && r[0] - R[R.length - 1][1] < 8) R[R.length - 1][1] = r[1];
    else R.push([...r]);
  }
  const runsS = R.map(([a, b]) => [a / 100, b / 100]);
  // words
  const words = [];
  chunks.forEach((c, ci) => c.text.split(/\s+/).forEach((w, wi) => words.push({ w, ci, first: wi === 0, s: syllables(w), p: punctOf(w) })));
  const n = words.length, m = runsS.length;
  const wgt = words.map((w, i) => w.s + (w.p || i === n - 1 ? 0.5 : 0));
  const speech = runsS.reduce((s, [a, b]) => s + b - a, 0);
  const rate = speech / wgt.reduce((a, b) => a + b, 0);
  const cum = [0]; wgt.forEach((v) => cum.push(cum[cum.length - 1] + v));
  // DP: run j covers words (i0, i1]
  const INF = 1e9;
  const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(INF));
  const from = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  cost[0][0] = 0;
  for (let j = 1; j <= m; j++) {
    const d = runsS[j - 1][1] - runsS[j - 1][0];
    for (let i1 = j; i1 <= n - (m - j); i1++) {
      for (let i0 = j - 1; i0 < i1; i0++) {
        if (cost[j - 1][i0] >= INF) continue;
        const ex = (cum[i1] - cum[i0]) * rate;
        let c = ((d - ex) / Math.max(0.25, ex)) ** 2;
        if (j < m && !words[i1 - 1].p) c += 0.6;
        const v = cost[j - 1][i0] + c;
        if (v < cost[j][i1]) { cost[j][i1] = v; from[j][i1] = i0; }
      }
    }
  }
  const bounds = [n];
  for (let j = m, i = n; j > 0; j--) { i = from[j][i]; bounds.unshift(i); }
  // word onsets in source time: syllable interpolation inside each run, then snap to an energy dip
  const onset = new Float64Array(n);
  for (let j = 0; j < m; j++) {
    const [a, b] = runsS[j], i0 = bounds[j], i1 = bounds[j + 1];
    const W = cum[i1] - cum[i0];
    let med = [];
    for (let k = Math.round(a * 100); k < Math.round(b * 100); k++) med.push(e[k]);
    med.sort((p, q) => p - q);
    const medDb = med[Math.floor(med.length / 2)] ?? -30;
    for (let i = i0; i < i1; i++) {
      let t = a + ((cum[i] - cum[i0]) / W) * (b - a);
      if (i > i0) {
        let best = -1, bv = 1e9;
        for (let k = Math.round((t - 0.1) * 100); k <= Math.round((t + 0.1) * 100); k++) {
          if (k <= Math.round(a * 100) + 3 || k >= Math.round(b * 100) - 3) continue;
          if (e[k] < bv) { bv = e[k]; best = k; }
        }
        if (best >= 0 && bv < medDb - 5) t = (best + 1) / 100;
        t = Math.max(t, onset[i - 1] + 0.06);
      }
      onset[i] = t;
    }
  }
  // gaps after each run: capped by the punctuation that ends it
  const gaps = [];
  for (let j = 0; j < m - 1; j++) {
    const orig = runsS[j + 1][0] - runsS[j][1];
    const p = words[bounds[j + 1] - 1].p;
    gaps.push({ orig: +orig.toFixed(3), p, keep: +Math.min(orig, GAP_CAP[p]).toFixed(3) });
  }
  // pieces of the source kept, back to back: [s, e) in source seconds
  const pieces = [];
  let s = 0;
  for (let j = 0; j < m; j++) {
    const eEnd = j < m - 1 ? runsS[j][1] + gaps[j].keep / 2 : Math.min(x.length / SR, runsS[j][1] + 0.2);
    pieces.push([s, eEnd]);
    if (j < m - 1) s = runsS[j + 1][0] - gaps[j].keep / 2;
  }
  // map source time inside run j to edited time
  const pieceStart = [0];
  pieces.forEach(([a, b]) => pieceStart.push(pieceStart[pieceStart.length - 1] + (b - a)));
  const runOf = (i) => { for (let j = 0; j < m; j++) if (i < bounds[j + 1]) return j; return m - 1; };
  const edited = (t, j) => pieceStart[j] + (t - pieces[j][0]);
  const wordEd = Array.from(onset, (t, i) => edited(t, runOf(i)));
  const speechStartEd = edited(runsS[0][0], 0), speechEndEd = edited(runsS[m - 1][1], m - 1);
  return { runs: runsS, bounds, gaps, pieces, words, wordEd, speechStartEd, speechEndEd, editedLen: pieceStart[m] };
}

window.plan = async (files) => {
  const cj = await (await fetch('captions_orig.json')).json();
  const parts = [[]];
  cj.chunks.forEach((c) => { parts[parts.length - 1].push(c); if (c.end !== undefined) parts.push([]); });
  parts.pop();
  if (parts.length !== files.length) throw new Error(`${parts.length} caption parts but ${files.length} voice files`);
  const out = { parts: [], chunks: [] };
  let prevEnd = -1;
  const rows = [];
  for (let k = 0; k < parts.length; k++) {
    const x = await decodeMono('/voice/' + encodeURIComponent(files[k]));
    const A = alignPart(x, parts[k]);
    const onsetG = Math.max(PART_ONSET[k], prevEnd + MIN_GAP);
    const shift = onsetG - A.speechStartEd;          // edited time -> global
    const endG = A.speechEndEd + shift;
    prevEnd = endG;
    const wordG = Array.from(A.wordEd, (t) => t + shift);
    // chunks: start = first word onset, word times = onsets, part end = last speech + hold
    const chunkOut = parts[k].map((c, ci) => {
      const idx = A.words.map((w, i) => (w.ci === ci ? i : -1)).filter((i) => i >= 0);
      const o = { t: +(wordG[idx[0]] - 0.06).toFixed(3), text: c.text, wt: idx.map((i) => +(wordG[i] - 0.06).toFixed(3)) };
      return o;
    });
    out.chunks.push(...chunkOut);
    out.parts.push({ file: files[k], onset: +onsetG.toFixed(3), end: +endG.toFixed(3), clipStart: +(shift).toFixed(4), gaps: A.gaps, pieces: A.pieces.map(([a, b]) => [+a.toFixed(4), +b.toFixed(4)]), runs: A.runs, words: A.words.map((w, i) => `${w.w}@${wordG[i].toFixed(2)}`).join(' ') });
    rows.push({ x, A, shift, wordG, k });
    log(`part ${k + 1}: onset ${onsetG.toFixed(2)} end ${endG.toFixed(2)} (window to ${k + 1 < PART_ONSET.length ? PART_ONSET[k + 1] : '-'}) gaps ${A.gaps.map((g) => `${g.p || '_'}${g.orig.toFixed(2)}>${g.keep.toFixed(2)}`).join(' ')}`);
    log(`   runs->words: ${A.runs.map(([a, b], j) => `[${a.toFixed(2)}-${b.toFixed(2)}] ${A.words.slice(A.bounds[j], A.bounds[j + 1]).map((w) => w.w).join(' ')}`).join(' | ')}`);
  }
  // part ends: hold the last chunk of each part until speech end + 0.3 (before the next part)
  let ci = 0;
  for (let k = 0; k < out.parts.length; k++) {
    ci += parts[k].length;
    const last = out.chunks[ci - 1];
    const next = out.chunks[ci];
    let end = out.parts[k].end + 0.3;
    if (next) end = Math.min(end, next.t - 0.12);
    last.end = +end.toFixed(3);
  }
  const titleT = out.parts[out.parts.length - 1].end + 0.12;
  out.endShift = +(titleT - OLD_TITLE_END).toFixed(3);
  out.duration = Math.ceil((50 + out.endShift) * 30 - 1e-6) / 30;
  out.titleT = +titleT.toFixed(3);
  log(`ending: title at ${titleT.toFixed(2)} (shift ${out.endShift.toFixed(2)} s), duration ${out.duration.toFixed(3)} s = ${Math.round(out.duration * 30)} frames`);
  await post('/out?name=vo_plan.json', JSON.stringify(out, null, 1));
  await post('/out?name=captions_new.json', JSON.stringify({ note: cj.note + " 'wt' = word reveal times from the voice-over.", chunks: out.chunks }, null, 1));

  // alignment sheet: edited voice per part on the global timeline window, with word / chunk marks
  const pxs = 150, left = 10, rowH = 150, W = left + 10 * pxs + 20, H = rows.length * rowH;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
  rows.forEach(({ x, A, shift, wordG, k }, r) => {
    const y0 = r * rowH, t0 = Math.floor(out.parts[k].onset) - 0.5;
    const e = envelope(x);
    g.fillStyle = '#1b1b22'; g.fillRect(left, y0 + 6, W - left, rowH - 12);
    // edited envelope: draw each kept piece
    g.strokeStyle = '#8cf'; g.beginPath();
    let first = true;
    A.pieces.forEach(([a, b], j) => {
      const base = A.pieces.slice(0, j).reduce((s, [p, q]) => s + q - p, 0);
      for (let i = Math.round(a * 100); i < Math.round(b * 100) && i < e.length; i++) {
        const tg = base + (i / 100 - a) + shift;
        const xx = left + (tg - t0) * pxs, yy = y0 + rowH - 30 - Math.max(0, (e[i] + 70) / 70) * (rowH - 50);
        if (first) { g.moveTo(xx, yy); first = false; } else g.lineTo(xx, yy);
      }
    });
    g.stroke();
    A.words.forEach((w, i) => {
      const xx = left + (wordG[i] - t0) * pxs;
      g.fillStyle = w.first ? '#ff0' : '#f84';
      g.fillRect(xx, y0 + 8, w.first ? 2 : 1, rowH - 40);
      g.save(); g.translate(xx + 2, y0 + rowH - 6); g.rotate(-0.5);
      g.font = '11px sans-serif'; g.fillStyle = w.first ? '#ff0' : '#fc9'; g.fillText(w.w.replace(/\*/g, ''), 0, 0); g.restore();
    });
    for (let s = Math.ceil(t0); s <= t0 + 10; s++) { g.fillStyle = '#666'; g.fillRect(left + (s - t0) * pxs, y0 + 6, 1, 6); g.font = '11px sans-serif'; g.fillText(String(s), left + (s - t0) * pxs + 2, y0 + 18); }
  });
  await post('/preview?name=vo_align.png', await new Promise((r) => c.toBlob(r, 'image/png')));
};

// ------------------------------------------------------------------ mix
async function decodeStereo(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new OfflineAudioContext(2, SR * 60, SR);
  const ab = await ctx.decodeAudioData(buf);
  return [ab.getChannelData(0).slice(), ab.getChannelData(ab.numberOfChannels > 1 ? 1 : 0).slice()];
}

async function encodeOpus(L, R) {
  const N = L.length;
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
  if (!(await AudioEncoder.isConfigSupported(cfg)).supported) throw new Error('opus config unsupported');
  enc.configure(cfg);
  const block = 4800, total = N + 2 * block;
  for (let o = 0; o < total; o += block) {
    const data = new Float32Array(block * 2);
    for (let i = 0; i < block; i++) { const j = o + i; data[i] = j < N ? L[j] : 0; data[block + i] = j < N ? R[j] : 0; }
    const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: block, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / SR), data });
    enc.encode(ad);
    ad.close();
    if (err) throw err;
  }
  await enc.flush();
  enc.close();
  await post('/out?name=audio_opus.bin', new Blob(packets.map((p) => p.u)));
  await post('/out?name=audio_opus.json', JSON.stringify({ sampleRate: SR, channels: 2, totalSamples: N, description: desc, packets: packets.map((p) => ({ ts: p.ts, dur: p.dur, size: p.u.length })) }));
  return packets.length;
}

// feed-forward RMS compressor, mono, in place
function compress(x, thrDb, ratio, attMs, relMs) {
  const aE = Math.exp(-1 / (0.010 * SR));
  const aA = Math.exp(-1 / (attMs * SR / 1000)), aR = Math.exp(-1 / (relMs * SR / 1000));
  let ms = 0, g = 0;
  let maxRed = 0;
  for (let i = 0; i < x.length; i++) {
    ms = aE * ms + (1 - aE) * x[i] * x[i];
    const lev = 10 * Math.log10(ms + 1e-12);
    const want = -Math.max(0, lev - thrDb) * (1 - 1 / ratio);
    g = want < g ? aA * g + (1 - aA) * want : aR * g + (1 - aR) * want;
    x[i] *= Math.pow(10, g / 20);
    maxRed = Math.min(maxRed, g);
  }
  return maxRed;
}

const VOICE_LUFS = -15.0, MIX_LUFS = -14.5, CEIL_DBTP = -1.5, DUCK_DB = 3.0;

window.mix = async (files) => {
  const plan = await (await fetch('/outfile/vo_plan.json')).json();
  const [bL, bR] = await decodeStereo('/outfile/soundtrack.wav');
  const N = bL.length;
  log(`bed ${(N / SR).toFixed(3)} s, plan duration ${plan.duration.toFixed(3)} s`);
  // voice track: kept pieces of each part, short fades at every cut, placed on the timeline
  const V = new Float32Array(N);
  const fade = Math.round(0.006 * SR);
  for (let k = 0; k < plan.parts.length; k++) {
    const P = plan.parts[k];
    const x = await decodeMono('/voice/' + encodeURIComponent(files[k]));
    D.highpass(x, 75);
    // match the parts to each other before the shared processing
    const gp = D.dbA(-24 - D.integratedLUFS(D.loudnessProfile(x, x)));
    for (let i = 0; i < x.length; i++) x[i] *= gp;
    let dst = P.clipStart;
    for (const [a, b] of P.pieces) {
      const s0 = Math.round(a * SR), s1 = Math.min(x.length, Math.round(b * SR)), o = Math.round(dst * SR);
      const len = s1 - s0;
      for (let i = 0; i < len; i++) {
        const w = Math.min(1, i / fade, (len - 1 - i) / fade);
        const j = o + i;
        if (j >= 0 && j < N) V[j] += x[s0 + i] * Math.max(0, w);
      }
      dst += (s1 - s0) / SR;
    }
  }
  // even out the read: gentle fast compression on the loudest syllables, then loudness, then a voice-only peak limiter
  const eV = Array.from(envelope(V)).filter((v) => v > -50).sort((a, b) => a - b);
  const thr = eV[Math.floor(eV.length * 0.8)];
  const red = compress(V, thr, 2.0, 2, 100);
  const vl = D.integratedLUFS(D.loudnessProfile(V, V));
  const gv = D.dbA(VOICE_LUFS - vl);
  for (let i = 0; i < N; i++) V[i] *= gv;
  const Vr = V.slice();
  const vlim = D.limit(V, Vr, D.dbA(-3.0), 2, 60);
  log(`voice: compressor thr ${thr.toFixed(1)} dBFS max ${red.toFixed(1)} dB, ${vl.toFixed(1)} -> ${VOICE_LUFS} LUFS, voice limiter ${(20 * Math.log10(vlim)).toFixed(1)} dB`);

  // ducking: voice activity (30 ms look-ahead, fast attack, slow release) pulls the bed down by enough
  // to keep the music at least 11 dB under the voice (short-term loudness), never less than DUCK_DB
  const act = new Float32Array(N);
  {
    const aE = Math.exp(-1 / (0.015 * SR));
    let ms = 0;
    for (let i = 0; i < N; i++) { ms = aE * ms + (1 - aE) * V[i] * V[i]; act[i] = 10 * Math.log10(ms + 1e-12) > -42 ? 1 : 0; }
    const look = Math.round(0.03 * SR), aA = Math.exp(-1 / (0.06 * SR)), aR = Math.exp(-1 / (0.45 * SR));
    const sh = new Float32Array(N);
    for (let i = 0; i < N; i++) sh[i] = act[Math.min(N - 1, i + look)];
    let s = 0;
    for (let i = 0; i < N; i++) { const t = sh[i]; s = t > s ? aA * s + (1 - aA) * t : aR * s + (1 - aR) * t; act[i] = s; }
  }
  const stV0 = D.shortTerm(D.loudnessProfile(V, V)), stB0 = D.shortTerm(D.loudnessProfile(bL, bR));
  const need = new Float32Array(stV0.length);
  for (let b = 0; b < need.length; b++) need[b] = stV0[b] > -45 ? Math.min(12, Math.max(DUCK_DB, 11.5 - (stV0[b] - stB0[b]))) : DUCK_DB;
  // short-term is a trailing 3 s window: centre it, then smooth
  const needC = new Float32Array(need.length);
  for (let b = 0; b < need.length; b++) {
    let m = 0;
    for (let k = b; k < Math.min(need.length, b + 30); k++) m = Math.max(m, need[k]);
    needC[b] = m;
  }
  const needS = new Float32Array(need.length);
  for (let b = 0; b < need.length; b++) { let s2 = 0, c = 0; for (let k = Math.max(0, b - 5); k <= Math.min(need.length - 1, b + 5); k++) { s2 += needC[k]; c++; } needS[b] = s2 / c; }
  const duckDb = (i) => { const f = i / (SR / 10); const b = Math.min(needS.length - 1, Math.floor(f)); return needS[b] * act[i]; };
  const L = new Float32Array(N), R = new Float32Array(N);
  const dk = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const d = D.dbA(-duckDb(i));
    dk[i] = d;
    L[i] = bL[i] * d + V[i];
    R[i] = bR[i] * d + V[i];
  }
  // master: loudness, true-peak limiter, keep the silent ending
  const pre = D.integratedLUFS(D.loudnessProfile(L, R));
  const g0 = D.dbA(MIX_LUFS - pre);
  for (let i = 0; i < N; i++) { L[i] *= g0; R[i] *= g0; }
  const lim = D.limit(L, R, D.dbA(CEIL_DBTP - 0.6));
  const silFrom = Math.round((49.0 + plan.endShift) * SR);
  for (let i = silFrom; i < N; i++) { L[i] = 0; R[i] = 0; }
  const ms = D.loudnessProfile(L, R);
  const integ = D.integratedLUFS(ms);
  const tp = Math.max(D.truePeak(L), D.truePeak(R));
  // voice vs music: short-term (3 s) loudness of each, over windows where the voice is talking
  const vmsk = Float32Array.from(V, (v) => v * g0), bdL = Float32Array.from(bL, (v, i) => v * dk[i] * g0), bdR = Float32Array.from(bR, (v, i) => v * dk[i] * g0);
  const stV = D.shortTerm(D.loudnessProfile(vmsk, vmsk)), stB = D.shortTerm(D.loudnessProfile(bdL, bdR));
  let minDiff = 99, at = 0;
  for (let i = 30; i < stV.length; i++) if (stV[i] > -40 && stV[i] - stB[i] < minDiff) { minDiff = stV[i] - stB[i]; at = i / 10; }
  let lastSound = 0;
  for (let i = N - 1; i >= 0; i--) if (Math.abs(L[i]) > 1e-4 || Math.abs(R[i]) > 1e-4) { lastSound = i / SR; break; }
  const rep = { integrated: +integ.toFixed(2), truePeakDb: +(20 * Math.log10(tp)).toFixed(2), limiterDb: +(20 * Math.log10(lim)).toFixed(2), voiceOverMusicMinDb: +minDiff.toFixed(1), at: +at.toFixed(1), lastSound: +lastSound.toFixed(3), duration: +(N / SR).toFixed(3) };
  log(`mix: ${JSON.stringify(rep)}`);
  await post('/out?name=vo_mix_report.json', JSON.stringify(rep, null, 1));
  await post('/out?name=final_mix.wav', new Blob([D.wav16(L, R, D.rng(11))]));
  const np = await encodeOpus(L, R);
  log(`opus: ${np} packets`);
};

window.VO_READY = true;
