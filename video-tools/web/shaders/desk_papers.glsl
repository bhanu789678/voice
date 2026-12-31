// Paper props on a desk: foreign banknotes & coins (mode 0), hotel registration
// cards sliding in (mode 1), the coded notebook with a page turn (mode 2) and a
// vintage map with travel routes being drawn (mode 3). Units: cm.
#include "desk_common.glsl"
// uAnim2.x = mode; uAnim.x = shot-local animation time; uAnim.y = route progress
uniform vec4 uRoute[10];   // xy = map uv of route points, z = arc bend, w = unused
uniform float uRouteN;

float gPW;
vec3 srgb2lin(vec3 c) { return pow(c, vec3(2.2)); }

// Paper rectangle resting at height h. rect = atlas uv rect (x0, y0, x1, y1); canvas y down.
void paperQuad(inout Surf s, vec2 p, float fw, vec2 C, float ang, vec2 hs, vec4 rect, float h,
               sampler2D tex, float texPerCm, float shadowK) {
  vec2 q = rot(ang) * (p - C);
  float d = sdBox2(q, hs);
  if (d > 6.0) return;
  vec2 qs = rot(ang) * (p + gLightSlope * h - C);
  castShadow(s, sdBox2(qs, hs), h, fw, shadowK);
  contactAO(s, d, h, 0.3);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  vec2 uv = vec2(rect.x + (q.x / (2.0 * hs.x) + 0.5) * (rect.z - rect.x), rect.y + (0.5 - q.y / (2.0 * hs.y)) * (rect.w - rect.y));
  float lod = log2(max(texPerCm * fw, 1e-4));
  vec3 c = srgb2lin(textureLod(tex, uv, lod).rgb);
  float bump;
  vec3 pap = paperTex(q * 1.5 + C * 3.0, fw, vec3(1.0), bump);
  c *= pap;
  // softly worn, slightly darker edges
  c *= 0.88 + 0.12 * smoothstep(0.0, 0.6, -d);
  Surf o = mkSurf(c, 0.78, h);
  float wave = sin(q.x * 0.35 + ang * 3.0) * 0.06 + sin(q.y * 0.5) * 0.03;
  o.n = normalize(vec3(bump * 0.05 + wave, 1.0, bump * 0.05));
  paint(s, o, a);
}

void coin(inout Surf s, vec2 p, float fw, vec2 C, float r, vec3 metalC, float seed, float h) {
  vec2 q = p - C;
  float d = length(q) - r;
  if (d > 2.0) return;
  castShadow(s, length(p + gLightSlope * (h + 0.2) - C) - r, h + 0.2, fw, 0.75);
  contactAO(s, d, 0.15, 0.4);
  float a = cover(d, fw);
  if (a <= 0.0) return;
  float rr = length(q) / r;
  float rim = smoothstep(0.82, 0.9, rr);
  vec2 rq = rot(seed * 2.0) * q / r;
  // stylised relief: numeral-like blob + wreath dots
  float relief = fbm(rq * 3.0 + seed, 3) * 0.5;
  float wreath = smoothstep(0.08, 0.0, abs(rr - 0.66) - 0.03) * step(0.5, fract(atan(rq.y, rq.x) * 4.0));
  float mark = smoothstep(0.1, 0.0, sdBox2(rq - vec2(0.0, 0.05), vec2(0.18, 0.28)) + 0.05) * step(abs(rq.x), 0.12);
  relief += wreath * 0.6 + mark * 0.7;
  relief *= 1.0 - rim;
  Surf o = mkSurf(metalC * (0.7 + 0.35 * relief + 0.25 * rim), 0.3 + 0.15 * (1.0 - relief), h + 0.2);
  o.metal = 1.0;
  vec2 gq = q / max(length(q), 1e-3);
  o.n = normalize(vec3(gq.x * rim * 0.7 + (relief - 0.4) * 0.25, 1.0, gq.y * rim * 0.7 + (relief - 0.4) * 0.15));
  paint(s, o, a);
}

