// Scene 3b: the opened suitcase. Wig, folded knitwear, cosmetics with labels
// removed, a fold of foreign banknotes. Top-down, units cm.
#include "desk_common.glsl"

float gPW;
vec3 srgb2lin(vec3 c) { return pow(c, vec3(2.2)); }

const vec2 CASE_C = vec2(0.0, -12.0);
const vec2 CASE_HS = vec2(31.0, 20.0);
const vec2 LID_C = vec2(0.0, 29.5);
const float RIM_H = 11.0;
const float FLOOR_H = 1.6;

// ---------------------------------------------------------------- wig: domed hairpiece, strands radiating from a crown
const vec2 WIG_C = vec2(-14.0, -10.5);
const vec2 WIG_CROWN = vec2(-7.0, 5.0);  // relative to WIG_C: parting near the upper-left edge
const float WIG_NL = 120.0;              // locks around the crown (integer: keeps the atan seam invisible)
const float WIG_NS = 760.0;              // individual strands around the crown
float wrapA(float a) { return a - TAU * floor((a + PI) / TAU); }
float wigBase(vec2 q) { return length(q * vec2(0.92, 1.18)) - 11.5; }
float wigSD(vec2 p) {
  vec2 q = p - WIG_C;
  return wigBase(q) + (fbm(q * 0.25, 3) - 0.5) * 2.4;
}
// strand coordinate: constant along each strand (log spiral + broad waves)
float wigPsi(vec2 q, out float r) {
  vec2 d = q - WIG_CROWN;
  r = length(d) + 1e-3;
  float psi = atan(d.y, d.x) + 0.42 * log(1.0 + r);
  float ph = 5.0 * sin(psi * 3.0 + 1.3) + 2.5 * sin(psi * 7.0 - 0.4);
  float amp = 0.3 * smoothstep(1.0, 4.5, r);
  return psi + amp / max(r, 1.0) * sin(r * 1.1 + ph);
}
// extra waviness of the strands inside one lock (each lock has its own phase)
float lockWave(float r, float hl) {
  return (0.10 + 0.22 * hl) / max(r, 1.0) * sin(r * (1.6 + 1.2 * hl) + hl * 40.0);
}
float wigHeight(vec2 q) {
  float re = length(q * vec2(0.92, 1.18)) / 11.5;
  return FLOOR_H + 0.4 + 5.6 * sqrt(max(1.0 - re * re, 0.0));
}
void wig(inout Surf s, vec2 p, float fw) {
  vec2 q = p - WIG_C;
  float dBase = wigSD(p);
  if (dBase > 3.5) return;
  float h0 = wigHeight(q);
  castShadow(s, wigSD(p + gLightSlope * h0 * 0.6), h0 * 0.6, fw, 0.75);
  contactAO(s, dBase, 3.0, 0.65);

  float r;
  float ps = wigPsi(q, r);
  // locks (clumps)
  float Lk = ps * WIG_NL / TAU + 0.22 * sin(ps * 9.0 + r * 0.5) + 0.12 * sin(ps * 23.0 - r * 0.8);
  float lockId = mod(floor(Lk), WIG_NL);
  float lx = fract(Lk) * 2.0 - 1.0;
  float hl = hash11(lockId * 1.37 + 0.5);
  float arcL = TAU * r / WIG_NL;
  float kL = smoothstep(0.4, 1.6, arcL / max(fw, 1e-4));
  float bump = sqrt(max(1.0 - lx * lx, 0.0));
  float ps2 = ps + lockWave(r, hl);

  // strands: a visible layer and a finer one
  float S = ps2 * WIG_NS / TAU;
  float sId = mod(floor(S), WIG_NS);
  float hs = hash11(sId * 0.731 + 3.1);
  float S2 = ps2 * (WIG_NS * 3.0) / TAU;
  float hs2 = hash11(mod(floor(S2), WIG_NS * 3.0) * 0.377 + 1.7);
  float arcS = TAU * r / WIG_NS;
  float kS = smoothstep(0.6, 2.2, arcS / max(fw, 1e-4));
  float kS2 = smoothstep(0.6, 2.2, arcS / 3.0 / max(fw, 1e-4));
  float ridge = sin(PI * fract(S));
  float along = vnoise(vec2(sId * 0.173, r * 2.4));

  // wispy, tapering edge: only some strands reach further out
  float dEdge = dBase - (hl - 0.5) * 0.6;
  float a = cover(dEdge, fw * 1.2 + 0.04);
  if (dEdge > 0.0) {
    float tipLen = 0.6 + 1.8 * hl * fract(hs * 7.3);
    float k = 1.0 - dEdge / tipLen;
    float present = step(0.0, k) * smoothstep(0.15, 0.55, ridge * k + 0.3 * k);
    a = max(a, present * mix(0.35, 0.95, kS) * k);
  }
  if (a <= 0.002) return;

  // flow tangent from the gradient of the strand coordinate (same lock)
  const float e = 0.03;
  float r1;
  float gx = wrapA(wigPsi(q + vec2(e, 0.0), r1) + lockWave(r1, hl) - ps2);
  float gy = wrapA(wigPsi(q + vec2(0.0, e), r1) + lockWave(r1, hl) - ps2);
  vec2 T2 = normalize(vec2(-gy, gx) + 1e-6);
  if (dot(T2, q - WIG_CROWN) < 0.0) T2 = -T2;
  vec2 A2 = vec2(-T2.y, T2.x);
  float h = h0 + 0.2 * bump * kL;
  float slope = (wigHeight(q + T2 * 0.2) - h0) / 0.2;

  float strand = mix(0.8, (0.30 + 0.95 * hs) * (0.45 + 0.55 * ridge), kS) * mix(1.0, 0.7 + 0.6 * hs2, kS2) * (0.65 + 0.7 * along);
  vec3 hairC = mix(vec3(0.020, 0.0125, 0.008), vec3(0.046, 0.028, 0.016), hl);
  vec3 alb = hairC * strand * mix(1.0, 0.5 + 0.5 * bump, kL);
  Surf o = mkSurf(alb, 1.0, h);
  vec2 dq = q * vec2(0.92 * 0.92, 1.18 * 1.18) / 11.5;
  float re = length(q * vec2(0.92, 1.18)) / 11.5;
  vec3 n = normalize(vec3(dq.x * 0.8, sqrt(max(1.0 - re * re, 0.08)), dq.y * 0.8));
  n = normalize(n + vec3(A2.x, 0.0, A2.y) * lx * 0.3 * kL);
  o.n = n;
  o.ao *= mix(1.0, 0.5 + 0.5 * bump, kL);
  o.sheen = 0.0;

  // Kajiya-Kay highlights, broken up per strand so the shine reads as individual hairs
  vec3 P = vec3(p.x, h, p.y);
  float wv = r * (1.6 + 1.2 * hl) + hl * 40.0;
  vec3 T3 = normalize(vec3(T2.x, slope + 0.32 * cos(wv) + 0.1 * cos(r * 1.1), T2.y));
  vec3 Lv = uLampPos - P;
  float dist = length(Lv);
  vec3 L = Lv / dist;
  vec3 V = normalize(uCamPos - P);
  vec3 Hh = normalize(L + V);
  float t1 = dot(normalize(T3 + n * 0.10), Hh);
  float t2 = dot(normalize(T3 - n * 0.14), Hh);
  float s1 = pow(sqrt(max(1.0 - t1 * t1, 0.0)), 110.0);
  float s2 = pow(sqrt(max(1.0 - t2 * t2, 0.0)), 30.0);
  float spot = smoothstep(uLampP.y, uLampP.x, dot(-L, normalize(uLampTa - uLampPos)));
  float att = uLampP.z / (1.0 + dist * dist / (uLampP.w * uLampP.w));
  float vis = max(dot(n, L), 0.0) * o.ao;
  float sp = mix(0.5, pow(hs, 2.2) * 2.6 * (0.4 + 0.9 * along) * (0.4 + 0.6 * ridge), kS) * mix(1.0, 0.5 + hs2, kS2);
  o.emit = uLampCol * att * spot * vis * (s1 * 0.12 * sp + s2 * 0.16 * (0.4 + 0.6 * sp) * vec3(0.62, 0.38, 0.22));
  paint(s, o, clamp(a, 0.0, 1.0));
}

