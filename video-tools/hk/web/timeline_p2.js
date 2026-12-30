// Part 2: "It Stayed". Shot list cut to the voice-over (plan_p2.json), titles, camera effects.
import { GRADE_NIGHT, GRADE_INT, GRADE_DAY, trailPoint, above, smooth, lerp, shakeAt } from './scene.js';
import { ext } from './ext_shots.js';
import { int, intProg } from './int_shots.js';

const tp = (s, h = 0, lat = 0) => { const [x, z] = trailPoint(s, lat); return above(x, z, h); };
const NIGHT = GRADE_NIGHT, INT = GRADE_INT, DAY = GRADE_DAY;
const DREAD = { ...GRADE_INT, tint: 0.22, exposure: 1.1 };
const DREAD_EXT = { ...GRADE_NIGHT, tint: 0.16 };
const LAMP = [-0.5, 1.005, -0.18];
const on = (lt, at) => smooth((lt - at) / 0.1);

const list = [
  // 01 "Footprints led to the farm. None led away."
  { d: 1.9, prog: 'hk_ext', grade: NIGHT, u: ext({ dur: 2.1, cam: [tp(40, 0.6, -0.6), tp(41.5, 0.55, -0.5)], ta: [tp(48, 0), tp(49.5, 0)], fov: 0.7, winL: [1, 0, 1, 0], smoke: 0.6, snow: 0.5 }) },
  { d: 2.0, prog: 'hk_ext', grade: NIGHT, u: ext({ dur: 2.2, cam: [[7.0, 1.4, 14.5], [6.2, 1.3, 13.5]], ta: [[-2.6, 0.6, 5.8], [-2.6, 0.65, 5.8]], fov: 0.6, winL: [0, 0, 0, 1], snow: 0.6 }) },
  // 02 "On the night of March 31st, 1922, all six people at Hinterkaifeck were killed."
  { d: 3.5, prog: 'hk_ext', grade: NIGHT, in: { type: 'dip', dur: 0.3 }, u: ext({ dur: 3.7, cam: [[14, 2.2, 30], [10.5, 2.0, 22]], ta: [[5, 2.2, 4], [5.5, 2.2, 4]], fov: 0.7, barn: 0.8, winL: [0, 0, 0, 0], smoke: 0.4, snow: 0.6, wind: 0.7 }) },
  { d: 3.55, prog: intProg(5), grade: DREAD, u: int({ mode: 5, dur: 3.8, cam: [[0.0, 0.5, -1.5], [0.3, 0.45, -0.6]], ta: [[1.3, 0.3, 6.0], [1.3, 0.3, 6.0]], fov: 0.8,
    L1: [0.9, 0.12, 2.2, 2.6], anim: [0, 1, 0, 0], anim2: [1.4, 0, 0, 0] }) },
  // 03 "One by one."
  { d: 1.5, prog: intProg(6), grade: DREAD, in: { type: 'flash', amt: 1.2 }, u: int({ mode: 6, dur: 1.6, cam: [[0.25, 1.4, -1.0], [0.2, 1.38, -1.4]], ta: [[0.0, 1.0, -7], [0.0, 1.0, -7]], fov: 0.75,
    L1: [0.55, 1.0, -3.4, 2.4], L2: [0.0, 1.0, -8.6, 0.5], anim: (lt) => [0.25 + 0.2 * smooth(lt / 1.2), 0, 0, 0], anim2: [1, 0, 0, 0] }) },
  // 04 "The youngest was two years old."
  { d: 2.55, prog: intProg(7), grade: INT, in: { type: 'dip', dur: 0.3 }, u: int({ mode: 7, dur: 2.8, cam: [[0.95, 1.25, 1.6], [0.75, 1.15, 1.25]], ta: [[0.0, 0.4, -0.3], [0.0, 0.4, -0.3]], fov: 0.8,
    win: [0.5, 1.45, -2.5, 1.2], anim: [0, 0.07, 0, 0], anim2: [1.2, 0, 0, 0] }) },
  // 05 "But the murders weren't the most terrifying part."
  { d: 3.6, prog: 'hk_ext', grade: DREAD_EXT, in: { type: 'dip', dur: 0.4 }, u: ext({ dur: 3.8, cam: [[-8, 1.8, 40], [-7, 1.9, 31]], ta: [[-7, 3.5, 0], [-7, 3.8, 0]], fov: 0.7, smoke: 0.0, snow: 0.4, fog: 0.012 }) },
  // 06 "For days afterward, smoke rose from the chimney."  (grey daylight)
  { d: 3.45, prog: 'hk_ext', grade: DAY, in: { type: 'flash', amt: 0.8 }, u: ext({ dur: 3.6, light: 2, cam: [[-16, 6.5, 30], [-15, 7.2, 26]], ta: [[-8, 12.5, 1], [-7.5, 13.2, 1]], fov: 0.62, smoke: 1.2, snow: 0.2, fog: 0.004, moon: 0, trail: 0 }) },
  // 07 "The cattle were fed."
  { d: 2.05, prog: intProg(5), grade: INT, u: int({ mode: 5, dur: 2.3, cam: [[0.6, 1.9, 6.8], [0.5, 1.8, 5.6]], ta: [[0.0, 0.8, -6.0], [0.0, 0.8, -6.0]], fov: 0.62, L1: [0.9, 2.0, -4.4, 4.0], anim: [1, 0, 0, 0], anim2: [1, 0, 0, 0] }) },
  // 08 "Someone ate the bread in the kitchen."
  { d: 2.5, prog: intProg(2), grade: INT, u: int({ mode: 2, dur: 2.7, cam: [[-0.15, 1.2, 0.5], [-0.05, 1.12, 0.38]], ta: [[0.5, 0.8, -0.24], [0.52, 0.8, -0.24]], fov: 0.75, L1: [...LAMP, 1.6], win: [0.8, 1.5, -3.0, 1], anim: [0, 0, 1, 0], anim2: [1, 0, 1, 0] }) },
  // 09 "Whoever did it... didn't run."
  { d: 2.7, prog: 'hk_ext', grade: DREAD_EXT, u: ext({ dur: 2.9, cam: [above(-20, 49.5, 1.9), above(-19.6, 48.6, 1.9)], ta: [[-9, 2.6, 4], [-9, 2.6, 4]], fov: 0.55, winL: [0, 1, 0, 0], smoke: 0.7, snow: 0.6, hand: 2.2, flicker: 1.0 }) },
  // 10 "They stayed. Inside the house. With the bodies."
  { d: 4.2, prog: intProg(6), grade: DREAD, u: int({ mode: 6, dur: 4.4, cam: [[0.0, 1.5, 0.7], [0.0, 1.47, -0.6]], ta: [[0.2, 1.1, -7], [0.25, 1.1, -7]], fov: 0.8,
    L2: [0.0, 1.0, -8.6, 0.45], L1: (lt) => [0.6, 1.0, -3.4, 2.2 * (1 - 0.85 * Math.exp(-Math.pow((lt - 2.1) / 0.25, 2)))], anim: [0.15, 0, 0, 0], anim2: [1.2, 0, 0, 0] }) },
  // 11 "When neighbors finally went inside... the farm was silent."  (grey day, the door)
  { d: 4.4, prog: 'hk_ext', grade: DAY, in: { type: 'dip', dur: 0.5 }, u: ext({ dur: 4.6, light: 2, cam: [[-3.0, 1.65, 16], [-2.8, 1.6, 9.5]], ta: [[-2.6, 1.3, 4.5], [-2.6, 1.2, 4.5]], fov: 0.7, smoke: 0.0, snow: 0.25, fog: 0.005, moon: 0, age: 1 }) },
  // 12 "More than 100 suspects. No arrests. Ever."
  { d: 4.7, prog: intProg(8), grade: INT, in: { type: 'dip', dur: 0.4 }, u: int({ mode: 8, dur: 4.9, cam: [[0.42, 1.38, 0.85], [0.25, 1.15, 0.5]], ta: [[0.05, 0.78, 0.0], [0.0, 0.78, -0.02]], fov: 0.72, L1: [-0.46, 1.1, -0.13, 1.5], anim: [0, 0, 0, 1], tex: 'files', anim2: [1, 0, 0, 0] }) },
  // 13 "So who was living at Hinterkaifeck?"
  { d: 2.5, prog: 'hk_ext', grade: DREAD_EXT, in: { type: 'dip', dur: 0.4 }, u: ext({ dur: 2.7, cam: [[18, 6, 46], [16, 5.6, 41]], ta: [[-4, 3.5, 0], [-4, 3.5, 0]], fov: 0.7, smoke: 0.5, snow: 0.5, fog: 0.012,
    winL: (lt) => [0, 0, on(lt, 1.2) * (0.7 + 0.3 * Math.sin(lt * 17)), 0] }) },
  // 14 "And where did they go?"  (backing away into the trees, someone watching)
  { d: 4.17, prog: 'hk_ext', grade: DREAD_EXT, u: ext({ dur: 4.3, cam: [above(4, 48.5, 1.8), above(5.2, 51.5, 1.85)], ta: [[-4, 3, 2], [-4, 3, 2]], fov: 0.62, winL: [0, 0, 1, 0], smoke: 0.5, snow: 0.6, hand: 1.8, fog: 0.009 }) },
];
let t = 0;
export const SHOTS = list.map((s) => { const o = { prog: s.prog, grade: s.grade, uniforms: s.u, in: s.in, t0: t, t1: t + s.d }; t += s.d; return o; });
export const DURATION = 49.2667;
export const FRAMES = 1478;
SHOTS[SHOTS.length - 1].t1 = DURATION + 1;

