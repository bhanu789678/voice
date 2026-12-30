// Aerial view of a fog-filled Norwegian valley in late autumn.
#include "terrain_common.glsl"

uniform sampler2D uHeight;   // R32F heightmap
uniform sampler2D uHBlur;    // blurred heightmap (cavity / AO)
uniform vec3 uCamPos;
uniform vec3 uCamTa;
uniform float uFov;
// uA: x fog density mul, y fog top (m), z cloud base (m), w whiteout 0..1
// uB: xyz wind offset (noise space), w roll

const vec3 SUN = normalize(vec3(-0.35, 0.22, 0.91));
const vec3 SKY_ZEN = vec3(0.34, 0.39, 0.45);
const vec3 SKY_HOR = vec3(0.60, 0.64, 0.68);
const vec3 FOG_COL = vec3(0.50, 0.545, 0.585);

float terrainH(vec2 xz) { return texture(uHeight, (xz - TMIN) / TSIZE).r; }
float terrainHB(vec2 xz) { return texture(uHBlur, (xz - TMIN) / TSIZE).r; }

vec3 skyColor(vec3 rd) {
  float h = smoothstep(-0.1, 0.7, rd.y);
  vec3 c = mix(SKY_HOR, SKY_ZEN, h);
  float s = max(dot(rd, SUN), 0.0);
  c += vec3(0.95, 0.88, 0.78) * (pow(s, 6.0) * 0.22 + pow(s, 40.0) * 0.25);
  return c;
}

float fogDensity(vec3 p, float n) {
  float y = p.y;
  float fogTop = uA.y;
  // fog river: dense banks hugging the valley floor and lake, ragged top
  float top = fogTop + (n - 0.45) * 160.0;
  float river = smoothstep(top, top - 70.0, y);
  float banks = smoothstep(0.36 + uC.z, 0.62 + uC.z, n);
  float d = river * banks * uC.x;
  // torn wisps drifting across the slopes at mid height
  float mid = smoothstep(fogTop - 20.0, fogTop + 60.0, y) * smoothstep(fogTop + 260.0, fogTop + 120.0, y);
  d += mid * smoothstep(0.58 + uC.z, 0.80 + uC.z, n) * uC.y;
  // faint overall haze
  d += 0.00007;
  // low cloud deck hiding the summits
  float cb = uA.z;
  float cloud = smoothstep(cb - 50.0, cb + 140.0, y + (n - 0.5) * 200.0);
  d += cloud * 0.012;
  return d * uA.x;
}

