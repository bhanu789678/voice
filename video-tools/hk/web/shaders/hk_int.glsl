// Interiors of the Hinterkaifeck farm, 1922. One renderer, several rooms (uMode):
//  0 bedroom ceiling   1 attic          2 kitchen table   3 key board (kitchen wall)
//  4 maid's room       5 barn / cattle  6 hallway         7 cradle room     8 police desk
// Lights: L1 / L2 warm point lights (lantern, candle, oil lamp), moonlight through a window.
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
uniform float uRoll;
uniform float uMode;
uniform vec4 uL1;      // xyz position, w intensity
uniform vec4 uL2;
uniform vec4 uAnim;    // per-mode animation values
uniform vec4 uAnim2;
uniform vec4 uWin;     // window centre xyz, w moon strength
uniform sampler2D uTexA;

float matId;
float M;   // mode

// ---------------------------------------------------------------- helpers
float sdRoomIn(vec3 p, vec3 c, vec3 b) { return -sdBox(p - c, b); }
float opU(float d, float e, float id) { if (e < d) { matId = id; return e; } return d; }
float sdKey(vec3 p) {
  // old iron key hanging from its bow: ring at the top, shaft down, bit at the bottom
  float ring = length(vec2(length(p.xy - vec2(0.0, -0.025)) - 0.018, p.z)) - 0.004;
  float shaft = sdBox(p - vec3(0.0, -0.085, 0.0), vec3(0.0045, 0.05, 0.0045));
  float bit = sdBox(p - vec3(0.012, -0.125, 0.0), vec3(0.01, 0.012, 0.003));
  return min(min(ring, shaft), bit);
}
float sdCow(vec3 p, float eat) {
  // p: cow local, facing -z, ground at y = 0
  float body = sdEllipsoid(p - vec3(0.0, 1.05, 0.25), vec3(0.4, 0.42, 0.95));
  float belly = sdEllipsoid(p - vec3(0.0, 0.9, 0.3), vec3(0.36, 0.34, 0.7));
  float d = smin(body, belly, 0.15);
  vec3 hp = p - vec3(0.0, 0.95 - 0.35 * eat, -0.85 - 0.12 * eat);
  float neck = sdCapsule(p, vec3(0.0, 1.15, -0.45), hp + vec3(0.0, 0.1, 0.1), 0.2);
  float head = sdEllipsoid(hp - vec3(0.0, -0.05, -0.12), vec3(0.15, 0.17, 0.28));
  d = smin(d, neck, 0.12);
  d = smin(d, head, 0.06);
  vec3 ep = vec3(abs(hp.x), hp.yz);
  float ears = sdEllipsoid(ep - vec3(0.2, 0.06, 0.08), vec3(0.08, 0.035, 0.05));
  float horns = sdCapsule(ep, vec3(0.08, 0.12, 0.08), vec3(0.15, 0.2, 0.05), 0.018);
  d = min(d, min(ears, horns));
  vec3 lp = vec3(abs(p.x), p.y, p.z);
  float legs = min(sdCapsule(lp, vec3(0.2, 0.75, -0.35), vec3(0.2, 0.0, -0.38), 0.07), sdCapsule(lp, vec3(0.2, 0.75, 0.85), vec3(0.2, 0.0, 0.9), 0.075));
  return smin(d, legs, 0.08);
}

