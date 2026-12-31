// Scene 3a: left-luggage room at Bergen station, 1970. Two worn suitcases on the
// counter under a single hanging lamp; shelves of anonymous luggage behind. Metres.
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
// uA: x lamp sway, y dust density, z lamp flicker, w lid opening (0..1) of suitcase 1

const vec3 LAMP = vec3(0.0, 2.55, 0.15);

float matId;

float sdSuitcase(vec3 p, vec3 b, float lid, out float part) {
  // body
  float body = sdRoundBox(p, b, 0.025);
  part = 0.0;
  // seam groove around the middle (lid line)
  float seam = abs(p.y - b.y * 0.25) - 0.004;
  body = max(body, -max(seam, sdRoundBox(p, b + vec3(0.002), 0.025) + 0.006));
  float d = body;
  // corner protectors (leather caps)
  vec3 q = abs(p) - b + vec3(0.03);
  float corner = sdRoundBox(abs(p) - (b - vec3(0.022)), vec3(0.03), 0.012);
  if (corner < d - 0.001) { part = 1.0; }
  d = min(d, corner);
  // handle on the +z narrow face, along x
  vec3 hp = p - vec3(0.0, b.y * 0.25, b.z + 0.035);
  float handle = sdCapsule(hp, vec3(-0.07, 0.0, 0.0), vec3(0.07, 0.0, 0.0), 0.014);
  float lugs = min(sdBox(hp - vec3(-0.09, 0.0, -0.02), vec3(0.012, 0.014, 0.022)), sdBox(hp - vec3(0.09, 0.0, -0.02), vec3(0.012, 0.014, 0.022)));
  float hd = min(handle, lugs);
  if (hd < d) { part = 2.0; d = hd; }
  // brass latches on the front (+z face)
  for (int k = 0; k < 2; k++) {
    float sx = k == 0 ? -0.16 : 0.16;
    float lt = sdRoundBox(p - vec3(sx, b.y * 0.25, b.z + 0.006), vec3(0.022, 0.03, 0.008), 0.004);
    if (lt < d) { part = 3.0; d = lt; }
  }
  // straps
  for (int k = 0; k < 2; k++) {
    float sx = k == 0 ? -0.26 : 0.26;
    float st = sdBox(p - vec3(sx, 0.0, 0.0), vec3(0.018, b.y + 0.004, b.z + 0.004));
    st = max(st, -sdBox(p - vec3(sx, 0.0, 0.0), vec3(0.03, b.y - 0.004, b.z - 0.004)));
    if (st < d) { part = 4.0; d = st; }
  }
  return d;
}

// scene: returns distance, sets matId
float mapScene(vec3 p) {
  float d = 1e3;
  matId = 0.0;
  // floor (y = 0) and back wall (z = -2.2)
  float fl = p.y;
  d = fl; matId = 1.0;
  float wall = p.z + 2.6;
  if (wall < d) { d = wall; matId = 2.0; }
  // counter: wooden top at y = 0.95
  float counter = sdBox(p - vec3(0.0, 0.47, 0.25), vec3(1.6, 0.47, 0.42));
  if (counter < d) { d = counter; matId = 3.0; }
  // suitcase 1 (lying flat, slightly turned)
  float part;
  vec3 q1 = p - vec3(-0.22, 0.95 + 0.11, 0.25);
  q1.xz = rot(0.12) * q1.xz;
  float s1 = sdSuitcase(q1, vec3(0.36, 0.10, 0.24), 0.0, part);
  if (s1 < d) { d = s1; matId = 10.0 + part; }
  // suitcase 2 (standing behind, smaller, darker)
  vec3 q2 = p - vec3(0.46, 0.95 + 0.265, -0.02);
  q2.xz = rot(-0.35) * q2.xz;
  // stand it upright on its narrow face: local height axis = world up
  float s2 = sdSuitcase(vec3(q2.x, q2.z, q2.y), vec3(0.30, 0.09, 0.26), 0.0, part);
  if (s2 < d) { d = s2; matId = 20.0 + part; }
  // shelving behind: uprights + boards
  vec3 sp = p - vec3(0.0, 0.0, -2.05);
  float boards = 1e3;
  for (int k = 0; k < 4; k++) {
    float y = 0.25 + float(k) * 0.62;
    boards = min(boards, sdBox(sp - vec3(0.0, y, 0.0), vec3(3.2, 0.018, 0.42)));
  }
  vec3 up = sp; up.x = mod(up.x + 0.9, 1.8) - 0.9;
  float uprights = sdBox(up - vec3(0.0, 1.2, 0.0), vec3(0.025, 1.2, 0.42));
  float shelf = min(boards, uprights);
  if (shelf < d) { d = shelf; matId = 4.0; }
  // luggage on the shelves (domain repetition with per-cell variation)
  for (int k = 0; k < 3; k++) {
    float y = 0.25 + float(k) * 0.62;
    vec3 lp = sp - vec3(0.0, y, 0.0);
    float cell = floor((lp.x + 0.3) / 0.6);
    float h = hash11(cell * 7.3 + float(k) * 13.1);
    lp.x = mod(lp.x + 0.3, 0.6) - 0.3;
    vec3 bb = vec3(0.16 + 0.1 * h, 0.12 + 0.14 * fract(h * 7.0), 0.30);
    float bag = sdRoundBox(lp - vec3((h - 0.5) * 0.12, 0.018 + bb.y, 0.0), bb, 0.03);
    if (h > 0.85) bag = 1e3;
    if (bag < d) { d = bag; matId = 5.0 + fract(h * 13.0); }
  }
  // lamp: shade + cord
  vec3 lpp = p - LAMP;
  float cone = max(length(lpp.xz) - (0.04 + (0.16 - lpp.y) * 0.75), abs(lpp.y - 0.06) - 0.1);
  cone = max(cone, -(length(lpp.xz) - (0.035 + (0.16 - lpp.y) * 0.75)));
  float cord = sdCylY(lpp - vec3(0.0, 0.8, 0.0), 0.006, 0.65);
  float lampD = min(cone, cord);
  if (lampD < d) { d = lampD; matId = 6.0; }
  return d;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0012, 0.0);
  return normalize(vec3(mapScene(p + e.xyy) - mapScene(p - e.xyy), mapScene(p + e.yxy) - mapScene(p - e.yxy), mapScene(p + e.yyx) - mapScene(p - e.yyx)));
}
float softShadow(vec3 ro, vec3 rd, float tmax) {
  float res = 1.0, t = 0.02;
  for (int i = 0; i < 40; i++) {
    float h = mapScene(ro + rd * t);
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.01, 0.2);
    if (res < 0.002 || t > tmax) break;
  }
  return clamp(res, 0.0, 1.0);
}
float calcAO(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.015 + 0.08 * float(i);
    o += (h - mapScene(p + n * h)) * s;
    s *= 0.7;
  }
  return clamp(1.0 - 2.2 * o, 0.0, 1.0);
}

