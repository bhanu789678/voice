// Procedural Canvas2D artwork for the reconstruction props: generic banknotes,
// hotel registration cards, a coded notebook spread and a vintage map.
// Everything is invented; no real document or currency design is reproduced.

let seed = 1234567;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ------------------------------------------------------------------ handwriting
function handwrite(x, text, px, py, size, opts = {}) {
  const font = opts.font || 'Italic';
  const slant = opts.slant ?? -0.18;
  const color = opts.color || 'rgba(20, 26, 60, 0.9)';
  let cx = px;
  for (const ch of text) {
    const s = size * rr(0.93, 1.07);
    x.save();
    x.translate(cx, py + rr(-0.06, 0.06) * size);
    x.rotate(rr(-0.06, 0.06));
    x.transform(1, 0, slant, 1, 0, 0);
    x.font = `${s}px ${font}`;
    x.fillStyle = color;
    x.globalAlpha = rr(0.78, 1.0);
    x.fillText(ch, 0, 0);
    // second faint pass gives the ink a slightly uneven edge
    x.globalAlpha *= 0.35;
    x.fillText(ch, rr(-0.6, 0.6), rr(-0.6, 0.6));
    x.restore();
    x.font = `${s}px ${font}`;
    cx += x.measureText(ch).width * rr(0.9, 1.0) + (opts.track || 0);
  }
  return cx;
}