// ---------------------------------------------------------------- rooms
float mapBedroom(vec3 p) {
  float d = sdRoomIn(p, vec3(0, 1.25, 0), vec3(2.5, 1.25, 3.0)); matId = 1.0;
  // ceiling beams along z, every 1.1 m
  vec3 q = p; q.x = mod(q.x + 0.55, 1.1) - 0.55;
  d = opU(d, sdBox(q - vec3(0.0, 2.41, 0.0), vec3(0.09, 0.09, 3.0)), 2.0);
  d = opU(d, sdBox(p - vec3(0.0, 2.38, -0.6), vec3(2.5, 0.12, 0.1)), 2.0);   // cross beam
  // bed edge and a candle on a stool (seen low in frame)
  d = opU(d, sdBox(p - vec3(-1.6, 0.25, 0.5), vec3(0.9, 0.25, 1.0)), 3.0);
  d = opU(d, sdCylY(p - vec3(-0.6, 0.3, 0.6), 0.18, 0.3), 2.0);
  d = opU(d, sdCylY(p - vec3(-0.6, 0.66, 0.6), 0.02, 0.06), 6.0);
  return d;
}
float roofY(float x) { return 3.2 - 0.725 * abs(x); }
float mapAttic(vec3 p) {
  float roof = (roofY(p.x) - p.y) / 1.2354;
  float d = min(roof, p.y); matId = roof < p.y ? 7.0 : 1.0;
  d = min(d, 7.0 - abs(p.z)); if (7.0 - abs(p.z) <= d) matId = 1.0;
  // hatch opening in the floor
  float hatch = sdBox(p - vec3(0.0, 0.0, 4.0), vec3(0.45, 0.4, 0.45));
  d = max(d, -hatch);
  // rafters under the roof, every 0.9 m along z
  vec3 q = p; q.z = mod(q.z + 0.45, 0.9) - 0.45;
  float raf = abs(roof * 1.2354 - 0.08) - 0.08;
  raf = max(raf / 1.2354, abs(q.z) - 0.05);
  d = opU(d, raf, 2.0);
  // collar beams and a king post every 2.7 m
  vec3 c = p; c.z = mod(c.z + 1.35, 2.7) - 1.35;
  d = opU(d, max(sdBox(c - vec3(0.0, 2.2, 0.0), vec3(1.5, 0.07, 0.07)), -roof + 0.0), 2.0);
  d = opU(d, sdBox(c - vec3(0.0, 1.6, 0.0), vec3(0.08, 1.6, 0.08)), 2.0);
  // hay piles along the eaves, an old chest, a sheet draped over a chair (reads as a figure)
  float hay = min(sdEllipsoid(p - vec3(-2.6, 0.0, -1.5), vec3(1.4, 0.9, 2.4)), sdEllipsoid(p - vec3(2.7, 0.0, 1.2), vec3(1.2, 0.8, 2.0)));
  if (hay < 0.15) hay -= 0.08 * vnoise3(p * 5.0);
  d = opU(d, hay, 8.0);
  d = opU(d, sdRoundBox(p - vec3(1.6, 0.25, -3.2), vec3(0.45, 0.25, 0.3), 0.02), 3.0);
  vec3 s = p - vec3(-1.1, 0.0, -4.6);
  float sheet = sdEllipsoid(s - vec3(0.0, 0.85, 0.0), vec3(0.32, 0.85, 0.3));
  sheet = smin(sheet, sdEllipsoid(s - vec3(0.0, 1.5, 0.02), vec3(0.17, 0.2, 0.17)), 0.12);
  sheet = max(sheet, -s.y);
  sheet += 0.015 * sin(s.y * 22.0 + atan(s.x, s.z) * 5.0);
  d = opU(d, sheet * 0.8, 9.0);
  return d;
}
float mapKitchen(vec3 p) {
  float d = sdRoomIn(p, vec3(0, 1.25, 0), vec3(3.0, 1.25, 3.0)); matId = 1.0;
  // window recess in the back wall
  d = max(d, -sdBox(p - vec3(0.8, 1.5, -3.0), vec3(0.42, 0.45, 0.2)));
  d = opU(d, sdBox(p - vec3(0.8, 1.5, -3.12), vec3(0.42, 0.45, 0.01)), 10.0);
  vec2 wq = abs(p.xy - vec2(0.8, 1.5));
  d = opU(d, max(sdBox(p - vec3(0.8, 1.5, -3.08), vec3(0.42, 0.45, 0.03)), -max(min(wq.x - 0.025, wq.y - 0.025), 0.0) + 0.0), 2.0);
  // ceiling beams
  vec3 q = p; q.x = mod(q.x + 0.6, 1.2) - 0.6;
  d = opU(d, sdBox(q - vec3(0.0, 2.41, 0.0), vec3(0.09, 0.09, 3.0)), 2.0);
  // table
  d = opU(d, sdBox(p - vec3(0.0, 0.76, 0.0), vec3(0.85, 0.025, 0.5)), 3.0);
  vec3 lg = vec3(abs(p.x) - 0.75, p.y, abs(p.z) - 0.4);
  d = opU(d, sdBox(lg - vec3(0.0, 0.37, 0.0), vec3(0.035, 0.37, 0.035)), 3.0);
  // chair
  d = opU(d, sdBox(p - vec3(-0.3, 0.45, 0.85), vec3(0.22, 0.02, 0.2)), 3.0);
  d = opU(d, sdBox(p - vec3(-0.3, 0.75, 1.04), vec3(0.22, 0.3, 0.02)), 3.0);
  // stove in the corner
  d = opU(d, sdRoundBox(p - vec3(-2.4, 0.45, -2.4), vec3(0.5, 0.45, 0.45), 0.03), 11.0);
  // key board on the left wall
  d = opU(d, sdBox(p - vec3(-2.985, 1.5, 1.0), vec3(0.015, 0.09, 0.3)), 2.0);
  if (sdBox(p - vec3(-2.93, 1.45, 1.0), vec3(0.08, 0.2, 0.35)) < 0.05) for (int i = 0; i < 4; i++) {
    vec3 hp = p - vec3(-2.95, 1.53, 0.79 + 0.14 * float(i));
    float hook = sdCapsule(hp, vec3(-0.03, 0.0, 0.0), vec3(0.02, 0.01, 0.0), 0.005);
    d = opU(d, hook, 12.0);
    if (i != 2) {
      vec3 kp = hp - vec3(0.022, -0.0, 0.0);
      float sw = 0.04 * sin(uG * 1.7 + float(i)) * uAnim2.y;
      kp.xy = rot(sw) * kp.xy;
      d = opU(d, sdKey(vec3(kp.z, kp.y, kp.x)), 12.0);
    }
  }
  // props on the table only matter near it
  if (sdBox(p - vec3(0.0, 0.95, 0.0), vec3(0.95, 0.35, 0.6)) > 0.1) return d;
  bool desk = uAnim.w > 0.5;
  if (!desk) {
    // newspaper (flat sheet), oil lamp, bread, knife, cup
    vec3 np = p - vec3(0.12, 0.787, 0.05); np.xz = rot(0.18) * np.xz;
    d = opU(d, sdBox(np, vec3(0.19, 0.0015, 0.26)), 20.0);
    vec3 lp = p - vec3(-0.5, 0.785, -0.18);
    float lamp = sdCylY(lp - vec3(0.0, 0.04, 0.0), 0.07, 0.04);
    lamp = smin(lamp, sdCylY(lp - vec3(0.0, 0.11, 0.0), 0.035, 0.04), 0.03);
    d = opU(d, lamp, 13.0);
    float glass = sdEllipsoid(lp - vec3(0.0, 0.22, 0.0), vec3(0.045, 0.09, 0.045));
    glass = max(glass, -sdEllipsoid(lp - vec3(0.0, 0.22, 0.0), vec3(0.038, 0.085, 0.038)));
    d = opU(d, glass, 14.0);
    vec3 bp = p - vec3(0.55, 0.785, -0.26);
    float bread = sdEllipsoid(bp - vec3(0.0, 0.05, 0.0), vec3(0.15, 0.075, 0.1));
    if (uAnim.z > 0.5) bread = max(bread, -sdEllipsoid(bp - vec3(-0.13, 0.06, 0.06), vec3(0.08, 0.1, 0.09)) + 0.004 * fbm3(bp * 60.0, 2));
    d = opU(d, bread, 15.0);
    d = opU(d, sdBox(p - vec3(0.45, 0.789, -0.05), vec3(0.11, 0.003, 0.01)), 12.0);
    d = opU(d, sdCylY(p - vec3(-0.15, 0.83, -0.3), 0.04, 0.045), 16.0);
  } else {
    // case-file sheets and a folder; a brass desk lamp
    vec3 a = p - vec3(-0.12, 0.787, 0.02); a.xz = rot(-0.12) * a.xz;
    d = opU(d, sdBox(a, vec3(0.21, 0.0015, 0.15)), 21.0);
    vec3 b = p - vec3(0.32, 0.79, -0.08); b.xz = rot(0.3) * b.xz;
    d = opU(d, sdBox(b, vec3(0.21, 0.0015, 0.15)), 22.0);
    vec3 c = p - vec3(0.1, 0.793, 0.25); c.xz = rot(0.05) * c.xz;
    d = opU(d, sdBox(c, vec3(0.21, 0.0015, 0.15)), 21.0);
    vec3 lp = p - vec3(-0.6, 0.785, -0.3);
    float lamp = sdCylY(lp - vec3(0.0, 0.015, 0.0), 0.09, 0.015);
    lamp = min(lamp, sdCapsule(lp, vec3(0.0, 0.02, 0.0), vec3(0.08, 0.38, 0.1), 0.012));
    vec3 sh = lp - vec3(0.14, 0.38, 0.17);
    lamp = min(lamp, max(abs(length(sh) - 0.1) - 0.006, sh.y + 0.0));
    d = opU(d, lamp, 13.0);
  }
  return d;
}
float mapMaid(vec3 p) {
  float d = sdRoomIn(p, vec3(0, 1.2, 0), vec3(2.0, 1.2, 2.5)); matId = 1.0;
  d = max(d, -sdBox(p - vec3(0.5, 1.45, -2.5), vec3(0.35, 0.42, 0.2)));
  d = opU(d, sdBox(p - vec3(0.5, 1.45, -2.62), vec3(0.35, 0.42, 0.01)), 10.0);
  vec2 wq = abs(p.xy - vec2(0.5, 1.45));
  d = opU(d, max(sdBox(p - vec3(0.5, 1.45, -2.58), vec3(0.35, 0.42, 0.03)), -max(min(wq.x - 0.022, wq.y - 0.022), 0.0)), 2.0);
  vec3 q = p; q.x = mod(q.x + 0.5, 1.0) - 0.5;
  d = opU(d, sdBox(q - vec3(0.0, 2.32, 0.0), vec3(0.08, 0.08, 2.5)), 2.0);
  if (M > 6.5) {
    // cradle on rockers, rocking by itself
    vec3 c = p - vec3(0.0, 0.0, -0.3);
    float rk = uAnim.y * sin(uG * 1.6);
    c.xy = rot(rk) * (c.xy - vec2(0.0, 0.5)) + vec2(0.0, 0.5);
    float box = sdBox(c - vec3(0.0, 0.42, 0.0), vec3(0.32, 0.17, 0.5));
    box = max(box, -sdBox(c - vec3(0.0, 0.5, 0.0), vec3(0.29, 0.2, 0.47)));
    float rocker = max(abs(length(vec2(c.y - 1.05, c.x)) - 0.85) - 0.02, abs(c.z) - 0.02);
    rocker = max(abs(c.z) - 0.45, abs(abs(c.z) - 0.4) - 0.025);
    float arc = max(abs(length(vec2(c.x, c.y - 0.95)) - 0.9) - 0.025, abs(abs(c.z) - 0.4) - 0.025);
    arc = max(arc, c.y - 0.3);
    d = opU(d, min(box, arc), 3.0);
    d = opU(d, sdBox(c - vec3(0.0, 0.36, 0.0), vec3(0.28, 0.04, 0.45)) - 0.02, 17.0);
    return d;
  }
  // bed along the left wall
  vec3 b = p - vec3(-1.4, 0.0, 0.2);
  d = opU(d, sdBox(b - vec3(0.0, 0.25, 0.0), vec3(0.5, 0.06, 1.0)), 3.0);
  d = opU(d, sdBox(b - vec3(0.0, 0.5, -1.0), vec3(0.52, 0.5, 0.04)), 3.0);
  float blanket = sdRoundBox(b - vec3(0.0, 0.38, 0.12), vec3(0.47, 0.08, 0.85), 0.06) + 0.02 * fbm(b.xz * 6.0, 2);
  d = opU(d, blanket, 17.0);
  d = opU(d, sdEllipsoid(b - vec3(0.0, 0.47, -0.8), vec3(0.32, 0.07, 0.14)), 18.0);
  // small suitcase at the foot of the bed, nightstand with candle
  d = opU(d, sdRoundBox(p - vec3(-0.6, 0.16, 1.6), vec3(0.3, 0.16, 0.12), 0.02), 19.0);
  d = opU(d, sdBox(p - vec3(-1.45, 0.3, -1.6), vec3(0.22, 0.3, 0.2)), 3.0);
  d = opU(d, sdCylY(p - vec3(-1.45, 0.62, -1.6), 0.055, 0.015), 13.0);
  d = opU(d, sdCylY(p - vec3(-1.45, 0.69, -1.6), 0.018, 0.06), 6.0);
  return d;
}
float mapBarn(vec3 p) {
  float d = sdRoomIn(p, vec3(0, 2.25, 0), vec3(6.0, 2.25, 8.0)); matId = 1.0;
  // big door at +z end, ajar
  d = max(d, -sdBox(p - vec3(1.4 + uAnim2.x * 0.5, 1.6, 8.0), vec3(0.12 + uAnim2.x * 0.5, 1.6, 0.3)));
  // beams
  vec3 q = p; q.z = mod(q.z + 1.2, 2.4) - 1.2;
  d = opU(d, sdBox(q - vec3(0.0, 3.6, 0.0), vec3(6.0, 0.1, 0.1)), 2.0);
  d = opU(d, sdBox(vec3(abs(p.x) - 2.4, p.y, q.z) - vec3(0.0, 1.8, 0.0), vec3(0.1, 1.8, 0.1)), 2.0);
  // stall partitions and trough along the back (-z)
  vec3 s = p; s.x = mod(s.x + 1.2, 2.4) - 1.2;
  d = opU(d, sdBox(s - vec3(1.2, 0.6, -5.8), vec3(0.04, 0.6, 1.3)), 2.0);
  d = opU(d, max(sdBox(p - vec3(0.0, 0.35, -7.4), vec3(5.5, 0.35, 0.35)), -sdBox(p - vec3(0.0, 0.55, -7.4), vec3(5.4, 0.3, 0.25))), 3.0);
  // hay in the trough and on the floor
  float fl = p.y - 0.03;
  if (fl < 0.12) fl -= 0.05 * vnoise(p.xz * 4.0);
  d = opU(d, fl, 8.0);
  float tr = sdBox(p - vec3(0.0, 0.55, -7.4), vec3(5.4, 0.08, 0.22));
  if (tr < 0.1) tr -= 0.04 * vnoise3(p * 9.0);
  d = opU(d, tr, 8.0);
  if (uAnim.x > 0.5) {
    for (int i = 0; i < 3; i++) {
      float fx = -2.4 + 2.4 * float(i);
      float eat = 0.6 + 0.4 * sin(uG * (1.1 + 0.3 * float(i)) + float(i) * 2.0);
      vec3 cp = p - vec3(fx, 0.0, -5.6);
      cp.xz = rot(0.08 * float(i - 1)) * cp.xz;
      float bb = sdBox(cp - vec3(0.0, 0.9, 0.0), vec3(0.55, 0.95, 1.5));
      float cow = bb > 0.2 ? bb : sdCow(cp, eat);
      if (cow < d) { d = cow; matId = 30.0 + float(i); }
    }
  }
  // lantern: hanging on a post, or knocked over on the floor
  if (uAnim.y > 0.5) d = opU(d, sdRoundBox(p - uL1.xyz + vec3(0.0, 0.0, 0.0), vec3(0.06, 0.1, 0.06), 0.01), 13.0);
  return d;
}
float mapHall(vec3 p) {
  float d = sdRoomIn(p, vec3(0, 1.15, -3.0), vec3(0.8, 1.15, 4.0)); matId = 1.0;
  // doorway at the far end; the door swings open into darkness
  float op = sdBox(p - vec3(0.0, 1.0, -7.0), vec3(0.45, 1.0, 0.3));
  d = max(d, -op);
  float ang = uAnim.x;
  vec3 dp = p - vec3(-0.45, 0.0, -7.0);
  dp.xz = rot(ang) * dp.xz;
  d = opU(d, sdBox(dp - vec3(0.45, 1.0, 0.0), vec3(0.44, 0.98, 0.025)), 4.0);
  // side doorway (right wall) with light behind it
  d = max(d, -sdBox(p - vec3(0.8, 1.0, -3.6), vec3(0.3, 1.0, 0.42)));
  d = opU(d, max(sdBox(p - vec3(0.0, 1.15, -9.0), vec3(3.0, 2.0, 2.0)), -sdBox(p - vec3(0.0, 1.15, -9.0), vec3(2.9, 1.9, 1.9))), 1.0);
  // beams
  vec3 q = p; q.z = mod(q.z + 0.6, 1.2) - 0.6;
  d = opU(d, sdBox(q - vec3(0.0, 2.22, 0.0), vec3(0.8, 0.08, 0.07)), 2.0);
  return d;
}