// ------------------------------------------------------------------ mode 0: banknotes
const vec2 NOTE_HS = vec2(7.5, 3.75);
vec4 noteRect(float i) { float x0 = mod(i, 2.0) * 0.5; float y0 = floor(i / 2.0) * 0.25; return vec4(x0, y0, x0 + 0.5, y0 + 0.25); }
Surf sceneNotes(vec2 p, float fw) {
  Surf s = woodTable(p * 1.2, fw);
  // loose fan of notes from several countries, newest on top
  paperQuad(s, p, fw, vec2(-5.5, 7.0), 0.42, NOTE_HS, noteRect(4.0), 0.03, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(3.0, 9.5), -0.25, NOTE_HS, noteRect(1.0), 0.06, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(-2.0, 1.0), 0.12, NOTE_HS, noteRect(6.0), 0.09, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(5.5, -1.5), -0.55, NOTE_HS, noteRect(2.0), 0.12, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(-4.0, -6.5), 0.3, NOTE_HS, noteRect(0.0), 0.15, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(3.5, -10.0), -0.12, NOTE_HS, noteRect(3.0), 0.18, uTexA, 68.0, 0.7);
  paperQuad(s, p, fw, vec2(-1.0, -15.5), 0.5, NOTE_HS, noteRect(5.0), 0.21, uTexA, 68.0, 0.7);
  coin(s, p, fw, vec2(6.5, 5.0), 1.3, vec3(0.62, 0.45, 0.25), 1.0, 0.15);
  coin(s, p, fw, vec2(8.3, 3.2), 1.05, vec3(0.62, 0.62, 0.62), 2.0, 0.15);
  coin(s, p, fw, vec2(-7.5, -2.5), 1.15, vec3(0.58, 0.52, 0.42), 3.0, 0.2);
  coin(s, p, fw, vec2(-5.8, -4.2), 0.9, vec3(0.62, 0.40, 0.22), 4.0, 0.2);
  coin(s, p, fw, vec2(7.0, -14.0), 1.2, vec3(0.6, 0.6, 0.58), 5.0, 0.25);
  return s;
}

// ------------------------------------------------------------------ mode 1: hotel cards
float sdPen(vec2 q) {
  float body = sdRoundBox2(q, vec2(6.2, 0.55), 0.5);
  float nib = sdSeg2(q, vec2(-6.2, 0.0), vec2(-7.8, 0.0)) - mix(0.4, 0.05, clamp((-q.x - 6.2) / 1.6, 0.0, 1.0));
  return min(body, nib);
}
const vec2 CARD_HS = vec2(7.4, 4.92);
vec4 cardRect(float i) { float x0 = mod(i, 2.0) * 0.5; float y0 = floor(i / 2.0) * (680.0 / 2048.0); return vec4(x0, y0, x0 + 0.5, y0 + 680.0 / 2048.0); }
Surf sceneCards(vec2 p, float fw) {
  Surf s = woodTable(p, fw);
  // green leather desk blotter
  float db = sdRoundBox2(p - vec2(0.0, -2.0), vec2(20.0, 26.0), 0.6);
  castShadow(s, sdRoundBox2(p + gLightSlope * 0.25 - vec2(0.0, -2.0), vec2(20.0, 26.0), 0.6), 0.25, fw, 0.6);
  float ab = cover(db, fw);
  if (ab > 0.0) {
    vec3 wv = worley(p * 2.2);
    float det = 1.0 - smoothstep(0.03, 0.2, fw);
    vec3 c = vec3(0.035, 0.07, 0.05) * (0.8 + 0.3 * (wv.y - wv.x) * det) * (0.85 + 0.3 * fbm(p * 0.2, 3));
    float edge = smoothstep(1.4, 0.0, -db);
    c = mix(c, vec3(0.10, 0.06, 0.035), edge * 0.9);
    Surf o = mkSurf(c, 0.5, 0.25);
    paint(s, o, ab);
  }
  float t = uAnim.x;
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float t0 = 0.15 + fk * 0.62;
    float e = smoothstep(t0, t0 + 0.75, t);
    e = 1.0 - pow(1.0 - e, 3.0);
    vec2 endP = vec2(-3.0 + fk * 2.3, 11.0 - fk * 6.2);
    float endA = (hash11(fk * 3.7) - 0.5) * 0.5;
    vec2 startP = endP + vec2(26.0, -10.0 - fk * 3.0);
    vec2 C = mix(startP, endP, e);
    float ang = mix(endA - 0.6, endA, e);
    float h = 0.3 + fk * 0.03 + (1.0 - e) * 0.6 * step(0.001, e);
    paperQuad(s, p, fw, C, ang, CARD_HS, cardRect(fk), h, uTexA, 69.0, 0.75);
  }
  // fountain pen
  vec2 pq = rot(-0.35) * (p - vec2(10.0, -14.0));
  float dp = sdPen(pq);
  castShadow(s, sdPen(rot(-0.35) * (p + gLightSlope * 0.9 - vec2(10.0, -14.0))), 0.9, fw, 0.8);
  contactAO(s, dp, 0.6, 0.5);
  float ap = cover(dp, fw);
  if (ap > 0.0) {
    float across = clamp(pq.y / 0.55, -1.0, 1.0);
    bool cap = pq.x > 4.8;
    Surf o = mkSurf(cap ? vec3(0.55, 0.42, 0.2) : vec3(0.012, 0.012, 0.014), cap ? 0.25 : 0.12, 0.9);
    o.metal = cap ? 1.0 : 0.0;
    // cylinder normal; local +y maps to world (sin a, cos a) for rot(-a)
    o.n = normalize(vec3(sin(0.35) * across, sqrt(max(1.0 - across * across, 0.02)), cos(0.35) * across));
    paint(s, o, ap);
  }
  return s;
}

