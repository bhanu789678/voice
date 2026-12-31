// Exterior: the Hinterkaifeck farm in snow, Bavaria 1922. A long house-and-barn under one roof,
// a forest edge to the north (+z), a single trail of footprints from the trees to the house door,
// chimney smoke, lit windows, falling snow, an optional figure carrying a lantern. Units: metres.
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
uniform float uRoll;
// uA: x light (0 moonlit night, 1 darker night, 2 overcast day), y snowfall, z fog density, w wind
// uB: x barn door light, y window flicker, z trail age (0 fresh .. 1 old), w second trail (prints leaving, 0/1)
// uC: x smoke amount, y footprint trail on (0/1), z figure on (0/1), w moon visibility
// uD: figure position x, z, heading (rad), walk phase
uniform vec4 uWinL;   // lower-floor windows (4), 0..1 lit
uniform vec4 uWinU;   // upper-floor windows (4)

const vec3 CHIM = vec3(-9.0, 11.6, 1.6);
const vec2 TRAIL_A = vec2(34.0, 64.0);
const vec2 TRAIL_B = vec2(-3.0, 5.7);
const float STEP = 0.72;

float matId;

// ---------------------------------------------------------------- terrain
float baseGround(vec2 p) {
  // large scale is analytic so the timeline (JS) can place cameras on it; fbm only adds small detail
  float h = 0.7 * sin(p.x * 0.031 + 1.3) * sin(p.y * 0.027 + 0.4) + 0.4 * sin(p.x * 0.053 - p.y * 0.041 + 2.0);
  h += 4.0 * smoothstep(40.0, 120.0, p.y) + 6.0 * smoothstep(-40.0, -160.0, p.y) + 3.0 * smoothstep(60.0, 160.0, abs(p.x));
  float yard = smoothstep(26.0, 10.0, length((p - vec2(2.0, 0.0)) * vec2(0.6, 1.0)));
  return mix(h, 0.0, yard);
}
// footprint trail: returns depression depth (>= 0) and rim
float printsAt(vec2 p, vec2 A, vec2 B, float seedOff) {
  vec2 ab = B - A;
  float L = length(ab);
  vec2 dir = ab / L, nrm = vec2(-dir.y, dir.x);
  vec2 q = p - A;
  float s = dot(q, dir);
  if (s < -1.0 || s > L + 1.0) return 0.0;
  float wob = 0.9 * sin(s * 0.09 + seedOff) + 0.35 * sin(s * 0.23 + 1.7 + seedOff);
  float lat = dot(q, nrm) - wob;
  if (abs(lat) > 0.6) return 0.0;
  float k0 = floor(s / STEP);
  float dep = 0.0;
  for (int j = -1; j <= 1; j++) {
    float k = k0 + float(j);
    if (k < 0.0 || k * STEP > L) continue;
    float side = mod(k, 2.0) < 0.5 ? -0.14 : 0.14;
    float jit = hash11(k * 3.7 + seedOff) - 0.5;
    vec2 c = vec2((k + 0.5) * STEP + jit * 0.08, side + jit * 0.05);
    vec2 d = vec2(s, lat) - c;
    float ang = side * 0.9 + jit * 0.2;
    d = rot(ang) * d;
    float e = length(d / vec2(0.16, 0.062));
    float pr = 1.0 - smoothstep(0.62, 1.0, e);
    // toe drag toward the next step
    float toe = 1.0 - smoothstep(0.5, 1.0, length((d - vec2(0.17, 0.0)) / vec2(0.07, 0.03)));
    dep = max(dep, max(pr, toe * 0.5) * 0.06 - 0.008 * exp(-pow((e - 1.15) * 3.5, 2.0)));
  }
  return dep;
}
float trailDepth(vec2 p) {
  float d = 0.0;
  if (uC.y > 0.5) {
    float age = uB.z;
    d = printsAt(p, TRAIL_A, TRAIL_B, 0.0) * mix(1.0, 0.45, age);
    if (uB.w > 0.5) d = max(d, printsAt(p, TRAIL_B + vec2(1.6, 0.5), TRAIL_A + vec2(-8.0, 3.0), 11.0) * 0.7);
  }
  return d;
}
float groundH(vec2 p) { return baseGround(p) - trailDepth(p); }