// ---------------------------------------------------------------- folded cardigan (heathered blue-grey knit)
const vec2 KNIT_C = vec2(13.0, -6.0);
const float KNIT_R = 0.06;
const vec3 YARN = vec3(0.085, 0.112, 0.140);
float knitSD(vec2 p) { vec2 q = rot(KNIT_R) * (p - KNIT_C); return sdRoundBox2(q, vec2(12.5, 10.0), 2.2) + (fbm(q * 0.3, 2) - 0.5) * 0.8; }

// Stockinette "V" stitch. x in cm (column axis = x), cell = (column width, row height).
// Returns yarn height 0..1; n2 = in-plane normal tilt; purlCols recesses every other column (rib).
float stitchV(vec2 x, vec2 cell, float purlCols, out vec2 n2) {
  vec2 g = x / cell;
  vec2 id = floor(g);
  float best = 0.0;
  n2 = vec2(0.0);
  float rl = 0.25 * cell.x;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = id + vec2(float(i), float(j));
      float purl = purlCols * step(0.5, mod(c.x, 2.0));
      vec2 f = (g - c - vec2(0.5, 0.0)) * cell;
      for (int side = 0; side < 2; side++) {
        float sx = side == 0 ? -1.0 : 1.0;
        vec2 A = vec2(0.03 * sx, -0.15) * cell;
        vec2 B = vec2(0.30 * sx, 1.12) * cell;
        vec2 pa = f - A, ba = B - A;
        float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        vec2 off = pa - ba * t;
        float dd = length(off) / rl;
        float hgt = sqrt(max(1.0 - dd * dd, 0.0)) * (1.0 - 0.25 * t) * (1.0 - 0.6 * purl);
        if (hgt > best) { best = hgt; n2 = off / rl; }
      }
    }
  }
  return best;
}