// ------------------------------------------------------------------ mode 2: notebook with page turn
const vec2 PAGE_HS = vec2(5.6, 5.6);
vec4 pageRect(float k) { float x0 = mod(k, 2.0) * 0.5; float y0 = floor(k / 2.0) * 0.5; return vec4(x0, y0, x0 + 0.5, y0 + 0.5); }
float pageTurn() { return smoothstep(1.0, 2.1, uAnim.x); }
Surf sceneNotebook(vec2 p, float fw) {
  Surf s = woodTable(p * 0.9 + 30.0, fw);
  // cover board
  float dc = sdRoundBox2(p, vec2(11.9, 6.25), 0.35);
  castShadow(s, sdRoundBox2(p + gLightSlope * 0.9, vec2(11.9, 6.25), 0.35), 0.9, fw, 0.85);
  contactAO(s, dc, 0.9, 0.5);
  float ac = cover(dc, fw);
  if (ac > 0.0) {
    vec3 wv = worley(p * 4.0);
    Surf o = mkSurf(vec3(0.05, 0.028, 0.02) * (0.8 + 0.3 * (wv.y - wv.x)), 0.5, 0.25);
    paint(s, o, ac);
  }
  // page block edges (stacked sheets)
  for (int side = 0; side < 2; side++) {
    float sx = side == 0 ? -1.0 : 1.0;
    vec2 q = vec2(p.x * sx, p.y);
    float dblk = sdBox2(q - vec2(PAGE_HS.x + 0.15, 0.0), PAGE_HS + vec2(0.12, 0.1));
    float ab = cover(dblk, fw);
    if (ab > 0.0) {
      float lines = 0.85 + 0.15 * sin(max(-dblk, 0.0) * 60.0);
      Surf o = mkSurf(vec3(0.58, 0.53, 0.42) * lines, 0.8, 0.6);
      paint(s, o, ab);
    }
  }
  // static pages: spread A (0|1) before the turn, spread B (2|3) after it
  float pr = pageTurn();
  float leftPg = pr >= 0.999 ? 2.0 : 0.0;
  float rightPg = pr <= 0.001 ? 1.0 : 3.0;
  paperQuad(s, p, fw, vec2(-PAGE_HS.x - 0.1, 0.0), 0.0, PAGE_HS, pageRect(leftPg), 0.75, uTexA, 92.0, 0.0);
  paperQuad(s, p, fw, vec2(PAGE_HS.x + 0.1, 0.0), 0.0, PAGE_HS, pageRect(rightPg), 0.75, uTexA, 92.0, 0.0);
  // gutter shadow
  float gut = exp(-p.x * p.x / 0.35) * step(abs(p.y), PAGE_HS.y);
  s.ao *= 1.0 - 0.55 * gut;
  // pencil
  vec2 pq = rot(0.25) * (p - vec2(3.0, -9.8));
  float dp = min(sdRoundBox2(pq, vec2(7.0, 0.36), 0.12), sdSeg2(pq, vec2(-7.0, 0.0), vec2(-8.4, 0.0)) - mix(0.34, 0.03, clamp((-pq.x - 7.0) / 1.4, 0.0, 1.0)));
  castShadow(s, min(sdRoundBox2(rot(0.25) * (p + gLightSlope * 0.6 - vec2(3.0, -9.8)), vec2(7.0, 0.36), 0.12), 1e3), 0.6, fw, 0.75);
  contactAO(s, dp, 0.5, 0.5);
  float ap = cover(dp, fw);
  if (ap > 0.0) {
    float facet = floor((pq.y + 0.36) / 0.24);
    vec3 pc = vec3(0.30, 0.06, 0.04) * (0.75 + 0.25 * facet);
    if (pq.x < -7.0) pc = mix(vec3(0.55, 0.42, 0.28), vec3(0.06), smoothstep(-7.9, -8.3, pq.x));
    if (pq.x > 6.2) pc = vec3(0.5, 0.45, 0.3);
    Surf o = mkSurf(pc, 0.35, 0.6);
    o.n = normalize(vec3(-sin(0.25) * (facet - 1.0) * 0.4, 1.0, cos(0.25) * (facet - 1.0) * 0.4));
    paint(s, o, ap);
  }
  return s;
}