void main() {
  vec3 fwd;
  vec3 ro = uCamPos;
  vec3 rd = camRay(ro, uCamTa, uB.w, uFov, vUV, fwd);

  // ---------------- terrain ray march
  float tmax = 5200.0;
  float t = 2.0, lt = t, ld = 1e3;
  float tHit = -1.0;
  for (int i = 0; i < 190; i++) {
    vec3 p = ro + rd * t;
    float d = p.y - terrainH(p.xz);
    if (d < 0.0015 * t) {
      tHit = lt + (t - lt) * ld / max(ld - d, 1e-4);
      break;
    }
    lt = t; ld = d;
    t += max(d * 0.38, 0.6 + t * 0.0016);
    if (t > tmax) break;
  }
  // lake surface
  float tLake = rd.y < 0.0 ? (LAKE_LEVEL - ro.y) / rd.y : -1.0;
  bool water = false;
  if (tLake > 0.0 && (tHit < 0.0 || tLake < tHit)) {
    vec3 pl = ro + rd * tLake;
    if (terrainH(pl.xz) < LAKE_LEVEL) { tHit = tLake; water = true; }
  }

  vec3 col;
  float tEnd;
  if (tHit > 0.0) {
    vec3 p = ro + rd * tHit;
    tEnd = tHit;
    if (water) {
      // dark lake mirroring the valley walls (coarse reflected ray march)
      vec2 rip = vec2(fbm(p.xz * 0.09 + uT * 0.12, 3), fbm(p.xz * 0.09 - uT * 0.10 + 9.0, 3)) - 0.5;
      vec3 n = normalize(vec3(rip.x * 0.035, 1.0, rip.y * 0.035));
      vec3 rr = reflect(rd, n);
      float tr = 3.0;
      bool rhit = false;
      vec3 rp = p;
      for (int i = 0; i < 72; i++) {
        rp = p + rr * tr;
        float d = rp.y - terrainH(rp.xz);
        if (d < 0.6) { rhit = true; break; }
        tr += max(d * 0.5, 2.0 + tr * 0.012);
        if (tr > 2600.0 || rp.y > uA.z + 60.0) break;
      }
      vec3 refl = skyColor(rr) * 0.95;
      if (rhit) {
        vec3 terr = vec3(0.055, 0.058, 0.062) * (0.7 + 0.8 * smoothstep(250.0, 520.0, rp.y));
        refl = mix(terr, FOG_COL * 0.92, 1.0 - exp(-tr * 0.0011));
      } else if (rp.y > uA.z - 40.0) {
        refl = FOG_COL * 1.02;
      }
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
      col = mix(vec3(0.010, 0.013, 0.015), refl, clamp(fres * 1.6 + 0.06, 0.0, 1.0));
      // shoreline foam/wet stones
      float shore = smoothstep(LAKE_LEVEL - 1.2, LAKE_LEVEL + 0.2, terrainH(p.xz));
      col = mix(col, vec3(0.06, 0.062, 0.064), shore * 0.6);
    } else {
      float e = 2.2;
      float hc = terrainH(p.xz);
      vec3 n = normalize(vec3(terrainH(p.xz - vec2(e, 0)) - terrainH(p.xz + vec2(e, 0)), 2.0 * e,
                              terrainH(p.xz - vec2(0, e)) - terrainH(p.xz + vec2(0, e))));
      // detail bump (fades with distance)
      float fade = 1.0 - smoothstep(400.0, 1800.0, tHit);
      vec2 q = p.xz * 0.11;
      float b0 = fbm(q, 4);
      float bx = fbm(q + vec2(0.35, 0.0), 4), bz = fbm(q + vec2(0.0, 0.35), 4);
      n = normalize(n + vec3(b0 - bx, 0.0, b0 - bz) * 1.6 * fade);
      float slope = 1.0 - n.y;
      float hb = terrainHB(p.xz);
      float cav = clamp(0.78 + (hc - hb) * 0.0045, 0.35, 1.15);
      // local curvature: darken gullies, lift ridges and rock edges
      float ce = 9.0;
      float curv = (terrainH(p.xz + vec2(ce, 0)) + terrainH(p.xz - vec2(ce, 0)) + terrainH(p.xz + vec2(0, ce)) + terrainH(p.xz - vec2(0, ce)) - 4.0 * hc) / ce;
      cav *= clamp(1.0 - curv * 0.22, 0.55, 1.25);
      float vc = valleyCenter(p.z);
      float u = p.x - vc;

      // materials: late-November Vestland — dead bracken, heather, wet rock, bare birch
      float nA = fbm(p.xz * 0.012, 4);
      float nB = fbm(p.xz * 0.05 + 4.0, 4);
      float nC = vnoise(p.xz * 0.6);
      float nD = fbm(p.xz * 0.004 + 9.0, 3);
      vec3 bracken = mix(vec3(0.15, 0.095, 0.055), vec3(0.19, 0.125, 0.07), nB);
      vec3 heather = mix(vec3(0.075, 0.058, 0.052), vec3(0.10, 0.08, 0.065), nC);
      vec3 grass = mix(vec3(0.085, 0.09, 0.05), vec3(0.12, 0.11, 0.065), nA);
      vec3 veg = mix(heather, bracken, smoothstep(0.40, 0.62, nD + (nB - 0.5) * 0.3));
      veg = mix(veg, grass, smoothstep(0.5, 0.75, nA) * smoothstep(200.0, 40.0, p.y) * 0.8);
      vec3 rockC = mix(vec3(0.075, 0.08, 0.085), vec3(0.15, 0.152, 0.155), nB * 0.8 + nC * 0.2);
      // gneiss strata on exposed faces
      float strata = smoothstep(0.3, 0.7, fract(p.y / 11.0 + fbm(p.xz * 0.02, 3) * 2.5));
      rockC *= 0.92 + 0.14 * strata;
      float rockM = smoothstep(0.30, 0.52, slope + (nA - 0.5) * 0.25);
      // scree fans below the cliffs, broken into individual boulders up close
      float scree = smoothstep(0.16, 0.30, slope) * (1.0 - rockM) * smoothstep(0.45, 0.7, nB);
      vec3 bw = worley(p.xz * 0.45);
      float boulder = smoothstep(0.42, 0.2, bw.x) * step(bw.z, 0.55);
      vec3 alb = mix(veg, rockC, rockM);
      alb = mix(alb, vec3(0.12, 0.125, 0.13) * (0.75 + 0.5 * bw.z), scree * mix(0.35, 0.95, boulder));
      // woods on the lower slopes: individual crowns (bare birch + a few pines)
      float treeDen = smoothstep(0.42, 0.62, fbm(p.xz * 0.016 + 2.0, 4)) * smoothstep(0.48, 0.2, slope) * smoothstep(300.0, 140.0, p.y) * (1.0 - lakeZone(p.z) * step(p.y, LAKE_LEVEL + 3.0));
      float fadeT = 1.0 - smoothstep(700.0, 1600.0, tHit);
      vec3 tw = worley(p.xz / 5.0);
      float present = step(tw.z, treeDen * 0.95);
      float crown = smoothstep(0.46, 0.22, tw.x) * present;
      float pine = step(0.78, fract(tw.z * 13.7));
      vec3 crownC = mix(vec3(0.070, 0.050, 0.050), vec3(0.020, 0.034, 0.026), pine) * (0.8 + 0.4 * fract(tw.z * 31.0));
      float ring = smoothstep(0.75, 0.42, tw.x) * present * (1.0 - crown);
      alb *= 1.0 - 0.45 * ring * fadeT;
      alb = mix(alb, crownC, crown * fadeT);
      alb = mix(alb, mix(alb, vec3(0.05, 0.042, 0.04), 0.7), treeDen * (1.0 - fadeT));
      // frost / first snow on the high ground
      float snow = smoothstep(370.0, 470.0, p.y + (nA - 0.5) * 140.0) * smoothstep(0.55, 0.25, slope);
      alb = mix(alb, vec3(0.50, 0.53, 0.57) * (0.85 + 0.3 * nC), snow * 0.9);
      // small stream along the valley floor
      float soff = 7.0 * sin(p.z * 0.011 + 1.0) + 3.0 * sin(p.z * 0.037) + (fbm(p.zz * 0.02, 3) - 0.5) * 14.0;
      float sw = 0.7 + 1.1 * fbm(vec2(p.z * 0.01, 3.0), 3);
      float stream = smoothstep(sw, sw * 0.35, abs(u - soff)) * smoothstep(0.25, 0.5, vnoise(vec2(p.z * 0.05, 1.0)))
                   * (1.0 - lakeZone(p.z)) * step(p.y, 50.0 + 0.03 * p.z) * (1.0 - smoothstep(350.0, 900.0, tHit));
      // wet darkening near the floor
      alb *= mix(1.0, 0.75, smoothstep(40.0, 0.0, p.y - (24.0 + 0.03 * p.z)));

      float diff = max(dot(n, SUN), 0.0);
      float amb = 0.55 + 0.45 * n.y;
      vec3 light = SKY_ZEN * 1.55 * amb * cav + vec3(1.0, 0.93, 0.84) * diff * 0.45 * cav;
      col = alb * light;
      col = mix(col, vec3(0.06, 0.068, 0.076), stream * 0.45);
    }
  } else {
    tEnd = 3000.0;
    col = skyColor(rd);
  }

  // ---------------- volumetric fog & low cloud
  const int NS = 34;
  float trans = 1.0;
  vec3 scat = vec3(0.0);
  float tv = min(tEnd, 3000.0);
  float prev = 0.0;
  float jit = hash12(gl_FragCoord.xy) * 0.35;
  for (int i = 0; i < NS; i++) {
    float f = (float(i) + 0.5 + jit) / float(NS);
    float ti = tv * f * f;
    float dt = ti - prev;
    prev = ti;
    vec3 p = ro + rd * ti;
    vec3 q = p * vec3(0.0042, 0.0075, 0.0042) + uB.xyz;
    float n = fbm3(q, 3);
    float dens = fogDensity(p, n);
    if (dens > 1e-5) {
      float a = exp(-dens * dt);
      float hgt = smoothstep(0.0, 450.0, p.y);
      vec3 fc = FOG_COL * (0.72 + 0.38 * hgt) * (0.9 + 0.2 * n);
      float ph = pow(max(dot(rd, SUN), 0.0), 5.0);
      fc += vec3(0.9, 0.85, 0.76) * ph * 0.22;
      scat += trans * (1.0 - a) * fc;
      trans *= a;
      if (trans < 0.01) break;
    }
  }
  col = col * trans + scat;
  // distance haze
  float haze = 1.0 - exp(-tEnd * 0.00016);
  col = mix(col, FOG_COL * 0.92, haze * 0.8);
  // whiteout used for the ending
  col = mix(col, FOG_COL * 1.05, uA.w);
  fragColor = vec4(col, tEnd);
}