void knit(inout Surf s, vec2 p, float fw) {
  float d = knitSD(p);
  if (d > 4.0) return;
  vec2 q = rot(KNIT_R) * (p - KNIT_C);
  float hTop = FLOOR_H + 4.2;
  castShadow(s, knitSD(p + gLightSlope * 4.0), 4.0, fw, 0.75);
  contactAO(s, d, 3.0, 0.6);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float det = 1.0 - smoothstep(0.035, 0.12, fw);

  // region layout (local cm, +y toward the neckline)
  float ax = abs(q.x);
  float vEdge = (q.y - 1.6 - 1.85 * ax) / 2.1;     // signed distance to the V-neck edge (cm), > 0 inside the V
  bool inV = vEdge > 0.0;
  bool vBand = !inV && vEdge > -2.0 && q.y > 1.0;
  bool placket = ax < 1.15 && q.y <= 1.6 + 1.85 * 1.15 && !inV && !vBand;
  bool hem = q.y < -7.3 && !placket;
  float cableX = ax - 4.9;
  bool cable = abs(cableX) < 1.35 && !hem && !placket && !vBand && !inV;

  vec2 n2 = vec2(0.0);
  float ht = 0.0;
  float tone = 1.0;
  float lvl = 0.0;  // extra height (cm) of raised features
  if (inV) {
    // inside of the back panel, with the back-neck rib at the top
    if (q.y > 8.4) { ht = stitchV(vec2(q.x, q.y * 1.15), vec2(0.36, 0.40), 1.0, n2); tone = 0.62; }
    else { ht = 0.5 + 0.5 * vnoise(q * vec2(5.0, 7.0)); tone = 0.38; n2 = vec2(vnoise(q * 6.0) - 0.5, vnoise(q * 6.0 + 7.0) - 0.5); }
    lvl = -0.9;
  } else if (vBand) {
    // front band follows the V edge; ribs run along the band
    float alongB = (q.y - 1.6) * 0.47 + ax * 0.88;
    ht = stitchV(vec2(-vEdge * 2.1, alongB), vec2(0.34, 0.40), 1.0, n2);
    lvl = 0.25;
  } else if (placket) {
    ht = stitchV(vec2(q.x, q.y), vec2(0.34, 0.40), 1.0, n2);
    lvl = 0.3;
  } else if (hem) {
    ht = stitchV(vec2(q.x, q.y), vec2(0.36, 0.42), 1.0, n2);
    tone = 0.92;
  } else if (cable) {
    // two-strand rope cable with alternating crossings, flanked by purl columns
    float P = 1.9;
    float w = 0.62;
    float xA = 0.52 * sin(PI * q.y / P), xB = -xA;
    float dA = abs(cableX - xA), dB = abs(cableX - xB);
    bool aTop = mod(floor(q.y / P + 0.5), 2.0) < 0.5;
    float hA = sqrt(max(1.0 - pow(dA / w, 2.0), 0.0));
    float hB = sqrt(max(1.0 - pow(dB / w, 2.0), 0.0));
    float crossing = exp(-pow(fract(q.y / P + 0.5) - 0.5, 2.0) * 30.0);
    float topH = aTop ? hA : hB, botH = aTop ? hB : hA;
    float xr = aTop ? cableX - xA : cableX - xB;
    if (topH > 0.0) { ht = topH; n2 = vec2(xr / w, 0.0); lvl = 0.35 + 0.2 * crossing; }
    else if (botH > 0.0) { ht = botH * (1.0 - 0.5 * crossing); n2 = vec2((aTop ? cableX - xB : cableX - xA) / w, 0.0); lvl = 0.2; tone = 0.85; }
    else { ht = 0.35 + 0.4 * vnoise(q * vec2(6.0, 8.0)); tone = 0.55; lvl = -0.1; }
    // stitch texture riding on the ropes
    vec2 sn;
    float st = stitchV(vec2(xr * 1.6, q.y), vec2(0.42, 0.40), 0.0, sn);
    ht *= 0.75 + 0.25 * st * det;
    n2 += sn * 0.35 * det;
  } else {
    ht = stitchV(q, vec2(0.50, 0.40), 0.0, n2);
    // purl columns beside the cables
    if (abs(abs(cableX) - 1.6) < 0.25) { tone *= 0.6; lvl = -0.08; }
  }
  // detail fades into an average at distance
  ht = mix(0.62, ht, det);
  n2 *= det;

  float heather = fbm(q * 1.1 + 5.0, 3);
  float fibre = vnoise(q * 28.0);
  vec3 c = YARN * (0.80 + 0.35 * heather) * (0.45 + 0.75 * ht) * tone * (0.92 + 0.16 * fibre * det);
  // occasional lighter fleck in the heathered yarn
  c = mix(c, YARN * 2.0, smoothstep(0.93, 0.99, vnoise(q * 9.0 + 3.3)) * 0.4 * det);
  float rim = smoothstep(0.0, 2.2, -d);
  float h = hTop * (0.6 + 0.4 * sqrt(rim)) + lvl;
  Surf o = mkSurf(c, 0.92, h);
  vec2 eg = vec2(knitSD(p + vec2(0.2, 0.0)) - d, knitSD(p + vec2(0.0, 0.2)) - d) / 0.2;
  // soft drape: low-frequency undulations of the folded body
  float drape = fbm(q * 0.18 + 2.0, 3);
  vec2 dg = vec2(fbm(q * 0.18 + vec2(2.3, 2.0), 3) - drape, fbm(q * 0.18 + vec2(2.0, 2.3), 3) - drape) / 0.3 * 0.18;
  vec2 tilt = rot(-KNIT_R) * (n2 * 0.55 + dg);
  o.n = normalize(vec3(eg.x * (1.0 - rim) * 1.3 + tilt.x, 1.0, eg.y * (1.0 - rim) * 1.3 + tilt.y));
  o.ao *= 0.55 + 0.45 * ht;
  if (inV) o.ao *= 0.55;
  o.sheen = 0.6;
  // buttons on the placket: brown horn, four holes, cross-stitched thread
  for (int k = 0; k < 4; k++) {
    vec2 bq = q - vec2(0.0, 3.0 - float(k) * 3.3);
    float rb = length(bq);
    if (rb > 1.3) continue;
    castShadow(o, length(bq + gLightSlope * 0.3) - 0.72, 0.3, fw, 0.6);
    float ab = cover(rb - 0.72, fw);
    if (ab > 0.0) {
      float rr = rb / 0.72;
      vec2 hq = abs(bq) - vec2(0.2);
      float holes = 1.0 - smoothstep(0.08, 0.08 + fw, length(hq));
      float thread = (1.0 - smoothstep(0.05, 0.05 + fw, abs(abs(bq.x) - abs(bq.y)))) * step(max(abs(bq.x), abs(bq.y)), 0.22);
      vec3 bc = mix(vec3(0.11, 0.06, 0.03), vec3(0.20, 0.12, 0.06), vnoise(bq * 6.0 + float(k)));
      bc *= 1.0 - 0.75 * holes;
      bc = mix(bc, YARN * 0.9, thread);
      Surf B = mkSurf(bc, 0.28, h + 0.35);
      float dome = smoothstep(0.7, 1.0, rr);
      B.n = normalize(vec3(bq.x / max(rb, 1e-3) * dome * 0.8 - bq.x * 0.3, 1.0, bq.y / max(rb, 1e-3) * dome * 0.8 - bq.y * 0.3));
      paint(o, B, ab);
    }
  }
  paint(s, o, a);
}