// ---------------------------------------------------------------- buildings
float sdGable(vec3 q, float halfLen, float halfW, float wallH, float ridgeH, float th) {
  // roof slab: two inclined planes over the box, with overhang
  float slope = (ridgeH - wallH) / halfW;
  vec2 c = vec2(abs(q.z), q.y);
  float nlen = sqrt(1.0 + slope * slope);
  float top = (c.y - (ridgeH - slope * c.x)) / nlen;
  float slab = abs(top - th * 0.5) - th * 0.5;
  slab = max(slab, c.x - (halfW + 0.7));
  slab = max(slab, abs(q.x) - (halfLen + 0.5));
  slab = max(slab, wallH - 0.4 - c.y);
  return slab;
}
float sdGableSolid(vec3 q, float halfLen, float halfW, float wallH, float ridgeH) {
  float slope = (ridgeH - wallH) / halfW;
  float nlen = sqrt(1.0 + slope * slope);
  float under = (q.y - (ridgeH - slope * abs(q.z))) / nlen;
  float box = sdBox(q - vec3(0.0, ridgeH * 0.5, 0.0), vec3(halfLen, ridgeH * 0.5, halfW));
  return max(box, under);
}
vec2 winPos(int i) { return vec2(-14.0 + 3.0 * float(i), 0.0); }

float mapFarm(vec3 p) {
  float bb = sdBox(p - vec3(4.0, 6.0, 4.0), vec3(26.0, 6.5, 11.0));
  if (bb > 1.0) { matId = 2.0; return bb; }
  float d = 1e3;
  // main building: x -16..16, z -5..5, walls to 6 m, ridge at 10.4 m
  vec3 q = p;
  float body = sdGableSolid(q, 16.0, 5.0, 6.0, 10.4);
  // window recesses on the front (+z) and the house door
  float rec = 1e3;
  for (int i = 0; i < 4; i++) {
    float wx = -14.0 + 3.0 * float(i);
    rec = min(rec, sdBox(q - vec3(wx, 2.0, 5.0), vec3(0.55, 0.65, 0.18)));
    rec = min(rec, sdBox(q - vec3(wx, 4.45, 5.0), vec3(0.5, 0.55, 0.18)));
  }
  rec = min(rec, sdBox(q - vec3(-2.6, 1.1, 5.0), vec3(0.6, 1.15, 0.2)));          // house door
  rec = min(rec, sdBox(q - vec3(6.0, 2.0, 5.0), vec3(2.2, 2.0, 0.16)));            // barn door
  body = max(body, -rec);
  d = body; matId = 2.0;
  float roof = sdGable(q, 16.0, 5.0, 6.0, 10.4, 0.35);
  if (roof < d) { d = roof; matId = 3.0; }
  // window panes and doors (set back inside the recess)
  float pane = 1e3;
  for (int i = 0; i < 4; i++) {
    float wx = -14.0 + 3.0 * float(i);
    pane = min(pane, sdBox(q - vec3(wx, 2.0, 4.86), vec3(0.5, 0.6, 0.03)));
    pane = min(pane, sdBox(q - vec3(wx, 4.45, 4.86), vec3(0.45, 0.5, 0.03)));
  }
  if (pane < d) { d = pane; matId = 4.0; }
  float doors = min(sdBox(q - vec3(-2.6, 1.1, 4.84), vec3(0.55, 1.1, 0.04)), sdBox(q - vec3(6.0, 2.0, 4.88), vec3(2.15, 1.95, 0.05)));
  if (doors < d) { d = doors; matId = 5.0; }
  // chimney
  float ch = sdBox(p - vec3(CHIM.x, 9.6, CHIM.z), vec3(0.42, 2.0, 0.42));
  if (ch < d) { d = ch; matId = 6.0; }
  // shed to the east
  vec3 s = p - vec3(25.0, 0.0, 1.0);
  float shed = sdGableSolid(s, 3.5, 3.0, 3.0, 5.2);
  float sroof = sdGable(s, 3.5, 3.0, 3.0, 5.2, 0.25);
  if (shed < d) { d = shed; matId = 7.0; }
  if (sroof < d) { d = sroof; matId = 3.0; }
  // fence posts along the yard
  vec3 f = p - vec3(0.0, 0.0, 14.0);
  float fx = clamp(floor(f.x / 2.4 + 0.5), -9.0, 7.0);
  f.x -= fx * 2.4;
  float post = sdBox(f - vec3(0.0, 0.6, 0.0), vec3(0.07, 0.65 + 0.1 * hash11(fx), 0.07));
  if (fx > -1.0 && fx < 3.0) post = 1e3;
  float rail = min(sdBox(p - vec3(-11.4, 0.85, 14.0), vec3(10.2, 0.04, 0.03)), sdBox(p - vec3(12.0, 0.85, 14.0), vec3(4.8, 0.04, 0.03)));
  float fence = min(post, rail);
  if (fence < d) { d = fence; matId = 8.0; }
  return d;
}

