// Typography overlay: kinetic captions, chapter titles, reconstruction label.
const FONTS = [
  ['CapBold', 'NotoSans-SemiCondensedExtraBold.ttf'],
  ['TitleBold', 'NotoSans-CondensedExtraBold.ttf'],
  ['TitleBlack', 'NotoSans-CondensedBlack.ttf'],
  ['Light', 'NotoSans-Light.ttf'],
  ['Regular', 'NotoSans-Regular.ttf'],
  ['Medium', 'NotoSans-Medium.ttf'],
  ['SemiBold', 'NotoSans-SemiBold.ttf'],
  ['Italic', 'NotoSans-Italic.ttf'],
  ['LightItalic', 'NotoSans-LightItalic.ttf'],
  ['CondLight', 'NotoSans-CondensedLight.ttf'],
];

let TITLES = [];
const MAIN = { size: 90, font: 'TitleBold', sp1: 0.14 };
const SUB = { size: 38, font: 'SemiBold', sp0: 0.6, sp1: 0.30, dy: 72 };
let LABEL = { t0: 2.5, t1: 1e9, text: 'DRAMATIZED RECONSTRUCTION' };
const HILITE = 'rgb(228, 196, 110)';
// Channel watermark, lower right, on screen for the whole video. It sits inside the area the
// Shorts / Reels / TikTok UI leaves clear: left of the like/comment/share column (right 192 px)
// and above the channel name + title block (bottom ~430 px). The captions end near y 1352.
// Soft white like the captions, with the gold of the title rules as a small accent bar.
const WATERMARK = {
  text: 'Alathic', right: 888, baseline: 1476, size: 42, font: 'SemiBold', spEm: 0.06,
  color: 'rgb(240,241,243)', alpha: 0.85, bar: true,
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { x = clamp01(x); return 1 - Math.pow(1 - x, 3); };
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^\d+$/.test(w)) return w === '1970' ? 5 : w.length;
  const groups = w.replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

function parseChunk(text) {
  const out = [];
  let on = false;
  for (const raw of text.split(/\s+/)) {
    let w = raw;
    let hl = on;
    if (w.startsWith('*')) { hl = true; on = true; w = w.slice(1); }
    if (w.endsWith('*')) { w = w.slice(0, -1); out.push({ w, hl: true }); on = false; continue; }
    if (w.includes('*')) { w = w.replace('*', ''); hl = true; on = false; }
    out.push({ w, hl: hl || on });
  }
  return out;
}

export class Overlay {
  constructor(W, H, cfg = {}) {
    this.W = W; this.H = H;
    if (cfg.titles) TITLES = cfg.titles;
    if (cfg.label) LABEL = cfg.label;
    this.endCard = cfg.endCard || null;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.chunks = [];
    // scratch canvas: a title line is drawn here once (outline + fill), then composited
    // with shadows in a single drawImage so fades stay exact
    this.tmp = document.createElement('canvas');
    this.tmp.width = 2200; this.tmp.height = 480;
    this.tctx = this.tmp.getContext('2d');
  }

  async loadFonts(captionsUrl = 'captions.json') {
    for (const [fam, file] of FONTS) {
      const f = new FontFace(fam, `url(/fonts/${file})`);
      await f.load();
      document.fonts.add(f);
    }
    if (!captionsUrl) return;
    const cj = await (await fetch(captionsUrl)).json();
    const ch = cj.chunks;
    this.chunks = ch.map((c, i) => {
      const words = parseChunk(c.text);
      const next = ch[i + 1];
      const t1 = c.end !== undefined ? c.end : next ? next.t - 0.02 : c.t + 2;
      const syl = words.map((x) => syllables(x.w));
      const total = syl.reduce((a, b) => a + b, 0);
      const span = Math.min((t1 - c.t) * 0.82, total * 0.215);
      let acc = 0;
      words.forEach((x, k) => { x.t = c.wt ? c.wt[k] : c.t + (acc / total) * span; acc += syl[k]; });
      return { t0: c.t, t1, words, last: c.end !== undefined };
    });
  }

