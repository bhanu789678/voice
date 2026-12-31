// MP4 (ISO BMFF) muxer: joins the H.264 segments written by `render.cjs video` and the Opus
// packets from `render.cjs audio` into one faststart MP4 (moov before mdat).
//
//   node mux.cjs <out.mp4> [--no-audio]
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, process.env.OUTDIR || 'out');
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith('--')) || path.join(OUT, 'final.mp4');
const withAudio = !args.includes('--no-audio');

// ------------------------------------------------------------------ box helpers
const u8 = (v) => Buffer.from([v & 255]);
const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); return b; };
const i16 = (v) => { const b = Buffer.alloc(2); b.writeInt16BE(v); return b; };
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; };
const i32 = (v) => { const b = Buffer.alloc(4); b.writeInt32BE(v); return b; };
const zeros = (n) => Buffer.alloc(n);
const str = (s) => Buffer.from(s, 'latin1');
function box(type, ...parts) {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(8 + body.length), str(type), body]);
}
const full = (type, version, flags, ...parts) => box(type, u32(((version & 255) << 24) | (flags & 0xffffff)), ...parts);
const MATRIX = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

// ------------------------------------------------------------------ inputs
function loadVideo() {
  const metas = fs.readdirSync(OUT).filter((f) => /^video_\d{4}_\d{4}\.json$/.test(f)).sort();
  if (!metas.length) throw new Error('no video segments in out/');
  const segs = metas.map((f) => {
    const m = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
    m.data = fs.readFileSync(path.join(OUT, f.replace('.json', '.bin')));
    return m;
  });
  segs.sort((a, b) => a.f0 - b.f0);
  const desc = Buffer.from(segs[0].description);
  const samples = [];
  let expect = segs[0].f0;
  for (const s of segs) {
    if (s.f0 !== expect) throw new Error(`gap in video segments: expected frame ${expect}, got ${s.f0}`);
    if (!Buffer.from(s.description).equals(desc)) throw new Error(`segment ${s.f0} has a different avcC`);
    if (s.frames.length !== s.f1 - s.f0) throw new Error(`segment ${s.f0}: ${s.frames.length} frames, expected ${s.f1 - s.f0}`);
    if (!s.frames[0].key) throw new Error(`segment ${s.f0} does not start with a keyframe`);
    let off = 0;
    for (const fr of s.frames) { samples.push({ data: s.data.subarray(off, off + fr.size), key: fr.key, ts: fr.ts }); off += fr.size; }
    if (off !== s.data.length) throw new Error(`segment ${s.f0}: ${s.data.length - off} stray bytes`);
    expect = s.f1;
  }
  for (let i = 1; i < samples.length; i++) if (samples[i].ts <= samples[i - 1].ts) throw new Error('video timestamps not increasing at ' + i);
  return { desc, samples, fps: segs[0].fps, width: segs[0].width, height: segs[0].height, codec: segs[0].codec, first: segs[0].f0 };
}
function loadAudio() {
  const m = JSON.parse(fs.readFileSync(path.join(OUT, 'audio_opus.json'), 'utf8'));
  const data = fs.readFileSync(path.join(OUT, 'audio_opus.bin'));
  const samples = [];
  let off = 0;
  for (const p of m.packets) { samples.push({ data: data.subarray(off, off + p.size), dur: Math.round((p.dur || 20000) * 48000 / 1e6) }); off += p.size; }
  if (off !== data.length) throw new Error('opus packet sizes do not add up');
  // OpusHead: magic(8) version(1) channels(1) pre-skip(u16le) rate(u32le) gain(s16le) family(1)
  let preSkip = 312, channels = m.channels, inRate = m.sampleRate, gain = 0;
  if (m.description) {
    const h = Buffer.from(m.description);
    if (h.subarray(0, 8).toString('latin1') !== 'OpusHead') throw new Error('unexpected Opus description');
    channels = h[9]; preSkip = h.readUInt16LE(10); inRate = h.readUInt32LE(12); gain = h.readInt16LE(16);
  }
  return { samples, preSkip, channels, inRate, gain, total: m.totalSamples };
}