// ---------------------------------------------------------------- trees (snow-laden spruce)
float forestMask(vec2 c) {
  float north = smoothstep(52.0, 62.0, c.y);
  float east = smoothstep(70.0, 85.0, c.x) * smoothstep(-40.0, 10.0, c.y);
  float west = smoothstep(-60.0, -75.0, c.x);
  return max(max(north, east), west);
}
float sdSpruce(vec3 p, float h, out float snowy) {
  float trunk = sdCylY(p - vec3(0.0, h * 0.25, 0.0), 0.18, h * 0.25);
  float d = trunk;
  snowy = 0.0;
  // stacked cones
  float y = p.y / h;
  float r = (1.0 - y) * h * 0.2;
  float tiers = fract(y * 7.0);
  r *= 0.75 + 0.35 * tiers;
  float cone = (length(p.xz) - r) * 0.75;
  cone = max(cone, -p.y + h * 0.12);
  cone = max(cone, p.y - h);
  if (cone < d) { d = cone; snowy = smoothstep(0.55, 0.95, tiers); }
  return d;
}
float mapTrees(vec3 p, out float snowy) {
  snowy = 0.0;
  vec2 base = floor(p.xz / 4.2 - 0.5);
  float d = 1e3;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 c = base + vec2(float(i), float(j));
    vec2 h2 = hash22(c * 1.37);
    vec2 pos = (c + 0.2 + 0.6 * h2) * 4.2;
    float m = forestMask(pos);
    if (m < 0.5 || hash12(c + 9.1) > 0.85) continue;
    float th = 13.0 + 9.0 * hash12(c * 3.1);
    vec3 tp = p - vec3(pos.x, baseGround(pos) - 0.5, pos.y);
    if (length(tp.xz) > 7.0) { d = min(d, length(tp.xz) - 5.0); continue; }
    float sn;
    float dt = sdSpruce(tp, th, sn);
    if (dt < d) { d = dt; snowy = sn; }
  }
  return d;
}

// ---------------------------------------------------------------- figure (woman with a lantern)
vec3 figLocal(vec3 p) {
  vec3 q = p - vec3(uD.x, groundH(uD.xy), uD.y);
  q.xz = rot(-uD.z) * q.xz;
  return q;
}
float mapFigure(vec3 p) {
  vec3 q = figLocal(p);
  if (length(q - vec3(0.0, 0.9, 0.0)) > 1.4) return length(q - vec3(0.0, 0.9, 0.0)) - 1.2;
  float ph = uD.w;
  float bob = 0.02 * abs(sin(ph));
  q.y -= bob;
  // long skirt (cone), torso, shawl, headscarf
  float sk = max(length(q.xz * vec2(1.0, 1.15)) - mix(0.36, 0.17, q.y / 0.95), abs(q.y - 0.47) - 0.47);
  float torso = sdEllipsoid(q - vec3(0.0, 1.2, 0.0), vec3(0.2, 0.3, 0.14));
  float shawl = sdEllipsoid(q - vec3(0.0, 1.32, -0.01), vec3(0.26, 0.17, 0.18));
  float head = length(q - vec3(0.0, 1.6, 0.02)) - 0.11;
  float d = smin(sk, torso, 0.08);
  d = smin(d, shawl, 0.06);
  d = smin(d, head, 0.05);
  // arm holding the lantern out in front
  float sw = 0.06 * sin(ph);
  float arm = sdCapsule(q, vec3(-0.2, 1.3, 0.02), vec3(-0.27, 0.95, 0.16 + sw), 0.05);
  d = smin(d, arm, 0.04);
  return d;
}
vec3 lanternPos() {
  float sw = 0.06 * sin(uD.w);
  vec3 lp = vec3(-0.3, 0.8 + 0.02 * abs(sin(uD.w)), 0.18 + sw);
  lp.xz = rot(uD.z) * lp.xz;
  return vec3(uD.x, groundH(uD.xy), uD.y) + lp;
}

