// Canvas2D props for the Hinterkaifeck reconstruction: an invented 1922 regional newspaper and
// an invented police case-file spread. No real document is reproduced.
let seed = 92233;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function paperBase(x, w, h, tone = [214, 200, 168]) {
  x.fillStyle = `rgb(${tone.join(',')})`;
  x.fillRect(0, 0, w, h);
  // fibres and blotches
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(${rnd() > 0.5 ? '90,70,40' : '255,250,235'},${rr(0.02, 0.07)})`;
    const s = rr(1, 3);
    x.fillRect(rr(0, w), rr(0, h), s * rr(1, 6), s);
  }
  for (let i = 0; i < 40; i++) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(120,85,40,0.10)'); g.addColorStop(1, 'rgba(120,85,40,0)');
    x.save(); x.translate(rr(0, w), rr(0, h)); x.scale(rr(30, 140), rr(30, 140));
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
  }
  // darker aged edges
  const e = x.createLinearGradient(0, 0, w, 0);
  e.addColorStop(0, 'rgba(90,60,25,0.35)'); e.addColorStop(0.06, 'rgba(90,60,25,0)'); e.addColorStop(0.94, 'rgba(90,60,25,0)'); e.addColorStop(1, 'rgba(90,60,25,0.35)');
  x.fillStyle = e; x.fillRect(0, 0, w, h);
  const f = x.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, 'rgba(90,60,25,0.3)'); f.addColorStop(0.05, 'rgba(90,60,25,0)'); f.addColorStop(0.95, 'rgba(90,60,25,0)'); f.addColorStop(1, 'rgba(90,60,25,0.3)');
  x.fillStyle = f; x.fillRect(0, 0, w, h);
}

// greeked body text: short random "words" as ink bars with a little texture
function textBlock(x, x0, y0, w, h, size, color = 'rgba(28,22,16,0.82)') {
  const lh = size * 1.35;
  x.fillStyle = color;
  for (let y = y0; y < y0 + h - lh * 0.4; y += lh) {
    let px = x0 + (rnd() < 0.12 ? size * 1.5 : 0);
    const end = x0 + w - (rnd() < 0.1 ? rr(0, w * 0.5) : 0);
    while (px < end - size) {
      const ww = Math.min(end - px, size * rr(1.2, 5.5));
      x.globalAlpha = rr(0.6, 0.95);
      x.fillRect(px, y + size * 0.25, ww, size * 0.55);
      px += ww + size * 0.45;
    }
  }
  x.globalAlpha = 1;
}

function buildNews() {
  const w = 1024, h = 1408, c = canvas(w, h), x = c.getContext('2d');
  paperBase(x, w, h, [206, 192, 158]);
  const ink = 'rgba(24,18,12,0.92)';
  x.fillStyle = ink;
  x.textAlign = 'center';
  // masthead
  x.font = '128px TitleBlack';
  x.letterSpacing = '4px';
  x.fillText('LANDBOTE', w / 2, 170);
  x.font = '30px SemiBold';
  x.letterSpacing = '6px';
  x.fillText('SCHROBENHAUSENER  TAGBLATT', w / 2, 220);
  x.fillRect(60, 240, w - 120, 6);
  x.fillRect(60, 252, w - 120, 2);
  x.font = '24px Medium';
  x.letterSpacing = '2px';
  x.textAlign = 'left'; x.fillText('Nr. 74', 64, 285);
  x.textAlign = 'center'; x.fillText('Donnerstag, 30. März 1922', w / 2, 285);
  x.textAlign = 'right'; x.fillText('Preis 2 Mark', w - 64, 285);
  x.fillRect(60, 300, w - 120, 2);
  // headline
  x.textAlign = 'center';
  x.font = '76px TitleBold';
  x.letterSpacing = '1px';
  x.fillText('Unruhe auf dem Lande', w / 2, 395);
  x.font = '36px Medium';
  x.fillText('Einbrüche in abgelegenen Höfen gemeldet', w / 2, 450);
  x.fillRect(60, 478, w - 120, 2);
  // columns
  const cols = 4, gap = 26, cw = (w - 120 - gap * (cols - 1)) / cols;
  for (let k = 0; k < cols; k++) {
    const cx = 60 + k * (cw + gap);
    if (k > 0) { x.fillRect(cx - gap / 2, 500, 1.5, h - 580); }
    let y = 505;
    for (let b = 0; b < 3; b++) {
      x.font = '26px TitleBold'; x.textAlign = 'left';
      x.fillText(['Aus dem Bezirk', 'Wetter', 'Markt', 'Vermischtes', 'Amtliches', 'Kirche'][(k * 3 + b) % 6], cx, y + 24);
      const bh = rr(220, 300);
      textBlock(x, cx, y + 40, cw, bh, 13);
      y += bh + 60;
      if (y > h - 200) break;
    }
  }
  // fold crease + creases
  const cr = x.createLinearGradient(0, h / 2 - 20, 0, h / 2 + 20);
  cr.addColorStop(0, 'rgba(0,0,0,0)'); cr.addColorStop(0.5, 'rgba(60,40,20,0.28)'); cr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = cr; x.fillRect(0, h / 2 - 20, w, 40);
  return c;
}

function buildFiles() {
  // 2048 x 1024 atlas: left = open case file (typed sheet + photo), right = folder cover
  const w = 2048, h = 1024, c = canvas(w, h), x = c.getContext('2d');
  // typed sheet
  x.save();
  paperBase(x, 1024, h, [222, 214, 190]);
  x.fillStyle = 'rgba(20,20,26,0.88)';
  x.font = '44px TitleBold'; x.letterSpacing = '6px'; x.textAlign = 'left';
  x.fillText('KRIMINALPOLIZEI', 70, 110);
  x.font = '26px Medium'; x.letterSpacing = '3px';
  x.fillText('Mordsache Hinterkaifeck  ·  April 1922', 70, 156);
  x.fillRect(70, 176, 884, 3);
  x.font = '22px Regular'; x.letterSpacing = '1px';
  const rows = ['Verdächtige Personen — Liste', '', '1. ............................  vernommen', '2. ............................  vernommen', '3. ............................  entlassen',
    '4. ............................  vernommen', '5. ............................  Alibi', '6. ............................  vernommen', '7. ............................  entlassen', '8. ............................  vernommen'];
  rows.forEach((r, i) => x.fillText(r, 70, 230 + i * 44));
  textBlock(x, 70, 690, 880, 260, 15, 'rgba(20,20,26,0.75)');
  // red stamp
  x.save();
  x.translate(700, 330); x.rotate(-0.22);
  x.strokeStyle = 'rgba(160,30,25,0.75)'; x.lineWidth = 7; x.strokeRect(-170, -52, 340, 104);
  x.fillStyle = 'rgba(160,30,25,0.78)'; x.font = '58px TitleBlack'; x.letterSpacing = '6px'; x.textAlign = 'center';
  x.fillText('UNGELÖST', 0, 22);
  x.restore();
  x.restore();
  // folder cover
  x.save();
  x.translate(1024, 0);
  x.fillStyle = 'rgb(150,118,74)'; x.fillRect(0, 0, 1024, h);
  for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '60,40,20' : '230,200,150'},${rr(0.03, 0.08)})`; x.fillRect(rr(0, 1024), rr(0, h), rr(1, 8), rr(1, 2)); }
  x.fillStyle = 'rgb(226,214,184)'; x.fillRect(260, 300, 500, 260);
  x.strokeStyle = 'rgba(30,24,18,0.8)'; x.lineWidth = 3; x.strokeRect(270, 310, 480, 240);
  x.fillStyle = 'rgba(25,20,15,0.9)'; x.textAlign = 'center';
  x.font = '40px TitleBold'; x.letterSpacing = '6px'; x.fillText('AKTE', 512, 380);
  x.font = '34px Medium'; x.letterSpacing = '2px'; x.fillText('Hinterkaifeck', 512, 440);
  x.font = '30px Regular'; x.fillText('1922', 512, 500);
  x.restore();
  return c;
}

function upload(gl, makeTexture, cnv) {
  const t = makeTexture(cnv.width, cnv.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cnv);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return { texture: t };
}

export async function buildTextures(gl, makeTexture) {
  return { news: upload(gl, makeTexture, buildNews()), files: upload(gl, makeTexture, buildFiles()) };
}