// ---------------------------------------------------------------- banknotes peeking out
void notes(inout Surf s, vec2 p, float fw) {
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 C = vec2(-1.5 + fk * 1.3, -27.5 + fk * 1.0);
    float ang = -0.18 + fk * 0.16;
    vec2 hs = vec2(7.5, 3.75);
    vec2 q = rot(ang) * (p - C);
    float d = sdBox2(q, hs);
    if (d > 3.0) continue;
    float h = FLOOR_H + 0.3 + fk * 0.05;
    castShadow(s, sdBox2(rot(ang) * (p + gLightSlope * 0.3 - C), hs), 0.3, fw, 0.6);
    float a = cover(d, fw);
    if (a <= 0.0) continue;
    float ni = fk == 0.0 ? 1.0 : (fk == 1.0 ? 2.0 : 6.0);
    vec4 rect = vec4(mod(ni, 2.0) * 0.5, floor(ni / 2.0) * 0.25, mod(ni, 2.0) * 0.5 + 0.5, floor(ni / 2.0) * 0.25 + 0.25);
    vec2 uv = vec2(rect.x + (q.x / (2.0 * hs.x) + 0.5) * 0.5, rect.y + (0.5 - q.y / (2.0 * hs.y)) * 0.25);
    vec3 c = srgb2lin(textureLod(uTexA, uv, log2(max(68.0 * fw, 1e-4))).rgb);
    Surf o = mkSurf(c * 0.9, 0.8, h);
    o.n = normalize(vec3(sin(q.x * 0.5) * 0.06, 1.0, 0.0));
    paint(s, o, a);
  }
}

