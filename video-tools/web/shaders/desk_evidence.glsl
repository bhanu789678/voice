// Scene 2 set: investigation table with a coat whose maker's label was cut out,
// the removed label, scissors, tweezers, a manila tag and unidentified belongings.
// Layout in centimetres, +x = screen right, +z = screen up (top-down).
#include "desk_common.glsl"
// uAnim: x label lift 0..1, y held mode (1 = tweezers hold the label), z flash, w unused

float sdTaper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
// illegible handwriting rows; returns ink coverage
float scribble(vec2 q, float rows, float rowH, float len, float fw, float seed) {
  float r = floor(q.y / rowH);
  if (r < 0.0 || r >= rows) return 0.0;
  float y = q.y - (r + 0.5) * rowH;
  float lineLen = len * (0.55 + 0.45 * hash11(r * 7.1 + seed));
  if (q.x < 0.0 || q.x > lineLen) return 0.0;
  float x = q.x;
  float wv = sin(x * 9.0 + hash11(r + seed) * 6.0) * 0.18 * rowH + sin(x * 23.0 + r) * 0.08 * rowH
           + (vnoise(vec2(x * 3.0, r + seed)) - 0.5) * 0.35 * rowH;
  float gap = step(0.18, vnoise(vec2(x * 1.6 + seed, r * 3.0)));
  float d = abs(y - wv) - 0.035;
  return (1.0 - smoothstep(-fw * 0.5, fw * 0.5 + 0.02, d)) * gap;
}

