// Shared tabletop renderer. Units: centimetres. Table plane is y = 0, +z is "up" on screen.
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
uniform float uRoll;
uniform vec4 uLens;      // x focus distance, y aperture (blur per cm of defocus), z vignette, w dust amount
uniform vec3 uLampPos;
uniform vec3 uLampTa;
uniform vec4 uLampP;     // x cos inner, y cos outer, z intensity, w falloff radius
uniform vec3 uLampCol;
uniform vec3 uAmbCol;
uniform vec4 uAnim;      // per-shot animation values
uniform vec4 uAnim2;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uTexC;
uniform sampler2D uTexD;

struct Surf {
  vec3 alb;
  vec3 n;
  float rough;
  float metal;
  float h;       // height of the surface above the table (cm)
  float shadow;  // lamp visibility 0..1
  float ao;
  vec3 emit;
  float sheen;
};

Surf mkSurf(vec3 alb, float rough, float h) {
  Surf s;
  s.alb = alb; s.n = vec3(0, 1, 0); s.rough = rough; s.metal = 0.0; s.h = h;
  s.shadow = 1.0; s.ao = 1.0; s.emit = vec3(0); s.sheen = 0.0;
  return s;
}

float cover(float d, float fw) { return 1.0 - smoothstep(-fw, fw, d); }

void paint(inout Surf s, Surf o, float a) {
  if (a <= 0.0) return;
  s.alb = mix(s.alb, o.alb, a);
  s.n = normalize(mix(s.n, o.n, a));
  s.rough = mix(s.rough, o.rough, a);
  s.metal = mix(s.metal, o.metal, a);
  s.h = mix(s.h, o.h, a);
  s.shadow = mix(s.shadow, o.shadow, a);
  s.ao = mix(s.ao, o.ao, a);
  s.emit = mix(s.emit, o.emit, a);
  s.sheen = mix(s.sheen, o.sheen, a);
}

// Direction (xz offset per cm of height) from a surface point toward the lamp.
vec2 gLightSlope;
void setLightSlope(vec3 P) {
  vec3 L = normalize(uLampPos - P);
  gLightSlope = L.xz / max(L.y, 0.15);
}
// Soft drop shadow: ds = object SDF evaluated at p + gLightSlope * heightAbove.
void castShadow(inout Surf s, float ds, float hAbove, float fw, float strength) {
  float b = 0.08 + hAbove * 0.35 + fw;
  s.shadow *= 1.0 - strength * (1.0 - smoothstep(-b, b, ds));
}
// Ambient occlusion in the crease around an object resting on the surface.
void contactAO(inout Surf s, float d, float h, float strength) {
  float r = 0.15 + h * 0.9;
  s.ao *= 1.0 - strength * exp(-max(d, 0.0) / r) * smoothstep(-0.05, 0.05, d);
}
// Bevel normal from an SDF gradient near the object's rim.
vec3 bevelN(vec2 g, float d, float w) {
  float k = smoothstep(-w, 0.0, d);
  return normalize(vec3(g.x * k * 1.2, 1.0, g.y * k * 1.2));
}

// ----------------------------------------------------------------- materials
Surf woodTable(vec2 p, float fw) {
  float warp = fbm(vec2(p.x * 0.015, p.y * 0.06), 3) * 9.0;
  float ringsF = fract((p.y + warp) * 0.38 + fbm(vec2(p.x * 0.008, p.y * 0.04), 2) * 1.8);
  float ringL = smoothstep(0.0, 0.3, ringsF) * smoothstep(1.0, 0.5, ringsF);
  float detail = 1.0 - smoothstep(0.05, 0.4, fw);
  float fibre = fbm(vec2(p.x * 0.11, p.y * 4.5 + warp), 4);
  float pores = smoothstep(0.62, 0.8, vnoise(vec2(p.x * 0.9, p.y * 14.0))) * detail;
  vec3 c = mix(vec3(0.085, 0.043, 0.024), vec3(0.20, 0.108, 0.058), ringL * 0.55 + fibre * 0.45);
  c *= 1.0 - 0.35 * pores;
  // planks with seams every 16 cm
  float pl = abs(fract(p.y / 16.0 + 0.37) - 0.5) * 16.0;
  float seam = 1.0 - smoothstep(0.02, 0.07 + fw, pl);
  float plankId = floor(p.y / 16.0 + 0.37);
  c *= 0.88 + 0.24 * hash11(plankId * 3.1);
  c *= 1.0 - 0.7 * seam;
  // patina: rings from cups, wear
  float wear = fbm(p * 0.05 + 3.0, 3);
  c = mix(c, c * 1.35, smoothstep(0.55, 0.8, wear) * 0.5);
  Surf s = mkSurf(c, 0.34 + 0.25 * fibre + 0.2 * wear, 0.0);
  float gx = (fbm(vec2((p.x + 0.4) * 0.11, p.y * 4.5 + warp), 4) - fibre) * detail;
  s.n = normalize(vec3(-gx * 0.7, 1.0, -seam * 0.0));
  // fine scratches catch the light
  float scr = smoothstep(0.985, 1.0, vnoise(vec2(p.x * 0.4 + p.y * 2.0, p.y * 0.05) * 3.0)) * detail;
  s.rough = mix(s.rough, 0.12, scr);
  return s;
}

// Twill wool: fine diagonal weave, fibres and fold normal supplied by caller.
vec3 woolTex(vec2 p, float fw, vec3 base, out float bump) {
  float det = 1.0 - smoothstep(0.03, 0.14, fw);
  float tw = sin((p.x + p.y) * 75.0) * sin((p.x - p.y) * 20.0);
  float fib = fbm(p * 7.0, 4);
  bump = (tw * 0.5 * det + fib - 0.5) * 0.6;
  float heather = fbm(p * 1.3 + 5.0, 3);
  return base * (0.78 + 0.32 * fib + 0.15 * tw * det) * (0.85 + 0.3 * heather);
}