// ---------------------------------------------------------------- scene
float mapScene(vec3 p, bool withTrees) {
  float gh = groundH(p.xz);
  float d = (p.y - gh) * 0.7;
  matId = 1.0;
  float fd = mapFarm(p);
  if (fd < d) d = fd; else matId = 1.0;
  if (withTrees && p.y < gh + 24.0) {
    float sn;
    float td = mapTrees(p, sn);
    if (td < d) { d = td; matId = 10.0 + sn; }
  }
  if (uC.z > 0.5) {
    float fg = mapFigure(p);
    if (fg < d) { d = fg; matId = 20.0; }
  }
  return d;
}
float mapD(vec3 p) { return mapScene(p, true); }
// everything except the ground
float mapObj(vec3 p, bool withTrees) {
  float d = mapFarm(p);
  if (withTrees) { float sn; float td = mapTrees(p, sn); if (td < d) { d = td; matId = 10.0 + sn; } }
  if (uC.z > 0.5) { float m0 = matId; float fg = mapFigure(p); if (fg < d) { d = fg; matId = 20.0; } else matId = m0; }
  return d;
}

vec3 calcNormal(vec3 p, float t) {
  float h = max(0.002, 0.0008 * t);
  const vec2 k = vec2(1, -1);
  return normalize(k.xyy * mapD(p + k.xyy * h) + k.yyx * mapD(p + k.yyx * h) + k.yxy * mapD(p + k.yxy * h) + k.xxx * mapD(p + k.xxx * h));
}
vec3 groundNormal(vec2 p, float t) {
  float e = max(0.004, 0.0012 * t);
  float h = groundH(p);
  return normalize(vec3(h - groundH(p + vec2(e, 0.0)), e, h - groundH(p + vec2(0.0, e))));
}
float shadowRay(vec3 ro, vec3 rd, float tmax) {
  float res = 1.0, t = 0.08;
  for (int i = 0; i < 14; i++) {
    vec3 p = ro + rd * t;
    float bg = baseGround(p.xz);
    float h = min(mapFarm(p), (p.y - bg) * 0.7);
    if (p.y < bg + 24.0 && forestMask(p.xz) > 0.2) { float sn; h = min(h, mapTrees(p, sn)); }
    res = min(res, 8.0 * h / t);
    t += clamp(h, 0.2, 6.0);
    if (res < 0.01 || t > tmax) break;
  }
  return clamp(res, 0.0, 1.0);
}

// ---------------------------------------------------------------- sky / light
vec3 moonDir() { return normalize(vec3(-0.32, 0.30, -1.0)); }
vec3 skyCol(vec3 rd, float night, float day) {
  float h = max(rd.y, 0.0);
  vec3 zen = mix(vec3(0.010, 0.016, 0.032), vec3(0.004, 0.006, 0.012), night);
  vec3 hor = mix(vec3(0.060, 0.075, 0.105), vec3(0.022, 0.028, 0.040), night);
  vec3 c = mix(hor, zen, pow(h, 0.45));
  // clouds
  vec2 cuv = rd.xz / (rd.y + 0.12) * 1.6 + vec2(uG * 0.015 * (0.5 + uA.w), 0.0);
  float cl = smoothstep(0.35, 0.85, fbm(cuv, 5));
  vec3 md = moonDir();
  float mu = max(dot(rd, md), 0.0);
  float moon = smoothstep(0.99955, 0.99975, mu) * uC.w;
  vec3 halo = vec3(0.35, 0.42, 0.55) * (pow(mu, 120.0) * 0.6 + pow(mu, 12.0) * 0.12) * uC.w;
  c += halo * (1.0 - 0.6 * cl);
  c = mix(c, c * 0.55 + vec3(0.03, 0.035, 0.045) * (0.4 + 2.0 * pow(mu, 8.0) * uC.w), cl * 0.85);
  c += vec3(0.9, 0.93, 1.0) * moon * 3.5 * (1.0 - cl * 0.8);
  vec3 dayC = mix(vec3(0.42, 0.44, 0.47), vec3(0.30, 0.32, 0.36), pow(h, 0.5)) * (0.85 + 0.15 * fbm(cuv * 0.6, 4));
  return mix(c, dayC, day);
}

