// Scene 5: night platform at Bergen station, 1970 (dramatized). Units: metres, y = 0 at
// platform level. Her platform runs from the station wall (x = -5) to its edge at x = 1.6,
// the track lies between x = 1.6 and 4.9, the far platform starts at x = 4.9.
// Shot 0 "platform-walk": a woman in a dark coat walks away down the wet platform with a
//   suitcase; a man in a hat waits under a far lamp, smoking.
// Shot 1 "train-pass": from the far platform, across the track. She walks toward the lit
//   waiting-room door; an electric train sweeps through the foreground. When it has gone,
//   so has she.
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
uniform sampler2D uTexA;   // sign atlas: BERGEN (top half), VENTESAL (bottom half)
uniform vec4 uWoman;       // xyz feet position, w heading (0 = walking toward +z)
uniform vec4 uWalk;        // x gait phase (rad), y visible (0/1)
uniform vec4 uWatch;       // xyz feet position, w visible
uniform vec4 uTrain;       // x front z, y speed (m/s), z present, w shutter blur (m)
uniform vec4 uShot;        // x shot id, y local time, z lamp sway, w fog stir
uniform vec4 uLights;      // x doorway light, y headlight power, z camera shake, w cigarette glow
uniform vec4 uFog;         // x in-scatter strength, y extinction multiplier

const float EDGE_X = 1.6;
const float FAR_X = 4.9;
const float RAIL_Y = -0.80;
const float SLEEPER_Y = -0.95;
const float BED_Y = -1.02;
const float TRACK_X = 3.25;
const float WALL_X = -5.0;
const float ROOF_Y = 4.1;
const float ROOF_X1 = 1.95;
const float CANOPY_Z0 = -40.0;
const float CANOPY_Z1 = 46.0;
const float COL_X = -1.75;
const float SIGN_Z = 18.0;
const float DOOR_Z = 3.5;
const float WIRE_Y = 4.55;
const vec3 LAMP_COL = vec3(1.0, 0.80, 0.58);
const vec3 DOOR_COL = vec3(1.0, 0.78, 0.54);
const vec3 HEAD_COL = vec3(0.84, 0.92, 1.0);
const float LAMP_POW = 4.2;
const int NNEAR = 8;       // globes hanging under her canopy
const int NLAMP = 12;      // + 3 post lamps on the far platform + 1 behind the camera (shot 1)
const float FOG_K = 0.045;
const float FARLAMP_X = 6.9;   // lamp posts on the far platform

float gPix;    // angular size of one pixel (rad)
float gT0;     // distance already travelled by the current ray (for reflections)

vec3 lampPos(int k) {
  if (k < NNEAR) {
    float z = 4.5 + 9.0 * float(k - 2);
    float sw = uShot.z * sin(uShot.y * 2.3 + float(k) * 1.7);
    return vec3(-0.4 + sw * 0.06, 3.45, z + sw * 0.05);
  }
  if (k == NLAMP - 1) return vec3(12.5, 3.6, 3.2);
  return vec3(FARLAMP_X, 3.4, -1.3 + 9.0 * float(k - NNEAR));
}
// The lamp shade cuts the light going up.
float lampShade(vec3 L) { return mix(0.12, 1.0, smoothstep(-0.35, 0.25, L.y)); }
float ggxD(float ndh, float rough) {
  float a2 = max(rough * rough, 0.002);
  a2 *= a2;
  float dn = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / (PI * dn * dn);
}
float fresnelS(float vdh) { return 0.04 + 0.96 * pow(1.0 - max(vdh, 0.0), 5.0); }
vec3 fogAmbient() { return vec3(0.016, 0.021, 0.030); }
vec3 doorLightPos() { return vec3(WALL_X - 0.7, 1.45, DOOR_Z); }
float doorOpen() { return smoothstep(0.3, 0.7, uLights.x); }
vec3 headlightPos() { return vec3(TRACK_X, RAIL_Y + 2.1, uTrain.x + 0.05); }

// ------------------------------------------------------------------ train constants
// Two-car electric unit in red-brown. u = metres behind the front face.
const float CAR_L = 19.0;
const float DOOR2_U = 16.6;
const float CAR_GAP = 0.8;
const float TRAIN_L = 2.0 * CAR_L + CAR_GAP;
const float TX0 = TRACK_X - 1.45;
const float TX1 = TRACK_X + 1.45;
const vec3 BODY_COL = vec3(0.10, 0.030, 0.022);
const vec3 INT_COL = vec3(1.0, 0.76, 0.48);

// Light blocked by the train body (its windows let a little through).
float trainShadow(vec3 P, vec3 lp) {
  if (uTrain.z < 0.5) return 1.0;
  vec3 d = lp - P;
  vec3 inv = 1.0 / (d + vec3(1e-6));
  vec3 bmin = vec3(TX0, RAIL_Y + 1.05, uTrain.x - TRAIN_L);
  vec3 bmax = vec3(TX1, RAIL_Y + 3.85, uTrain.x);
  vec3 ta = (bmin - P) * inv, tb = (bmax - P) * inv;
  vec3 tn = min(ta, tb), tx = max(ta, tb);
  float t0 = max(max(tn.x, tn.y), tn.z), t1 = min(min(tx.x, tx.y), tx.z);
  return (t1 > max(t0, 0.0) && t0 < 1.0) ? 0.1 : 1.0;
}