float mapScene(vec3 p) {
#if MODE == 0
  return mapBedroom(p);
#elif MODE == 1
  return mapAttic(p);
#elif MODE == 2 || MODE == 3 || MODE == 8
  return mapKitchen(p);
#elif MODE == 4 || MODE == 7
  return mapMaid(p);
#elif MODE == 5
  return mapBarn(p);
#else
  return mapHall(p);
#endif
}

vec3 calcNormal(vec3 p, float t) {
  float h = max(0.0006, 0.0004 * t);
  const vec2 k = vec2(1, -1);
  return normalize(k.xyy * mapScene(p + k.xyy * h) + k.yyx * mapScene(p + k.yyx * h) + k.yxy * mapScene(p + k.yxy * h) + k.xxx * mapScene(p + k.xxx * h));
}
float softShadow(vec3 ro, vec3 rd, float tmax, float k) {
  float res = 1.0, t = 0.012;
  for (int i = 0; i < 16; i++) {
    float h = mapScene(ro + rd * t);
    res = min(res, k * h / t);
    t += clamp(h, 0.02, 0.45);
    if (res < 0.005 || t > tmax) break;
  }
  return clamp(res, 0.0, 1.0);
}
float calcAO(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = 0; i < 3; i++) { float h = 0.03 + 0.12 * float(i); o += (h - mapScene(p + n * h)) * s; s *= 0.6; }
  return clamp(1.0 - 1.8 * o, 0.0, 1.0);
}