// ---------------------------------------------------------------- cosmetics
void lipstick(inout Surf s, vec2 p, float fw, vec2 C, float ang) {
  vec2 q = rot(ang) * (p - C);
  float d = sdRoundBox2(q, vec2(3.6, 0.85), 0.3);
  if (d > 3.0) return;
  float h = FLOOR_H + 1.7;
  castShadow(s, sdRoundBox2(rot(ang) * (p + gLightSlope * 1.6 - C), vec2(3.6, 0.85), 0.3), 1.6, fw, 0.8);
  contactAO(s, d, 0.8, 0.5);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float across = clamp(q.y / 0.85, -1.0, 1.0);
  bool tip = q.x < -2.0;
  vec3 c = tip ? vec3(0.32, 0.02, 0.03) : vec3(0.62, 0.45, 0.2) * (0.9 + 0.1 * sin(q.x * 30.0));
  Surf o = mkSurf(c, tip ? 0.3 : 0.2, h);
  o.metal = tip ? 0.0 : 1.0;
  vec2 ly = transpose(rot(ang)) * vec2(0.0, 1.0);
  o.n = normalize(vec3(ly.x * across, sqrt(max(1.0 - across * across, 0.02)), ly.y * across));
  paint(s, o, a);
}
void compact(inout Surf s, vec2 p, float fw, vec2 C) {
  vec2 q = p - C;
  float r = length(q);
  float d = r - 3.6;
  if (d > 3.0) return;
  float h = FLOOR_H + 1.1;
  castShadow(s, length(p + gLightSlope * 1.1 - C) - 3.6, 1.1, fw, 0.8);
  contactAO(s, d, 0.7, 0.5);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float rr = r / 3.6;
  float ang = atan(q.y, q.x);
  float engr = smoothstep(0.4, 0.6, sin(ang * 12.0 + rr * 18.0)) * step(rr, 0.7) * step(0.25, rr);
  vec3 c = vec3(0.66, 0.50, 0.26) * (0.85 + 0.2 * engr);
  Surf o = mkSurf(c, 0.18 + 0.25 * engr, h);
  o.metal = 1.0;
  float edge = smoothstep(0.82, 1.0, rr);
  o.n = normalize(vec3(q.x / r * edge * 0.9, 1.0, q.y / r * edge * 0.9));
  paint(s, o, a);
}
// tube of skin cream with its printed label scraped off
void creamTube(inout Surf s, vec2 p, float fw, vec2 C, float ang) {
  vec2 q = rot(ang) * (p - C);
  float wdt = mix(1.3, 1.9, smoothstep(-5.0, 4.0, q.x));
  float d = max(abs(q.y) - wdt, abs(q.x) - 5.2);
  float cap = sdRoundBox2(q - vec2(-5.9, 0.0), vec2(0.8, 0.95), 0.25);
  float dd = min(d, cap);
  if (dd > 3.0) return;
  float h = FLOOR_H + 1.4;
  vec2 qs = rot(ang) * (p + gLightSlope * 1.3 - C);
  castShadow(s, min(max(abs(qs.y) - mix(1.3, 1.9, smoothstep(-5.0, 4.0, qs.x)), abs(qs.x) - 5.2), sdRoundBox2(qs - vec2(-5.9, 0.0), vec2(0.8, 0.95), 0.25)), 1.3, fw, 0.8);
  contactAO(s, dd, 0.7, 0.5);
  float a = cover(dd, fw);
  if (a <= 0.0) return;
  float across = clamp(q.y / wdt, -1.0, 1.0);
  vec3 c = vec3(0.62, 0.62, 0.58);
  // torn paper residue where the label was
  float lab = step(abs(q.x - 0.5), 3.2) * step(abs(q.y), wdt * 0.85);
  float torn = smoothstep(0.35, 0.65, fbm(q * 2.5, 4));
  c = mix(c, mix(vec3(0.50, 0.44, 0.33), vec3(0.62, 0.62, 0.58), torn), lab * 0.9);
  // crimped end
  float crimp = step(4.6, q.x) * (0.75 + 0.25 * sin(q.y * 25.0));
  c *= 1.0 - 0.3 * crimp;
  bool isCap = cap < d;
  if (isCap) c = vec3(0.04, 0.04, 0.045);
  Surf o = mkSurf(c, isCap ? 0.3 : 0.4, h);
  vec2 ly = transpose(rot(ang)) * vec2(0.0, 1.0);
  o.n = normalize(vec3(ly.x * across * 0.8, 1.0, ly.y * across * 0.8));
  paint(s, o, a);
}