// Single-stroke pen glyphs (x: 0..width, y: 0 = baseline, 1 = cap height) for the coded notebook.
const oval = (cx, cy, rx, ry, n = 16, a0 = 1.75) => {
  const pts = [];
  for (let i = 0; i <= n + 1; i++) { const a = a0 + (i / n) * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  return pts;
};
const GLYPHS = {
  '0': { w: 0.62, s: [oval(0.3, 0.5, 0.26, 0.5)] },
  '1': { w: 0.42, s: [[[0.08, 0.78], [0.3, 1.0]], [[0.3, 1.0], [0.29, 0.0]]] },
  '2': { w: 0.64, s: [[[0.05, 0.76], [0.2, 0.97], [0.42, 0.98], [0.55, 0.8], [0.5, 0.58], [0.3, 0.3], [0.04, 0.0]], [[0.04, 0.0], [0.6, 0.03]]] },
  '3': { w: 0.62, s: [[[0.06, 0.88], [0.25, 1.0], [0.48, 0.92], [0.5, 0.72], [0.28, 0.55], [0.5, 0.45], [0.56, 0.22], [0.4, 0.02], [0.18, 0.0], [0.03, 0.12]]] },
  '4': { w: 0.66, s: [[[0.42, 1.0], [0.03, 0.32]], [[0.03, 0.32], [0.64, 0.33]], [[0.47, 0.66], [0.45, 0.0]]] },
  '5': { w: 0.62, s: [[[0.56, 1.0], [0.13, 0.99]], [[0.13, 0.99], [0.09, 0.58]], [[0.09, 0.58], [0.32, 0.64], [0.52, 0.5], [0.55, 0.25], [0.4, 0.03], [0.15, 0.0], [0.03, 0.12]]] },
  '6': { w: 0.6, s: [[[0.5, 1.0], [0.25, 0.8], [0.08, 0.45], [0.1, 0.15], [0.3, 0.0], [0.5, 0.12], [0.52, 0.38], [0.32, 0.52], [0.1, 0.38]]] },
  '7': { w: 0.62, s: [[[0.04, 0.98], [0.58, 1.0]], [[0.58, 1.0], [0.36, 0.5], [0.22, 0.0]], [[0.2, 0.5], [0.52, 0.53]]] },
  '8': { w: 0.6, s: [[[0.3, 0.55], [0.09, 0.72], [0.12, 0.93], [0.3, 1.0], [0.48, 0.93], [0.5, 0.74], [0.3, 0.55], [0.06, 0.34], [0.08, 0.1], [0.3, 0.0], [0.52, 0.1], [0.54, 0.34], [0.3, 0.56]]] },
  '9': { w: 0.6, s: [[[0.5, 0.64], [0.3, 0.5], [0.1, 0.62], [0.12, 0.9], [0.32, 1.0], [0.5, 0.88], [0.5, 0.6], [0.42, 0.25], [0.3, 0.0]]] },
  'O': { w: 0.8, s: [oval(0.38, 0.5, 0.35, 0.5, 18)] },
  'Ø': { w: 0.82, s: [oval(0.38, 0.5, 0.35, 0.5, 18), [[0.02, -0.1], [0.76, 1.1]]] },
  'P': { w: 0.6, s: [[[0.08, 0.0], [0.08, 1.0]], [[0.08, 1.0], [0.35, 1.0], [0.52, 0.88], [0.52, 0.66], [0.35, 0.52], [0.09, 0.52]]] },
  'L': { w: 0.56, s: [[[0.08, 1.0], [0.08, 0.0]], [[0.08, 0.0], [0.52, 0.01]]] },
  'T': { w: 0.62, s: [[[0.0, 1.0], [0.6, 1.0]], [[0.3, 1.0], [0.3, 0.0]]] },
  'B': { w: 0.62, s: [[[0.08, 0.0], [0.08, 1.0]], [[0.08, 1.0], [0.36, 1.0], [0.5, 0.88], [0.48, 0.66], [0.3, 0.54], [0.09, 0.54]], [[0.3, 0.54], [0.52, 0.42], [0.55, 0.15], [0.38, 0.0], [0.08, 0.0]]] },
  'r': { w: 0.48, s: [[[0.08, 0.6], [0.08, 0.0]], [[0.08, 0.36], [0.2, 0.55], [0.38, 0.62], [0.46, 0.56]]] },
  'S': { w: 0.6, s: [[[0.52, 0.9], [0.35, 1.0], [0.15, 0.95], [0.08, 0.76], [0.25, 0.56], [0.45, 0.45], [0.55, 0.25], [0.42, 0.04], [0.2, 0.0], [0.03, 0.12]]] },
  't': { w: 0.46, s: [[[0.2, 0.86], [0.2, 0.08], [0.3, 0.0], [0.42, 0.06]], [[0.04, 0.58], [0.4, 0.6]]] },
  '·': { w: 0.3, s: [[[0.12, 0.38], [0.15, 0.41]]] },
  '-': { w: 0.45, s: [[[0.05, 0.42], [0.4, 0.45]]] },
  ' ': { w: 0.36, s: [] },
};
// Ink pen rendering with per-glyph jitter, slant, pressure and slight ink pooling.
function penWrite(x, text, px, py, size, opts = {}) {
  const slant = opts.slant ?? 0.2;
  const ink = opts.color || [20, 28, 70];
  const pencil = !!opts.pencil;
  let cx = px;
  let base = py;
  for (const ch of text) {
    const g = GLYPHS[ch] || GLYPHS[' '];
    const sz = size * rr(0.92, 1.08);
    const rot = rr(-0.05, 0.05);
    base += rr(-0.03, 0.03) * size;
    for (const stroke of g.s) {
      const pts = stroke.map(([gx, gy]) => {
        const jx = gx + rr(-0.025, 0.025), jy = gy + rr(-0.025, 0.025);
        let X = (jx + jy * slant) * sz, Y = -jy * sz;
        const c = Math.cos(rot), s2 = Math.sin(rot);
        return [cx + X * c - Y * s2, base + X * s2 + Y * c];
      });
      const width = size * (pencil ? 0.05 : 0.068) * rr(0.85, 1.15);
      const path = () => {
        x.beginPath();
        x.moveTo(pts[0][0], pts[0][1]);
        if (pts.length === 2) x.lineTo(pts[1][0], pts[1][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
          x.quadraticCurveTo(pts[i][0], pts[i][1], i === pts.length - 2 ? pts[i + 1][0] : mx, i === pts.length - 2 ? pts[i + 1][1] : my);
        }
      };
      x.lineCap = 'round';
      x.lineJoin = 'round';
      // soft halo (ink feathering into the paper fibres), then the core line
      path();
      x.strokeStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${pencil ? 0.12 : 0.22})`;
      x.lineWidth = width * 1.9;
      x.stroke();
      path();
      x.strokeStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${pencil ? 0.62 : rr(0.82, 0.95)})`;
      x.lineWidth = width;
      x.stroke();
      // ink pooling at the start of the stroke
      if (!pencil) {
        x.fillStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},0.5)`;
        x.beginPath(); x.arc(pts[0][0], pts[0][1], width * 0.75, 0, Math.PI * 2); x.fill();
      }
    }
    cx += g.w * sz * rr(0.95, 1.08) + size * 0.06 + (opts.track || 0);
  }
  return cx;
}

function grain(x, w, h, amount, scale = 1) {
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  x.putImageData(img, 0, 0);
}

function blotches(x, w, h, n, color, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    const cx = rr(0, w), cy = rr(0, h), r = rr(rmin, rmax);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}

// ------------------------------------------------------------------ banknotes (atlas 2048 x 2048, 2 x 4 notes)
const NOTE_STYLES = [
  { bg: '#c9d6bf', ink: '#2f4a33', ink2: '#6f8a55', num: '100', ser: '#8a2a22' },
  { bg: '#c8d0df', ink: '#27375a', ink2: '#5e7398', num: '50', ser: '#7a2420' },
  { bg: '#e0cbbf', ink: '#5a2f26', ink2: '#a3644e', num: '20', ser: '#28324f' },
  { bg: '#d5cadc', ink: '#433058', ink2: '#806a95', num: '10', ser: '#7d2b26' },
  { bg: '#d9d2b5', ink: '#4a4022', ink2: '#8f7d45', num: '500', ser: '#7a2420' },
  { bg: '#bfd3d3', ink: '#24474b', ink2: '#5b8a8c', num: '5', ser: '#7a2420' },
  { bg: '#e3d6c3', ink: '#55402a', ink2: '#9a7a52', num: '1000', ser: '#28324f' },
  { bg: '#cfc6b8', ink: '#3e3a36', ink2: '#7a7268', num: '25', ser: '#7d2b26' },
];

function guilloche(x, cx, cy, R, amp, n, lines, color, width) {
  x.strokeStyle = color;
  x.lineWidth = width;
  for (let k = 0; k < lines; k++) {
    const ph = (k / lines) * Math.PI * 2;
    x.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      const r = R + amp * Math.sin(n * a + ph) + amp * 0.35 * Math.sin((n * 3 + 1) * a - ph * 2);
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
  }
}

function drawNote(x, ox, oy, w, h, st) {
  x.save();
  x.translate(ox, oy);
  x.fillStyle = st.bg;
  x.fillRect(0, 0, w, h);
  // fine wavy background lines
  x.globalAlpha = 0.35;
  x.strokeStyle = st.ink2;
  x.lineWidth = 1;
  for (let y = 6; y < h; y += 6) {
    x.beginPath();
    for (let i = 0; i <= w; i += 8) {
      const py = y + Math.sin(i * 0.035 + y * 0.05) * 3;
      i ? x.lineTo(i, py) : x.moveTo(i, py);
    }
    x.stroke();
  }
  x.globalAlpha = 1;
  // ornamental border
  x.strokeStyle = st.ink;
  x.lineWidth = 3;
  x.strokeRect(18, 18, w - 36, h - 36);
  x.lineWidth = 1.2;
  x.strokeRect(30, 30, w - 60, h - 60);
  for (let i = 40; i < w - 40; i += 14) {
    x.beginPath(); x.arc(i, 24, 4, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(i, h - 24, 4, 0, Math.PI * 2); x.stroke();
  }
  for (let i = 40; i < h - 40; i += 14) {
    x.beginPath(); x.arc(24, i, 4, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(w - 24, i, 4, 0, Math.PI * 2); x.stroke();
  }
  // rosettes
  guilloche(x, w * 0.3, h * 0.5, 120, 26, 18, 14, st.ink2, 1.1);
  guilloche(x, w * 0.3, h * 0.5, 70, 14, 12, 10, st.ink, 0.9);
  guilloche(x, w * 0.82, h * 0.62, 70, 16, 14, 10, st.ink2, 1.0);
  // medallion where a portrait would sit: abstract, no face
  x.save();
  x.beginPath(); x.ellipse(w * 0.58, h * 0.47, 92, 118, 0, 0, Math.PI * 2); x.clip();
  for (let r = 4; r < 140; r += 5) {
    x.beginPath(); x.ellipse(w * 0.58, h * 0.47, r * 0.78, r, 0, 0, Math.PI * 2);
    x.strokeStyle = st.ink; x.globalAlpha = 0.55; x.lineWidth = 1.3; x.stroke();
  }
  x.restore();
  x.globalAlpha = 1;
  x.strokeStyle = st.ink; x.lineWidth = 3;
  x.beginPath(); x.ellipse(w * 0.58, h * 0.47, 92, 118, 0, 0, Math.PI * 2); x.stroke();
  // denominations
  x.fillStyle = st.ink;
  x.font = '96px TitleBlack';
  x.textAlign = 'left';
  x.fillText(st.num, 50, 120);
  x.textAlign = 'right';
  x.fillText(st.num, w - 50, h - 50);
  x.font = '150px TitleBold';
  x.globalAlpha = 0.85;
  x.fillText(st.num, w - 60, 175);
  x.globalAlpha = 1;
  // micro-text bands (random letters, illegible at viewing size)
  x.font = '11px Regular';
  x.textAlign = 'left';
  const letters = 'ABCDEFGHIJKLMNOPRSTUVZ';
  for (const yy of [h - 92, h - 80]) {
    let s = '';
    for (let i = 0; i < 140; i++) s += letters[Math.floor(rnd() * letters.length)];
    x.fillText(s, 46, yy);
  }
  // serial numbers
  x.fillStyle = st.ser;
  x.font = '30px Medium';
  const serial = `${letters[Math.floor(rnd() * 20)]}${letters[Math.floor(rnd() * 20)]} ${Math.floor(rr(100000, 999999))}`;
  x.textAlign = 'left';
  x.fillText(serial, 60, h - 110);
  x.textAlign = 'right';
  x.fillText(serial, w - 70, 230);
  // wear: soft folds and grime
  x.globalAlpha = 0.18;
  x.fillStyle = '#3a3020';
  x.fillRect(w * 0.5 - 2, 0, 4, h);
  x.globalAlpha = 1;
  blotches(x, w, h, 10, 'rgba(70,55,30,0.12)', 30, 140);
  x.restore();
}

function buildNotes() {
  const c = canvas(2048, 2048), x = c.getContext('2d');
  const w = 1024, h = 512;
  NOTE_STYLES.forEach((st, i) => drawNote(x, (i % 2) * w, Math.floor(i / 2) * h, w, h, st));
  return c;
}

// ------------------------------------------------------------------ hotel registration cards (atlas 2048 x 2048, 2 x 3 cards of 1024 x 680)
const GUESTS = [
  { name: 'Elise Morand', nat: 'Belgique', font: 'Italic', slant: -0.22 },
  { name: 'Vera Halden', nat: 'Deutschland', font: 'LightItalic', slant: -0.3 },
  { name: 'Nadine Corvez', nat: 'France', font: 'Italic', slant: -0.12 },
  { name: 'Greta Aalbers', nat: 'Nederland', font: 'LightItalic', slant: -0.25 },
  { name: 'Claire Vautrin', nat: 'Suisse', font: 'Italic', slant: -0.2 },
  { name: 'Anna Lindqvist', nat: 'Sverige', font: 'LightItalic', slant: -0.16 },
];
function drawCard(x, ox, oy, w, h, g, idx) {
  x.save();
  x.translate(ox, oy);
  const tones = ['#e9e2cf', '#e4dccb', '#ebe5d3', '#e2dac6', '#e8e0c9', '#e6dfcf'];
  x.fillStyle = tones[idx % tones.length];
  x.fillRect(0, 0, w, h);
  const ink = idx % 2 ? '#26404f' : '#2e3a2a';
  x.fillStyle = ink; x.strokeStyle = ink;
  // header
  x.font = '46px TitleBold';
  x.letterSpacing = '10px';
  x.textAlign = 'center';
  x.fillText('HOTEL', w / 2, 82);
  x.letterSpacing = '0px';
  x.font = '21px Regular';
  x.fillText('Reisendeseddel  ·  Registration of guests  ·  Fiche de voyageur', w / 2, 118);
  x.lineWidth = 2;
  x.beginPath(); x.moveTo(40, 136); x.lineTo(w - 40, 136); x.stroke();
  x.lineWidth = 1;
  x.beginPath(); x.moveTo(40, 142); x.lineTo(w - 40, 142); x.stroke();
  // fields
  const fields = [['Navn / Name / Nom', 205], ['Nasjonalitet / Nationality', 290], ['Bosted / Address', 375], ['Ankomst / Arrival', 460], ['Underskrift / Signature', 590]];
  x.textAlign = 'left';
  x.font = '19px Regular';
  for (const [lab, y] of fields) {
    x.fillText(lab, 44, y - 44);
    x.setLineDash([2, 5]);
    x.beginPath(); x.moveTo(44, y + 6); x.lineTo(w - 44, y + 6); x.stroke();
    x.setLineDash([]);
  }
  x.font = '17px Regular';
  x.fillText('Nr.', w - 170, 180);
  x.fillText(String(400 + Math.floor(rr(0, 500))), w - 130, 180);
  // handwritten entries (fictional)
  const pen = rnd() > 0.5 ? 'rgba(18, 24, 70, 0.92)' : 'rgba(25, 25, 30, 0.9)';
  handwrite(x, g.name, 60, 198, 50, { font: g.font, slant: g.slant, color: pen });
  handwrite(x, g.nat, 60, 283, 40, { font: g.font, slant: g.slant, color: pen });
  handwrite(x, ['Bruxelles', 'Hamburg', 'Paris', 'Rotterdam', 'Genève', 'Malmö'][idx % 6], 60, 368, 40, { font: g.font, slant: g.slant, color: pen });
  handwrite(x, `${Math.floor(rr(2, 28))}.${['3', '4', '10', '11'][idx % 4]}.70`, 60, 453, 40, { font: g.font, slant: g.slant, color: pen });
  // signature: a looping scrawl
  x.strokeStyle = pen;
  x.lineWidth = 3;
  x.beginPath();
  let px = 70, py = 575;
  x.moveTo(px, py);
  for (let i = 0; i < 26; i++) {
    const nx = px + rr(10, 26), ny = 575 + rr(-26, 18);
    x.quadraticCurveTo(px + rr(-8, 18), py + rr(-40, 30), nx, ny);
    px = nx; py = ny;
  }
  x.stroke();
  // faint violet rubber stamp
  x.save();
  x.globalAlpha = 0.33;
  x.strokeStyle = '#5b3b78'; x.fillStyle = '#5b3b78';
  x.translate(w - 190, 430);
  x.rotate(rr(-0.4, 0.4));
  x.lineWidth = 4;
  x.beginPath(); x.arc(0, 0, 92, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, 76, 0, Math.PI * 2); x.stroke();
  x.font = '30px TitleBold';
  x.textAlign = 'center';
  x.fillText('1970', 0, 11);
  x.font = '22px Regular';
  x.fillText('★  ★  ★', 0, -36);
  x.fillText('★  ★  ★', 0, 56);
  x.restore();
  blotches(x, w, h, 8, 'rgba(120,95,50,0.10)', 40, 160);
  x.restore();
}
function buildCards() {
  const c = canvas(2048, 2048), x = c.getContext('2d');
  const w = 1024, h = 680;
  GUESTS.forEach((g, i) => drawCard(x, (i % 2) * w, Math.floor(i / 2) * h, w, h, g, i));
  return c;
}

// ------------------------------------------------------------------ coded notebook (2048 x 2048: top = spread A, bottom = spread B)
const CODE_LINES_A = [
  'O 21  O 28  P', '3 · 4  L 12', 'Ø 22 · 25 Br', 'O 4  O 9  T', '12 St  P 1·2', 'Br 15   O 18',
  '  ·  P 25  L', 'T 2  3 · 8', 'O 21  Br 26', '28 St 29  O', 'L 6 · 9  P', '  O 30 ·  Ø',
];
const CODE_LINES_B = [
  'P 1  O 3 ·', 'Br 5 · 9  T', 'St 12  O 14', '18  Br 21 P', 'O 23 ·  L 26', 'T 3  Br 6',
  '9 · 11  St', 'Ø 15  O 19', 'Br 20 · 23', '  P 24   O', 'L 27  T 29', 'Br  ·  ·  ·',
];
function drawPage(x, ox, oy, w, h, lines, left) {
  x.save();
  x.translate(ox, oy);
  x.fillStyle = '#e8e0c8';
  x.fillRect(0, 0, w, h);
  // gutter shading
  const g = x.createLinearGradient(left ? w : 0, 0, left ? w - 120 : 120, 0);
  g.addColorStop(0, 'rgba(80,60,30,0.35)');
  g.addColorStop(1, 'rgba(80,60,30,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // ruled lines + margin
  x.strokeStyle = 'rgba(70, 110, 160, 0.45)';
  x.lineWidth = 2;
  const top = 150, step = 66;
  for (let y = top; y < h - 40; y += step) { x.beginPath(); x.moveTo(30, y); x.lineTo(w - 30, y); x.stroke(); }
  x.strokeStyle = 'rgba(170, 60, 60, 0.45)';
  x.beginPath(); x.moveTo(left ? 130 : 110, 20); x.lineTo(left ? 130 : 110, h - 20); x.stroke();
  // coded entries, mixed pencil and ink
  lines.forEach((ln, i) => {
    const pencil = (i % 4) === 2;
    const col = pencil ? [70, 70, 76] : [18, 26, 66];
    penWrite(x, ln, (left ? 150 : 130) + rr(-6, 10), top + step * i - 12, 44, { pencil, slant: 0.2, color: col, track: 2 });
  });
  blotches(x, w, h, 6, 'rgba(110,85,40,0.10)', 60, 220);
  x.restore();
}
function buildNotebook() {
  const c = canvas(2048, 2048), x = c.getContext('2d');
  drawPage(x, 0, 0, 1024, 1024, CODE_LINES_A.slice(0, 13), true);
  drawPage(x, 1024, 0, 1024, 1024, CODE_LINES_A.slice(6).concat(CODE_LINES_B.slice(0, 6)), false);
  drawPage(x, 0, 1024, 1024, 1024, CODE_LINES_B, true);
  drawPage(x, 1024, 1024, 1024, 1024, CODE_LINES_A.slice(3).concat(['O 2 · 5', 'Br 7']), false);
  return c;
}

// ------------------------------------------------------------------ vintage map of north-western Europe
// Hand-simplified coastlines, [lat, lon] pairs.
const SCANDINAVIA = [[65.5, 4], [64.47, 11.5], [64.0, 10.6], [63.65, 9.5], [63.11, 7.73], [62.75, 6.8], [62.47, 6.15], [62.19, 5.1], [61.9, 5.0], [61.6, 5.03], [61.05, 4.85], [60.78, 4.7], [60.39, 5.05], [60.05, 5.05], [59.75, 5.1], [59.41, 5.27], [59.2, 5.5], [58.97, 5.6], [58.75, 5.55], [58.45, 6.0], [58.09, 6.8], [57.98, 7.05], [58.03, 7.46], [58.15, 8.0], [58.46, 8.77], [58.75, 9.4], [59.05, 10.03], [59.27, 10.4], [59.6, 10.5], [59.9, 10.75], [59.6, 10.65], [59.43, 10.75], [59.2, 10.95], [59.1, 11.25], [58.94, 11.17], [58.27, 11.43], [57.7, 11.9], [57.1, 12.25], [56.67, 12.85], [56.3, 12.45], [56.05, 12.7], [55.6, 13.0], [55.37, 13.15], [55.43, 13.82], [55.55, 14.35], [56.03, 14.6], [56.16, 15.58], [56.66, 16.36], [57.76, 16.64], [58.6, 16.9], [58.9, 17.95], [59.33, 18.3], [59.76, 18.9], [60.34, 18.45], [60.67, 17.15], [61.73, 17.1], [62.39, 17.3], [62.63, 17.94], [63.29, 18.72], [63.83, 20.26], [65.5, 22.5], [65.5, 22.6], [64.2, 23.6], [63.1, 21.6], [62.27, 21.38], [61.48, 21.6], [61.13, 21.45], [60.45, 22.0], [60.0, 22.6], [59.82, 22.95], [60.1, 24.0], [60.17, 24.94], [60.47, 26.95], [60.5, 29.0], [65.5, 29.0]];
const CONTINENT = [[54.9, 8.6], [55.47, 8.3], [56.09, 8.12], [57.12, 8.6], [57.6, 9.9], [57.73, 10.6], [57.44, 10.53], [56.9, 10.3], [56.41, 10.88], [56.15, 10.21], [55.86, 9.95], [55.49, 9.6], [55.0, 9.7], [54.78, 9.43], [54.32, 10.13], [53.95, 10.85], [53.9, 11.46], [54.15, 12.1], [54.45, 12.5], [54.25, 13.3], [54.0, 14.0], [53.9, 14.3], [54.18, 15.58], [54.58, 16.86], [54.76, 17.55], [54.6, 18.5], [54.35, 18.65], [54.4, 19.5], [54.9, 20.0], [55.7, 21.1], [56.5, 21.0], [57.4, 21.55], [57.75, 22.6], [57.1, 23.4], [56.95, 24.1], [57.8, 24.35], [58.38, 24.5], [58.8, 23.5], [59.2, 23.6], [59.44, 24.75], [59.5, 26.0], [59.4, 28.5], [40.0, 30.0], [40.0, -9.0], [43.4, -8.2], [43.54, -5.66], [43.46, -3.8], [43.26, -2.93], [43.32, -1.98], [43.48, -1.56], [44.66, -1.25], [45.6, -1.05], [46.16, -1.15], [46.5, -1.78], [47.27, -2.2], [47.48, -3.0], [47.75, -3.37], [47.8, -4.3], [48.04, -4.73], [48.39, -4.79], [48.72, -3.98], [48.82, -3.45], [48.52, -2.76], [48.65, -2.03], [48.64, -1.5], [49.2, -1.6], [49.72, -1.94], [49.65, -1.3], [49.4, -1.2], [49.3, -0.3], [49.49, 0.1], [49.92, 1.08], [50.2, 1.6], [50.73, 1.6], [50.95, 1.85], [51.05, 2.37], [51.23, 2.92], [51.44, 3.57], [51.6, 3.7], [51.98, 4.12], [52.46, 4.6], [52.96, 4.76], [53.45, 6.6], [53.35, 7.2], [53.5, 8.12], [53.87, 8.7], [54.5, 8.6]];
const BRITAIN = [[51.13, 1.32], [51.4, 1.4], [51.5, 0.9], [51.75, 1.25], [52.48, 1.75], [52.93, 1.3], [52.9, 0.3], [53.3, 0.35], [53.58, 0.11], [54.12, -0.08], [54.49, -0.61], [54.62, -1.15], [55.0, -1.42], [55.77, -2.0], [56.0, -2.52], [56.05, -3.0], [56.2, -2.75], [56.46, -2.9], [57.15, -2.08], [57.5, -1.78], [57.69, -2.0], [57.6, -3.2], [57.48, -4.22], [57.85, -3.85], [58.44, -3.09], [58.64, -3.03], [58.6, -3.52], [58.63, -5.0], [57.9, -5.16], [57.3, -5.7], [57.0, -5.83], [56.41, -5.47], [55.3, -5.8], [55.8, -4.9], [55.46, -4.63], [54.9, -5.03], [54.63, -4.86], [54.9, -3.5], [54.55, -3.6], [54.07, -2.86], [53.4, -3.0], [53.3, -4.4], [52.8, -4.75], [52.4, -4.1], [51.9, -5.3], [51.7, -5.05], [51.6, -3.95], [51.48, -3.18], [51.55, -2.75], [51.2, -3.2], [51.0, -4.5], [50.07, -5.71], [49.96, -5.2], [50.37, -4.14], [50.22, -3.64], [50.72, -2.9], [50.52, -2.45], [50.8, -1.4], [50.82, -0.14], [50.73, 0.24], [50.91, 0.98]];
const IRELAND = [[55.2, -6.2], [54.65, -5.55], [54.2, -5.85], [53.9, -6.35], [53.35, -6.1], [52.95, -6.0], [52.2, -6.35], [52.0, -9.0], [55.5, -9.0]];
const ISLANDS = [
  [[55.68, 12.6], [56.03, 12.6], [56.12, 12.3], [55.96, 11.85], [55.68, 11.09], [55.33, 11.14], [55.25, 11.3], [54.97, 12.0], [55.3, 12.45], [55.46, 12.18]],
  [[55.5, 9.75], [55.57, 10.09], [55.45, 10.66], [55.31, 10.8], [55.06, 10.6], [55.1, 10.24], [55.27, 9.9]],
  [[54.85, 11.0], [54.95, 11.5], [54.75, 12.0], [54.57, 11.95], [54.65, 11.3]],
  [[55.29, 14.75], [55.2, 15.15], [55.0, 15.1], [55.05, 14.7]],
  [[56.9, 18.15], [57.4, 18.1], [57.95, 18.75], [57.9, 19.1], [57.3, 18.8], [56.95, 18.4]],
  [[56.2, 16.4], [57.35, 17.1], [57.3, 16.95], [56.3, 16.6]],
  [[58.6, 21.9], [58.55, 23.0], [58.15, 22.6], [57.9, 22.05], [58.35, 21.95]],
  [[59.0, 22.2], [58.9, 23.0], [58.7, 22.5]],
  [[60.85, -0.9], [60.1, -1.2], [59.85, -1.3], [60.4, -1.6]],
];
const LAKES = [
  [[59.35, 12.5], [59.35, 13.6], [58.85, 14.0], [58.45, 13.2], [58.6, 12.5], [59.0, 12.3]],
  [[58.9, 14.55], [58.65, 14.75], [57.9, 14.3], [58.2, 14.1], [58.7, 14.4]],
  [[45.8, 12.2], [45.65, 13.77], [45.2, 13.6], [45.33, 14.44], [44.12, 15.23], [43.0, 16.5], [43.0, 12.6], [44.06, 12.57], [44.95, 12.5], [45.43, 12.33]],
];
export const MAP_EXT = { lon0: -7, lon1: 27, lat0: 44, lat1: 64.5 };
export const MAP_CITIES = {
  Bergen: [60.39, 5.32], Oslo: [59.91, 10.75], Stavanger: [58.97, 5.73], Trondheim: [63.43, 10.4],
  Paris: [48.85, 2.35], Basel: [47.56, 7.59], 'Genève': [46.2, 6.15], 'København': [55.68, 12.57], Hamburg: [53.55, 10.0],
};
const COSL = Math.cos((54 * Math.PI) / 180);
function mapXY(lat, lon, S) {
  const { lon0, lon1, lat0, lat1 } = MAP_EXT;
  const wx = (lon1 - lon0) * COSL, wy = lat1 - lat0;
  const k = S / Math.max(wx, wy);
  return [((lon - lon0) * COSL) * k + (S - wx * k) / 2, S - ((lat - lat0) * k + (S - wy * k) / 2)];
}
export function mapUV(lat, lon) { const [x, y] = mapXY(lat, lon, 1); return [x, y]; }

function polyPath(x, pts, S) {
  x.beginPath();
  pts.forEach(([la, lo], i) => { const [px, py] = mapXY(la, lo, S); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.closePath();
}
function buildMap() {
  const S = 2048;
  const c = canvas(S, S), x = c.getContext('2d');
  const sea = '#b9c3b8', land = '#e4d9bc', coast = '#55594a';
  x.fillStyle = sea; x.fillRect(0, 0, S, S);
  const lands = [SCANDINAVIA, CONTINENT, BRITAIN, IRELAND, ...ISLANDS];
  // water-line hatching around the coasts (engraved look)
  for (let k = 6; k >= 1; k--) {
    x.strokeStyle = `rgba(70, 90, 85, ${0.06 + 0.03 * (6 - k)})`;
    x.lineWidth = k * 7;
    x.lineJoin = 'round';
    for (const L of lands) { polyPath(x, L, S); x.stroke(); }
    x.fillStyle = sea;
    for (const L of lands) { polyPath(x, L, S); x.fill(); }
  }
  x.fillStyle = land;
  for (const L of lands) { polyPath(x, L, S); x.fill(); }
  x.fillStyle = sea;
  for (const L of LAKES) { polyPath(x, L, S); x.fill(); }
  x.strokeStyle = coast; x.lineWidth = 2.2;
  for (const L of [...lands, ...LAKES]) { polyPath(x, L, S); x.stroke(); }
  // relief stippling on land (mountains of Norway and the Alps)
  x.fillStyle = 'rgba(110, 90, 60, 0.16)';
  for (let i = 0; i < 9000; i++) {
    const la = rr(44, 64.5), lo = rr(-7, 27);
    const mountain = (la > 58 && lo > 5 && lo < 15 && la < 64.5) || (la > 45.5 && la < 47.8 && lo > 6 && lo < 14);
    if (!mountain && rnd() > 0.15) continue;
    const [px, py] = mapXY(la, lo, S);
    x.beginPath(); x.arc(px, py, rr(1, 2.6), 0, Math.PI * 2); x.fill();
  }
  // graticule
  x.strokeStyle = 'rgba(80, 70, 55, 0.35)';
  x.lineWidth = 1.4;
  for (let lo = -5; lo <= 25; lo += 5) { x.beginPath(); const [a1, b1] = mapXY(43, lo, S); const [a2, b2] = mapXY(66, lo, S); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
  for (let la = 45; la <= 64; la += 5) { x.beginPath(); const [a1, b1] = mapXY(la, -8, S); const [a2, b2] = mapXY(la, 28, S); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
  // labels
  x.fillStyle = 'rgba(60, 70, 66, 0.75)';
  x.font = 'italic 46px LightItalic';
  x.letterSpacing = '14px';
  x.textAlign = 'center';
  let [lx, ly] = mapXY(56.5, 3.0, S); x.fillText('NORDSJØEN', lx, ly);
  [lx, ly] = mapXY(56.0, 18.8, S); x.fillText('ØSTERSJØEN', lx, ly);
  x.font = '30px LightItalic';
  x.letterSpacing = '8px';
  [lx, ly] = mapXY(57.95, 9.0, S); x.fillText('SKAGERRAK', lx, ly);
  x.letterSpacing = '0px';
  x.textAlign = 'left';
  for (const [name, [la, lo]] of Object.entries(MAP_CITIES)) {
    const [px, py] = mapXY(la, lo, S);
    x.fillStyle = '#2f2a22';
    x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2f2a22'; x.lineWidth = 2;
    x.beginPath(); x.arc(px, py, 12, 0, Math.PI * 2); x.stroke();
    x.font = '38px Medium';
    x.fillStyle = 'rgba(40, 34, 26, 0.92)';
    const dx = name === 'Bergen' || name === 'Stavanger' ? -24 - x.measureText(name).width : 22;
    x.fillText(name, px + dx, py + 12);
  }
  // cartouche
  x.strokeStyle = 'rgba(60,50,36,0.8)'; x.lineWidth = 3;
  x.strokeRect(60, S - 230, 560, 170);
  x.lineWidth = 1.2; x.strokeRect(72, S - 218, 536, 146);
  x.fillStyle = 'rgba(50,42,30,0.85)';
  x.font = '44px TitleBold'; x.letterSpacing = '8px'; x.textAlign = 'center';
  x.fillText('EUROPA', 340, S - 150);
  x.font = '24px Regular'; x.letterSpacing = '4px';
  x.fillText('1 : 6 000 000', 340, S - 104);
  x.letterSpacing = '0px';
  // ageing: stains, fold lines
  blotches(x, S, S, 26, 'rgba(120, 90, 40, 0.10)', 80, 420);
  x.fillStyle = 'rgba(60, 45, 25, 0.12)';
  x.fillRect(S / 2 - 3, 0, 6, S);
  x.fillRect(0, S / 2 - 3, S, 6);
  return c;
}

// ------------------------------------------------------------------ enamel station sign (platform scene)
// Enamel sign atlas: the hanging BERGEN sign (top half) and the VENTESAL (waiting room)
// plate above the door (bottom half).
function buildSign() {
  const c = canvas(1024, 428), x = c.getContext('2d');
  const plate = (y0, text, size, spacing) => {
    x.fillStyle = '#1d2a44';
    x.fillRect(0, y0, 1024, 214);
    x.strokeStyle = '#e8e6df'; x.lineWidth = 10;
    x.strokeRect(18, y0 + 18, 1024 - 36, 214 - 36);
    x.fillStyle = '#efede6';
    x.font = `${size}px TitleBold`;
    x.letterSpacing = `${spacing}px`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, 512 + spacing / 2, y0 + 112);
    x.letterSpacing = '0px';
    // chipped enamel and rust at the edges
    for (let i = 0; i < 40; i++) {
      const ex = rnd() < 0.5 ? rr(0, 60) : rr(964, 1024), ey = y0 + rr(0, 214);
      x.fillStyle = `rgba(${Math.floor(rr(40, 80))}, ${Math.floor(rr(25, 40))}, 20, ${rr(0.3, 0.8)})`;
      x.beginPath(); x.arc(ex, ey, rr(2, 9), 0, Math.PI * 2); x.fill();
    }
  };
  plate(0, 'BERGEN', 150, 26);
  plate(214, 'VENTESAL', 132, 18);
  blotches(x, 1024, 428, 16, 'rgba(0,0,0,0.18)', 30, 120);
  return c;
}

function upload(gl, makeTexture, cnv) {
  const t = makeTexture(cnv.width, cnv.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR, null, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cnv);
  gl.generateMipmap(gl.TEXTURE_2D);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return { texture: t };
}

export async function buildTextures(gl, makeTexture) {
  seed = 20251229;
  return {
    notes: upload(gl, makeTexture, buildNotes()),
    cards: upload(gl, makeTexture, buildCards()),
    notebook: upload(gl, makeTexture, buildNotebook()),
    map: upload(gl, makeTexture, buildMap()),
    sign: upload(gl, makeTexture, buildSign()),
  };
}