// ------------------------------------------------------------------ coat
// A women's wool coat lying front-up: V neck showing the inner lining (where the
// maker's label was cut away), lapels, one sleeve folded across, pocket flaps.
const vec2 COAT_C = vec2(-4.0, 5.0);
const float COAT_R = -0.10;
const vec2 V_TIP = vec2(-2.0, 6.5);
float coatSD(vec2 p) {
  vec2 q = rot(COAT_R) * (p - COAT_C);
  float e = (fbm(q * 0.12, 3) - 0.5) * 1.6;
  // shoulders slope down from the collar
  float sh = max(abs(q.x + 1.0) - 6.0, 0.0) * 0.18;
  return sdRoundBox2(q - vec2(0.0, -sh * 0.5), vec2(12.5, 18.5 - sh), 4.0) + e;
}
float sleeveSD(vec2 q) { return sdTaper(q, vec2(-9.8, 11.0), vec2(5.5, -6.5), 3.4, 2.8); }
float vNeck(vec2 q) { return abs(q.x - V_TIP.x) - (q.y - V_TIP.y) * 0.62; }   // < 0 inside the V
float coatHeight(vec2 q, float dBody) {
  float rim = smoothstep(0.0, 2.6, -dBody);
  float folds = smoothstep(0.55, 1.0, sin(q.x * 0.31 + fbm(q * 0.07, 2) * 5.0)) * 0.8
              + sin((q.x * 0.6 + q.y) * 0.21 + 1.3) * 0.3;
  float h = (2.1 + folds) * (0.25 + 0.75 * sqrt(rim));
  float inV = smoothstep(0.25, -0.25, vNeck(q)) * step(V_TIP.y, q.y);
  // lapels: raised band beside the V, rolling over at the outer edge
  float lap = smoothstep(3.6, 3.2, vNeck(q)) * (1.0 - inV) * step(V_TIP.y - 1.0, q.y) * smoothstep(19.0, 15.0, q.y);
  h += lap * 0.45;
  // collar band across the back neck
  h += smoothstep(15.8, 16.6, q.y) * 0.35 * (1.0 - inV);
  // inside of the coat seen through the V
  h -= inV * 1.1;
  // centre-front overlap step below the V
  h += smoothstep(-2.25, -1.85, -q.x + V_TIP.x) * step(q.y, V_TIP.y) * 0.25;
  // sleeve folded across the body, rounded profile
  float ds = sleeveSD(q);
  float sp = sqrt(smoothstep(0.2, -1.8, ds));
  h = mix(h, max(h, 2.6) + 1.7, sp);
  return h;
}
void coat(inout Surf s, vec2 p, float fw) {
  float d = coatSD(p);
  if (d > 5.0) return;
  vec2 q = rot(COAT_R) * (p - COAT_C);
  castShadow(s, coatSD(p + gLightSlope * 2.8), 2.8, fw, 0.8);
  contactAO(s, d, 2.8, 0.55);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float h = coatHeight(q, d);
  float e = 0.3;
  vec2 g = vec2(coatHeight(q + vec2(e, 0), coatSD(p + rot(-COAT_R) * vec2(e, 0))) - h,
                coatHeight(q + vec2(0, e), coatSD(p + rot(-COAT_R) * vec2(0, e))) - h) / e;
  g = transpose(rot(COAT_R)) * g;
  float bump;
  vec3 c = woolTex(q, fw, vec3(0.042, 0.047, 0.060), bump);
  // seams and creases
  float dl1 = sdSeg2(q, V_TIP, vec2(-8.6, 17.2));
  float dl2 = sdSeg2(q, V_TIP, vec2(4.6, 17.2));
  float dfe = sdSeg2(q, V_TIP, vec2(-2.0, -19.0));
  float roll = abs(vNeck(q) - 3.4);
  float crease = exp(-min(min(dl1, dl2), dfe) * min(min(dl1, dl2), dfe) / 0.02) + exp(-roll * roll / 0.03) * 0.6 * step(V_TIP.y - 1.0, q.y);
  c *= 1.0 - 0.55 * crease;
  // pocket flaps with top-stitching
  for (int k = 0; k < 2; k++) {
    vec2 pq = q - vec2(k == 0 ? -7.2 : 6.0, -9.5);
    float pd = sdRoundBox2(pq, vec2(3.3, 1.1), 0.4);
    float edge = exp(-pd * pd / 0.015);
    float stitch = exp(-(pd + 0.25) * (pd + 0.25) / 0.004) * step(0.45, fract((pq.x + pq.y) * 2.2));
    c *= 1.0 - 0.45 * edge;
    c = mix(c, c * 2.2, stitch * 0.5);
  }
  // sleeve cuff seam
  vec2 sdir = normalize(vec2(5.5, -6.5) - vec2(-9.8, 11.0));
  float along = dot(q - vec2(-9.8, 11.0), sdir);
  float ds = sleeveSD(q);
  float cuff = exp(-pow(along - 19.5, 2.0) / 0.03) * step(ds, 0.0);
  c *= 1.0 - 0.5 * cuff;
  // shadow of the folded sleeve onto the body
  float sleeveOn = step(ds, 0.0);
  float dss = sleeveSD(rot(COAT_R) * (p + gLightSlope * 1.7 - COAT_C));
  float selfSh = (1.0 - sleeveOn) * (1.0 - smoothstep(-0.5, 0.6, dss));
  Surf o = mkSurf(c, 0.85, h);
  o.sheen = 0.6;
  vec3 n = normalize(vec3(-g.x * 0.9 + bump * 0.08, 1.0, -g.y * 0.9));
  o.n = n;
  o.shadow *= 1.0 - 0.7 * selfSh;
  o.ao *= 1.0 - 0.5 * exp(-max(ds, 0.0) / 0.5) * (1.0 - sleeveOn);
  // lining inside the V neck, with the scar where the label was cut out
  vec2 lq = q - vec2(V_TIP.x, 15.3);
  float inV = smoothstep(0.15, -0.15, vNeck(q)) * step(V_TIP.y, q.y) * step(q.y, 17.8);
  float lining = inV * (1.0 - smoothstep(0.0, 1.0, max(ds + 0.3, 0.0) < 0.01 ? 1.0 : 0.0));
  if (lining > 0.0) {
    float det = 1.0 - smoothstep(0.03, 0.12, fw);
    float satin = sin((lq.x * 0.2 + lq.y) * 120.0) * 0.5 + 0.5;
    vec3 lc = vec3(0.16, 0.052, 0.045) * (0.85 + 0.25 * satin * det) * (0.85 + 0.3 * fbm(lq * 0.5, 3));
    vec2 sq = lq - vec2(0.0, 0.6);
    // unfaded rectangle where the label used to be
    float scar = cover(sdBox2(sq, vec2(2.1, 0.68)), fw);
    lc = mix(lc, vec3(0.25, 0.09, 0.075), scar * 0.85);
    float holes = 0.0;
    for (int k = 0; k < 6; k++) {
      float yy = -0.55 + float(k) * 0.22;
      holes = max(holes, cover(length(vec2(abs(sq.x) - 2.1, sq.y - yy)) - 0.045, fw));
    }
    lc = mix(lc, vec3(0.03, 0.01, 0.01), holes * 0.8);
    float stub = 0.0;
    for (int k = 0; k < 4; k++) {
      float fk = float(k);
      float sd0 = fk < 2.0 ? -1.0 : 1.0;
      vec2 a0 = vec2(sd0 * 2.1, -0.5 + mod(fk, 2.0) * 0.9);
      vec2 b0 = a0 + vec2(sd0 * (0.25 + 0.25 * hash11(fk)), 0.15 * (hash11(fk + 3.0) - 0.5));
      stub = max(stub, cover(sdSeg2(sq, a0, b0) - 0.028, fw));
    }
    lc = mix(lc, vec3(0.62, 0.58, 0.48), stub);
    Surf L = mkSurf(lc, 0.32, h);
    L.n = normalize(n + vec3(0.0, 0.0, 0.05 * sin(lq.x * 0.8)));
    L.sheen = 0.25;
    // the lapels shade the inside of the V
    L.ao *= 0.55 + 0.45 * smoothstep(0.0, -2.0, vNeck(q));
    L.shadow *= 0.5 + 0.5 * smoothstep(0.0, -1.5, vNeck(q));
    paint(o, L, lining);
  }
  for (int k = 0; k < 3; k++) {
    vec2 bq = q - vec2(-4.6, 3.5 - float(k) * 8.5);
    float r2 = length(bq);
    float ba = cover(r2 - 1.1, fw);
    if (ba > 0.0) {
      Surf B = mkSurf(vec3(0.025, 0.022, 0.02) * (1.0 + 0.4 * smoothstep(0.8, 1.05, r2)), 0.35, h + 0.35);
      vec2 bg = bq / max(r2, 0.01);
      float bk = smoothstep(0.5, 1.1, r2) * 0.8;
      B.n = normalize(vec3(bg.x * bk, 1.0, bg.y * bk));
      float holes = 0.0;
      for (int j = 0; j < 4; j++) {
        float aj = float(j) * 1.5708 + 0.6;
        holes = max(holes, cover(length(bq - 0.32 * vec2(cos(aj), sin(aj))) - 0.1, fw));
      }
      B.alb *= 1.0 - 0.8 * holes;
      paint(o, B, ba);
    }
  }
  paint(s, o, a);
}