// ---------------------------------------------------------------- suitcase shell + lining
vec3 lining(vec2 p, float fw) {
  float det = 1.0 - smoothstep(0.05, 0.3, fw);
  float st = fract((p.x + p.y * 0.0) / 2.4);
  float stripe = smoothstep(0.0, 0.06, st) * smoothstep(0.55, 0.49, st);
  float weave = (sin(p.x * 40.0) * sin(p.y * 40.0)) * 0.5 + 0.5;
  vec3 c = mix(vec3(0.20, 0.13, 0.075), vec3(0.33, 0.25, 0.15), stripe);
  return c * (0.88 + 0.12 * weave * det);
}
Surf sceneAt(vec2 p, float fw) {
  Surf s = woodTable(p * 0.8 + 11.0, fw);
  // lid (inside up), behind the case
  float dl = sdRoundBox2(p - LID_C, CASE_HS * vec2(1.0, 0.62), 2.5);
  float dc = sdRoundBox2(p - CASE_C, CASE_HS, 2.5);
  castShadow(s, sdRoundBox2(p + gLightSlope * 3.0 - LID_C, CASE_HS * vec2(1.0, 0.62), 2.5), 3.0, fw, 0.85);
  castShadow(s, sdRoundBox2(p + gLightSlope * RIM_H - CASE_C, CASE_HS, 2.5), RIM_H, fw, 0.85);
  contactAO(s, min(dl, dc), 3.0, 0.6);
  float aLid = cover(dl, fw);
  if (aLid > 0.0) {
    float inner = sdRoundBox2(p - LID_C, CASE_HS * vec2(1.0, 0.62) - vec2(1.6), 1.6);
    vec3 c;
    Surf o;
    if (inner < 0.0) {
      c = lining(p, fw);
      // elastic pocket across the lid
      float pocket = step(p.y, LID_C.y - 2.0);
      float shirr = sin(p.x * 6.0) * 0.5 + 0.5;
      c *= mix(1.0, 0.75 + 0.3 * shirr, pocket);
      float pEdge = exp(-pow(p.y - (LID_C.y - 2.0), 2.0) / 0.08);
      c *= 1.0 - 0.5 * pEdge;
      o = mkSurf(c, 0.85, 1.5);
      o.ao *= 1.0 - 0.6 * smoothstep(1.2, 0.0, -inner);
    } else {
      vec3 wv = worley(p * 2.6);
      c = vec3(0.16, 0.085, 0.04) * (0.8 + 0.3 * (wv.y - wv.x));
      o = mkSurf(c, 0.4, 3.0);
      vec2 g = vec2(sdRoundBox2(p - LID_C + vec2(0.2, 0.0), CASE_HS * vec2(1.0, 0.62), 2.5) - dl, sdRoundBox2(p - LID_C + vec2(0.0, 0.2), CASE_HS * vec2(1.0, 0.62), 2.5) - dl) / 0.2;
      o.n = bevelN(-g, dl, 1.6);
    }
    paint(s, o, aLid);
  }
  float aCase = cover(dc, fw);
  if (aCase > 0.0) {
    float inner = sdRoundBox2(p - CASE_C, CASE_HS - vec2(1.6), 1.6);
    Surf o;
    if (inner < 0.0) {
      o = mkSurf(lining(p, fw), 0.85, FLOOR_H);
      // walls: darker band just inside the rim, lit side vs shadow side
      float wall = smoothstep(2.2, 0.0, -inner);
      o.ao *= 1.0 - 0.65 * wall;
      o.shadow *= 1.0 - 0.6 * smoothstep(3.5, 0.0, -inner) * step(0.0, dot(normalize(p - CASE_C), normalize(vec2(-0.6, 0.5))));
    } else {
      vec3 wv = worley(p * 2.6);
      o = mkSurf(vec3(0.16, 0.085, 0.04) * (0.8 + 0.3 * (wv.y - wv.x)), 0.4, RIM_H);
      vec2 g = vec2(sdRoundBox2(p - CASE_C + vec2(0.2, 0.0), CASE_HS, 2.5) - dc, sdRoundBox2(p - CASE_C + vec2(0.0, 0.2), CASE_HS, 2.5) - dc) / 0.2;
      o.n = bevelN(-g, dc, 1.6);
      // brass latch plates on the front rim
      for (int k = 0; k < 2; k++) {
        vec2 lq = p - vec2(k == 0 ? -12.0 : 12.0, CASE_C.y - CASE_HS.y + 0.8);
        float lt = cover(sdRoundBox2(lq, vec2(1.6, 0.7), 0.2), fw);
        if (lt > 0.0) {
          Surf L = mkSurf(vec3(0.62, 0.46, 0.22), 0.3, RIM_H + 0.3);
          L.metal = 1.0;
          paint(o, L, lt);
        }
      }
    }
    paint(s, o, aCase);
    if (inner < 0.0) {
      notes(s, p, fw);
      knit(s, p, fw);
      wig(s, p, fw);
      lipstick(s, p, fw, vec2(-1.0, -18.5), 0.4);
      compact(s, p, fw, vec2(4.0, -22.5));
      creamTube(s, p, fw, vec2(19.5, -24.0), -0.15);
    }
  }
  return s;
}