float winLit(int i, bool upper) { vec4 w = upper ? uWinU : uWinL; return i == 0 ? w.x : i == 1 ? w.y : i == 2 ? w.z : w.w; }
float flick(float s) { return 1.0 - uB.y * (0.18 * vnoise(vec2(uG * 9.0, s)) + 0.08 * sin(uG * 23.0 + s)); }

void main() {
  vec3 fwd;
  vec3 ro = uCamPos;
  vec3 rd = camRay(ro, uCamTa, uRoll, uFov, vUV, fwd);
  float night = clamp(uA.x, 0.0, 1.0), day = clamp(uA.x - 1.0, 0.0, 1.0);
  vec3 md = moonDir();
  vec3 moonC = mix(vec3(0.34, 0.42, 0.60) * 0.9, vec3(0.16, 0.20, 0.30) * 0.7, night) * (0.35 + 0.65 * uC.w);
  vec3 ambC = mix(vec3(0.030, 0.040, 0.062), vec3(0.012, 0.016, 0.026), night);
  moonC = mix(moonC, vec3(0.0), day);
  ambC = mix(ambC, vec3(0.42, 0.44, 0.47) * 0.95, day);

  // march
  float t = 0.02, hit = -1.0, tPrev = 0.02;
  bool gHit = false;
  float gk = 1.0 / (0.2 + max(-rd.y, 0.0));
  for (int i = 0; i < 150; i++) {
    vec3 p = ro + rd * t;
    float bg = baseGround(p.xz);
    float hy = p.y - groundH(p.xz);
    if (hy < 0.0008 * t + 0.0008) { gHit = true; break; }
    bool trees = p.y < bg + 24.0 && forestMask(p.xz) > 0.15;
    float d = mapObj(p, trees);
    if (d < 0.0006 * t + 0.0005) { hit = t; break; }
    tPrev = t;
    t += min(trees ? min(d * 0.8, 1.5) : d * 0.95, hy * gk);
    if (t > 600.0) break;
  }
  if (gHit) {
    // refine the ground crossing
    float a = tPrev, b = t;
    for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b); vec3 q = ro + rd * m; if (q.y - groundH(q.xz) > 0.0) a = m; else b = m; }
    hit = 0.5 * (a + b);
  }
  vec3 col;
  float depth = 600.0;
  vec3 lanP = uC.z > 0.5 ? lanternPos() : vec3(0.0, -100.0, 0.0);
  float lanF = 0.85 + 0.15 * vnoise(vec2(uG * 12.0, 3.0));
  if (hit > 0.0) {
    depth = hit;
    vec3 p = ro + rd * hit;
    bool trees = p.y < baseGround(p.xz) + 24.0 && forestMask(p.xz) > 0.15;
    if (gHit) matId = 1.0; else mapObj(p, trees);
    float mid = matId;
    vec3 n = mid < 1.5 ? groundNormal(p.xz, hit) : calcNormal(p, hit);
    vec3 alb = vec3(0.8);
    float snowAmt = 0.0, emis = 0.0, spec = 0.0;
    if (mid < 1.5) {
      // snow: wind ripples and fine sparkle
      float rip = fbm(vec2(p.x * 0.6 + p.z * 0.3, p.z * 1.4), 3) + 0.6 * (fbm(p.xz * 0.15, 2) - 0.5);
      n = normalize(n + vec3(rip - 0.5, 0.0, 0.0) * 0.08 + (vec3(vnoise(p.xz * 22.0), 0.0, vnoise(p.xz * 22.0 + 7.0)) - 0.5) * 0.06);
      alb = vec3(0.86, 0.89, 0.93);
      float dep = trailDepth(p.xz);
      alb *= 1.0 - 2.5 * dep;
      alb = mix(alb, alb * vec3(0.82, 0.9, 1.05), smoothstep(0.0, 0.03, dep));   // compressed snow in the prints reads darker / bluer
      snowAmt = 1.0;
    } else if (mid < 2.5) {
      // walls: whitewashed plaster on the house, dark planks on the barn
      float plaster = 1.0 - smoothstep(-2.6, -1.4, p.x);
      float dirt = fbm(p.xy * vec2(0.8, 1.6), 4);
      vec3 pl = vec3(0.55, 0.53, 0.49) * (0.75 + 0.35 * dirt) * (1.0 - 0.35 * smoothstep(1.2, 0.0, p.y));
      float plank = fract((abs(n.z) > 0.5 ? p.x : p.z) * 3.2);
      vec3 wd = vec3(0.12, 0.09, 0.07) * (0.7 + 0.5 * fbm(vec2(p.x * 3.2, p.y * 0.4), 3)) * (0.75 + 0.25 * smoothstep(0.0, 0.08, plank));
      alb = mix(wd, pl, plaster);
      // snow piled on ledges
      snowAmt = smoothstep(0.5, 0.8, n.y);
    } else if (mid < 3.5) {
      // roof: snow on top, dark wet shingles on undersides / edges
      float cover = smoothstep(0.25, 0.55, n.y) * (0.75 + 0.25 * fbm(p.xz * 0.5, 3));
      alb = mix(vec3(0.09, 0.075, 0.07), vec3(0.85, 0.88, 0.92), cover);
      snowAmt = cover;
    } else if (mid < 4.5) {
      // window panes: lit or dark glass
      int wi = int(floor((p.x + 14.0) / 3.0 + 0.5));
      bool up = p.y > 3.3;
      float lit = winLit(clamp(wi, 0, 3), up) * flick(float(wi) + (up ? 5.0 : 0.0));
      vec2 wl = vec2(p.x - (-14.0 + 3.0 * float(wi)), p.y - (up ? 4.45 : 2.0));
      float bars = step(abs(wl.x), 0.025) + step(abs(wl.y), 0.025);
      alb = vec3(0.02, 0.025, 0.03);
      emis = lit * (1.0 - min(bars, 1.0) * 0.92) * (0.75 + 0.25 * fbm(wl * 4.0, 2));
      spec = 1.0;
    } else if (mid < 5.5) {
      alb = vec3(0.07, 0.05, 0.035) * (0.7 + 0.5 * fbm(vec2(p.x * 4.0, p.y * 0.5), 3));
      // barn door: warm light leaking from the gap
      if (p.x > 3.0) emis = uB.x * smoothstep(0.06, 0.0, abs(p.x - 6.0)) * 0.6;
    } else if (mid < 6.5) {
      alb = vec3(0.16, 0.10, 0.08) * (0.8 + 0.3 * fbm(p.xy * 6.0, 2));
      snowAmt = smoothstep(0.6, 0.9, n.y);
    } else if (mid < 7.5) {
      alb = vec3(0.10, 0.08, 0.06) * (0.7 + 0.4 * fbm(vec2(p.x * 3.0, p.y * 0.4), 3));
    } else if (mid < 8.5) {
      alb = vec3(0.07, 0.055, 0.04);
      snowAmt = smoothstep(0.6, 0.9, n.y);
    } else if (mid < 19.0) {
      // spruce: very dark needles, snow on the upper surfaces of each tier
      float sn = mid - 10.0;
      float s2 = smoothstep(0.1, 0.6, n.y) * (0.4 + 0.6 * sn) * (0.6 + 0.4 * fbm(p.xz * 2.0 + p.y, 3));
      alb = mix(vec3(0.012, 0.022, 0.016), vec3(0.78, 0.82, 0.88), s2);
      snowAmt = s2;
    } else {
      alb = vec3(0.025, 0.022, 0.02);   // figure: dark wool
      // rim from the lantern and the moon
      emis = 0.0;
    }
    if (snowAmt > 0.0 && mid > 1.5) alb = mix(alb, vec3(0.84, 0.87, 0.92), snowAmt);

    // moonlight
    float ndl = max(dot(n, md), 0.0);
    float wrap = max((dot(n, md) + 0.3) / 1.3, 0.0);
    float sh = 1.0;
    if (uC.w > 0.05 && day < 0.5 && hit < 140.0) sh = shadowRay(p + n * 0.05, md, 90.0);
    vec3 diff = moonC * mix(ndl, wrap, snowAmt * 0.6) * sh;
    // sky ambient with a cheap AO from the trail / walls
    float ao = 0.55 + 0.45 * n.y;
    if (mid < 1.5) ao *= 1.0 - 3.0 * trailDepth(p.xz);
    vec3 amb = ambC * ao * (1.0 + 0.9 * snowAmt * (1.0 - day));
    col = alb * (diff + amb);
    // sparkle on snow
    if (snowAmt > 0.5 && day < 0.5) {
      float gl = hash12(floor(p.xz * 90.0));
      vec3 hv = normalize(md - rd);
      col += vec3(0.8, 0.9, 1.0) * step(0.9985, gl) * pow(max(dot(n, hv), 0.0), 8.0) * sh * 2.0 * uC.w;
    }
    // warm light thrown from lit windows / the barn door onto snow and walls
    vec3 warm = vec3(1.0, 0.58, 0.26);
    for (int i = 0; i < 4; i++) {
      float wx = -14.0 + 3.0 * float(i);
      for (int u = 0; u < 2; u++) {
        float lit = winLit(i, u == 1);
        if (lit <= 0.0) continue;
        vec3 wp = vec3(wx, u == 1 ? 4.45 : 2.0, 5.3);
        vec3 lv = wp - p;
        float dd = dot(lv, lv);
        float facing = step(4.95, p.z);
        col += alb * warm * lit * flick(float(i)) * 2.2 * max(dot(n, normalize(lv)), 0.0) * facing / (1.0 + dd * 0.35);
      }
    }
    if (uB.x > 0.0) {
      vec3 lv = vec3(6.0, 1.0, 5.4) - p;
      col += alb * warm * uB.x * 1.2 * max(dot(n, normalize(lv)), 0.0) * step(5.0, p.z + 0.1) * smoothstep(1.0, 0.0, abs(p.x - 6.0) - 0.3 * max(p.z - 5.0, 0.0)) / (1.0 + dot(lv, lv) * 0.3);
    }
    if (uC.z > 0.5) {
      vec3 lv = lanP - p;
      float dd = dot(lv, lv);
      col += alb * vec3(1.0, 0.62, 0.3) * lanF * 1.6 * max(dot(n, normalize(lv)), 0.0) / (1.0 + dd * 1.2);
    }
    col += emis * vec3(1.0, 0.6, 0.28) * 2.6;
  } else {
    col = skyCol(rd, night, day);
  }

  // chimney smoke (volume around the plume)
  if (uC.x > 0.0) {
    vec3 acc = vec3(0.0);
    float trans = 1.0;
    float wind = 0.35 + uA.w;
    // march a slab of the plume region
    float t0 = 0.0, t1 = min(depth, 400.0);
    vec3 bmin = vec3(CHIM.x - 3.0, CHIM.y - 0.2, CHIM.z - 6.0), bmax = vec3(CHIM.x + 26.0, CHIM.y + 26.0, CHIM.z + 6.0);
    vec3 inv = 1.0 / rd;
    vec3 ta = (bmin - ro) * inv, tb = (bmax - ro) * inv;
    vec3 tmn = min(ta, tb), tmx = max(ta, tb);
    float tn = max(max(tmn.x, tmn.y), max(tmn.z, 0.0)), tf = min(min(tmx.x, tmx.y), tmx.z);
    tf = min(tf, t1);
    if (tf > tn) {
      const int NS = 20;
      float dt = (tf - tn) / float(NS);
      float jit = hash12(gl_FragCoord.xy + uG);
      for (int i = 0; i < NS; i++) {
        vec3 p = ro + rd * (tn + (float(i) + jit) * dt);
        float yy = p.y - CHIM.y;
        if (yy < 0.0) continue;
        vec3 ax = CHIM + vec3(wind * 0.9 * pow(yy, 1.25), yy, 0.0);
        float r = 0.35 + 0.22 * yy;
        float dr = length(vec2(p.x - ax.x, p.z - ax.z)) / r;
        if (dr > 1.6) continue;
        vec3 sp = p * 0.55 - vec3(wind * uG * 0.9, uG * 0.7, 0.0);
        float n = fbm3(sp, 3) + 0.06;
        float den = smoothstep(1.4, 0.2, dr) * smoothstep(0.0, 0.6, yy) * smoothstep(24.0, 6.0, yy) * max(n - 0.32, 0.0) * 2.4 * uC.x;
        if (den <= 0.001) continue;
        float a = 1.0 - exp(-den * dt * 1.1);
        vec3 sc = moonC * 0.55 + ambC * 1.6 + vec3(0.05, 0.035, 0.02) * smoothstep(2.0, 0.0, yy);
        acc += trans * a * sc;
        trans *= 1.0 - a;
        if (trans < 0.03) break;
      }
    }
    col = col * trans + acc;
  }

  // height fog
  float fogD = uA.z;
  vec3 fogC = mix(vec3(0.05, 0.062, 0.085), vec3(0.018, 0.022, 0.032), night);
  fogC = mix(fogC, vec3(0.40, 0.42, 0.45), day);
  fogC += moonC * 0.25 * pow(max(dot(rd, md), 0.0), 6.0);
  float fk = 0.05;
  float h0 = exp(-fk * max(ro.y, 0.0));
  float yr = rd.y * depth * fk;
  float integ = abs(yr) > 1e-3 ? (1.0 - exp(-yr)) / yr : 1.0;
  float fogA = clamp(1.0 - exp(-fogD * depth * h0 * integ), 0.0, 1.0);
  if (hit < 0.0) fogA *= 0.6;
  col = mix(col, fogC, fogA);

  // lantern glow (in front of geometry)
  if (uC.z > 0.5) {
    vec3 bc = lanP - ro;
    float tb = dot(bc, rd);
    float db = length(bc - rd * tb);
    float ang = db / max(tb, 0.01);
    if (tb > 0.0 && tb < depth + 0.3) col += vec3(1.0, 0.65, 0.32) * lanF * (2.5 * exp(-pow(ang / 0.004, 2.0)) + 0.35 * exp(-ang / 0.025)) * (1.0 - 0.7 * fogA);
  }

  // falling snow: four screen-space layers with parallax from the camera heading
  if (uA.y > 0.0) {
    float yaw = atan(fwd.x, fwd.z);
    vec2 suv = vUV * vec2(uRes.x / uRes.y, 1.0);
    vec3 flakeC = (moonC * 0.8 + ambC * 3.0 + vec3(0.02)) * (day > 0.5 ? 1.6 : 1.0);
    for (int l = 0; l < 4; l++) {
      float fl = float(l);
      float sc = 9.0 + fl * 7.0;                // near layers have fewer, bigger flakes
      float spd = 0.22 - fl * 0.035;
      vec2 q = suv * sc + vec2(yaw * sc * 0.6 + uG * uA.w * (1.5 - fl * 0.2), uG * spd * sc + fl * 13.0);
      vec2 id = floor(q);
      vec2 f = fract(q) - 0.5;
      vec2 o = hash22(id + fl * 7.0) - 0.5;
      o.x += 0.25 * sin(uG * 1.3 + id.y * 2.1 + fl);
      float rad = (0.028 + 0.03 * hash12(id + 3.0)) * (1.25 - fl * 0.22);
      float blur = 0.55 - fl * 0.12;
      float m = smoothstep(rad, rad * (1.0 - blur), length(f - o * 0.7)) * step(l == 0 ? 0.8 : 0.5, hash12(id + 11.0 + fl));
      col += flakeC * m * uA.y * (l == 0 ? 0.45 : 0.8 - fl * 0.12);
    }
  }
  fragColor = vec4(col, depth);
}