// ------------------------------------------------------------------ mode 3: map with routes
const vec2 MAP_HS = vec2(20.0, 20.0);
float routeInk(vec2 uv, float fw, out float dots) {
  float ink = 0.0;
  dots = 0.0;
  int n = int(uRouteN);
  float prog = uAnim.y * float(n - 1);
  for (int i = 0; i < 9; i++) {
    if (i >= n - 1) break;
    float pr = clamp(prog - float(i), 0.0, 1.0);
    vec2 a = uRoute[i].xy, b = uRoute[i + 1].xy;
    vec2 m = (a + b) * 0.5 + vec2(-(b.y - a.y), b.x - a.x) * uRoute[i].z;
    if (pr > 0.0) {
      vec2 prev = a;
      for (int k = 1; k <= 14; k++) {
        float tk = float(k) / 14.0;
        if (tk > pr + 0.0715) break;
        float tt = min(tk, pr);
        vec2 pt = mix(mix(a, m, tt), mix(m, b, tt), tt);
        float dseg = sdSeg2(uv, prev, pt);
        // dashes along the path
        float along = (float(k) - 1.0 + clamp(dot(uv - prev, pt - prev) / max(dot(pt - prev, pt - prev), 1e-8), 0.0, 1.0)) / 14.0;
        float dash = step(0.35, fract(along * 26.0 * length(b - a) / 0.25));
        ink = max(ink, (1.0 - smoothstep(0.0011, 0.0011 + fw, dseg)) * dash);
        prev = pt;
      }
    }
  }
  for (int i = 0; i < 10; i++) {
    if (i >= n) break;
    float appear = smoothstep(float(i) - 0.15, float(i) + 0.15, prog + 0.15);
    float dd = length(uv - uRoute[i].xy);
    float ring = 1.0 - smoothstep(0.0014, 0.0014 + fw, abs(dd - 0.0075 - 0.0018 * sin(uAnim.x * 4.0 + float(i))));
    dots = max(dots, ring * appear);
  }
  return ink;
}
Surf sceneMap(vec2 p, float fw) {
  Surf s = woodTable(p * 0.8, fw);
  vec2 C = vec2(0.0);
  float ang = 0.04;
  paperQuad(s, p, fw, C, ang, MAP_HS, vec4(0.0, 0.0, 1.0, 1.0), 0.05, uTexA, 51.2, 0.6);
  vec2 q = rot(ang) * (p - C);
  vec2 uv = vec2(q.x / (2.0 * MAP_HS.x) + 0.5, 0.5 - q.y / (2.0 * MAP_HS.y));
  float fwUv = fw / (2.0 * MAP_HS.x);
  if (abs(q.x) < MAP_HS.x && abs(q.y) < MAP_HS.y) {
    float dots;
    float ink = routeInk(uv, fwUv, dots);
    vec3 red = vec3(0.42, 0.035, 0.03);
    s.alb = mix(s.alb, red, ink * 0.92);
    s.alb = mix(s.alb, red * 0.8, dots * 0.9);
  }
  // fold creases
  float fx = exp(-q.x * q.x / 0.02), fz = exp(-q.y * q.y / 0.02);
  s.n = normalize(s.n + vec3(sign(q.x) * fx * 0.25, 0.0, sign(q.y) * fz * 0.25));
  // map pins with red glass heads at the first cities
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uRouteN) break;
    vec2 puv = uRoute[i].xy;
    vec2 pp = transpose(rot(ang)) * (vec2((puv.x - 0.5) * 2.0 * MAP_HS.x, (0.5 - puv.y) * 2.0 * MAP_HS.y)) + C;
    float appear = smoothstep(float(i) - 0.2, float(i) + 0.1, uAnim.y * (uRouteN - 1.0));
    if (appear <= 0.0) continue;
    float hp = 1.6;
    vec2 head = pp;
    float dh = length(p - head) - 0.42;
    castShadow(s, length(p + gLightSlope * hp - head) - 0.42, hp, fw, 0.7 * appear);
    castShadow(s, sdSeg2(p, pp, pp - gLightSlope * hp) - 0.05, 0.6, fw, 0.5 * appear);
    float ah = cover(dh, fw) * appear;
    if (ah > 0.0) {
      vec2 gq = (p - head) / 0.42;
      float zz = sqrt(max(1.0 - dot(gq, gq), 0.0));
      Surf o = mkSurf(vec3(0.38, 0.02, 0.02), 0.15, hp);
      o.n = normalize(vec3(gq.x, zz, gq.y));
      paint(s, o, ah);
    }
  }
  return s;
}