// ---------------------------------------------------------------- materials
vec3 woodPlanks(vec3 p, vec3 n, float tone, float along, out float rough) {
  vec3 an = abs(n);
  vec2 uv = an.y > 0.5 ? p.xz : (an.x > an.z ? p.zy : p.xy);
  if (along > 0.5) uv = uv.yx;
  float w = 0.16;
  float id = floor(uv.x / w);
  float fx = fract(uv.x / w);
  float h = hash11(id * 7.1 + tone * 3.0);
  float grain = fbm(vec2(uv.x * 40.0, uv.y * 2.2 + h * 10.0), 4);
  float ring = sin((uv.x * 55.0 + grain * 6.0 + h * 20.0)) * 0.5 + 0.5;
  vec3 c = mix(vec3(0.16, 0.10, 0.06), vec3(0.26, 0.17, 0.10), grain) * (0.75 + 0.45 * h);
  c *= 0.85 + 0.15 * ring;
  c *= mix(0.25, 1.0, smoothstep(0.0, 0.035, fx) * smoothstep(1.0, 0.965, fx));   // gaps
  c *= mix(1.0, 0.55, tone);
  rough = 0.65;
  return c;
}

vec3 flameCol(float k) { return mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.85, 0.55), k); }

void main() {
  M = float(MODE);
  vec3 fwd;
  vec3 ro = uCamPos;
  vec3 rd = camRay(ro, uCamTa, uRoll, uFov, vUV, fwd);
  float t = 0.01, hit = -1.0;
  for (int i = 0; i < 110; i++) {
    float d = mapScene(ro + rd * t);
    if (d < 0.0004 * t + 0.0002) { hit = t; break; }
    t += d * 0.95;
    if (t > 30.0) break;
  }
  // flicker
  float fl1 = 0.82 + 0.12 * vnoise(vec2(uG * 11.0, 1.0)) + 0.06 * sin(uG * 27.0);
  float fl2 = 0.85 + 0.15 * vnoise(vec2(uG * 9.0, 7.0));
  vec3 c1 = vec3(1.0, 0.62, 0.3) * uL1.w * fl1;
  vec3 c2 = vec3(1.0, 0.66, 0.36) * uL2.w * fl2;
  vec3 moonDir = normalize(vec3(-0.25, -0.55, 1.0));     // pointing into the room from the window
  vec3 moonC = vec3(0.32, 0.42, 0.62) * uWin.w;
  vec3 col = vec3(0.0);
  float depth = 30.0;
  if (hit > 0.0) {
    depth = hit;
    vec3 p = ro + rd * hit;
    mapScene(p);
    float mid = matId;
    vec3 n = calcNormal(p, hit);
    float rough = 0.7, metal = 0.0;
    vec3 alb = vec3(0.2), emis = vec3(0.0);
    if (mid < 1.5) {
      // walls / floor / ceiling planks (attic floor too); bedroom walls are whitewashed
      alb = woodPlanks(p, n, 0.2, abs(n.y) > 0.5 ? 0.0 : 1.0, rough);
      if ((M < 0.5 || M > 3.5 && M < 4.5 || M > 6.5 && M < 7.5) && abs(n.y) < 0.5) alb = vec3(0.36, 0.34, 0.30) * (0.7 + 0.4 * fbm(p.xy * 3.0, 4));
      if (M > 4.5 && M < 5.5 && n.y > 0.5) alb = vec3(0.09, 0.07, 0.05) * (0.7 + 0.5 * fbm(p.xz * 4.0, 3));
    } else if (mid < 2.5) {
      alb = woodPlanks(p, n, 0.5, 1.0, rough) * 0.8;
    } else if (mid < 3.5) {
      alb = woodPlanks(p, n, 0.1, 0.0, rough) * 1.1; rough = 0.45;
    } else if (mid < 4.5) {
      alb = woodPlanks(p, n, 0.6, 1.0, rough);
    } else if (mid < 6.5) {
      alb = vec3(0.8, 0.76, 0.66);   // candle wax
    } else if (mid < 7.5) {
      // underside of the roof boards: dark, with moonlight leaking through gaps and a few missing tiles
      alb = woodPlanks(p, n, 0.7, 0.0, rough);
      float gap = smoothstep(0.012, 0.0, abs(fract(p.y * 3.1 + p.x * 0.0) - 0.5) - 0.48);
      vec2 hc = floor(vec2(p.z * 2.2, p.y * 3.1 + sign(p.x) * 7.0));
      float hole = step(0.965, hash12(hc)) * smoothstep(0.3, 0.1, length(fract(vec2(p.z * 2.2, p.y * 3.1)) - 0.5));
      emis = vec3(0.30, 0.38, 0.55) * (gap * 0.25 + hole * 1.6) * uWin.w;
    } else if (mid < 8.5) {
      float g = fbm3(p * vec3(30.0, 8.0, 30.0), 3);
      alb = mix(vec3(0.20, 0.16, 0.07), vec3(0.42, 0.34, 0.16), g); rough = 0.9;
    } else if (mid < 9.5) {
      alb = vec3(0.42, 0.41, 0.38) * (0.8 + 0.2 * fbm3(p * 6.0, 2)); rough = 0.9;   // dust sheet
    } else if (mid < 10.5) {
      // window glass: moonlit snow outside
      alb = vec3(0.0);
      emis = vec3(0.10, 0.14, 0.22) * uWin.w * (0.7 + 0.3 * fbm(p.xy * 5.0, 2)) * 1.6;
    } else if (mid < 11.5) {
      alb = vec3(0.025, 0.024, 0.023); rough = 0.5; metal = 0.5;   // cast-iron stove
    } else if (mid < 12.5) {
      alb = vec3(0.12, 0.10, 0.09); rough = 0.4; metal = 1.0;      // iron keys / hooks / knife
    } else if (mid < 13.5) {
      alb = vec3(0.55, 0.40, 0.18); rough = 0.3; metal = 1.0;      // brass
    } else if (mid < 14.5) {
      alb = vec3(0.04); rough = 0.05;                              // lamp glass
      emis = c1 * 0.15;
    } else if (mid < 15.5) {
      vec3 bp = p - vec3(0.55, 0.785, -0.26);
      float inBite = uAnim.z > 0.5 ? smoothstep(0.008, 0.0, sdEllipsoid(bp - vec3(-0.13, 0.06, 0.06), vec3(0.08, 0.1, 0.09)) + 0.004) : 0.0;
      vec3 crust = vec3(0.26, 0.13, 0.05) * (0.8 + 0.35 * fbm3(p * 40.0, 3));
      vec3 crumbC = vec3(0.62, 0.50, 0.33) * (0.75 + 0.4 * fbm3(p * 140.0, 2));
      alb = mix(crust, crumbC, inBite);
      rough = 0.8;
    } else if (mid < 16.5) {
      alb = vec3(0.55, 0.53, 0.48); rough = 0.3;                   // enamel cup
    } else if (mid < 17.5) {
      float ch = step(0.5, fract(p.x * 6.0)) * 0.3 + step(0.5, fract(p.z * 6.0)) * 0.3;
      alb = mix(vec3(0.20, 0.08, 0.06), vec3(0.34, 0.30, 0.26), ch); rough = 0.95;   // wool blanket
    } else if (mid < 18.5) {
      alb = vec3(0.55, 0.53, 0.5); rough = 0.95;                   // linen pillow
    } else if (mid < 19.5) {
      alb = vec3(0.16, 0.09, 0.05) * (0.8 + 0.3 * fbm(p.xz * 30.0, 2)); rough = 0.5;   // leather case
    } else if (mid < 20.5) {
      // newspaper texture
      vec3 np = p - vec3(0.12, 0.787, 0.05); np.xz = rot(0.18) * np.xz;
      vec2 uv = vec2(np.x / 0.38 + 0.5, 0.5 - np.z / 0.52);
      alb = texture(uTexA, uv).rgb;
      alb = pow(alb, vec3(2.2)) * 0.9;
      rough = 0.9;
    } else if (mid < 22.5) {
      vec3 a = mid < 21.5 ? p - vec3(-0.12, 0.787, 0.02) : p - vec3(0.32, 0.79, -0.08);
      if (mid < 21.5 && p.z > 0.15) a = p - vec3(0.1, 0.793, 0.25);
      a.xz = rot(mid < 21.5 ? (p.z > 0.15 ? 0.05 : -0.12) : 0.3) * a.xz;
      vec2 uv = vec2(a.x / 0.42 + 0.5, 0.5 - a.z / 0.30);
      uv.x = uv.x * 0.5 + (mid < 21.5 ? 0.0 : 0.5);
      alb = pow(texture(uTexA, uv).rgb, vec3(2.2)) * 0.9;
      rough = 0.9;
    } else {
      // cattle: red-brown Fleckvieh with white face and patches
      vec3 q = p * 2.2 + mid * 3.0;
      float spots = smoothstep(0.45, 0.55, fbm(q.xz + q.y, 3));
      alb = mix(vec3(0.20, 0.08, 0.04), vec3(0.55, 0.50, 0.44), spots * 0.8);
      if (p.y < 1.0 && p.z < -6.0) alb = mix(alb, vec3(0.55, 0.52, 0.47), 0.6);
      rough = 0.85;
    }

    float ao = calcAO(p, n);
    vec3 lit = vec3(0.0);
    // warm point lights
    for (int li = 0; li < 2; li++) {
      vec4 L = li == 0 ? uL1 : uL2;
      if (L.w <= 0.0) continue;
      vec3 lv = L.xyz - p;
      float dist = length(lv);
      vec3 l = lv / dist;
      float ndl = max(dot(n, l), 0.0);
      if (ndl <= 0.0) continue;
      float sh = li == 0 ? softShadow(p + n * 0.004, l, dist - 0.14, 10.0) : 1.0;
      vec3 hv = normalize(l - rd);
      float a = max(rough * rough, 0.02);
      float ndh = max(dot(n, hv), 0.0);
      float dd = ndh * ndh * (a * a - 1.0) + 1.0;
      float D = a * a / (PI * dd * dd);
      float F = mix(0.04, 1.0, metal) + (1.0 - mix(0.04, 1.0, metal)) * pow(1.0 - max(dot(hv, -rd), 0.0), 5.0);
      vec3 spec = mix(vec3(1.0), alb, metal) * min(D * F * 0.25, 6.0);
      lit += (li == 0 ? c1 : c2) * ndl * sh * (alb * (1.0 - metal) + spec) / (1.0 + dist * dist * 1.6);
    }
    // moonlight through the window: a crisp patch where the ray to the window passes the opening
    if (uWin.w > 0.0) {
      vec3 wl = -moonDir;
      float ndl = max(dot(n, wl), 0.0);
      // intersect towards the window plane
      float tw = (uWin.z - p.z) / wl.z;
      vec3 wp = p + wl * tw;
      vec2 wo = abs(wp.xy - uWin.xy);
      float inWin = tw > 0.0 ? smoothstep(0.45, 0.4, wo.y) * smoothstep(0.4, 0.35, wo.x) : 0.0;
      float bars = 1.0 - (1.0 - smoothstep(0.02, 0.03, abs(wp.x - uWin.x))) - (1.0 - smoothstep(0.02, 0.03, abs(wp.y - uWin.y)));
      inWin *= max(bars, 0.0);
      if (M > 0.5 && M < 1.5) inWin = 0.0;
      float sh = inWin > 0.0 ? softShadow(p + n * 0.003, wl, tw - 0.1, 24.0) : 0.0;
      lit += moonC * 1.4 * ndl * inWin * sh * alb;
      // soft blue spill from the window
      float wdist = length(p - uWin.xyz);
      lit += alb * moonC * 0.07 * ao / (1.0 + wdist * wdist * 0.15);
    }
    // faint ambient so shadows are deep but not black
    lit += alb * vec3(0.006, 0.007, 0.010) * ao;
    col = lit + emis;
  }
  // flames and glowing sources
  for (int li = 0; li < 2; li++) {
    vec4 L = li == 0 ? uL1 : uL2;
    if (L.w <= 0.0) continue;
    vec3 bc = L.xyz - ro;
    float tb = dot(bc, rd);
    if (tb <= 0.0 || tb > depth + 0.05) continue;
    vec3 cp = ro + rd * tb - L.xyz;
    // teardrop flame
    vec2 fq = vec2(length(cp.xz), cp.y);
    float sway = 0.003 * sin(uG * 13.0 + float(li));
    float fs = (li == 0 ? uAnim2.z : uAnim2.w);
    if (fs > 0.0) {
      vec2 f2 = vec2(length(cp.xz - vec2(sway, 0.0)), cp.y + 0.006);
      float fd = length(f2 / vec2(0.007, 0.018) * vec2(1.0, f2.y > 0.0 ? 0.75 : 1.4)) - 1.0;
      col += flameCol(smoothstep(0.0, -0.8, fd)) * smoothstep(0.3, -0.5, fd) * 3.5 * fs;
    }
    float db = length(cp);
    col += (li == 0 ? c1 : c2) * 0.0018 / (db * db + 0.0012) * 0.08;
  }
  // volume: dust in the light, attic moon shafts, dust falling from the ceiling
  {
    const int NV = 12;
    float tmax = min(depth, 9.0);
    float jit = hash12(gl_FragCoord.xy + fract(uG) * 31.0);
    vec3 v = vec3(0.0);
    for (int i = 0; i < NV; i++) {
      float ti = (float(i) + jit) / float(NV) * tmax;
      vec3 p = ro + rd * ti;
      float dust = 0.6 + 0.8 * vnoise3(p * 3.0 + vec3(0.0, -uG * 0.05, uG * 0.02));
      // lantern / lamp halo
      vec3 lv = uL1.xyz - p;
      v += c1 * dust * 0.04 / (1.0 + dot(lv, lv) * 3.0);
      if (M > 0.5 && M < 1.5) {
        // shafts of moonlight from a few missing roof tiles
        for (int k = 0; k < 3; k++) {
          vec3 h0 = vec3(k == 0 ? -1.5 : k == 1 ? 1.2 : -0.6, 0.0, k == 0 ? -2.3 : k == 1 ? 0.6 : -5.2);
          h0.y = roofY(h0.x);
          vec3 dir = normalize(vec3(k == 1 ? -0.45 : 0.4, -1.0, 0.15));
          vec3 rp = p - h0;
          float along = dot(rp, dir);
          float rad = length(rp - dir * along);
          v += vec3(0.30, 0.40, 0.6) * uWin.w * dust * smoothstep(0.16, 0.04, rad) * step(0.0, along) * 0.05;
        }
      } else if (uWin.w > 0.0) {
        // window beam
        vec3 wl = -moonDir;
        float tw = (uWin.z - p.z) / wl.z;
        vec3 wp = p + wl * tw;
        vec2 wo = abs(wp.xy - uWin.xy);
        float inWin = tw > 0.0 ? smoothstep(0.45, 0.35, wo.y) * smoothstep(0.4, 0.3, wo.x) : 0.0;
        v += moonC * dust * inWin * 0.022;
      }
      if (M < 0.5 && uAnim.x > 0.0) {
        // dust shaken loose from the ceiling boards, falling in sheets
        vec3 dp = p * vec3(24.0, 4.0, 24.0) + vec3(0.0, uT * 6.0, 0.0);
        vec3 cell = floor(dp);
        vec3 fr = fract(dp) - 0.5;
        float speck = step(0.993, hash13(cell)) * smoothstep(0.25, 0.0, length(fr.xz)) * smoothstep(2.4, 1.2, p.y);
        v += vec3(0.9, 0.7, 0.45) * speck * uAnim.x * 0.6 / (1.0 + dot(lv, lv) * 0.8);
      }
    }
    col += v * (tmax / float(NV)) * uAnim2.x;
  }
  fragColor = vec4(col, depth);
}
