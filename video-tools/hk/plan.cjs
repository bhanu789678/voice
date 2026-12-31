// Places voice lines on the timeline and builds word-timed caption chunks.
//   node hk/plan.cjs <part>   -> hk/web/plan_<part>.json
'use strict';
const fs = require('fs');
const path = require('path');
const part = process.argv[2];
const S = JSON.parse(fs.readFileSync(path.join(__dirname, `script_${part}.json`), 'utf8'));
// pause BEFORE each line id (s); default 0.32
const GAPS = {
  p1: { start: 0.30, '02': 0.18, '03': 0.55, '04': 0.6, '05': 0.55, '06': 0.3, '07': 0.4, '08': 0.6, '09': 0.45, '10': 0.55, '11': 0.6, '12': 0.4, '13': 0.95, '14': 0.75, tail: 2.6 },
  p2: { start: 0.30, '02': 0.5, '03': 0.35, '04': 0.35, '05': 0.6, '06': 0.6, '07': 0.35, '08': 0.3, '09': 0.55, '10': 0.35, '11': 0.6, '12': 0.6, '13': 0.6, '14': 0.3, tail: 2.6 },
}[part];
const SAYMAP = { '1922': 2, '100': 2 };   // show token -> number of spoken tokens
const norm = (w) => w.replace(/[*…,.?!]/g, '');
const lines = [];
const chunks = [];
let t = GAPS.start;
for (const L of S.lines) {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'vo', `${part}_${L.id}.json`), 'utf8'));
  const a = j.alignment;
  const ch = a.characters;
  // spoken words with start/end
  const sw = [];
  let cur = null;
  for (let i = 0; i < ch.length; i++) {
    if (/\s/.test(ch[i])) { if (cur) { sw.push(cur); cur = null; } continue; }
    if (!cur) cur = { s: a.character_start_times_seconds[i], e: 0, w: '' };
    cur.w += ch[i]; cur.e = a.character_end_times_seconds[i];
  }
  if (cur) sw.push(cur);
  const sp0 = sw[0].s, sp1 = sw[sw.length - 1].e;
  if (lines.length) t += (GAPS[L.id] ?? 0.32);
  const clip = t - sp0;   // file time 0 sits at `clip` on the timeline
  lines.push({ id: L.id, file: `${part}_${L.id}.mp3`, clip: +clip.toFixed(3), t0: +t.toFixed(3), t1: +(clip + sp1).toFixed(3) });
  // show tokens -> spoken word index
  const show = L.show.split(/\s+/);
  let k = 0;
  const toks = show.map((w) => { const o = { w, s: sw[Math.min(k, sw.length - 1)].s + clip }; k += SAYMAP[norm(w)] || 1; return o; });
  if (k !== sw.length) console.warn(`line ${L.id}: ${k} mapped vs ${sw.length} spoken`, sw.map((x) => x.w).join(' '));
  // chunks: break after punctuation or at 4 words
  let c = [];
  const flush = () => { if (!c.length) return; chunks.push({ t: +(c[0].s - 0.05).toFixed(3), text: c.map((x) => x.w).join(' '), wt: c.map((x) => +(x.s - 0.05).toFixed(3)) }); c = []; };
  toks.forEach((tk, i) => {
    c.push(tk);
    const punct = /[.?!…,]\*?$/.test(tk.w);
    const nextLong = toks[i + 1] && c.length >= 3;
    if (punct || c.length >= 4 || (nextLong && c.length >= 3 && /[.?!…]/.test((toks[i + 1] || {}).w || ''))) flush();
  });
  flush();
  chunks[chunks.length - 1].lineEnd = +(clip + sp1).toFixed(3);
  t = clip + sp1;
}
// chunk ends: the last chunk of a line holds to line end + 0.3 (capped before the next chunk)
for (let i = 0; i < chunks.length; i++) {
  const c = chunks[i], n = chunks[i + 1];
  if (c.lineEnd !== undefined) { c.end = +Math.min(c.lineEnd + 0.35, n ? n.t - 0.1 : 1e9).toFixed(3); delete c.lineEnd; }
}
const dur = Math.ceil((t + GAPS.tail) * 30) / 30;
const out = { part, duration: +dur.toFixed(4), frames: Math.round(dur * 30), lines, chunks };
fs.mkdirSync(path.join(__dirname, 'web'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'web', `plan_${part}.json`), JSON.stringify(out, null, 1));
console.log(`${part}: ${dur.toFixed(2)} s, ${out.frames} frames, ${chunks.length} chunks`);
for (const l of lines) console.log(`  ${l.id} ${l.t0.toFixed(2)}-${l.t1.toFixed(2)}`);