// ------------------------------------------------------------------ figures
float gMat;
// Woman, local frame: feet at origin, +z forward, +y up, -x is her right side.
float sdWomanL(vec3 p, float ph) {
  p.y -= 0.014 * cos(2.0 * ph);
  p.x -= 0.011 * sin(ph) * smoothstep(1.55, 0.7, p.y);   // hip sway
  float y = p.y;
  // coat: belted A-line to just below the knee
  float a = mix(0.226, 0.176, smoothstep(0.53, 0.95, y));
  a = mix(a, 0.138, smoothstep(0.95, 1.05, y));
  a = mix(a, 0.156, smoothstep(1.05, 1.22, y));
  a = mix(a, 0.148, smoothstep(1.22, 1.31, y));
  a = mix(a, 0.058, smoothstep(1.31, 1.44, y));
  float b = mix(0.18, 0.126, smoothstep(0.53, 0.95, y));
  b = mix(b, 0.100, smoothstep(0.95, 1.05, y));
  b = mix(b, 0.118, smoothstep(1.05, 1.22, y));
  b = mix(b, 0.104, smoothstep(1.22, 1.31, y));
  b = mix(b, 0.058, smoothstep(1.31, 1.44, y));
  float hemK = smoothstep(1.0, 0.53, y);
  vec2 cxz = vec2(p.x + 0.010 * sin(ph) * hemK, p.z - 0.03 * sin(ph) * hemK);
  float d = (length(cxz / vec2(a, b)) - 1.0) * min(a, b) * 0.8;
  float hem = 0.53 + 0.01 * sin(p.x * 18.0 + ph);
  d = max(d, max(hem - y, y - 1.47));
  // padded shoulders and a stand-up collar
  d = smin(d, sdCapsule(p, vec3(-0.112, 1.352, -0.008), vec3(0.112, 1.352, -0.008), 0.05), 0.045);
  float collar = max((length(p.xz / vec2(0.07, 0.066)) - 1.0) * 0.066, abs(y - 1.445) - 0.05);
  d = smin(d, collar, 0.015);
  gMat = 0.0;
  // sleeves: the left arm swings, the right one carries the suitcase
  float al = -0.30 * sin(ph);
  vec3 sL = vec3(0.155, 1.33, 0.0);
  vec3 eL = sL + vec3(0.024, -0.28 * cos(al), 0.28 * sin(al));
  float af = al * 1.3 + 0.2;
  vec3 wL = eL + vec3(0.004, -0.245 * cos(af), 0.245 * sin(af));
  float arm = min(sdCapsule(p, sL, eL, 0.049), sdCapsule(p, eL, wL, 0.041));
  vec3 sR = vec3(-0.155, 1.33, 0.0), eR = vec3(-0.2, 1.06, 0.0), wR = vec3(-0.232, 0.815, 0.012);
  arm = min(arm, min(sdCapsule(p, sR, eR, 0.049), sdCapsule(p, eR, wR, 0.041)));
  d = smin(d, arm, 0.018);
  // gloved hands
  float hands = min(sdEllipsoid(p - (wL + vec3(0.0, -0.055, 0.008)), vec3(0.03, 0.055, 0.026)),
                    sdEllipsoid(p - vec3(-0.236, 0.765, 0.012), vec3(0.03, 0.05, 0.03)));
  if (hands < d) { d = hands; gMat = 4.0; }
  // head, and a chin-length bob that flips out a little at the ends
  float head = sdEllipsoid(p - vec3(0.0, 1.555, 0.012), vec3(0.074, 0.097, 0.088));
  vec3 hq = p - vec3(0.0, 1.548, -0.008);
  float flare = smoothstep(-0.03, -0.09, hq.y);
  hq.xz /= 1.0 + vec2(0.17, 0.10) * flare;
  float hair = sdEllipsoid(hq, vec3(0.093, 0.106, 0.095)) * 0.85;
  hair = max(hair, 1.455 - p.y);
  hair = max(hair, p.z - 0.05 - 0.5 * max(p.y - 1.58, 0.0));
  float dh = min(head, hair);
  if (dh < d) { d = dh; gMat = 2.0; }
  // wide-brimmed felt hat, tilted a little forward
  vec3 hp = p - vec3(0.0, 1.627, 0.004);
  hp.yz = rot(0.12) * hp.yz;
  float crown = sdEllipsoid(hp - vec3(0.0, 0.026, 0.0), vec3(0.09, 0.074, 0.098));
  crown = max(crown, -hp.y - 0.004);
  float band = max(abs(length(hp.xz / vec2(0.093, 0.101)) - 1.0) * 0.095 - 0.0035, abs(hp.y - 0.013) - 0.013);
  float rr = length(hp.xz * vec2(1.0, 0.94));
  float s = clamp((rr - 0.085) / 0.115, 0.0, 1.0);
  float th = atan(hp.z, hp.x);
  float hgt = -0.06 * s * s + 0.007 * sin(3.0 * th + 1.0) * s;
  float slope = 0.12 * s / 0.115;
  float brim = abs(hp.y - hgt) / sqrt(1.0 + slope * slope) - 0.0045;
  brim = max(brim, rr - 0.2);
  float hat = min(min(crown, brim), band);
  if (hat < d) { d = hat; gMat = 1.0; }
  // legs in tall boots, pendulum gait
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    float pk = ph + (k == 0 ? 0.0 : PI);
    float th2 = 0.26 * sin(pk);
    float bend = 0.5 * max(0.0, sin(pk + 1.3));
    vec3 hip = vec3(0.07 * side, 0.9, 0.0);
    vec3 knee = hip + 0.42 * vec3(0.0, -cos(th2), sin(th2));
    float ts = th2 - bend;
    vec3 ank = knee + 0.41 * vec3(0.0, -cos(ts), sin(ts));
    vec3 pa = p - knee, ba = ank - knee;
    float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float rad = mix(0.045, 0.033, hh) + 0.006 * exp(-pow((hh - 0.28) / 0.2, 2.0));
    float leg = length(pa - ba * hh) - rad;
    leg = smin(leg, sdCapsule(p, hip, knee, 0.054), 0.02);   // thigh, mostly under the coat
    if (leg < d) { d = leg; gMat = 3.0; }
    vec3 fp = p - ank;
    fp.yz = rot(ts * 0.6) * fp.yz;
    float shoe = sdRoundBox(fp - vec3(0.0, -0.045, 0.05), vec3(0.028, 0.022, 0.1), 0.018);
    shoe = min(shoe, sdBox(fp - vec3(0.0, -0.058, -0.035), vec3(0.014, 0.03, 0.014)));
    if (shoe < d) { d = shoe; gMat = 3.0; }
  }
  // suitcase in the right hand, swaying slightly
  vec3 cp = p - vec3(-0.32, 0.755, 0.012);
  cp.xy = rot(0.05 * sin(ph * 2.0)) * cp.xy;
  float handle = sdCapsule(cp, vec3(0.0, 0.0, -0.055), vec3(0.0, 0.0, 0.055), 0.012);
  float box = sdRoundBox(cp - vec3(-0.018, -0.2, 0.0), vec3(0.065, 0.175, 0.27), 0.016);
  float sc = min(box, handle);
  if (sc < d) { d = sc; gMat = 5.0; }
  return d;
}
// Watcher: a man in a long coat and a fedora, hands in his coat pockets.
float sdManL(vec3 p) {
  float y = p.y;
  float a = mix(0.245, 0.215, smoothstep(0.36, 0.95, y));
  a = mix(a, 0.205, smoothstep(0.95, 1.2, y));
  a = mix(a, 0.19, smoothstep(1.2, 1.38, y));
  a = mix(a, 0.07, smoothstep(1.38, 1.56, y));
  float b = mix(0.165, 0.14, smoothstep(0.36, 0.95, y));
  b = mix(b, 0.13, smoothstep(0.95, 1.2, y));
  b = mix(b, 0.125, smoothstep(1.2, 1.38, y));
  b = mix(b, 0.07, smoothstep(1.38, 1.56, y));
  float d = (length(p.xz / vec2(a, b)) - 1.0) * min(a, b) * 0.8;
  d = max(d, max(0.36 - y, y - 1.6));
  d = smin(d, sdCapsule(p, vec3(-0.15, 1.44, -0.005), vec3(0.15, 1.44, -0.005), 0.062), 0.05);
  float collar = max((length(p.xz / vec2(0.085, 0.08)) - 1.0) * 0.08, abs(y - 1.56) - 0.07);
  d = smin(d, collar, 0.02);
  gMat = 6.0;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 1.0 : -1.0;
    vec3 sh = vec3(0.2 * s, 1.42, 0.0), el = vec3(0.248 * s, 1.14, -0.03), ha = vec3(0.172 * s, 0.94, 0.06);
    float arm = min(sdCapsule(p, sh, el, 0.058), sdCapsule(p, el, ha, 0.05));
    d = smin(d, arm, 0.02);
  }
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0;
    float leg = sdCapsule(p, vec3(0.09 * side, 0.42, 0.0), vec3(0.1 * side, 0.08, 0.0), 0.055);
    leg = min(leg, sdRoundBox(p - vec3(0.1 * side, 0.035, 0.05), vec3(0.04, 0.03, 0.12), 0.02));
    if (leg < d) { d = leg; gMat = 3.0; }
  }
  float head = sdEllipsoid(p - vec3(0.0, 1.69, 0.01), vec3(0.078, 0.102, 0.092));
  if (head < d) { d = head; gMat = 2.0; }
  // fedora: tapered crown with a centre dent, brim snapped down at the front
  vec3 hp = p - vec3(0.0, 1.762, 0.0);
  hp.yz = rot(0.08) * hp.yz;
  float tap = 1.0 - 0.16 * clamp(hp.y / 0.11, 0.0, 1.0);
  float crown = sdEllipsoid(vec3(hp.x / tap, hp.y - 0.035, hp.z / tap), vec3(0.086, 0.085, 0.1)) * tap;
  crown = max(crown, max(hp.y - 0.112, -hp.y - 0.004));
  crown = max(crown, -sdEllipsoid(hp - vec3(0.0, 0.128, 0.0), vec3(0.026, 0.032, 0.07)));
  float rr = length(hp.xz * vec2(1.0, 0.92));
  float fr = smoothstep(-0.2, 0.7, hp.z / max(rr, 1e-3));
  float s2 = clamp((rr - 0.085) / 0.08, 0.0, 1.0);
  float hgt = mix(0.014 * s2 * s2, -0.02 * s2, fr);
  float brim = max(abs(hp.y - hgt) * 0.9 - 0.004, rr - 0.165);
  float hat = min(crown, brim);
  if (hat < d) { d = hat; gMat = 1.0; }
  return d;
}

// heading w: forward = (sin w, 0, cos w); rot(a) turns by -a, so rot(-w) maps forward to +z
vec3 toLocal(vec3 p, vec4 pose) {
  vec3 q = p - pose.xyz;
  q.xz = rot(-pose.w) * q.xz;
  return q;
}
float figureSD(vec3 p, int who) {
  if (who == 0) return sdWomanL(toLocal(p, uWoman), uWalk.x);
  return sdManL(toLocal(p, vec4(uWatch.xyz, PI)));
}
bool boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax, out float t0, out float t1) {
  vec3 inv = 1.0 / rd;
  vec3 ta = (bmin - ro) * inv, tb = (bmax - ro) * inv;
  vec3 tmin = min(ta, tb), tmax = max(ta, tb);
  t0 = max(max(tmin.x, tmin.y), max(tmin.z, 0.0));
  t1 = min(min(tmax.x, tmax.y), tmax.z);
  return t1 > t0;
}
// March one figure inside its bounding box. Returns pixel coverage: 1 on a hit, a soft
// fraction for rays that pass within about a pixel of the surface (anti-aliased edges).
float marchFigure(vec3 ro, vec3 rd, int who, float tMax, out float tHit, out float mat) {
  vec3 c = who == 0 ? uWoman.xyz : uWatch.xyz;
  float vis = who == 0 ? uWalk.y : uWatch.w;
  tHit = 0.0; mat = 0.0;
  if (vis < 0.5) return 0.0;
  float t0, t1;
  if (!boxHit(ro, rd, c + vec3(-0.62, 0.0, -0.62), c + vec3(0.62, who == 0 ? 1.76 : 1.92, 0.62), t0, t1)) return 0.0;
  t1 = min(t1, tMax);
  float t = t0;
  float best = 1e9, bestT = t0, bestM = 0.0;
  for (int i = 0; i < 110; i++) {
    if (t > t1) break;
    float d = figureSD(ro + rd * t, who);
    float w = gPix * (gT0 + t);
    float r = d / w;
    if (r < best) { best = r; bestT = t; bestM = gMat; }
    if (d < 0.06 * w) { tHit = t; mat = gMat; return 1.0; }
    t += max(d * 0.85, 0.12 * w);
  }
  float cov = clamp(1.0 - best, 0.0, 1.0);
  cov = cov * cov * 0.9;
  if (cov > 0.003) { tHit = bestT; mat = bestM; return cov; }
  return 0.0;
}
vec3 figureNormal(vec3 p, int who) {
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.0015;
  return normalize(k.xyy * figureSD(p + k.xyy * e, who) + k.yyx * figureSD(p + k.yyx * e, who) +
                   k.yxy * figureSD(p + k.yxy * e, who) + k.xxx * figureSD(p + k.xxx * e, who));
}