  draw(t, parts = { label: true, watermark: true, titles: true, captions: true }) {
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.W, this.H);
    const labelFull = parts.label && t > LABEL.t0 + 0.6 && t < LABEL.t1 - 0.5;
    if (parts.label && parts.watermark && labelFull) {
      if (!this.staticCv) {
        const real = this.ctx;
        this.staticCv = document.createElement('canvas'); this.staticCv.width = this.W; this.staticCv.height = this.H;
        this.ctx = this.staticCv.getContext('2d');
        this.drawLabel(LABEL.t0 + 5); this.drawWatermark();
        this.ctx = real;
      }
      x.drawImage(this.staticCv, 0, 0);
    } else {
      if (parts.label) this.drawLabel(t);
      if (parts.watermark) this.drawWatermark();
    }
    if (parts.titles) {
      for (const tt of TITLES) {
        if (t >= Math.min(tt.t0 - 0.25, tt.scrimIn ?? 1e9) && t <= Math.max(tt.t1, tt.scrimOut ?? -1e9)) this.drawTitle(tt, t);
      }
    }
    if (parts.captions) for (const c of this.chunks) if (this.chunkVisible(c, t)) this.drawChunk(c, t);
    if (parts.titles && this.endCard && t >= this.endCard.t0) this.drawEndCard(t);
  }

  // closing card: big title (white / gold) plus a small follow line with an animated arrow
  drawEndCard(t) {
    const e = this.endCard, x = this.ctx;
    const k = t - e.t0;
    const a = smooth(k / 0.35);
    const fl = k < 0.5 ? (Math.sin(k * 90) > -0.2 ? 1 : 0.35) : 1;   // brief flicker as it lands
    const s1 = e.size || 150;
    const y = e.y || 900;
    const shake = k < 0.3 ? (1 - k / 0.3) * 10 : 0;
    const jx = Math.sin(k * 77) * shake, jy = Math.cos(k * 91) * shake;
    const sc = 1.12 - 0.12 * ease(k / 0.5);
    x.save();
    x.translate(this.W / 2 + jx, y + jy); x.scale(sc, sc); x.translate(-this.W / 2, -y);
    this.fxText(e.main, this.W / 2, y, s1, 'TitleBlack', 'rgb(247,247,244)', 0.04 * s1, a * fl, 0, { strokeW: s1 * 0.06, sb: 8, sy: 4, hb: 40, ha: 0.8 });
    if (e.main2) this.fxText(e.main2, this.W / 2, y + s1 * 1.0, s1, 'TitleBlack', HILITE, 0.04 * s1, a * fl, 0, { strokeW: s1 * 0.06, sb: 8, sy: 4, hb: 40, ha: 0.8 });
    x.restore();
    if (e.sub) {
      const b = smooth((k - 0.7) / 0.4);
      const yy = y + s1 * (e.main2 ? 1.0 : 0) + 120;
      this.fxText(e.sub, this.W / 2, yy, 44, 'SemiBold', 'rgb(240,241,243)', 0.18 * 44, b * 0.95, 0, { strokeW: 4, sb: 4, sy: 2, hb: 16, ha: 0.7 });
      if (e.arrow) {
        const ax = this.W / 2 + 10 * Math.sin(k * 6);
        x.save(); x.globalAlpha = b; x.fillStyle = HILITE; x.filter = 'drop-shadow(0px 2px 4px rgba(0,0,0,0.8))';
        x.beginPath(); const ay = yy + 70; x.moveTo(ax - 30, ay - 22); x.lineTo(ax + 14, ay); x.lineTo(ax - 30, ay + 22); x.lineTo(ax - 20, ay); x.closePath(); x.fill();
        x.restore();
      }
    }
  }

  chunkVisible(c, t, pad = 0) { return t >= c.t0 - pad && t < c.t1 + (c.last ? 0.18 : 0.08) + pad; }

  drawLabel(t) {
    if (t < LABEL.t0 || t > LABEL.t1) return;
    const a = smooth((t - LABEL.t0) / 0.5) * smooth((LABEL.t1 - t) / 0.4) * 0.78;
    if (a <= 0) return;
    const x = this.ctx;
    x.save();
    x.globalAlpha = a;
    x.font = '500 21px Medium';
    x.letterSpacing = '4px';
    const tw = x.measureText(LABEL.text).width;
    const px = 58, py = 196, padX = 16, h = 40;
    x.fillStyle = 'rgba(0,0,0,0.28)';
    x.fillRect(px, py, tw + padX * 2 + 18, h);
    x.strokeStyle = 'rgba(255,255,255,0.55)';
    x.lineWidth = 1.5;
    x.strokeRect(px + 0.75, py + 0.75, tw + padX * 2 + 18 - 1.5, h - 1.5);
    x.fillStyle = 'rgba(214, 72, 60, 0.95)';
    x.beginPath(); x.arc(px + padX + 4, py + h / 2, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.textBaseline = 'middle';
    x.fillText(LABEL.text, px + padX + 18, py + h / 2 + 1);
    x.restore();
  }

  drawWatermark() {
    const wm = WATERMARK;
    const glyphW = this.lineWidth(wm.text, wm.size, wm.font, wm.spEm);
    if (wm.bar) {
      const x = this.ctx;
      const hBar = Math.round(wm.size * 0.74);
      x.save();
      x.globalAlpha = wm.alpha;
      x.filter = 'drop-shadow(0px 1px 3px rgba(0,0,0,0.8))';
      x.fillStyle = HILITE;
      x.fillRect(Math.round(wm.right - glyphW - 15), wm.baseline - hBar, 3, hBar);
      x.restore();
    }
    this.fxText(wm.text, wm.right - glyphW / 2, wm.baseline, wm.size, wm.font, wm.color, wm.spEm * wm.size, wm.alpha, 0,
      { strokeW: 3, stroke: 'rgba(5,8,12,0.55)', sy: 2, sb: 4, sa: 0.75, hb: 13, ha: 0.45 });
  }

  // glyph extent of a line (letterSpacing adds a trailing gap after the last glyph)
  lineWidth(text, size, font, spEm) {
    const g = this.tctx;
    g.font = `${size}px ${font}`;
    g.letterSpacing = `${(spEm * size).toFixed(1)}px`;
    return g.measureText(text).width - spEm * size;
  }

  // text with a thin dark outline, a tight contact shadow and a wider soft halo
  fxText(text, cx, baseline, size, font, color, spPx, alpha, blur, o = {}) {
    const g = this.tctx;
    const pad = 70;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.tmp.width, this.tmp.height);
    g.font = `${size}px ${font}`;
    g.letterSpacing = `${spPx.toFixed(1)}px`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const glyphW = g.measureText(text).width - spPx;
    const w = Math.min(this.tmp.width, Math.ceil(glyphW + spPx + pad * 2));
    const h = Math.min(this.tmp.height, Math.ceil(size * 1.45 + pad * 2));
    const ox = pad, oy = pad + Math.round(size * 1.05);
    g.lineJoin = 'round';
    g.strokeStyle = o.stroke || 'rgba(5,8,12,0.55)';
    g.lineWidth = o.strokeW ?? size * 0.05;
    g.strokeText(text, ox, oy);
    g.fillStyle = color;
    g.fillText(text, ox, oy);

    const x = this.ctx;
    x.save();
    x.globalAlpha = alpha;
    const f = [];
    if (blur > 0.2) f.push(`blur(${blur.toFixed(1)}px)`);
    f.push(`drop-shadow(0px ${o.sy ?? 3}px ${o.sb ?? 5}px rgba(0,0,0,${o.sa ?? 0.8}))`);
    f.push(`drop-shadow(0px 0px ${o.hb ?? 22}px rgba(0,0,0,${o.ha ?? 0.55}))`);
    x.filter = f.join(' ');
    x.drawImage(this.tmp, 0, 0, w, h, Math.round(cx - glyphW / 2 - ox), Math.round(baseline - oy), w, h);
    x.restore();
  }

  // soft dark panel behind a title block: a blurred rounded rect, so the darkening
  // hugs the text instead of dimming the whole frame
  drawScrim(cx, top, bottom, halfW, a, shape) {
    if (a <= 0.002) return;
    const x = this.ctx;
    if (shape === 'top') {
      // graduated (grad-ND style): full strength through the title block, smooth falloff below
      const fall = 330;
      const g = x.createLinearGradient(0, 0, 0, bottom + fall);
      const yb = bottom / (bottom + fall);
      g.addColorStop(0, `rgba(3,6,10,${(0.78 * a).toFixed(4)})`);
      g.addColorStop(Math.max(0, top - 40) / (bottom + fall), `rgba(3,6,10,${a.toFixed(4)})`);
      g.addColorStop(yb, `rgba(3,6,10,${a.toFixed(4)})`);
      for (let i = 1; i <= 8; i++) {
        const u = i / 8;
        g.addColorStop(yb + (1 - yb) * u, `rgba(3,6,10,${(a * (1 - smooth(u))).toFixed(4)})`);
      }
      x.save();
      x.fillStyle = g;
      x.fillRect(0, 0, this.W, bottom + fall);
      x.restore();
      return;
    }
    const padX = 80, padY = 50;
    x.save();
    x.globalAlpha = a;
    x.filter = 'blur(44px)';
    x.fillStyle = 'rgb(3,6,10)';
    x.beginPath();
    x.roundRect(cx - halfW - padX, top - padY, 2 * (halfW + padX), bottom - top + 2 * padY, 70);
    x.fill();
    x.restore();
  }

  titleLine(text, y, size, font, color, t, tStart, tEnd, opts = {}) {
    const k = ease((t - tStart) / 1.25);
    const u = t - tStart;
    const flick = u < 0.45 ? (Math.sin(u * 83) > -0.3 ? 1 : 0.25) : 1;
    const fadeIn = smooth((t - tStart) / 0.3) * flick;
    const fadeOut = smooth((tEnd - t) / 0.5);
    const a = fadeIn * fadeOut;
    if (a <= 0.001) return;
    const s0 = opts.spacing0 ?? 0.42, s1 = opts.spacing1 ?? MAIN.sp1;
    const spacing = s0 + (s1 - s0) * k + (1 - fadeOut) * 0.06;
    const blur = (1 - smooth((t - tStart) / 0.7)) * 12;
    this.fxText(text, this.W / 2, y + (1 - k) * 14, size, font, color, spacing * size, a, blur, opts.fx);
  }

  drawTitle(tt, t) {
    const x = this.ctx;
    if (tt.big) {
      this.titleLine(tt.main, tt.y, 118, 'TitleBlack', 'rgb(246,246,243)', t, tt.t0, tt.t1, { spacing0: 0.32, spacing1: 0.10 });
      const a = smooth((t - tt.t0 - 0.5) / 0.8);
      x.save();
      x.globalAlpha = a * 0.85;
      x.fillStyle = HILITE;
      const wline = 140 * ease((t - tt.t0 - 0.5) / 1.0);
      x.fillRect(this.W / 2 - wline / 2, tt.y + 48, wline, 3);
      x.restore();
      return;
    }
    if (tt.scrim) {
      const widths = [this.lineWidth(tt.main, MAIN.size, MAIN.font, MAIN.sp1)];
      if (tt.sub) widths.push(this.lineWidth(tt.sub, SUB.size, SUB.font, SUB.sp1));
      if (tt.main2) widths.push(this.lineWidth(tt.main2, MAIN.size, MAIN.font, MAIN.sp1));
      const bottom = tt.y + (tt.main2 ? 104 : tt.sub ? SUB.dy : 0) + 8;
      const sIn = tt.scrimIn ?? tt.t0 - 0.2, sOut = tt.scrimOut ?? tt.t1;
      const sa = smooth((t - sIn) / 0.8) * smooth((sOut - t) / (tt.scrimOutDur ?? 0.6));
      this.drawScrim(this.W / 2, tt.y - 104, bottom, Math.max(...widths) / 2, tt.scrim * sa, tt.scrimShape);
    }
    // short gold rule above the title
    const ra = smooth((t - tt.t0) / 0.6) * smooth((tt.t1 - t) / 0.5);
    if (ra > 0.001) {
      x.save();
      x.globalAlpha = ra * 0.95;
      x.filter = 'drop-shadow(0px 2px 3px rgba(0,0,0,0.75))';
      x.fillStyle = HILITE;
      const rw = 110 * ease((t - tt.t0) / 0.9);
      x.fillRect(this.W / 2 - rw / 2, tt.y - 98, rw, 3);
      x.restore();
    }
    this.titleLine(tt.main, tt.y, MAIN.size, MAIN.font, 'rgb(246,246,242)', t, tt.t0, tt.t1);
    if (tt.sub) {
      this.titleLine(tt.sub, tt.y + SUB.dy, SUB.size, SUB.font, HILITE, t, tt.t0 + 0.45, tt.t1,
        { spacing0: SUB.sp0, spacing1: SUB.sp1, fx: { strokeW: 3, sb: 4, sy: 2, hb: 14, ha: 0.6 } });
    }
    if (tt.main2) this.titleLine(tt.main2, tt.y + 104, MAIN.size, MAIN.font, HILITE, t, tt.t0 + tt.d2, tt.t1);
  }

  layout(words, size) {
    const x = this.ctx;
    x.font = `${size}px CapBold`;
    x.letterSpacing = '0px';
    const space = x.measureText(' ').width;
    const maxW = 860;
    const lines = [[]];
    let lw = 0;
    for (const wd of words) {
      const w = x.measureText(wd.w).width;
      if (lines[lines.length - 1].length && lw + space + w > maxW) { lines.push([]); lw = 0; }
      const ln = lines[lines.length - 1];
      lw += (ln.length ? space : 0) + w;
      ln.push({ ...wd, width: w });
    }
    return { lines, space };
  }

  wordSprite(word, size, hl) {
    this.sprites = this.sprites || new Map();
    const key = `${word}|${size}|${hl ? 1 : 0}`;
    let sp = this.sprites.get(key);
    if (sp) return sp;
    const g = this.tctx;
    g.font = `${size}px CapBold`;
    g.letterSpacing = '0px';
    const w = Math.ceil(g.measureText(word).width) + 80, h = Math.ceil(size * 1.6) + 60;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    const ox = w / 2, oy = 30 + size * 1.05;
    x.translate(ox, oy);
    x.font = `${size}px CapBold`;
    x.textAlign = 'center';
    x.lineJoin = 'round';
    x.shadowColor = 'rgba(0,0,0,0.85)';
    x.shadowBlur = 16;
    x.shadowOffsetY = 3;
    x.strokeStyle = 'rgba(0,0,0,0.45)';
    x.lineWidth = 7;
    x.strokeText(word, 0, 0);
    x.shadowColor = 'rgba(0,0,0,0)';
    x.fillStyle = hl ? HILITE : '#ffffff';
    x.fillText(word, 0, 0);
    sp = { c, ox, oy };
    this.sprites.set(key, sp);
    return sp;
  }

  drawChunk(c, t) {
    const x = this.ctx;
    let size = 70;
    let L = this.layout(c.words, size);
    while (L.lines.length > 2 && size > 46) { size -= 4; L = this.layout(c.words, size); }
    const lh = size * 1.2;
    const cy = 1268;
    const outA = c.last ? smooth((c.t1 + 0.18 - t) / 0.35) : smooth((c.t1 + 0.08 - t) / 0.1);
    // soft backdrop for legibility over bright fog
    const blockH = L.lines.length * lh;
    x.save();
    x.globalAlpha = 0.30 * outA * smooth((t - c.t0) / 0.2);
    // elliptical soft shadow that fades to zero well inside the filled area
    x.translate(this.W / 2, cy);
    x.scale(1, (blockH + 150) / 900);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 560);
    g.addColorStop(0, 'rgba(0,0,0,0.8)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(-600, -600, 1200, 1200);
    x.restore();

    L.lines.forEach((ln, li) => {
      const total = ln.reduce((s, w) => s + w.width, 0) + L.space * (ln.length - 1);
      let px = this.W / 2 - total / 2;
      const py = cy - blockH / 2 + lh * (li + 0.78);
      for (const w of ln) {
        const k = (t - w.t) / 0.16;
        if (k > 0) {
          const a = smooth(k) * outA;
          const s = 0.9 + 0.1 * ease(k);
          const sp = this.wordSprite(w.w, size, w.hl);
          x.save();
          x.globalAlpha = a;
          x.translate(px + w.width / 2, py + (1 - ease(k)) * 10);
          x.scale(s, s);
          x.drawImage(sp.c, -sp.ox, -sp.oy);
          x.restore();
        }
        px += w.width + L.space;
      }
    });
  }
}
