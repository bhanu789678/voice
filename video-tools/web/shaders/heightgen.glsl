// Generates the Isdalen heightmap (meters) once, into an R32F texture.
#include "terrain_common.glsl"

float ridgedFbm(vec2 p) {
  float s = 0.0, a = 0.5, w = 1.0;
  for (int i = 0; i < 9; i++) {
    float n = 1.0 - abs(gnoise(p) * 1.55);
    n = n * n;
    s += a * n * w;
    w = clamp(n * 1.7, 0.0, 1.0);
    p = ROT2 * p * 2.05 + vec2(5.3, 1.7);
    a *= 0.5;
  }
  return s;
}

float heightFn(vec2 p) {
  // domain warp for organic, non-repeating shapes
  vec2 wp = p + vec2(gnoise(p * 0.0012), gnoise(p * 0.0012 + 7.3)) * 220.0;
  float z = p.y;
  float c = valleyCenter(z);
  float u = p.x - c;
  float lz = lakeZone(z);
  float hw = mix(40.0, 165.0, lz);
  // spurs: the walls step in and out along the valley
  float sideSeed = u > 0.0 ? 3.0 : 9.0;
  float spur = gnoise(vec2(z * 0.0021, sideSeed)) * 150.0 + gnoise(vec2(z * 0.006, sideSeed + 2.0)) * 50.0;
  float d = max(abs(u) - hw - spur * smoothstep(hw, hw + 220.0, abs(u)), 0.0);
  float east = smoothstep(-250.0, 250.0, u);
  float ridgeH = mix(430.0, 610.0, east) * (0.85 + 0.35 * gnoise(vec2(z * 0.0009, east * 4.0)));
  float scale = mix(360.0, 250.0, east);
  float w = 1.0 - exp(-pow(d / scale, 1.6));
  float m = 0.72 + 0.5 * fbm(wp * 0.0006 + 3.0, 4);
  float r = ridgedFbm(wp * 0.0017 + 0.3);
  float floorH = mix(24.0 + 0.03 * z, 0.0, lz);
  float h = floorH + ridgeH * w * m + (r - 0.42) * 190.0 * (0.12 + w);
  // rock outcrops and knobs at 60-150 m scale on the walls
  float knobs = ridgedFbm(wp * 0.008 + 11.0);
  h += (knobs - 0.4) * 40.0 * w * (1.0 - w * 0.5);
  // downslope gullies on the valley walls
  float g = abs(gnoise(vec2(p.x * 0.0022, p.y * 0.011) + gnoise(p * 0.004) * 0.8));
  h += (pow(g, 0.7) - 0.33) * 26.0 * w * (1.0 - w) * 4.0 * (0.5 + fbm(p * 0.002, 2));
  // boulders / moraine bumps on the floor and lower slopes
  h += (fbm(p * 0.025, 5) - 0.5) * 7.0 * (1.0 - w * 0.6);
  return h;
}

void main() {
  vec2 xz = TMIN + vUV * TSIZE;
  fragColor = vec4(heightFn(xz), 0.0, 0.0, 1.0);
}