// ------------------------------------------------------------------ static scene (analytic)
struct Hit { float t; float id; vec3 n; };
void tryHit(inout Hit h, float t, float id, vec3 n) { if (t > 1e-3 && t < h.t) { h.t = t; h.id = id; h.n = n; } }
void tryBox(inout Hit h, vec3 ro, vec3 rd, vec3 bmin, vec3 bmax, float id) {
  vec3 inv = 1.0 / rd;
  vec3 ta = (bmin - ro) * inv, tb = (bmax - ro) * inv;
  vec3 tmin = min(ta, tb), tmax = max(ta, tb);
  float t0 = max(max(tmin.x, tmin.y), tmin.z), t1 = min(min(tmax.x, tmax.y), tmax.z);
  if (t1 > max(t0, 0.0) && t0 > 1e-3 && t0 < h.t) {
    vec3 n = -sign(rd) * step(tmin.yzx, tmin.xyz) * step(tmin.zxy, tmin.xyz);
    h.t = t0; h.id = id; h.n = n;
  }
}

Hit traceStatic(vec3 ro, vec3 rd) {
  Hit h; h.t = 1e4; h.id = 0.0; h.n = vec3(0.0, 1.0, 0.0);
  if (abs(rd.y) > 1e-5) {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    if ((p.x > WALL_X && p.x < EDGE_X) || p.x > FAR_X) tryHit(h, t, 1.0, vec3(0.0, 1.0, 0.0));
    t = (BED_Y - ro.y) / rd.y; p = ro + rd * t;
    if (p.x >= EDGE_X && p.x <= FAR_X) tryHit(h, t, 3.0, vec3(0.0, 1.0, 0.0));
    t = (SLEEPER_Y - ro.y) / rd.y; p = ro + rd * t;
    if (abs(p.x - TRACK_X) < 1.3 && fract(p.z / 0.65) < 0.36) tryHit(h, t, 5.0, vec3(0.0, 1.0, 0.0));
    t = (RAIL_Y - ro.y) / rd.y; p = ro + rd * t;
    if (abs(abs(p.x - TRACK_X) - 0.7175) < 0.036) tryHit(h, t, 4.0, vec3(0.0, 1.0, 0.0));
    if (rd.y > 0.0) {
      t = (ROOF_Y - ro.y) / rd.y; p = ro + rd * t;
      if (p.x > WALL_X && p.x < ROOF_X1 && p.z > CANOPY_Z0 && p.z < CANOPY_Z1) tryHit(h, t, 7.0, vec3(0.0, -1.0, 0.0));
    }
  }
  if (abs(rd.x) > 1e-5) {
    float t = (EDGE_X - ro.x) / rd.x;
    vec3 p = ro + rd * t;
    if (rd.x < 0.0 && p.y < 0.0 && p.y > BED_Y) tryHit(h, t, 2.0, vec3(1.0, 0.0, 0.0));
    t = (FAR_X - ro.x) / rd.x; p = ro + rd * t;
    if (rd.x > 0.0 && p.y < 0.0 && p.y > BED_Y) tryHit(h, t, 2.0, vec3(-1.0, 0.0, 0.0));
    t = (WALL_X - ro.x) / rd.x; p = ro + rd * t;
    if (rd.x < 0.0 && p.y > 0.0 && p.y < ROOF_Y + 3.0) tryHit(h, t, 6.0, vec3(1.0, 0.0, 0.0));
    t = (ROOF_X1 - ro.x) / rd.x; p = ro + rd * t;
    if (rd.x < 0.0 && p.y > ROOF_Y - 0.05 && p.y < ROOF_Y + 0.55 && p.z > CANOPY_Z0 && p.z < CANOPY_Z1) tryHit(h, t, 8.0, vec3(1.0, 0.0, 0.0));
  }
  // cast-iron columns every 9 m
  vec2 o2 = ro.xz, d2 = rd.xz;
  float dd = dot(d2, d2);
  if (dd > 1e-8) {
    for (int k = -4; k <= 6; k++) {
      vec2 c = vec2(COL_X, 9.0 * float(k));
      vec2 oc = o2 - c;
      float b = dot(oc, d2), cc = dot(oc, oc) - 0.11 * 0.11;
      float disc = b * b - dd * cc;
      if (disc > 0.0) {
        float t = (-b - sqrt(disc)) / dd;
        float y = ro.y + rd.y * t;
        if (y > 0.0 && y < ROOF_Y) tryHit(h, t, 9.0, vec3(normalize(oc + d2 * t).x, 0.0, normalize(oc + d2 * t).y));
      }
    }
  }
  // lamp globes under the canopy
  for (int k = 0; k < NNEAR; k++) {
    vec3 oc = ro - lampPos(k);
    float b = dot(oc, rd), c = dot(oc, oc) - 0.13 * 0.13;
    float disc = b * b - c;
    if (disc > 0.0) tryHit(h, -b - sqrt(disc), 10.0, normalize(oc + rd * (-b - sqrt(disc))));
  }
  // lamp posts on the far platform
  for (int k = NNEAR; k < NLAMP - 1; k++) {
    vec3 lp = lampPos(k);
    vec2 oc = ro.xz - lp.xz;
    float b = dot(oc, rd.xz), cc = dot(oc, oc) - 0.055 * 0.055;
    float disc = b * b - dd * cc;
    if (disc > 0.0 && dd > 1e-8) {
      float t = (-b - sqrt(disc)) / dd;
      float y = ro.y + rd.y * t;
      if (y > 0.0 && y < lp.y - 0.12) tryHit(h, t, 9.0, vec3(normalize(oc + rd.xz * t).x, 0.0, normalize(oc + rd.xz * t).y));
    }
    vec3 o3 = ro - lp;
    float b3 = dot(o3, rd), c3 = dot(o3, o3) - 0.12 * 0.12;
    float disc3 = b3 * b3 - c3;
    if (disc3 > 0.0) tryHit(h, -b3 - sqrt(disc3), 10.0, normalize(o3 + rd * (-b3 - sqrt(disc3))));
  }
  // hanging station sign
  if (abs(rd.z) > 1e-5) {
    float t = (SIGN_Z - ro.z) / rd.z;
    vec3 p = ro + rd * t;
    if (p.x > -1.55 && p.x < 0.75 && p.y > 2.72 && p.y < 3.2) tryHit(h, t, 11.0, vec3(0.0, 0.0, -sign(rd.z)));
  }
  // wooden bench against the wall
  tryBox(h, ro, rd, vec3(-4.98, 0.40, 5.4), vec3(-4.52, 0.46, 7.4), 12.0);
  tryBox(h, ro, rd, vec3(-4.99, 0.50, 5.4), vec3(-4.93, 0.93, 7.4), 12.0);
  tryBox(h, ro, rd, vec3(-4.95, 0.0, 5.52), vec3(-4.58, 0.40, 5.6), 12.0);
  tryBox(h, ro, rd, vec3(-4.95, 0.0, 7.2), vec3(-4.58, 0.40, 7.28), 12.0);
  return h;
}

// ------------------------------------------------------------------ lighting
float capsuleShadow(vec3 P, vec3 L, vec3 a, vec3 b, float r) {
  // closest distance between segment P->L and segment a->b
  vec3 u = L - P, v = b - a, w = P - a;
  float A = dot(u, u), B = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w);
  float den = A * C - B * B;
  float s = den > 1e-6 ? clamp((B * E - C * D) / den, 0.0, 1.0) : 0.0;
  float tt = clamp((B * s + E) / C, 0.0, 1.0);
  s = clamp((tt * B - D) / A, 0.0, 1.0);
  float dist = length(w + u * s - v * tt);
  float pen = r * (0.4 + 2.5 * s);
  return smoothstep(r - pen * 0.5, r + pen, dist);
}
float figureShadow(vec3 P, vec3 L) {
  float sh = 1.0;
  if (uWalk.y > 0.5) {
    vec3 c = uWoman.xyz;
    sh *= capsuleShadow(P, L, c + vec3(0.0, 0.25, 0.0), c + vec3(0.0, 1.42, 0.0), 0.18);
    sh *= capsuleShadow(P, L, c + vec3(0.0, 1.55, 0.0), c + vec3(0.0, 1.66, 0.0), 0.13);
  }
  if (uWatch.w > 0.5) {
    vec3 c = uWatch.xyz;
    sh *= capsuleShadow(P, L, c + vec3(0.0, 0.2, 0.0), c + vec3(0.0, 1.75, 0.0), 0.24);
  }
  return sh;
}
float columnShadow(vec3 P, vec3 L) {
  float sh = 1.0;
  float kc = floor(L.z / 9.0 + 0.5);
  for (int i = -1; i <= 1; i++) {
    vec3 c = vec3(COL_X, 0.0, 9.0 * (kc + float(i)));
    sh *= capsuleShadow(P, L, c, c + vec3(0.0, ROOF_Y, 0.0), 0.11);
  }
  return sh;
}
float headCone(vec3 fromLight) { return smoothstep(0.975, 0.995, fromLight.z); }