// ------------------------------------------------------------------ the removed label
float labelSD(vec2 lq) {
  float fr = (vnoise(vec2(lq.y * 18.0, sign(lq.x) * 3.0)) - 0.5) * 0.12;
  return sdBox2(lq, vec2(2.15 + fr, 0.7));
}
vec3 labelColor(vec2 lq, float fw, out float bump) {
  float det = 1.0 - smoothstep(0.02, 0.08, fw);
  float ribs = sin(lq.y * 160.0) * 0.5 + 0.5;
  float weft = sin(lq.x * 90.0) * 0.5 + 0.5;
  bump = (ribs * 0.7 + weft * 0.3 - 0.5) * det;
  vec3 c = vec3(0.50, 0.46, 0.38) * (0.9 + 0.12 * ribs * det + 0.05 * weft * det);
  float band = step(0.48, abs(lq.y)) * step(abs(lq.y), 0.6);
  c = mix(c, vec3(0.42, 0.30, 0.22), band * 0.7);
  return c * (0.9 + 0.15 * fbm(lq * 3.0, 3));
}
float labelThreads(vec2 lq, float fw) {
  float th = 0.0;
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    float side = mod(fk, 2.0) * 2.0 - 1.0;
    vec2 a0 = vec2(side * 2.12, -0.5 + fk * 0.23);
    vec2 b0 = a0 + vec2(side * (0.3 + 0.35 * hash11(fk * 3.3)), (hash11(fk * 5.1) - 0.5) * 0.3);
    th = max(th, cover(sdSeg2(lq, a0, b0) - 0.022, fw));
  }
  return th;
}
const vec2 LABEL_C = vec2(3.0, 27.5);
const float LABEL_R = 0.25;
void labelOnTable(inout Surf s, vec2 p, float fw) {
  vec2 lq = rot(LABEL_R) * (p - LABEL_C);
  float d = labelSD(lq);
  if (d > 3.0) return;
  castShadow(s, labelSD(rot(LABEL_R) * (p + gLightSlope * 0.08 - LABEL_C)), 0.08, fw, 0.6);
  contactAO(s, d, 0.1, 0.4);
  float a = max(cover(d, fw), labelThreads(lq, fw));
  if (a <= 0.0) return;
  float bump;
  Surf o = mkSurf(labelColor(lq, fw, bump), 0.75, 0.08);
  o.n = normalize(vec3(0.03 * sin(lq.x * 1.4), 1.0, bump * 0.12));
  o.sheen = 0.3;
  paint(s, o, a);
}