vec3 paperTex(vec2 p, float fw, vec3 tint, out float bump) {
  float det = 1.0 - smoothstep(0.05, 0.4, fw);
  float f = fbm(p * 3.0, 4);
  float fib = fbm(vec2(p.x * 12.0, p.y * 3.0), 3) * det;
  bump = (fib - 0.5) * 0.25 * det + (fbm(p * 0.35, 3) - 0.5) * 0.6;
  float stain = smoothstep(0.55, 0.85, fbm(p * 0.25 + 9.0, 4));
  vec3 c = tint * (0.92 + 0.1 * f + 0.05 * fib);
  c = mix(c, c * vec3(0.85, 0.72, 0.52), stain * 0.45);
  return c;
}

// Fake studio environment for reflective materials: dark room, warm lamp blob.
vec3 envRefl(vec3 r) {
  float up = smoothstep(-0.1, 0.9, r.y);
  vec3 c = vec3(0.012, 0.013, 0.016) + vec3(0.05, 0.055, 0.06) * up * up;
  vec3 ld = normalize(uLampPos - vec3(0.0, 0.0, 0.0));
  float lb = pow(max(dot(r, ld), 0.0), 60.0);
  c += uLampCol * lb * 0.25;
  return c;
}

// ----------------------------------------------------------------- lighting
vec3 shade(Surf s, vec3 P, vec3 V) {
  vec3 Lv = uLampPos - P;
  float dist = length(Lv);
  vec3 L = Lv / dist;
  vec3 sd = normalize(uLampTa - uLampPos);
  float spot = smoothstep(uLampP.y, uLampP.x, dot(-L, sd));
  float att = uLampP.z / (1.0 + dist * dist / (uLampP.w * uLampP.w));
  vec3 n = s.n;
  float ndl = max(dot(n, L), 0.0);
  float wrap = max((dot(n, L) + 0.3) / 1.3, 0.0);
  vec3 H = normalize(L + V);
  float ndh = max(dot(n, H), 0.0);
  float a = max(s.rough * s.rough, 0.003);
  float a2 = a * a;
  float dd = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * dd * dd);
  float F0 = mix(0.04, 1.0, s.metal);
  float F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  vec3 specCol = mix(vec3(1.0), s.alb, s.metal);
  vec3 lamp = uLampCol * att * spot * s.shadow;
  vec3 diff = s.alb * (1.0 - s.metal) * mix(ndl, wrap, 0.35);
  vec3 spec = specCol * min(D * F * 0.25, 6.0) * ndl;
  // cloth sheen at grazing angles
  float sh = s.sheen * pow(1.0 - max(dot(n, V), 0.0), 3.0) * ndl;
  vec3 col = lamp * (diff + spec + s.alb * sh);
  vec3 amb = uAmbCol * (0.5 + 0.5 * n.y) * s.ao;
  col += amb * s.alb * (1.0 - 0.8 * s.metal);
  vec3 R = reflect(-V, n);
  col += envRefl(R) * mix(F0, 1.0, pow(1.0 - max(dot(n, V), 0.0), 5.0)) * specCol * (1.0 - s.rough) * s.ao * (0.3 + 0.7 * s.metal);
  col += s.emit;
  return col;
}

// Ray setup for a camera looking down at the table.
vec3 deskRay(out vec3 ro) {
  ro = uCamPos;
  vec3 f = normalize(uCamTa - ro);
  vec3 upHint = vec3(sin(uRoll), 0.0, cos(uRoll));
  if (abs(dot(f, upHint)) > 0.98) upHint = vec3(0, 1, 0);
  // screen-right = +x and screen-up = +z for a top-down view, so printed text reads correctly
  vec3 r = normalize(cross(upHint, f));
  vec3 u = cross(f, r);
  vec2 q = vUV * 2.0 - 1.0;
  q.x *= uRes.x / uRes.y;
  float k = tan(uFov * 0.5);
  return normalize(f + q.x * k * r + q.y * k * u);
}
// World-space filter width (cm) at distance t: pixel footprint + depth-of-field blur.
float filterWidth(float t, vec3 rd) {
  float pw = t * 2.0 * tan(uFov * 0.5) / uRes.y / max(abs(rd.y), 0.25);
  float coc = uLens.y * abs(t - uLens.x);
  return max(pw * 0.8, coc);
}

// Floating dust motes catching the lamp (screen-space bokeh).
vec3 dustMotes(vec2 uv, float amount) {
  vec3 acc = vec3(0);
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float sc = 7.0 + fl * 5.0;
    vec2 q = uv * asp * sc + vec2(uT * (0.05 + fl * 0.03), -uT * (0.08 + 0.02 * fl)) + fl * 13.7;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash12(id + fl * 7.0);
    if (h > 0.82) {
      vec2 o = (hash22(id * 1.7 + fl) - 0.5) * 0.6;
      o += 0.12 * vec2(sin(uT * 0.7 + h * 30.0), cos(uT * 0.5 + h * 20.0));
      float r = 0.06 + 0.12 * fract(h * 17.0) + fl * 0.05;
      float d = length(f - o);
      float disc = smoothstep(r, r * 0.6, d) * (0.6 + 0.4 * smoothstep(r * 0.4, r, d));
      float tw = 0.6 + 0.4 * sin(uT * 2.0 + h * 50.0);
      acc += disc * tw * (0.35 - fl * 0.08);
    }
  }
  return acc * amount * uLampCol * 0.08;
}