// Direct light from lamps, the doorway and the train headlight.
vec3 directLight(vec3 P, vec3 N, vec3 V, vec3 alb, float rough, float metal, bool shadows, out vec3 specOut) {
  vec3 diff = vec3(0.0);
  specOut = vec3(0.0);
  for (int k = 0; k < NLAMP; k++) {
    vec3 lp = lampPos(k);
    vec3 Lv = lp - P;
    float d2 = dot(Lv, Lv);
    if (d2 > 900.0) continue;
    vec3 L = Lv * inversesqrt(d2);
    float ndl = dot(N, L);
    if (ndl <= 0.0) continue;
    float vis = trainShadow(P, lp);
    if (shadows && k < NNEAR) vis *= figureShadow(P, lp) * columnShadow(P, lp);
    float E = LAMP_POW * lampShade(L) * vis / d2;
    diff += LAMP_COL * E * ndl;
    vec3 H = normalize(L + V);
    float F = mix(fresnelS(dot(H, V)), 1.0, metal);
    specOut += LAMP_COL * E * ndl * min(ggxD(max(dot(N, H), 0.0), rough) * F * 0.25, 40.0);
  }
  // warm light from the open waiting-room door
  if (uLights.x > 0.0) {
    vec3 lp = doorLightPos();
    vec3 Lv = lp - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    float ndl = max(dot(N, L), 0.0);
    float vis = shadows ? figureShadow(P, lp) : 1.0;
    float aperture = smoothstep(0.85, 0.35, abs(P.z - DOOR_Z) / max(P.x - WALL_X + 0.3, 0.3)) * step(WALL_X + 0.02, P.x);
    float E = uLights.x * doorOpen() * 3.2 * vis * aperture / d2;
    diff += DOOR_COL * E * ndl;
    vec3 H = normalize(L + V);
    specOut += DOOR_COL * E * ndl * min(ggxD(max(dot(N, H), 0.0), rough) * fresnelS(dot(H, V)) * 0.25, 40.0);
  }
  // the train's headlight (a beam along +z)
  if (uLights.y > 0.0) {
    vec3 lp = headlightPos();
    vec3 Lv = lp - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    float ndl = max(dot(N, L), 0.0);
    float vis = shadows ? figureShadow(P, lp) * columnShadow(P, lp) : 1.0;
    float ax = max(P.z - lp.z, 0.0);
    float E = uLights.y * 0.1 * headCone(-L) * vis * 9.0 / (ax * ax + 9.0);
    diff += HEAD_COL * E * ndl;
    vec3 H = normalize(L + V);
    specOut += HEAD_COL * E * ndl * min(ggxD(max(dot(N, H), 0.0), rough) * fresnelS(dot(H, V)) * 0.25, 60.0);
  }
  // night ambient: glowing fog all around, a little warm bounce from below
  vec3 amb = mix(vec3(0.010, 0.012, 0.017), vec3(0.015, 0.016, 0.018), 0.5 + 0.5 * N.y);
  return alb * (diff + amb) * (1.0 - metal);
}

// Fog in-scattering along a ray segment from point lights (closed-form airlight integral).
vec3 pointAirlight(vec3 ro, vec3 rd, float tMax, vec3 lp) {
  vec3 w = lp - ro;
  float s0 = dot(w, rd);
  float h = sqrt(max(dot(w, w) - s0 * s0, 0.0004));
  float I = (atan((tMax - s0) / h) - atan(-s0 / h)) / h;
  return vec3(I * exp(-FOG_K * max(s0, 0.0)), s0, h);
}
vec3 inscatter(vec3 ro, vec3 rd, float tMax) {
  vec3 acc = vec3(0.0);
  float drift = uShot.y + 2.5 * uShot.w;
  for (int k = 0; k < NLAMP - 1; k++) {
    vec3 lp = lampPos(k);
    vec3 a = pointAirlight(ro, rd, tMax, lp);
    vec3 cp = ro + rd * clamp(a.y, 0.0, tMax);
    float n = 0.55 + 0.9 * fbm(cp.xz * 0.35 + vec2(drift * 0.12, drift * 0.05) + cp.y * 0.3, 3);
    float below = smoothstep(lp.y + 0.6, lp.y - 0.3, cp.y);
    acc += LAMP_COL * LAMP_POW * a.x * n * mix(0.25, 1.0, below) * (k < NNEAR ? 1.0 : 0.45);
  }
  if (uLights.x > 0.0) {
    vec3 lp = doorLightPos();
    vec3 a = pointAirlight(ro, rd, tMax, lp);
    vec3 cp = ro + rd * clamp(a.y, 0.0, tMax);
    float outside = smoothstep(WALL_X - 0.2, WALL_X + 0.4, cp.x) * smoothstep(1.6, 0.4, abs(cp.z - DOOR_Z) - 0.25 * (cp.x - WALL_X));
    acc += DOOR_COL * uLights.x * doorOpen() * 2.4 * a.x * outside;
  }
  // red tail lamps of the departing train
  if (uTrain.z > 0.5) {
    float tz = uTrain.x - TRAIN_L - 0.05;
    for (int i = 0; i < 2; i++) {
      vec3 lp = vec3(TRACK_X + (i == 0 ? 0.85 : -0.85), RAIL_Y + 1.35, tz);
      vec3 a = pointAirlight(ro, rd, tMax, lp);
      acc += vec3(1.0, 0.06, 0.02) * 0.35 * a.x;
    }
  }
  return acc * 0.018 * uFog.x * (1.0 + 0.5 * uShot.w);
}
// The headlight beam in the fog: a collimated shaft along +z (virtual source 3 m behind the
// lamp, so it stays visible down the track), marched across its bounding cylinder.
const float BEAM_TAN = 0.14;
float beamDensity(vec3 P, vec3 lp) {
  float ax = P.z - lp.z;
  if (ax <= 0.0) return 0.0;
  float r = length(P.xy - lp.xy);
  float rad = 0.25 + ax * BEAM_TAN;
  float prof = smoothstep(rad, rad * 0.35, r);
  float n = 0.45 + 1.1 * fbm(vec2(P.z * 0.45 - uShot.y * 1.3, P.y * 0.8 + P.x * 0.5), 3);
  return prof * n / (ax * ax + 9.0) * 9.0 / (1.0 + ax * 0.04);
}
vec3 headBeam(vec3 ro, vec3 rd, float tMax) {
  if (uLights.y <= 0.0) return vec3(0.0);
  vec3 lp = headlightPos();
  // ray against the cone r = k (z - apex.z) that bounds the shaft
  float k = BEAM_TAN;
  vec3 o = ro - vec3(lp.xy, lp.z - 0.25 / k);
  float A = rd.x * rd.x + rd.y * rd.y - k * k * rd.z * rd.z;
  float B = o.x * rd.x + o.y * rd.y - k * k * o.z * rd.z;
  float C = o.x * o.x + o.y * o.y - k * k * o.z * o.z;
  float disc = B * B - A * C;
  if (disc <= 0.0 || abs(A) < 1e-7) return vec3(0.0);
  float sq = sqrt(disc);
  float r0 = (-B - sq) / A, r1 = (-B + sq) / A;
  float t0, t1;
  if (A > 0.0) { t0 = r0; t1 = r1; }
  else {   // ray nearly along the axis: inside beyond the far root
    if (C < 0.0) { t0 = 0.0; t1 = min(r0, r1) > 0.0 ? min(r0, r1) : 1e3; } else { t0 = max(r0, r1); t1 = 1e3; }
  }
  // forward nappe only
  if (abs(rd.z) > 1e-6) {
    float tz = -o.z / rd.z;
    if (rd.z > 0.0) t0 = max(t0, tz); else t1 = min(t1, tz);
  } else if (o.z < 0.0) return vec3(0.0);
  t0 = max(t0, 0.0);
  t1 = min(t1, min(tMax, 60.0));
  if (t1 <= t0) return vec3(0.0);
  float jit = hash12(gl_FragCoord.xy * 0.73 + fract(uShot.y * 3.1) * 77.0);
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = mix(t0, t1, (float(i) + jit) / 12.0);
    sum += beamDensity(ro + rd * t, lp) * exp(-FOG_K * t);
  }
  sum *= (t1 - t0) / 12.0;
  return HEAD_COL * uLights.y * sum * 0.018 * uFog.x;
}
vec3 skyCol(vec3 rd) {
  float up = clamp(rd.y, 0.0, 1.0);
  vec3 c = mix(vec3(0.026, 0.032, 0.042), vec3(0.005, 0.007, 0.012), sqrt(up));
  c += vec3(0.016, 0.014, 0.012) * exp(-up * 9.0);   // town glow on low cloud
  return c;
}
vec3 applyFog(vec3 col, vec3 ro, vec3 rd, float t) {
  float tr = exp(-FOG_K * uFog.y * (1.0 + 0.3 * uShot.w) * t);
  float tm = min(t, 120.0);
  return col * tr + fogAmbient() * (1.0 - tr) + inscatter(ro, rd, tm) + headBeam(ro, rd, tm);
}
vec3 applyFogLite(vec3 col, float t) {
  float tr = exp(-FOG_K * uFog.y * (1.0 + 0.3 * uShot.w) * t);
  return col * tr + fogAmbient() * (1.0 - tr);
}

