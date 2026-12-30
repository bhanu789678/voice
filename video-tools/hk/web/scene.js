// Shared helpers for the Hinterkaifeck timelines: camera math, terrain height (matches hk_ext.glsl), grades.
export const lerp = (a, b, k) => a + (b - a) * k;
export const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const glide = (x) => { x = clamp01(x); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
export const mixG = (k) => 0.45 * clamp01(k) + 0.55 * glide(k);
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function ground(x, z) {
  let h = 0.7 * Math.sin(x * 0.031 + 1.3) * Math.sin(z * 0.027 + 0.4) + 0.4 * Math.sin(x * 0.053 - z * 0.041 + 2.0);
  h += 4.0 * ss(40, 120, z) + 6.0 * ss(-40, -160, z) + 3.0 * ss(60, 160, Math.abs(x));
  const yard = ss(26, 10, Math.hypot((x - 2) * 0.6, z));
  return h * (1 - yard);
}
export const TRAIL_A = [34, 64], TRAIL_B = [-3, 5.7];
export function trailPoint(s, lat = 0) {
  const dx = TRAIL_B[0] - TRAIL_A[0], dz = TRAIL_B[1] - TRAIL_A[1], L = Math.hypot(dx, dz);
  const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
  const wob = 0.9 * Math.sin(s * 0.09) + 0.35 * Math.sin(s * 0.23 + 1.7);
  return [TRAIL_A[0] + ux * s + nx * (wob + lat), TRAIL_A[1] + uz * s + nz * (wob + lat)];
}
export const TRAIL_LEN = Math.hypot(TRAIL_B[0] - TRAIL_A[0], TRAIL_B[1] - TRAIL_A[1]);
// point at height h above the snow
export const above = (x, z, h) => [x, ground(x, z) + h, z];
// handheld drift: smooth small offsets (metres) from layered sines
export function hand(t, amt = 1, seed = 0) {
  return [
    amt * (0.012 * Math.sin(t * 1.3 + seed) + 0.007 * Math.sin(t * 2.9 + seed * 2.1)),
    amt * (0.010 * Math.sin(t * 1.7 + seed * 1.3) + 0.005 * Math.sin(t * 3.7 + seed)),
    amt * (0.008 * Math.sin(t * 1.1 + seed * 0.7)),
  ];
}
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const GRADE_NIGHT = { exposure: 1.25, bloom: 0.22, grain: 0.022, vignette: 0.95, sat: 0.7, warmth: 0.15, contrast: 1.1, ca: 0.0012, lift: 0.028, knee: 0.55, cool: 0.7, sharpen: 0.6, tint: 0 };
export const GRADE_INT = { exposure: 1.2, bloom: 0.26, grain: 0.024, vignette: 1.05, sat: 0.72, warmth: 0.35, contrast: 1.1, ca: 0.0012, lift: 0.022, knee: 0.5, cool: 0.45, sharpen: 0.6, tint: 0 };
export const GRADE_DAY = { exposure: 0.78, bloom: 0.12, grain: 0.022, vignette: 0.85, sat: 0.55, warmth: 0.05, contrast: 1.08, ca: 0.0012, lift: 0.03, knee: 0.7, cool: 0.6, sharpen: 0.6, tint: 0 };

// shake bursts: [time, strength, decay]; returns screen offset / roll
export function shakeAt(t, hits) {
  let sx = 0, sy = 0, r = 0;
  for (const [t0, a, dec] of hits) {
    const u = t - t0;
    if (u < 0 || u > 1.5) continue;
    const e = a * Math.exp(-u * (dec || 7));
    sx += e * 0.012 * Math.sin(u * 61 + t0); sy += e * 0.01 * Math.sin(u * 53 + 1.3 * t0); r += e * 0.012 * Math.sin(u * 47);
  }
  return [sx, sy, r];
}