Surf sceneAt(vec2 p, float fw) {
  float m = uAnim2.x;
  if (m < 0.5) return sceneNotes(p, fw);
  if (m < 1.5) return sceneCards(p, fw);
  if (m < 2.5) return sceneNotebook(p, fw);
  return sceneMap(p, fw);
}

// turning page (mode 2): rigid sheet rotating about the spine (x = 0), angle 0 -> PI
bool turningPage(vec3 ro, vec3 rd, out vec2 uv, out float t, out bool front) {
  float th = pageTurn() * PI;
  if (th <= 0.001 || th >= PI - 0.001) return false;
  vec3 axisP = vec3(0.0, 0.78, 0.0);
  vec3 U = vec3(cos(th), sin(th), 0.0);
  vec3 N = vec3(-sin(th), cos(th), 0.0);
  float den = dot(rd, N);
  if (abs(den) < 1e-4) return false;
  t = dot(axisP - ro, N) / den;
  if (t <= 0.0) return false;
  vec3 P = ro + rd * t;
  float u = dot(P - axisP, U);
  // slight curl: outer part of the page lags behind
  if (u < 0.1 || u > 2.0 * PAGE_HS.x + 0.1 || abs(P.z) > PAGE_HS.y) return false;
  uv = vec2(u, P.z);
  front = dot(N, -rd) > 0.0;
  return true;
}

void main() {
  vec3 ro;
  vec3 rd = deskRay(ro);
  float t0 = -ro.y / rd.y;
  vec3 P = ro + rd * t0;
  gPW = t0 * 2.0 * tan(uFov * 0.5) / uRes.y / max(abs(rd.y), 0.25);
  float fw = filterWidth(t0, rd);
  setLightSlope(P);
  Surf s = sceneAt(P.xz, fw);
  if (s.h > 0.05) {
    float t1 = (s.h - ro.y) / rd.y;
    vec3 P1 = ro + rd * t1;
    Surf s1 = sceneAt(P1.xz, fw);
    if (s1.h > 0.05) { s = s1; P = P1; t0 = t1; }
  }
  vec3 Pw = vec3(P.x, s.h, P.z);
  bool nb = uAnim2.x > 1.5 && uAnim2.x < 2.5;
  if (nb) {
    // shadow of the turning page
    vec2 suv; float st; bool fr;
    vec3 L = normalize(uLampPos - Pw);
    if (turningPage(Pw + L * 0.01, L, suv, st, fr)) s.shadow *= 0.45;
  }
  vec3 col = shade(s, Pw, -rd);
  if (nb) {
    vec2 uv; float tp; bool front;
    if (turningPage(ro, rd, uv, tp, front) && tp < t0 + 0.5) {
      vec3 Pp = ro + rd * tp;
      float fwp = filterWidth(tp, rd);
      // front = right page of spread A (atlas page 1); back = left page of spread B (atlas page 2)
      vec4 r = front ? pageRect(1.0) : pageRect(2.0);
      float uu = front ? uv.x / (2.0 * PAGE_HS.x) : 1.0 - uv.x / (2.0 * PAGE_HS.x);
      vec2 tuv = vec2(r.x + uu * (r.z - r.x), r.y + (0.5 - uv.y / (2.0 * PAGE_HS.y)) * (r.w - r.y));
      vec3 c = srgb2lin(textureLod(uTexA, tuv, log2(max(92.0 * fwp, 1e-4))).rgb);
      float th = pageTurn() * PI;
      vec3 N = vec3(-sin(th), cos(th), 0.0);
      if (!front) N = -N;
      Surf ps = mkSurf(c * 0.95, 0.8, Pp.y);
      ps.n = N;
      col = shade(ps, Pp, -rd);
    }
  }
  col += dustMotes(vUV, uLens.w);
  fragColor = vec4(col, t0);
}