export const TITLES = [
  { t0: 0.2, t1: 2.2, y: 400, main: 'PART 2', scrim: 0.5 },
  { t0: 4.3, t1: 7.2, y: 400, main: 'MARCH 31, 1922', scrim: 0.55 },
  { t0: 9.0, t1: 10.9, y: 400, main: 'SIX VICTIMS', scrim: 0.5 },
  { t0: 19.0, t1: 21.9, y: 400, main: 'SMOKE FROM', main2: 'THE CHIMNEY', d2: 0.5, scrim: 0.6 },
  { t0: 30.0, t1: 33.3, y: 400, main: 'IT STAYED.', scrim: 0.5 },
  { t0: 38.3, t1: 42.4, y: 400, main: '100+ SUSPECTS', sub: 'NO ARRESTS. EVER.', scrim: 0.55 },
];
export const LABEL = { t0: 2.0, t1: 1e9, text: 'DRAMATIZED RECONSTRUCTION' };
export const END = { t0: 47.0, y: 860, size: 140, main: 'WHO', main2: 'WAS IT?', sub: 'COMMENT YOUR THEORY' };

const PUNCH = [3.9, 10.95, 15.0, 29.3, 42.6];
const HITS = [[10.35, 1.0, 6], [11.1, 0.4, 8], [11.75, 0.45, 8], [32.4, 0.6, 6], [41.3, 0.5, 7], [47.0, 0.9, 5]];
export function camFx(t) {
  let zoom = 1;
  for (const p of PUNCH) { const u = t - p; if (u >= 0 && u < 0.6) zoom += 0.07 * (1 - smooth(u / 0.45)); }
  zoom += 0.035 * smooth((t - 45.1) / 4.0);
  const [sx, sy, rot] = shakeAt(t, HITS);
  return { zoom, sx, sy, rot };
}
export function flash() { return 0; }
export function pictureFade(t) { return 1 - 0.62 * smooth((t - 46.9) / 0.7); }