// ------------------------------------------------------------------ train surfaces
// Window layout of one car; cu = metres from the car's cab end. Returns a signed distance
// (negative inside a window) and the window index.
float carWindowSD(float cu, float yb, out float wi) {
  wi = -1.0;
  float best = 1e3;
  float wu = cu - 4.6;
  if (wu > -0.3 && wu < 7.0 * 1.6 + 0.3) {
    float k = clamp(floor(wu / 1.6), 0.0, 6.0);
    vec2 q = vec2(wu - k * 1.6 - 0.8, yb - 2.485);
    best = sdRoundBox2(q, vec2(0.6, 0.43), 0.08);
    wi = k;
  }
  for (int d = 0; d < 2; d++) {
    float dc = d == 0 ? 3.55 : DOOR2_U;
    float du = abs(cu - dc) - 0.3;
    float sd = sdRoundBox2(vec2(du, yb - 2.32), vec2(0.15, 0.47), 0.05);
    if (sd < best) { best = sd; wi = 20.0 + float(d); }
  }
  return best;
}
// Lit saloon seen through a near-side window: near seat backs, passengers by the far
// windows, the far wall and windows (the world outside shows through with tau).
void trainInterior(float cu, float yb, float cuF, float ybF, float wi, float car, out vec3 c, out float tau) {
  float seed = hash11(wi * 7.31 + car * 19.7 + 3.1);
  float lit = 0.85 + 0.15 * seed;
  float wiF;
  float farWin = (cuF > 0.0 && cuF < CAR_L) ? step(carWindowSD(cuF, ybF, wiF), 0.0) : 0.0;
  vec3 farC = INT_COL * (0.26 + 0.22 * smoothstep(2.0, 3.0, ybF)) * lit * (0.88 + 0.12 * sin(cuF * 4.0));
  if (ybF > 3.08) farC = INT_COL * 0.8 * lit;           // ceiling light panels
  else if (ybF > 2.96) farC = INT_COL * 0.1;            // luggage rack
  tau = farWin * 0.5;
  farC = mix(farC, INT_COL * 0.05, farWin);             // interior reflected in the far glass
  if (wi < 19.0) {
    float pk = floor((cuF - 4.6) / 0.8);
    float ps = hash11(pk * 3.7 + car * 11.0 + 0.5);
    if (ps > 0.5 && cuF > 4.6 && cuF < 15.8) {
      float pc = 4.6 + (pk + 0.5) * 0.8 + (ps - 0.75) * 0.25;
      float headD = length(vec2(cuF - pc, ybF - 2.56) / vec2(0.085, 0.105)) - 1.0;
      float bodyD = length(vec2(cuF - pc, ybF - 2.16) / vec2(0.2, 0.3)) - 1.0;
      if (min(headD, bodyD) < 0.0) { farC = INT_COL * 0.03; tau = 0.0; }
    }
    float seatTop = 2.28 + 0.05 * sin(cu * 3.9 + seed * 6.0);
    if (yb < seatTop) {
      float sh = smoothstep(seatTop - 0.22, seatTop, yb);
      c = vec3(0.075, 0.04, 0.03) * (0.25 + 0.75 * sh) * lit;
      tau = 0.0;
      return;
    }
    if (seed > 0.8) {
      float cf = fract((cu - 4.6) / 1.6);
      float cm = clamp(smoothstep(0.33, 0.29, cf) + smoothstep(0.75, 0.79, cf) * step(0.92, seed), 0.0, 1.0);
      farC = mix(farC, vec3(0.42, 0.22, 0.1) * lit * (0.75 + 0.25 * sin(cu * 60.0)), cm);
      tau *= 1.0 - cm;
    }
  }
  c = farC;
}
// Side of the train at (u, yb): surface radiance S (background excluded) and background
// transmission tau.
void sideShade(float u, float yb, float duF, float dyF, vec3 irr, vec3 specP, vec3 specG, out vec3 S, out float tau) {
  S = vec3(0.0); tau = 1.0;
  if (u < 0.0 || u > TRAIN_L || yb < 0.0 || yb > 3.85) return;
  float car = u < CAR_L + CAR_GAP * 0.5 ? 0.0 : 1.0;
  float lu = u - car * (CAR_L + CAR_GAP);
  if (lu < 0.0 || lu > CAR_L) {
    // gangway bellows between the cars, open above and below
    if (yb > 1.05 && yb < 3.3) { S = vec3(0.012) * (0.6 + 0.8 * step(0.5, fract(yb * 9.0))) * irr; tau = 0.0; }
    return;
  }
  float cu = car < 0.5 ? lu : CAR_L - lu;
  // underframe: bogies with wheels, equipment cases
  if (yb < 1.05) {
    float bc = cu < CAR_L * 0.5 ? 2.6 : CAR_L - 2.6;
    float bu = cu - bc;
    if (abs(bu) < 1.8) {
      float wr = length(vec2(abs(bu) - 1.25, yb - 0.46));
      if (wr < 0.46) {
        float tread = smoothstep(0.405, 0.43, wr) * smoothstep(0.46, 0.445, wr);
        S = vec3(0.03) * (0.5 + 0.5 * smoothstep(0.1, 0.35, wr)) * irr + specP * 0.4 + tread * (irr * 0.5 + specG * 0.5);
        tau = 0.0;
        return;
      }
      if (yb > 0.48 && yb < 0.95) {
        S = vec3(0.02) * (0.8 + 0.5 * step(0.5, fract(bu * 3.0))) * irr + specP * 0.25;
        tau = 0.0;
        return;
      }
      tau = 0.3;
      return;
    }
    if (yb > 0.42 && fract(cu * 0.31 + 0.2) > 0.12) {
      S = vec3(0.03, 0.03, 0.029) * (0.6 + 0.6 * step(0.5, fract(cu * 1.7))) * irr + specP * 0.25;
      tau = 0.0;
      return;
    }
    tau = 0.3;
    return;
  }
  vec3 alb = BODY_COL * (0.92 + 0.08 * sin(cu * 1.3 + car));
  float glossy = 0.6;
  float sx = fract((cu + 0.3) / 1.6);
  alb *= 1.0 - 0.45 * smoothstep(0.012, 0.004, min(sx, 1.0 - sx) * 1.6);    // panel seams
  if (yb > 1.88 && yb < 1.96) { alb = vec3(0.30, 0.29, 0.27); glossy = 1.0; }  // aluminium waist band
  if (yb > 3.02 && yb < 3.07) alb = vec3(0.26, 0.23, 0.18);                       // cream cant line
  if (yb < 1.2) alb *= 0.6;
  if (yb > 3.55) { alb = vec3(0.045, 0.045, 0.047) * (1.0 - 0.5 * smoothstep(3.55, 3.85, yb)); glossy = 0.2; }
  if (abs(yb - 3.52) < 0.02) alb *= 0.3;
  // cab: side window and door
  if (cu < 2.4) {
    if ((cu > 0.45 && cu < 1.3 && yb > 2.2 && yb < 2.95) || (abs(cu - 1.9) < 0.2 && yb > 2.3 && yb < 2.85)) {
      S = vec3(0.004, 0.005, 0.007) + specG; tau = 0.0; return;
    }
    float dd = max(abs(cu - 1.9) - 0.33, abs(yb - 2.1) - 1.05);
    alb *= 1.0 - 0.6 * smoothstep(0.012, 0.0, abs(dd));
    if (cu < 0.12) alb *= 0.6;
  }
  // passenger door outlines
  for (int d = 0; d < 2; d++) {
    float du = cu - (d == 0 ? 3.55 : DOOR2_U);
    float od = max(abs(du) - 0.62, abs(yb - 2.05) - 1.0);
    alb *= 1.0 - 0.6 * smoothstep(0.014, 0.0, abs(od));
    alb *= 1.0 - 0.5 * smoothstep(0.01, 0.0, abs(du)) * step(abs(yb - 2.05), 1.0);
  }
  float wi;
  float sd = carWindowSD(cu, yb, wi);
  if (sd < 0.0) {
    float cuF = cu + duF * (car < 0.5 ? 1.0 : -1.0);
    vec3 cI; float tI;
    trainInterior(cu, yb, cuF, yb + dyF, wi, car, cI, tI);
    S = cI * (1.0 - tI * 0.5) + specG;
    tau = tI;
    return;
  }
  if (sd < 0.035) { alb = vec3(0.22, 0.22, 0.21); glossy = 1.0; }   // aluminium window frame
  S = alb * irr + mix(specP * 0.6, specG * 0.5, step(0.9, glossy));
  tau = 0.0;
}
// Cab end face. q = (x - TRACK_X, height above rail). Leading cab: headlights; rear: tail lamps.
vec3 trainEndFace(vec2 q, bool leading, float vcos, out float tau) {
  tau = 0.0;
  float ax = abs(q.x);
  if (q.y > 3.85 || q.y < 0.1 || (q.y > 3.4 && length(vec2(max(ax - 1.0, 0.0), q.y - 3.4)) > 0.45) || (q.y < 1.0 && ax > 1.2)) {
    tau = 1.0;
    return vec3(0.0);
  }
  vec3 c = BODY_COL * 0.05;
  if (q.y > 2.25 && q.y < 3.05 && ax > 0.08 && ax < 1.22) c = vec3(0.003, 0.004, 0.005);
  if (q.y < 1.1 && q.y > 0.7) c = vec3(0.004);
  float lampL = length(vec2(ax - 0.85, q.y - 1.35));
  float lampT = length(vec2(q.x, q.y - 3.25));
  if (leading) {
    float beam = 0.35 + 3.0 * pow(max(vcos, 0.0), 6.0);
    c += HEAD_COL * beam * (smoothstep(0.1, 0.07, lampL) + smoothstep(0.08, 0.055, lampT));
  } else {
    c += vec3(2.2, 0.1, 0.035) * smoothstep(0.08, 0.055, lampL);
  }
  return c;
}
// Lamps on the camera side light the near face of the train; cached per pixel.
void trainSideLight(vec3 P, vec3 N, vec3 V, out vec3 irr, out vec3 specP, out vec3 specG) {
  irr = fogAmbient() * 2.5;
  specP = vec3(0.0); specG = vec3(0.0);
  for (int k = 0; k < NLAMP; k++) {
    vec3 Lv = lampPos(k) - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    float ndl = dot(N, L);
    if (ndl <= 0.0) continue;
    float E = LAMP_POW * lampShade(L) / d2 * ndl;
    irr += LAMP_COL * E;
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float F = fresnelS(dot(H, V));
    specP += LAMP_COL * E * min(ggxD(ndh, 0.3) * F * 0.25, 40.0);
    specG += LAMP_COL * E * min(ggxD(ndh, 0.06) * F * 0.25, 60.0);
  }
  float fr = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  specP += fogAmbient() * 2.0 * (0.04 + fr);
  specG += fogAmbient() * 3.0 * (0.04 + fr);
}
// The passing train over the shutter interval, composited over bg (radiance behind it,
// already fogged). Returns the result and the train's coverage in .a.
vec4 trainLayer(vec3 ro, vec3 rd, float tBg, vec3 bg, int taps, bool primary) {
  if (uTrain.z < 0.5) return vec4(bg, 0.0);
  float sx, nx;
  if (ro.x > TX1 && rd.x < -1e-4) { sx = TX1; nx = 1.0; }
  else if (ro.x < TX0 && rd.x > 1e-4) { sx = TX0; nx = -1.0; }
  else return vec4(bg, 0.0);
  float tS = (sx - ro.x) / rd.x;
  if (tS > tBg) return vec4(bg, 0.0);
  vec3 PS = ro + rd * tS;
  float yb = PS.y - RAIL_Y;
  if (yb > 3.9 || yb < -0.3) return vec4(bg, 0.0);
  float kx = 2.6 / abs(rd.x);
  float duF = -rd.z * kx;
  float dyF = rd.y * kx;
  vec3 irr, specP, specG;
  trainSideLight(PS, vec3(nx, 0.0, 0.0), -rd, irr, specP, specG);
  float fogT = exp(-FOG_K * uFog.y * (1.0 + 0.3 * uShot.w) * tS);
  vec3 fogIn = fogAmbient() * (1.0 - fogT);
  if (primary) fogIn += inscatter(ro, rd, tS) + headBeam(ro, rd, tS);
  vec3 accS = vec3(0.0);
  float accT = 0.0;
  float jit = hash12(gl_FragCoord.xy + fract(uShot.y * 7.31) * 131.0);
  for (int i = 0; i < 12; i++) {
    if (i >= taps) break;
    float o = (float(i) + jit) / float(taps) - 0.5;
    float f = uTrain.x + o * uTrain.w;
    float u = f - PS.z;
    vec3 S = vec3(0.0);
    float tau = 1.0;
    if (u >= 0.0 && u <= TRAIN_L) {
      sideShade(u, yb, duF, dyF, irr, specP, specG, S, tau);
    } else if (u < 0.0 && rd.z < 0.0 && ro.z > f) {
      float tf = (f - ro.z) / rd.z;
      vec3 Pf = ro + rd * tf;
      if (abs(Pf.x - TRACK_X) < 1.45 && tf < tBg) S = trainEndFace(vec2(Pf.x - TRACK_X, Pf.y - RAIL_Y), true, -rd.z, tau);
    } else if (u > TRAIN_L && rd.z > 0.0 && ro.z < f - TRAIN_L) {
      float tf = (f - TRAIN_L - ro.z) / rd.z;
      vec3 Pf = ro + rd * tf;
      if (abs(Pf.x - TRACK_X) < 1.45 && tf < tBg) S = trainEndFace(vec2(Pf.x - TRACK_X, Pf.y - RAIL_Y), false, rd.z, tau);
    }
    accS += S;
    accT += tau;
  }
  accS /= float(taps);
  accT /= float(taps);
  vec3 c = bg * accT + accS * fogT + fogIn * (1.0 - accT);
  return vec4(c, 1.0 - accT);
}
// Warm light from the train's windows on the ground beside the track (window density
// averaged along the car, so it moves as soft pools rather than hard shapes).
float windowDensity(float u) {
  if (u < 0.0 || u > TRAIN_L) return 0.0;
  float car = u < CAR_L + CAR_GAP * 0.5 ? 0.0 : 1.0;
  float lu = u - car * (CAR_L + CAR_GAP);
  float cu = car < 0.5 ? lu : CAR_L - lu;
  float win = smoothstep(4.2, 5.2, cu) * smoothstep(16.2, 15.2, cu) * 0.6;
  win += 0.25 * (smoothstep(0.8, 0.3, abs(cu - 3.55)) + smoothstep(0.8, 0.3, abs(cu - DOOR2_U)));
  return win * step(0.0, lu) * step(lu, CAR_L);
}
vec3 trainSpill(vec3 P) {
  if (uTrain.z < 0.5) return vec3(0.0);
  float sideX = P.x > TRACK_X ? TX1 : TX0;
  float dx = abs(P.x - sideX);
  if (dx > 6.0) return vec3(0.0);
  float u = uTrain.x - P.z;
  float acc = 0.5 * windowDensity(u) + 0.25 * (windowDensity(u - 0.5 * dx - 0.3) + windowDensity(u + 0.5 * dx + 0.3));
  float h = 2.5 + RAIL_Y - P.y;
  return INT_COL * acc * 1.6 * h / pow(dx * dx + h * h, 1.5);
}