vec3 leather(vec3 p, vec3 n, float tone, out float rough) {
  vec3 ap = abs(n);
  vec2 uv = ap.x > ap.y && ap.x > ap.z ? p.yz : (ap.y > ap.z ? p.xz : p.xy);
  vec3 w = worley(uv * 90.0);
  float grain = w.y - w.x;
  float scuff = smoothstep(0.55, 0.85, fbm(uv * 9.0 + tone * 4.0, 4));
  vec3 base = mix(vec3(0.20, 0.105, 0.05), vec3(0.075, 0.05, 0.04), tone);
  vec3 c = base * (0.82 + 0.3 * grain);
  c = mix(c, c * 1.8 + vec3(0.03, 0.02, 0.01), scuff * 0.5);
  rough = 0.45 + 0.3 * scuff;
  return c;
}

void main() {
  vec3 fwd;
  vec3 ro = uCamPos;
  vec3 rd = camRay(ro, uCamTa, 0.0, uFov, vUV, fwd);
  float t = 0.05;
  float hit = -1.0;
  for (int i = 0; i < 140; i++) {
    float d = mapScene(ro + rd * t);
    if (d < 0.0006 * t) { hit = t; break; }
    t += d * 0.9;
    if (t > 12.0) break;
  }
  vec3 lampPos = LAMP + vec3(sin(uT * 0.9) * 0.015 * uA.x, 0.0, cos(uT * 0.7) * 0.01 * uA.x);
  float flick = 1.0 - uA.z * (0.06 * step(0.92, hash11(floor(uT * 18.0))) + 0.02 * sin(uT * 31.0));
  vec3 lampCol = vec3(1.0, 0.74, 0.45) * 2.6 * flick;
  vec3 col = vec3(0.0);
  float depth = 12.0;
  if (hit > 0.0) {
    depth = hit;
    vec3 p = ro + rd * hit;
    float mid = matId;
    vec3 n = calcNormal(p);
    vec3 alb = vec3(0.1);
    float rough = 0.6, metal = 0.0;
    if (mid < 1.5) { // concrete floor
      float c = fbm(p.xz * 3.0, 4);
      alb = vec3(0.09, 0.088, 0.085) * (0.7 + 0.5 * c);
      rough = 0.7;
    } else if (mid < 2.5) { // painted wall, green-grey institutional paint
      float c = fbm(p.xy * 2.0, 4);
      alb = mix(vec3(0.10, 0.12, 0.10), vec3(0.16, 0.17, 0.15), c);
      alb *= 1.0 - 0.3 * smoothstep(0.9, 0.95, fract(p.y * 0.8)) * 0.0;
      rough = 0.8;
    } else if (mid < 3.5) { // wooden counter
      float g = fbm(vec2(p.x * 3.0, p.z * 40.0), 4);
      alb = mix(vec3(0.10, 0.05, 0.025), vec3(0.22, 0.12, 0.06), g);
      if (n.y < 0.5) alb *= 0.6;
      rough = 0.35;
    } else if (mid < 4.5) { // shelving
      alb = vec3(0.045, 0.038, 0.032) * (0.8 + 0.4 * fbm(p.xy * 6.0, 3));
      rough = 0.9;
    } else if (mid < 6.0) { // shelved luggage
      float v = mid - 5.0;
      alb = mix(vec3(0.07, 0.045, 0.03), vec3(0.11, 0.10, 0.08), v) * (0.7 + 0.5 * fbm(p.xy * 8.0, 3));
      rough = 0.6;
    } else if (mid < 7.0) { // lamp shade enamel
      alb = vec3(0.05, 0.06, 0.05);
      rough = 0.3;
    } else { // suitcases
      float part = fract(mid / 10.0) * 10.0;
      float tone = mid < 15.0 ? 0.0 : 0.75;
      if (part < 0.5) alb = leather(p, n, tone, rough);
      else if (part < 1.5) { alb = vec3(0.05, 0.03, 0.02); rough = 0.5; }
      else if (part < 2.5) { alb = vec3(0.04, 0.025, 0.015); rough = 0.35; }
      else if (part < 3.5) { alb = vec3(0.62, 0.46, 0.22); metal = 1.0; rough = 0.3; }
      else { alb = vec3(0.09, 0.05, 0.03) * (0.8 + 0.3 * fbm(p.xz * 60.0, 2)); rough = 0.55; }
    }
    vec3 Lv = lampPos - p;
    float dist = length(Lv);
    vec3 L = Lv / dist;
    float cosA = dot(-L, vec3(0, -1, 0));
    float spot = smoothstep(0.35, 0.78, cosA);
    float sh = softShadow(p + n * 0.004, L, dist - 0.2);
    float ao = calcAO(p, n);
    float ndl = max(dot(n, L), 0.0);
    vec3 H = normalize(L - rd);
    float a = max(rough * rough, 0.01);
    float ndh = max(dot(n, H), 0.0);
    float dd = ndh * ndh * (a * a - 1.0) + 1.0;
    float D = a * a / (PI * dd * dd);
    float F0 = mix(0.04, 1.0, metal);
    float F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, -rd), 0.0), 5.0);
    vec3 spec = mix(vec3(1.0), alb, metal) * min(D * F * 0.25, 8.0);
    float att = 1.0 / (1.0 + dist * dist * 0.9);
    col = lampCol * att * spot * sh * ndl * (alb * (1.0 - metal) + spec);
    // dim cool fill from the station hall windows (left), shows the shelf silhouettes
    col += alb * vec3(0.020, 0.026, 0.034) * (0.6 + 0.4 * n.y) * ao;
    float win = max(dot(n, normalize(vec3(-0.75, 0.35, 0.55))), 0.0);
    float winMask = 0.55 + 0.45 * smoothstep(-2.5, 0.5, p.x);
    col += alb * vec3(0.10, 0.13, 0.17) * win * ao * winMask * 0.9;
    // warm bounce from the counter
    col += alb * vec3(0.03, 0.018, 0.01) * max(-n.y, 0.0) * ao * 0.6;
    if (mid > 5.5 && mid < 6.5 && dot(n, vec3(0, -1, 0)) > 0.2) col += vec3(1.0, 0.8, 0.55) * 0.6;
  }
  // lamp bulb glow
  vec3 bc = lampPos - ro;
  float tb = dot(bc, rd);
  float db = length(bc - rd * tb);
  if (tb > 0.0 && tb < depth + 0.01) col += vec3(1.0, 0.8, 0.55) * (0.0025 / (db * db + 0.0004));

  // volumetric light cone with dust
  const int NV = 32;
  float tmaxV = min(depth, 6.0);
  vec3 vol = vec3(0.0);
  float jit = hash12(gl_FragCoord.xy);
  for (int i = 0; i < NV; i++) {
    float ti = (float(i) + jit) / float(NV) * tmaxV;
    vec3 p = ro + rd * ti;
    vec3 Lv = lampPos - p;
    float dist = length(Lv);
    float cosA = dot(-Lv / dist, vec3(0, -1, 0));
    float spot = smoothstep(0.42, 0.85, cosA);
    if (spot <= 0.0) continue;
    float dust = 0.6 + 0.8 * fbm3(p * 4.0 + vec3(0.0, uT * 0.05, uT * 0.03), 3);
    float vis = p.y < 0.96 && abs(p.x) < 1.6 && p.z > -0.2 && p.z < 0.7 ? 0.0 : 1.0;
    float ph = 0.6 + 0.4 * pow(max(dot(rd, -Lv / dist), 0.0), 3.0);
    vol += lampCol * spot * dust * ph * vis / (1.0 + dist * dist * 2.5) * (tmaxV / float(NV));
  }
  col += vol * uA.y * 0.32;
  fragColor = vec4(col, depth);
}