// ------------------------------------------------------------------ track boxes
function stbl(entry, samples, chunks, tail = []) {
  // time-to-sample, run-length coded
  const runs = [];
  for (const s of samples) {
    const last = runs[runs.length - 1];
    if (last && last[1] === s.dur) last[0]++; else runs.push([1, s.dur]);
  }
  const parts = [full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(runs.length), ...runs.flatMap(([c, d]) => [u32(c), u32(d)]))];
  // sync samples (only needed when some samples are not keyframes)
  if (samples.some((x) => x.key === false)) {
    const idx = [];
    samples.forEach((x, i) => { if (x.key) idx.push(i + 1); });
    parts.push(full('stss', 0, 0, u32(idx.length), ...idx.map(u32)));
  }
  const sc = [];
  chunks.forEach((c, i) => { const last = sc[sc.length - 1]; if (!last || last[1] !== c.count) sc.push([i + 1, c.count]); });
  parts.push(full('stsc', 0, 0, u32(sc.length), ...sc.flatMap(([f, n]) => [u32(f), u32(n), u32(1)])));
  parts.push(full('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((x) => u32(x.data.length))));
  parts.push(full('stco', 0, 0, u32(chunks.length), ...chunks.map((c) => u32(c.offset))));
  return box('stbl', ...parts, ...tail);
}
function trak(id, kind, timescale, mediaDur, movieDur, entry, samples, chunks, opts = {}) {
  const tkhd = full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(movieDur), zeros(8), u16(0), u16(kind === 'soun' ? 1 : 0),
    u16(kind === 'soun' ? 0x0100 : 0), u16(0), MATRIX, u32((opts.width || 0) << 16), u32((opts.height || 0) << 16));
  const mdhd = full('mdhd', 0, 0, u32(0), u32(0), u32(timescale), u32(mediaDur), u16(0x55c4), u16(0));   // language 'und'
  const hdlr = full('hdlr', 0, 0, u32(0), str(kind), zeros(12), str(kind === 'vide' ? 'VideoHandler\0' : 'SoundHandler\0'));
  const mh = kind === 'vide' ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4));
  const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1)));
  const minf = box('minf', mh, dinf, stbl(entry, samples, chunks, opts.extra || []));
  const parts = [tkhd];
  if (opts.edit) parts.push(box('edts', full('elst', 0, 0, u32(1), u32(opts.edit.duration), i32(opts.edit.mediaTime), i16(1), i16(0))));
  parts.push(box('mdia', mdhd, hdlr, minf));
  return box('trak', ...parts);
}
function avc1Entry(v, avgBitrate) {
  const name = Buffer.alloc(32);
  name[0] = 4; name.write('H264', 1, 'latin1');
  return box('avc1', zeros(6), u16(1), u16(0), u16(0), zeros(12), u16(v.width), u16(v.height),
    u32(0x00480000), u32(0x00480000), u32(0), u16(1), name, u16(0x18), i16(-1),
    box('avcC', v.desc),
    box('colr', str('nclx'), u16(1), u16(1), u16(1), u8(0)),   // BT.709, limited range (what Chrome's encoder writes)
    box('pasp', u32(1), u32(1)),
    box('btrt', u32(0), u32(avgBitrate), u32(avgBitrate)));
}
function opusEntry(a) {
  const dOps = box('dOps', u8(0), u8(a.channels), u16(a.preSkip), u32(a.inRate), i16(a.gain), u8(0));
  return box('Opus', zeros(6), u16(1), zeros(8), u16(a.channels), u16(16), u16(0), u16(0), u32(48000 * 65536), dOps);
}

// ------------------------------------------------------------------ build
function build() {
  const v = loadVideo();
  const a = withAudio ? loadAudio() : null;
  const VTS = v.fps * 1000;   // 30000 ticks/s, 1000 per frame
  for (const s of v.samples) s.dur = 1000;
  const vDurSec = v.samples.length / v.fps;
  const movieMs = Math.round(vDurSec * 1000);
  // interleave in half-second chunks
  const vChunks = [], aChunks = [], order = [];
  const perV = Math.round(v.fps / 2);
  for (let i = 0; i < v.samples.length; i += perV) vChunks.push({ first: i, count: Math.min(perV, v.samples.length - i), offset: 0 });
  if (a) for (let i = 0; i < a.samples.length; i += 25) aChunks.push({ first: i, count: Math.min(25, a.samples.length - i), offset: 0 });
  for (let i = 0; i < Math.max(vChunks.length, aChunks.length); i++) {
    if (vChunks[i]) order.push(['v', vChunks[i]]);
    if (aChunks[i]) order.push(['a', aChunks[i]]);
  }
  const vBytes = v.samples.reduce((s, x) => s + x.data.length, 0);
  const avg = Math.round(vBytes * 8 / vDurSec);
  const makeMoov = () => {
    const traks = [trak(1, 'vide', VTS, v.samples.length * 1000, movieMs, avc1Entry(v, avg), v.samples, vChunks, { width: v.width, height: v.height })];
    if (a) {
      const aDur = a.samples.reduce((s, x) => s + x.dur, 0);
      const audioMs = Math.min(movieMs, Math.round(Math.min(a.total, aDur - a.preSkip) / 48));
      const sgpd = full('sgpd', 1, 0, str('roll'), u32(2), u32(1), i16(-4));   // decode 80 ms before a seek point
      const sbgp = full('sbgp', 0, 0, str('roll'), u32(1), u32(a.samples.length), u32(1));
      traks.push(trak(2, 'soun', 48000, aDur, audioMs, opusEntry(a), a.samples, aChunks,
        { edit: { duration: audioMs, mediaTime: a.preSkip }, extra: [sgpd, sbgp] }));
    }
    const mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(movieMs), u32(0x10000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(a ? 3 : 2));
    return box('moov', mvhd, ...traks);
  };
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isom'), str('iso2'), str('avc1'), str('mp41'));
  const moovSize = makeMoov().length;
  let off = ftyp.length + moovSize + 8;
  for (const [k, c] of order) {
    c.offset = off;
    const list = k === 'v' ? v.samples : a.samples;
    for (let i = c.first; i < c.first + c.count; i++) off += list[i].data.length;
  }
  const moov = makeMoov();
  if (moov.length !== moovSize) throw new Error('moov size changed');
  const mdatSize = off - (ftyp.length + moovSize);
  const fd = fs.openSync(target, 'w');
  fs.writeSync(fd, ftyp);
  fs.writeSync(fd, moov);
  fs.writeSync(fd, Buffer.concat([u32(mdatSize), str('mdat')]));
  for (const [k, c] of order) {
    const list = k === 'v' ? v.samples : a.samples;
    for (let i = c.first; i < c.first + c.count; i++) fs.writeSync(fd, list[i].data);
  }
  fs.closeSync(fd);
  const keys = v.samples.filter((s) => s.key).length;
  console.log(`wrote ${target}: ${(off / 1e6).toFixed(1)} MB, video ${v.samples.length} frames (${keys} key) ${vDurSec.toFixed(2)} s at ${(avg / 1e6).toFixed(1)} Mbit/s` +
    (a ? `, opus ${a.samples.length} packets, pre-skip ${a.preSkip}` : ', no audio'));
}

build();