// ------------------------------------------------------------------ scissors
float scissorsSD(vec2 q, out float ring) {
  float b1 = sdTaper(q, vec2(0.0, 0.0), vec2(11.5, 0.9), 0.55, 0.06);
  float b2 = sdTaper(q, vec2(0.0, 0.0), vec2(11.4, -1.1), 0.5, 0.05);
  float r1 = abs(length((q - vec2(-4.2, 1.9)) * vec2(1.0, 1.25)) - 1.55) - 0.42;
  float r2 = abs(length((q - vec2(-4.4, -2.2)) * vec2(1.0, 1.15)) - 1.75) - 0.45;
  float sh1 = sdTaper(q, vec2(-0.2, 0.2), vec2(-2.9, 1.5), 0.45, 0.4);
  float sh2 = sdTaper(q, vec2(-0.2, -0.2), vec2(-2.8, -1.6), 0.45, 0.42);
  ring = min(min(r1, r2), min(sh1, sh2));
  return min(min(b1, b2), ring);
}
const vec2 SCI_C = vec2(9.5, -8.0);
const float SCI_R = -0.9;
void scissors(inout Surf s, vec2 p, float fw) {
  vec2 q = rot(SCI_R) * (p - SCI_C);
  float ring;
  float d = scissorsSD(q, ring);
  if (d > 3.0) return;
  float rs;
  castShadow(s, scissorsSD(rot(SCI_R) * (p + gLightSlope * 0.7 - SCI_C), rs), 0.7, fw, 0.8);
  contactAO(s, d, 0.5, 0.5);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  vec2 g = vec2(scissorsSD(q + vec2(0.05, 0), rs) - d, scissorsSD(q + vec2(0, 0.05), rs) - d) / 0.05;
  g = transpose(rot(SCI_R)) * g;
  bool isRing = ring <= d + 1e-3;
  Surf o = mkSurf(isRing ? vec3(0.02, 0.02, 0.022) : vec3(0.55, 0.56, 0.58), isRing ? 0.4 : 0.18, isRing ? 0.75 : 0.35);
  o.metal = isRing ? 0.0 : 1.0;
  o.n = bevelN(-g, d, 0.4);
  if (!isRing) o.alb *= 0.85 + 0.25 * vnoise(vec2(q.x * 0.6, q.y * 40.0));
  o.alb = mix(o.alb, vec3(0.35, 0.32, 0.28), cover(length(q - vec2(0.2, 0.0)) - 0.33, fw));
  paint(s, o, a);
}