// Cheap height field of the scene (no materials) used to find the visible surface.
float heightAt(vec2 p) {
  float h = 0.0;
  if (sdRoundBox2(p - LID_C, CASE_HS * vec2(1.0, 0.62), 2.5) < 0.0)
    h = sdRoundBox2(p - LID_C, CASE_HS * vec2(1.0, 0.62) - vec2(1.6), 1.6) < 0.0 ? 1.5 : 3.0;
  if (sdRoundBox2(p - CASE_C, CASE_HS, 2.5) < 0.0) {
    if (sdRoundBox2(p - CASE_C, CASE_HS - vec2(1.6), 1.6) >= 0.0) return RIM_H;
    h = FLOOR_H;
    float dk = knitSD(p);
    if (dk < 0.0) h = max(h, (FLOOR_H + 4.2) * (0.6 + 0.4 * sqrt(smoothstep(0.0, 2.2, -dk))));
    if (wigSD(p) < 0.0) h = max(h, wigHeight(p - WIG_C));
    if (sdRoundBox2(rot(0.4) * (p - vec2(-1.0, -18.5)), vec2(3.6, 0.85), 0.3) < 0.0) h = max(h, FLOOR_H + 1.7);
    if (length(p - vec2(4.0, -22.5)) < 3.6) h = max(h, FLOOR_H + 1.1);
    if (sdRoundBox2(rot(-0.15) * (p - vec2(19.5, -24.0)), vec2(5.6, 1.9), 0.5) < 0.0) h = max(h, FLOOR_H + 1.4);
  }
  return h;
}