// ------------------------------------------------------------------ surface materials
vec3 floorAlbedo(vec2 xz, out float rough, out float wet) {
  // concrete flagstones, granite edge, worn white safety line, puddles
  vec2 g = xz / vec2(1.2, 1.2);
  vec2 f = abs(fract(g) - 0.5);
  float joint = smoothstep(0.485, 0.497, max(f.x, f.y));
  float stoneId = hash12(floor(g));
  float n = fbm(xz * 1.7, 4);
  vec3 c = vec3(0.12, 0.12, 0.115) * (0.75 + 0.35 * stoneId) * (0.75 + 0.5 * n);
  c *= 1.0 - 0.5 * joint;
  float de = xz.x < TRACK_X ? EDGE_X - xz.x : xz.x - FAR_X;   // distance from the platform edge
  float edge = smoothstep(0.42, 0.4, de);
  c = mix(c, vec3(0.17, 0.165, 0.155) * (0.8 + 0.4 * fbm(xz * 6.0, 3)), edge);
  float line = smoothstep(0.06, 0.04, abs(de - 0.75)) * smoothstep(0.3, 0.6, fbm(xz * vec2(3.0, 0.8), 3));
  c = mix(c, vec3(0.55, 0.54, 0.5), line * 0.7);
  float pud = smoothstep(0.52, 0.62, fbm(xz * 0.32 + 4.0, 4) + 0.08 * fbm(xz * 3.0, 2));
  wet = 0.55 + 0.45 * pud;
  rough = mix(0.32 + 0.15 * n, 0.035, pud);
  c *= mix(0.75, 0.45, pud);
  return c;
}
// Faded travel poster (fjord and mountains), q in 0..1.
vec3 poster(vec2 q, float seed) {
  vec3 c = mix(vec3(0.16, 0.21, 0.26), vec3(0.36, 0.36, 0.32), q.y);
  float m = 0.47 + 0.12 * sin(q.x * 7.0 + seed * 5.0) + 0.05 * sin(q.x * 17.0 + seed);
  if (q.y < m && q.y > 0.26) c = vec3(0.09, 0.11, 0.12);
  if (q.y < 0.3 && q.y > 0.18) c = vec3(0.14, 0.19, 0.22);
  if (q.y < 0.17) c = vec3(0.30, 0.11, 0.07);
  if (q.y < 0.13 && q.y > 0.06 && fract(q.x * 9.0) < 0.75 && q.x > 0.12 && q.x < 0.88) c = vec3(0.42, 0.40, 0.36);
  return c * (0.8 + 0.25 * fbm(q * 9.0 + seed, 3));
}
vec3 wallAlbedo(vec3 P, out vec3 emit) {
  emit = vec3(0.0);
  float z = P.z, y = P.y;
  // painted plaster with a dark dado and grime streaks
  vec3 c = vec3(0.085, 0.09, 0.085) * (0.7 + 0.45 * fbm(vec2(z * 0.8, y * 0.5), 4));
  c *= 1.0 - 0.35 * smoothstep(0.6, 0.9, fbm(vec2(z * 2.5, y * 0.2), 3)) * smoothstep(3.0, 1.0, y);
  c = mix(c, vec3(0.05, 0.045, 0.04), step(y, 1.0));
  float dz = abs(z - DOOR_Z);
  // window bays every 6 m (none beside the door)
  float wz = z - 3.5;
  float wi = floor(wz / 6.0 + 0.5);
  float wf = wz - wi * 6.0;
  if (abs(wf) < 0.9 && y > 1.2 && y < 2.9 && dz > 1.5) {
    float lit = step(0.6, hash11(wi * 3.17 + 0.3));
    float bars = step(0.06, abs(fract((wf + 0.9) / 0.6) - 0.5) * 0.6) * step(0.05, abs(y - 2.05));
    vec3 glass = mix(vec3(0.02, 0.022, 0.026), vec3(0.9, 0.7, 0.45) * 0.55 * (0.7 + 0.3 * fbm(vec2(wf * 3.0, y * 2.0), 2)), lit);
    c = mix(vec3(0.03), glass, bars);
    emit = lit > 0.5 ? glass * bars : vec3(0.0);
  }
  // waiting-room door: open and lit, or closed with a glowing glass panel
  float open = doorOpen();
  if (dz < 0.62 && y < 2.35) {
    float depth = 0.55 + 0.45 * smoothstep(2.35, 0.2, y);
    vec3 inside = DOOR_COL * uLights.x * depth * (0.8 + 0.2 * smoothstep(0.62, 0.2, dz));
    inside *= 1.0 - 0.75 * smoothstep(0.43, 0.47, DOOR_Z - z);   // door leaf swung inward
    vec3 leaf = vec3(0.045, 0.03, 0.02) * (0.8 + 0.3 * step(0.5, fract(y * 2.2)));
    vec3 panel = (dz < 0.42 && y > 1.25 && y < 2.05) ? DOOR_COL * (0.03 + 0.08 * uLights.x) * (0.7 + 0.3 * fbm(vec2(z, y) * 9.0, 2)) : vec3(0.0);
    c = mix(leaf, vec3(0.0), open);
    emit = mix(panel, inside * 1.5, open);
  } else if (dz < 0.62 && y < 2.55) {
    c = vec3(0.02);
    emit = DOOR_COL * (0.03 + 0.5 * uLights.x) * step(0.03, 2.55 - y) * step(0.02, y - 2.38);   // fanlight
  } else if (dz < 0.74 && y < 2.62) {
    c = vec3(0.04, 0.032, 0.026);
  }
  // enamel VENTESAL sign above the door
  if (dz < 0.72 && y > 2.64 && y < 2.94) {
    vec2 uv = vec2((DOOR_Z + 0.72 - z) / 1.44, 0.5 + 0.5 * (2.94 - y) / 0.30);
    c = pow(texture(uTexA, uv).rgb, vec3(2.2)) * 0.8;
  }
  // travel posters either side of the door
  if (abs(z - 0.7) < 0.42 && y > 1.15 && y < 2.3) c = poster(vec2((0.7 + 0.42 - z) / 0.84, (y - 1.15) / 1.15), 1.3);
  if (abs(z - 6.4) < 0.42 && y > 1.25 && y < 2.4) c = poster(vec2((6.4 + 0.42 - z) / 0.84, (y - 1.25) / 1.15), 4.1);
  // timetable board
  if (abs(z + 3.5) < 0.5 && y > 1.2 && y < 2.0) c = vec3(0.16, 0.16, 0.15) * (0.8 + 0.4 * step(0.5, fract(y * 18.0)));
  return c;
}