// ------------------------------------------------------------------ tweezers
// local frame: back end at x = 0, tips at x = 12
float tweezSD(vec2 q, float open) {
  float a1 = sdTaper(q, vec2(0.0, 0.0), vec2(12.0, 0.32 + open), 0.36, 0.06);
  float a2 = sdTaper(q, vec2(0.0, 0.0), vec2(12.0, -0.32 - open), 0.36, 0.06);
  float back = sdTaper(q, vec2(-0.6, 0.0), vec2(0.2, 0.0), 0.42, 0.4);
  return min(min(a1, a2), back);
}
const vec2 TWZ_C = vec2(19.0, 22.0);
const float TWZ_R = 2.75;
void tweezersFlat(inout Surf s, vec2 p, float fw) {
  vec2 q = rot(TWZ_R) * (p - TWZ_C);
  float d = tweezSD(q, 0.12);
  if (d > 2.5) return;
  castShadow(s, tweezSD(rot(TWZ_R) * (p + gLightSlope * 0.4 - TWZ_C), 0.12), 0.4, fw, 0.75);
  contactAO(s, d, 0.3, 0.45);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  vec2 g = vec2(tweezSD(q + vec2(0.04, 0), 0.12) - d, tweezSD(q + vec2(0, 0.04), 0.12) - d) / 0.04;
  g = transpose(rot(TWZ_R)) * g;
  Surf o = mkSurf(vec3(0.6, 0.6, 0.62) * (0.85 + 0.25 * vnoise(vec2(q.x * 0.5, q.y * 50.0))), 0.22, 0.3);
  o.metal = 1.0;
  o.n = bevelN(-g, d, 0.3);
  paint(s, o, a);
}

// ------------------------------------------------------------------ manila evidence tag
float tagSD(vec2 q) {
  float d = sdBox2(q, vec2(4.2, 2.3));
  d = max(d, dot(q - vec2(-4.2, 2.3), normalize(vec2(-1.0, 1.0))) + 0.9);
  d = max(d, dot(q - vec2(-4.2, -2.3), normalize(vec2(-1.0, -1.0))) + 0.9);
  return d;
}
void tag(inout Surf s, vec2 p, float fw, vec2 C, float ang, float seed) {
  vec2 q = rot(ang) * (p - C);
  if (length(q) > 20.0) return;
  float d = tagSD(q);
  castShadow(s, tagSD(rot(ang) * (p + gLightSlope * 0.12 - C)), 0.12, fw, 0.7);
  contactAO(s, d, 0.1, 0.35);
  vec2 sa = vec2(-3.3, 0.0);
  float str = 1e3;
  vec2 prev = sa;
  for (int k = 1; k < 7; k++) {
    float fk = float(k);
    vec2 nx = sa + vec2(-fk * 2.2, sin(fk * 1.3 + seed) * 1.4 + fk * 0.3);
    str = min(str, sdSeg2(q, prev, nx));
    prev = nx;
  }
  float sA = cover(str - 0.07, fw);
  castShadow(s, str - 0.07, 0.1, fw, 0.4);
  float a = cover(d, fw);
  if (a > 0.0) {
    float bump;
    vec3 c = paperTex(q + seed * 10.0, fw, vec3(0.50, 0.37, 0.20), bump);
    float er = length(q - sa);
    float ring = cover(abs(er - 0.55) - 0.22, fw);
    float hole = cover(er - 0.3, fw);
    c = mix(c, vec3(0.42, 0.30, 0.16), ring);
    float ink = scribble(q - vec2(-2.2, -1.7), 4.0, 0.85, 6.0, fw, seed);
    c = mix(c, vec3(0.06, 0.06, 0.09), ink * 0.85);
    float rl = 1.0 - smoothstep(0.0, 0.03 + fw, abs(fract((q.y + 1.7) / 0.85) - 0.5) * 0.85 - 0.38);
    c = mix(c, vec3(0.30, 0.22, 0.12), rl * 0.25 * step(-2.6, q.x));
    Surf o = mkSurf(c, 0.8, 0.1);
    o.n = normalize(vec3(bump * 0.05, 1.0, bump * 0.05));
    paint(s, o, a * (1.0 - hole));
  }
  if (sA > 0.0) paint(s, mkSurf(vec3(0.46, 0.42, 0.33), 0.9, 0.15), sA);
}