void main() {
  vec3 ro;
  vec3 rd = deskRay(ro);
  // march the height field from just above the tallest object down to the table
  float tTop = (RIM_H + 0.6 - ro.y) / rd.y;
  float tGnd = -ro.y / rd.y;
  float ta = tTop, tb = tGnd;
  const int N = 16;
  for (int k = 1; k <= N; k++) {
    float t = mix(tTop, tGnd, float(k) / float(N));
    vec3 Q = ro + rd * t;
    if (Q.y <= heightAt(Q.xz)) { tb = t; break; }
    ta = t;
  }
  for (int k = 0; k < 6; k++) {
    float tm = 0.5 * (ta + tb);
    vec3 Q = ro + rd * tm;
    if (Q.y <= heightAt(Q.xz)) tb = tm; else ta = tm;
  }
  float t0 = tb;
  vec3 P = ro + rd * t0;
  gPW = t0 * 2.0 * tan(uFov * 0.5) / uRes.y / max(abs(rd.y), 0.25);
  float fw = filterWidth(t0, rd);
  setLightSlope(P);
  // hit below the local top surface = the ray struck a vertical side wall
  float hTop = heightAt(P.xz);
  bool wall = hTop - P.y > 0.25;
  vec2 pe = wall ? P.xz + normalize(rd.xz) * 0.3 : P.xz;
  Surf s = sceneAt(pe, fw);
  if (wall) {
    s.n = normalize(vec3(-rd.x, 0.15, -rd.z));
    s.ao *= 0.55 + 0.45 * clamp(P.y / max(hTop, 0.1), 0.0, 1.0);
    s.metal *= 0.35;
    s.rough = max(s.rough, 0.5);
    s.h = P.y;
  }
  vec3 Pw = vec3(P.x, s.h, P.z);
  vec3 col = shade(s, Pw, -rd);
  col += dustMotes(vUV, uLens.w);
  fragColor = vec4(col, t0);
}