// Shade a static-scene hit (no figures, no train).
vec3 shadeStatic(Hit h, vec3 ro, vec3 rd, bool primary, out vec3 P, out float wetOut, out float roughOut) {
  P = ro + rd * h.t;
  vec3 V = -rd;
  vec3 N = h.n;
  vec3 col = vec3(0.0);
  vec3 spec;
  wetOut = 0.0;
  roughOut = 1.0;
  if (h.id < 0.5) return skyCol(rd);
  if (h.id < 1.5) {
    float rough, wet;
    vec3 alb = floorAlbedo(P.xz, rough, wet);
    float bump = fbm(P.xz * 9.0, 2) - 0.5;
    N = normalize(vec3(bump * 0.05 * (1.0 - wet), 1.0, bump * 0.04 * (1.0 - wet)));
    col = directLight(P, N, V, alb, rough, 0.0, primary, spec);
    col += spec * wet;
    col += alb * trainSpill(P);
    wetOut = wet;
    roughOut = rough;
  } else if (h.id < 2.5) {
    vec3 alb = vec3(0.09, 0.088, 0.082) * (0.7 + 0.5 * fbm(P.zy * vec2(2.0, 4.0), 3));
    col = directLight(P, N, V, alb, 0.6, 0.0, false, spec) + spec * 0.3;
  } else if (h.id < 3.5) {
    vec3 wv = worley(P.xz * 14.0);
    vec3 alb = vec3(0.07, 0.065, 0.06) * (0.4 + 0.9 * (wv.y - wv.x)) * (0.8 + 0.4 * wv.z);
    col = directLight(P, N, V, alb, 0.8, 0.0, false, spec);
  } else if (h.id < 4.5) {
    // polished rail head
    col = directLight(P, N, V, vec3(0.11), 0.12, 0.0, false, spec);
    col += spec * 1.2;
    wetOut = 0.9;
    roughOut = 0.08;
  } else if (h.id < 5.5) {
    vec3 alb = vec3(0.05, 0.035, 0.025) * (0.7 + 0.5 * fbm(P.xz * vec2(3.0, 12.0), 3));
    col = directLight(P, N, V, alb, 0.7, 0.0, false, spec);
  } else if (h.id < 6.5) {
    vec3 emit;
    vec3 alb = wallAlbedo(P, emit);
    col = directLight(P, N, V, alb, 0.8, 0.0, primary, spec) + emit;
  } else if (h.id < 7.5) {
    // canopy underside: timber boards and rafters
    float raf = smoothstep(0.1, 0.0, abs(fract(P.z / 3.0) - 0.5) * 3.0 - 1.25);
    vec3 alb = vec3(0.05, 0.04, 0.03) * (0.75 + 0.35 * step(0.5, fract(P.x * 5.0)));
    alb *= 1.0 - 0.6 * raf;
    col = directLight(P, N, V, alb, 0.8, 0.0, false, spec);
  } else if (h.id < 8.5) {
    col = directLight(P, N, V, vec3(0.07, 0.065, 0.06), 0.6, 0.0, false, spec);
  } else if (h.id < 9.5) {
    col = directLight(P, N, V, vec3(0.035, 0.04, 0.038), 0.35, 0.0, false, spec) + spec * 0.6;
  } else if (h.id < 10.5) {
    // frosted glass globe
    float rim = pow(1.0 - abs(dot(N, V)), 2.0);
    col = LAMP_COL * (4.0 - 2.0 * rim);
  } else if (h.id < 11.5) {
    // enamel station sign
    vec2 uv = vec2((0.75 - P.x) / 2.3, 0.5 * (1.0 - (P.y - 2.72) / 0.48));
    vec3 alb = pow(texture(uTexA, uv).rgb, vec3(2.2));
    col = directLight(P, vec3(0.0, 0.0, -1.0), V, alb, 0.3, 0.0, false, spec) + spec * 0.4;
    col += alb * vec3(0.12, 0.1, 0.08);
  } else {
    // bench: dark varnished slats
    vec3 alb = vec3(0.05, 0.032, 0.02) * (0.8 + 0.4 * step(0.5, fract(P.y * 14.0 + P.x * 14.0)));
    col = directLight(P, N, V, alb, 0.45, 0.0, false, spec) + spec * 0.4;
  }
  return col;
}