// ------------------------------------------------------------------ wallet
const vec2 WAL_C = vec2(-8.5, -22.5);
const float WAL_R = 0.15;
void wallet(inout Surf s, vec2 p, float fw) {
  vec2 q = rot(WAL_R) * (p - WAL_C);
  float d = sdRoundBox2(q, vec2(8.0, 4.4), 0.7);
  if (d > 3.0) return;
  castShadow(s, sdRoundBox2(rot(WAL_R) * (p + gLightSlope * 0.9 - WAL_C), vec2(8.0, 4.4), 0.7), 0.9, fw, 0.8);
  contactAO(s, d, 0.8, 0.55);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  vec3 wv = worley(q * 3.2);
  float det = 1.0 - smoothstep(0.03, 0.12, fw);
  float pebble = (wv.y - wv.x) * det;
  vec3 c = vec3(0.030, 0.022, 0.019) * (0.85 + 0.3 * pebble);
  float spine = 1.0 - smoothstep(0.0, 0.35 + fw, abs(q.x));
  float pd = sdRoundBox2(vec2(abs(q.x) - 4.1, q.y + 1.1), vec2(3.3, 2.2), 0.4);
  float pk = cover(pd, fw);
  float pkEdge = 1.0 - smoothstep(0.0, 0.08 + fw, abs(pd));
  float st = abs(sdRoundBox2(q, vec2(7.5, 3.9), 0.5));
  float dash = step(0.5, fract((q.x + q.y) * 1.6));
  float stitch = (1.0 - smoothstep(0.0, 0.05 + fw, st)) * dash;
  c = mix(c, vec3(0.16, 0.14, 0.12), stitch * 0.7);
  c *= 1.0 - 0.5 * spine;
  c *= 1.0 + 0.25 * pk;
  Surf o = mkSurf(c, 0.42 - 0.15 * pebble, 0.8);
  vec2 e = vec2(sdRoundBox2(q + vec2(0.1, 0), vec2(8.0, 4.4), 0.7) - d, sdRoundBox2(q + vec2(0, 0.1), vec2(8.0, 4.4), 0.7) - d) / 0.1;
  o.n = normalize(bevelN(-(transpose(rot(WAL_R)) * e), d, 0.6) + vec3(pebble * 0.15, 0.0, pkEdge * 0.3));
  o.ao *= 1.0 - 0.4 * pkEdge;
  paint(s, o, a);
}

// ------------------------------------------------------------------ comb
const vec2 COMB_C = vec2(-8.0, -33.0);
const float COMB_R = 0.05;
float combSD(vec2 q) {
  float spineD = sdRoundBox2(q - vec2(0.0, 0.9), vec2(7.0, 0.55), 0.4);
  float teethZone = sdBox2(q - vec2(0.0, -0.4), vec2(6.6, 1.0));
  float tf = abs(fract(q.x * (q.x > 0.0 ? 2.6 : 1.7)) - 0.5);
  return min(spineD, max(teethZone, tf - 0.28));
}
void comb(inout Surf s, vec2 p, float fw) {
  vec2 q = rot(COMB_R) * (p - COMB_C);
  float d = combSD(q);
  if (d > 3.0) return;
  vec2 qs = rot(COMB_R) * (p + gLightSlope * 0.3 - COMB_C);
  castShadow(s, min(sdRoundBox2(qs - vec2(0.0, 0.9), vec2(7.0, 0.55), 0.4), sdBox2(qs - vec2(0.0, -0.4), vec2(6.6, 1.0)) + 0.1), 0.3, fw, 0.65);
  contactAO(s, d, 0.25, 0.4);
  float a = cover(d, fw * 1.2);
  if (a <= 0.0) return;
  float m = fbm(q * 1.8, 4);
  Surf o = mkSurf(mix(vec3(0.10, 0.045, 0.015), vec3(0.42, 0.21, 0.06), smoothstep(0.4, 0.7, m)), 0.2, 0.3);
  paint(s, o, a);
}

