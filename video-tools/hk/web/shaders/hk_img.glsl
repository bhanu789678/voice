// Animated AI still: zoom / pan / roll, 2.5D depth movement from a simple depth guess, falling snow,
// floating dust, drifting fog, flickering and switching lights.  Output is linear light for the grade.
uniform sampler2D uImg;
// uA: zoom, pan x, pan y (UV), roll (rad)
// uB: truck x, truck y (UV, scaled by nearness), dolly (extra zoom on near parts), depth mode
//     depth modes: 0 flat, 1 ground (bottom of frame near), 2 tunnel (edges near), 3 centre near
// uC: snow, dust, fog, wind (snow drift sideways)
// uD: light pool centre x, y (image UV), radius, flicker (multiplier - 1, already animated)
// uE: lights on (1 on, 0 off), exposure gain, band x0, band x1
uniform vec4 uE;
uniform vec4 uWin;   // per-band light factor across [band x0, band x1] (4 bands), for windows going dark one by one
uniform vec4 uW;     // rising smoke warp: x, y, radius, amount (image UV)
uniform vec4 uF;     // moving warm light: x, y, radius, strength (lantern swing, light under a door)

float nearness(vec2 uv, float mode) {
  if (mode < 0.5) return 0.0;
  if (mode < 1.5) return smoothstep(0.62, 0.0, uv.y);
  vec2 q = (uv - 0.5) * vec2(0.5625, 1.0);
  if (mode < 2.5) return smoothstep(0.08, 0.5, length(q));
  return smoothstep(0.45, 0.05, length(q));
}

// one layer of falling flakes in screen space; returns coverage
float flakes(vec2 p, float cell, float speed, float size, float t, float wind, float seed) {
  vec2 q = p / cell;
  q.y += t * speed / cell;
  q.x += t * wind / cell + 0.35 * sin(q.y * 0.7 + seed);
  vec2 id = floor(q), f = fract(q) - 0.5;
  vec3 h = hash32(id + seed * 13.1);
  if (h.z > 0.55) return 0.0;
  vec2 o = (h.xy - 0.5) * 0.7;
  o.x += 0.12 * sin(t * (1.0 + h.z * 2.0) + h.x * 6.28);
  float d = length((f - o) * cell);
  float r = size * (0.6 + 0.8 * h.y);
  return smoothstep(r, r * 0.25, d) * (0.5 + 0.5 * h.x);
}

void main() {
  vec2 sp = vUV;                                   // screen UV (0..1, y up)
  vec2 c = sp - 0.5;
  c.x *= uRes.x / uRes.y;
  c = rot(uA.w) * c;
  c.x /= uRes.x / uRes.y;
  vec2 uv = c / uA.x + 0.5 + uA.yz;
  // depth movement: near parts slide and grow more than far parts
  float n = nearness(uv, uB.w);
  uv = (uv - 0.5) / (1.0 + uB.z * n) + 0.5 + uB.xy * n;
  if (uW.w > 0.0) {
    float m = exp(-pow(length((uv - uW.xy) * vec2(0.5625, 1.0)) / uW.z, 2.0));
    vec2 q = uv * vec2(9.0, 6.0) - vec2(0.0, uG * 0.9);
    uv += uW.w * m * (vec2(fbm(q, 3), fbm(q + 5.2, 3)) - 0.5) * vec2(1.0, 0.6);
  }
  vec3 col = texture(uImg, uv).rgb;                // sRGB texture: already linear here
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));

  // practical lights: warm bright pixels (windows, lanterns, candles) plus an optional light pool
  float warm = smoothstep(0.015, 0.12, col.r - col.b) * smoothstep(0.03, 0.3, lum);
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  float pool = uD.z > 0.0 ? exp(-pow(length((uv - uD.xy) * asp) / uD.z, 2.0)) : 0.0;
  float lightMask = max(warm, pool * 0.85);
  float band = 1.0;
  if (uE.w > uE.z) {
    float bx = clamp((uv.x - uE.z) / (uE.w - uE.z), 0.0, 0.999) * 4.0;
    float i = floor(bx);
    band = i < 0.5 ? uWin.x : i < 1.5 ? uWin.y : i < 2.5 ? uWin.z : uWin.w;
  }
  float on = uE.x * band;
  vec3 dark = min(vec3(lum) * vec3(0.05, 0.06, 0.08), vec3(0.004, 0.005, 0.007));
  float offMask = max(warm, pool) * max(warm, pool);
  col = mix(col, dark, max(lightMask, offMask) * (1.0 - on));
  col *= mix(0.45, 1.0, uE.x);   // the whole room dims when the main light goes out
  col *= 1.0 + uD.w * lightMask * on;
  if (uF.w != 0.0) {
    float m = exp(-pow(length((uv - uF.xy) * asp) / uF.z, 2.0));
    col *= 1.0 + uF.w * m;
    col += uF.w * m * m * vec3(0.06, 0.035, 0.012);
  }
  col *= uE.y;

  // drifting ground fog / haze
  if (uC.z > 0.0) {
    vec2 fp = vec2(sp.x * 2.2 + uG * 0.05, sp.y * 3.5);
    float fg = fbm(fp + vec2(fbm(fp * 0.7 - uG * 0.03, 3), 0.0), 4);
    float hgt = smoothstep(0.75, 0.15, sp.y);
    col = mix(col, vec3(0.055, 0.065, 0.085) * (0.6 + fg), uC.z * hgt * smoothstep(0.3, 0.8, fg));
  }

  vec2 px = sp * uRes;
  // snow: three depths, near flakes are big, soft and fast
  if (uC.x > 0.0) {
    float s = flakes(px, 46.0, 70.0, 2.2, uG, uC.w * 40.0, 1.0) * 0.55
            + flakes(px, 90.0, 140.0, 4.0, uG, uC.w * 70.0, 2.0) * 0.8
            + flakes(px, 210.0, 300.0, 8.5, uG, uC.w * 120.0, 3.0) * 0.55;
    col += s * uC.x * vec3(0.55, 0.6, 0.68);
  }
  // dust motes, lit only where the picture is lit
  if (uC.y > 0.0) {
    vec3 env = textureLod(uImg, uv, 6.0).rgb;
    float el = dot(env, vec3(0.3, 0.6, 0.1));
    float d = flakes(px + vec2(0, uG * 50.0), 70.0, -9.0, 1.6, uG, 6.0, 7.0)
            + flakes(px, 140.0, -5.0, 2.8, uG, -4.0, 9.0) * 0.7;
    col += d * uC.y * (0.15 + 4.0 * el) * vec3(1.0, 0.85, 0.65) * 0.5;
  }
  fragColor = vec4(max(col, 0.0), 1.0);
}