// ------------------------------------------------------------------ figure shading
vec3 figureAlbedo(float mat, vec3 pl, out float rough, out float sheen) {
  rough = 0.85; sheen = 0.6;
  if (mat < 0.5) {   // charcoal wool coat with a belt
    vec3 c = vec3(0.045, 0.046, 0.05) * (0.85 + 0.3 * fbm(pl.xy * 40.0, 2));
    if (abs(pl.y - 1.0) < 0.022) { c = vec3(0.02, 0.018, 0.017); rough = 0.4; sheen = 0.2; }
    return c;
  }
  if (mat < 1.5) { sheen = 0.5; return vec3(0.032, 0.028, 0.027); }                 // felt hat
  if (mat < 2.5) { sheen = 1.0; rough = 0.45; return vec3(0.045, 0.03, 0.021); }     // dark hair / skin in shadow
  if (mat < 3.5) { rough = 0.5; sheen = 0.15; return vec3(0.016, 0.014, 0.014); }    // leather boots
  if (mat < 4.5) { rough = 0.35; sheen = 0.2; return vec3(0.02, 0.018, 0.017); }     // gloves
  if (mat < 5.5) { rough = 0.45; sheen = 0.15; return vec3(0.09, 0.052, 0.03); }     // suitcase
  return vec3(0.055, 0.052, 0.047);                                                  // watcher's coat
}
vec3 shadeFigure(vec3 P, vec3 rd, int who, float mat) {
  vec3 N = figureNormal(P, who);
  vec3 V = -rd;
  float hw = who == 0 ? uWoman.w : PI;
  vec3 pl = who == 0 ? toLocal(P, uWoman) : toLocal(P, vec4(uWatch.xyz, PI));
  float rough, sheen;
  vec3 alb = figureAlbedo(mat, pl, rough, sheen);
  // surface detail in her own frame: folds in the coat skirt, strands in the bob
  float th = atan(pl.x, pl.z);
  vec3 tAround = vec3(cos(th), 0.0, -sin(th));
  tAround.xz = rot(hw) * tAround.xz;
  bool hairMat = who == 0 && mat > 1.5 && mat < 2.5 && pl.y > 1.45;
  if (who == 0 && mat < 0.5 && pl.y < 0.99) {
    float fk = smoothstep(0.98, 0.6, pl.y);
    float fold = sin(th * 11.0 + 0.8 * sin(th * 3.0 + 1.7) + 0.6 * sin(uWalk.x) * (1.0 - pl.y));
    N = normalize(N + tAround * fold * 0.24 * fk);
    alb *= 1.0 - 0.2 * fk * max(-fold, 0.0);
    if (pl.z < 0.0 && pl.y < 0.8) alb *= mix(0.4, 1.0, smoothstep(0.003, 0.009, abs(pl.x)));   // back vent
  }
  vec3 Th = vec3(0.0, -1.0, 0.0);
  if (hairMat) {
    float g = vnoise(vec2(th * 55.0, pl.y * 5.0)) - 0.5;
    float g2 = vnoise(vec2(th * 140.0 + 3.0, pl.y * 9.0)) - 0.5;
    N = normalize(N + tAround * (g * 0.5 + g2 * 0.25));
    alb *= (0.7 + 0.6 * vnoise(vec2(th * 90.0, pl.y * 3.0))) * mix(0.35, 1.0, smoothstep(1.6, 1.5, pl.y));
    Th = normalize(Th - N * dot(Th, N));
  }
  vec3 spec;
  vec3 col = directLight(P, N, V, alb, rough, 0.0, false, spec);
  col += spec * (mat > 2.5 && mat < 3.5 ? 0.4 : (mat > 3.5 && mat < 4.5 ? 0.6 : (hairMat ? 0.0 : 0.2)));
  // back light: lamps beyond the figure graze its outline (wool fibres scatter forward)
  float edge = pow(1.0 - abs(dot(N, V)), 3.0);
  vec3 rim = vec3(0.0), kk = vec3(0.0);
  for (int k = 0; k < NLAMP; k++) {
    vec3 Lv = lampPos(k) - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    float behind = smoothstep(-0.1, 0.6, dot(L, -V));
    vec3 E = LAMP_COL * LAMP_POW * lampShade(L) * trainShadow(P, lampPos(k)) / d2;
    rim += E * behind * max(dot(N, L) + 0.45, 0.0);
    if (hairMat) {   // Kajiya-Kay sheen along the strands
      float th2 = dot(Th, normalize(L + V));
      kk += E * pow(sqrt(max(1.0 - th2 * th2, 0.0)), 48.0) * max(dot(N, L) + 0.25, 0.0);
    }
  }
  col += kk * 0.06;
  if (uLights.x > 0.0) {
    vec3 Lv = doorLightPos() - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    rim += DOOR_COL * uLights.x * doorOpen() * 3.2 / d2 * smoothstep(-0.1, 0.6, dot(L, -V)) * max(dot(N, L) + 0.45, 0.0);
  }
  if (uLights.y > 0.0) {
    vec3 Lv = headlightPos() - P;
    float d2 = dot(Lv, Lv);
    vec3 L = Lv * inversesqrt(d2);
    float ax = max(P.z - headlightPos().z, 0.0);
    rim += HEAD_COL * uLights.y * 0.1 * headCone(-L) * 9.0 / (ax * ax + 9.0) * max(dot(N, L) + 0.45, 0.0);
  }
  col += rim * edge * (alb * sheen * 11.0 + 0.08);
  // soft fill from the glowing fog
  col += alb * fogAmbient() * 2.5 * (0.6 + 0.4 * N.y);
  return col;
}

// Reflection of the scene in wet ground (puddles are near-mirrors).
vec3 reflectedRadiance(vec3 P, vec3 R, float tIn) {
  vec3 ro = P + vec3(0.0, 0.002, 0.0);
  Hit h = traceStatic(ro, R);
  vec3 Ph; float w, rgh;
  vec3 c = shadeStatic(h, ro, R, false, Ph, w, rgh);
  float tEnd = h.t;
  c = applyFog(c, ro, R, min(tEnd, 150.0));
  gT0 = tIn;
  for (int who = 0; who < 2; who++) {
    float tf, mf;
    float cov = marchFigure(ro, R, who, tEnd, tf, mf);
    if (cov > 0.0) {
      c = mix(c, applyFogLite(shadeFigure(ro + R * tf, R, who, mf), tf), cov);
      if (cov > 0.6) tEnd = tf;
    }
  }
  gT0 = 0.0;
  return trainLayer(ro, R, tEnd, c, 4, false).rgb;
}

// Thin overhead wire along z at (x, y): anti-aliased coverage for this ray.
float wireCov(vec3 ro, vec3 rd, vec2 at, float radius, float tMax, out float tW) {
  vec2 o = ro.xy - at;
  vec2 d = rd.xy;
  float dd = max(dot(d, d), 1e-6);
  tW = -dot(o, d) / dd;
  if (tW <= 0.0 || tW > tMax) return 0.0;
  float dist = length(o + d * tW);
  float w = gPix * tW;
  return min(1.0, 2.0 * radius / w) * exp(-dist * dist / (w * w * 0.36 + radius * radius));
}

void main() {
  gPix = 2.0 * tan(uFov * 0.5) / uRes.y;
  gT0 = 0.0;
  vec3 ro = uCamPos;
  vec3 ta = uCamTa;
  if (uLights.z > 0.0) {   // rumble of the passing train
    float tt = uShot.y;
    ta += uLights.z * vec3(0.0, sin(tt * 61.0) + 0.5 * sin(tt * 97.0), sin(tt * 53.0 + 1.0) + 0.5 * sin(tt * 113.0));
  }
  vec3 fwd;
  vec3 rd = camRay(ro, ta, 0.0, uFov, vUV, fwd);
  Hit h = traceStatic(ro, rd);
  vec3 P; float wet, rough;
  vec3 col = shadeStatic(h, ro, rd, true, P, wet, rough);
  float tEnd = h.t;
  // wet ground reflections
  if ((h.id > 0.5 && h.id < 1.5) || (h.id > 3.5 && h.id < 4.5)) {
    vec3 N = vec3(0.0, 1.0, 0.0);
    // still puddles mirror almost cleanly; rougher wet concrete smears the reflection
    vec2 rip = vec2(fbm(P.xz * 6.0 + uShot.y * 0.3, 2), fbm(P.xz * 6.0 + 17.0 - uShot.y * 0.2, 2)) - 0.5;
    vec2 swell = vec2(fbm(P.xz * 1.6 + uShot.y * 0.05, 2), fbm(P.xz * 1.6 + 9.0, 2)) - 0.5;
    N = normalize(N + vec3(rip.x, 0.0, rip.y) * rough * 0.25 + vec3(swell.x, 0.0, swell.y) * 0.012);
    vec3 R = reflect(rd, N);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, -rd), 0.0), 5.0);
    vec3 refl = reflectedRadiance(P, R, h.t);
    float sharp = 1.0 - smoothstep(0.03, 0.4, rough);
    col += refl * F * wet * mix(0.25, 1.0, sharp);
  }
  col = applyFog(col, ro, rd, min(tEnd, 150.0));
  // figures, with anti-aliased outlines
  for (int who = 0; who < 2; who++) {
    float tf, mf;
    float cov = marchFigure(ro, rd, who, tEnd, tf, mf);
    if (cov > 0.0) {
      vec3 fc = applyFog(shadeFigure(ro + rd * tf, rd, who, mf), ro, rd, tf);
      col = mix(col, fc, cov);
      if (cov > 0.6) tEnd = tf;
    }
  }
  // cigarette ember at the watcher's mouth
  if (uWatch.w > 0.5) {
    vec3 ep = uWatch.xyz + vec3(-0.02, 1.655, -0.14);
    vec3 w = ep - ro;
    float s0 = dot(w, rd);
    if (s0 > 0.0 && s0 < tEnd + 0.2) {
      float dd = length(w - rd * s0);
      float px = gPix * s0;
      float glow = exp(-dd * dd / (px * px * 1.2 + 1e-6)) * 1.6 + 0.0004 / (dd * dd + 0.0004);
      col += vec3(1.0, 0.42, 0.12) * glow * uLights.w;
    }
  }
  // overhead contact and catenary wires above the track
  for (int i = 0; i < 2; i++) {
    float tW;
    float cv = wireCov(ro, rd, vec2(TRACK_X, i == 0 ? WIRE_Y : WIRE_Y + 1.1), i == 0 ? 0.007 : 0.005, tEnd, tW);
    if (cv > 0.0) {
      float tr = exp(-FOG_K * tW);
      col = mix(col, vec3(0.012, 0.013, 0.015) * tr + col * (1.0 - tr), cv);
    }
  }
  // the passing train (nearest object in shot 1)
  vec4 tl = trainLayer(ro, rd, tEnd, col, 12, true);
  col = tl.rgb;
  fragColor = vec4(col, tEnd);
}