// ------------------------------------------------------------------ sunglasses
const vec2 SUN_C = vec2(8.0, -21.0);
const float SUN_R = 0.3;
void sunglasses(inout Surf s, vec2 p, float fw) {
  vec2 q = rot(SUN_R) * (p - SUN_C);
  if (length(q) > 9.0) return;
  vec2 l1 = (q - vec2(-3.1, 0.0)) * vec2(1.0, 1.18);
  vec2 l2 = (q - vec2(3.1, 0.0)) * vec2(1.0, 1.18);
  float lens = min(length(l1), length(l2)) - 2.5;
  float frame = abs(lens) - 0.22;
  float bridge = sdSeg2(q, vec2(-0.75, 0.9), vec2(0.75, 0.9)) - 0.18;
  float temples = min(sdSeg2(q, vec2(-5.4, 0.9), vec2(5.0, 1.8)) - 0.16, sdSeg2(q, vec2(5.4, 0.9), vec2(-4.6, 2.1)) - 0.16);
  float fr = min(min(frame, bridge), temples);
  vec2 qs = rot(SUN_R) * (p + gLightSlope * 1.2 - SUN_C);
  float lsS = min(length((qs - vec2(-3.1, 0.0)) * vec2(1.0, 1.18)), length((qs - vec2(3.1, 0.0)) * vec2(1.0, 1.18))) - 2.5;
  castShadow(s, lsS, 1.2, fw, 0.45);
  castShadow(s, abs(lsS) - 0.22, 1.2, fw, 0.5);
  contactAO(s, min(lens, fr), 1.0, 0.35);
  float aL = cover(lens, fw);
  float aF = cover(fr, fw);
  if (aL > 0.0) {
    Surf L = mkSurf(vec3(0.01, 0.012, 0.01), 0.05, 1.2);
    vec2 gd = length(l1) < length(l2) ? l1 : l2;
    L.n = normalize(vec3(gd.x * 0.12, 1.0, gd.y * 0.12));
    paint(s, L, aL);
  }
  if (aF > 0.0) paint(s, mkSurf(vec3(0.03, 0.02, 0.018), 0.3, 1.3), aF);
}

// ------------------------------------------------------------------ coins
void coin(inout Surf s, vec2 p, float fw, vec2 C, float r, vec3 metalC, float seed) {
  vec2 q = p - C;
  float d = length(q) - r;
  if (d > 2.0) return;
  castShadow(s, length(p + gLightSlope * 0.2 - C) - r, 0.2, fw, 0.75);
  contactAO(s, d, 0.15, 0.4);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float rr = length(q) / r;
  float rim = smoothstep(0.82, 0.9, rr);
  float relief = fbm(rot(seed) * q * 2.2 + seed, 3) * (1.0 - rim);
  float ring = 1.0 - smoothstep(0.0, 0.03, abs(rr - 0.78));
  Surf o = mkSurf(metalC * (0.75 + 0.35 * relief + 0.2 * rim), 0.28 + 0.2 * relief, 0.2);
  o.metal = 1.0;
  vec2 gq = q / max(length(q), 1e-3);
  o.n = normalize(vec3(gq.x * rim * 0.6 + (relief - 0.5) * 0.3, 1.0, gq.y * rim * 0.6 + ring * 0.2));
  paint(s, o, a);
}

Surf sceneAt(vec2 p, float fw, bool held) {
  Surf s = woodTable(p, fw);
  coat(s, p, fw);
  scissors(s, p, fw);
  if (!held) { tweezersFlat(s, p, fw); labelOnTable(s, p, fw); }
  tag(s, p, fw, vec2(-15.0, -9.0), 1.35, 1.0);
  tag(s, p, fw, vec2(14.5, -32.0), -0.45, 2.0);
  wallet(s, p, fw);
  comb(s, p, fw);
  sunglasses(s, p, fw);
  coin(s, p, fw, vec2(-0.5, -31.0), 1.25, vec3(0.62, 0.40, 0.22), 1.0);
  coin(s, p, fw, vec2(2.3, -29.8), 1.05, vec3(0.62, 0.62, 0.62), 2.0);
  coin(s, p, fw, vec2(-2.8, -29.0), 0.95, vec3(0.6, 0.55, 0.45), 3.0);
  return s;
}

// ------------------------------------------------------------------ held tweezers + label
// Plane through the grip point; U runs from the tips toward the (off-screen) hand.
void heldFrame(out vec3 C, out vec3 U, out vec3 V) {
  float lift = uAnim.x;
  vec2 grip = LABEL_C + vec2(2.0, -0.3);
  C = vec3(grip.x, 0.14 + lift * 3.2, grip.y);
  U = normalize(vec3(0.80, 0.04 + 0.42 * lift, -0.34));
  V = normalize(cross(vec3(0, 1, 0), U));
}
bool planeHit(vec3 ro, vec3 rd, vec3 C, vec3 U, vec3 V, out vec2 uv, out float t) {
  vec3 N = normalize(cross(U, V));
  float den = dot(rd, N);
  if (abs(den) < 1e-4) return false;
  t = dot(C - ro, N) / den;
  if (t <= 0.0) return false;
  vec3 P = ro + rd * t;
  uv = vec2(dot(P - C, U), dot(P - C, V));
  return true;
}
// distances in the held plane: label hangs from the tips (uv.x < 0), tweezers run to +uv.x
float heldLabelD(vec2 uv, out vec2 lq) { lq = vec2(uv.x + 1.9, uv.y); return labelSD(lq); }
float heldTweezD(vec2 uv) { return tweezSD(vec2(12.0 - uv.x, uv.y), 0.015); }

void main() {
  vec3 ro;
  vec3 rd = deskRay(ro);
  bool held = uAnim.y > 0.5;
  float t0 = -ro.y / rd.y;
  vec3 P = ro + rd * t0;
  float fw = filterWidth(t0, rd);
  setLightSlope(P);
  Surf s = sceneAt(P.xz, fw, held);
  if (s.h > 0.05) {
    float t1 = (s.h - ro.y) / rd.y;
    vec3 P1 = ro + rd * t1;
    Surf s1 = sceneAt(P1.xz, fw, held);
    if (s1.h > 0.05) { s = s1; P = P1; t0 = t1; }
  }
  vec3 Pw = vec3(P.x, s.h, P.z);
  vec3 C, U, V;
  if (held) {
    heldFrame(C, U, V);
    vec3 L = normalize(uLampPos - Pw);
    vec2 suv; float st;
    if (planeHit(Pw, L, C, U, V, suv, st)) {
      vec2 lq;
      float dm = min(heldLabelD(suv, lq), heldTweezD(suv));
      float blur = 0.06 + st * 0.10;
      s.shadow *= 1.0 - 0.75 * (1.0 - smoothstep(-blur, blur, dm));
    }
  }
  vec3 col = shade(s, Pw, -rd);

  if (held) {
    vec2 uv; float th;
    if (planeHit(ro, rd, C, U, V, uv, th) && th < t0) {
      float fwh = filterWidth(th, rd) * 0.7;
      vec3 Ph = ro + rd * th;
      vec2 lq;
      float dl = heldLabelD(uv, lq);
      float dt = heldTweezD(uv);
      vec3 N = normalize(cross(U, V));
      if (dot(N, -rd) < 0.0) N = -N;
      float aL = max(cover(dl, fwh), labelThreads(lq, fwh));
      float aT = cover(dt, fwh);
      if (aL > 0.0 || aT > 0.0) {
        Surf h = mkSurf(vec3(0.5), 0.5, Ph.y);
        if (aL > 0.0) {
          float bump;
          h.alb = labelColor(lq, fwh, bump);
          h.n = normalize(N + V * bump * 0.1);
          h.rough = 0.75;
          h.sheen = 0.3;
        }
        if (aT > 0.0 && dt < dl) {
          h.alb = vec3(0.62, 0.62, 0.64) * (0.85 + 0.2 * vnoise(vec2(uv.x * 0.5, uv.y * 50.0)));
          h.metal = 1.0; h.rough = 0.2;
          vec2 g = vec2(heldTweezD(uv + vec2(0.04, 0.0)) - dt, heldTweezD(uv + vec2(0.0, 0.04)) - dt) / 0.04;
          float k = smoothstep(-0.3, 0.0, dt);
          h.n = normalize(N - (U * g.x + V * g.y) * k * 1.2);
        }
        col = mix(col, shade(h, Ph, -rd), max(aL, aT));
      }
    }
  }
  col += dustMotes(vUV, uLens.w);
  col += vec3(uAnim.z);
  fragColor = vec4(col, t0);
}
