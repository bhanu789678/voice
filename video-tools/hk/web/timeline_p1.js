// Part 1: "None Went Back". Shot list cut to the voice-over (plan_p1.json), titles, camera effects.
import { GRADE_NIGHT, GRADE_INT, trailPoint, above, smooth, lerp, lerp3, shakeAt, mixG } from './scene.js';
import { ext, walker } from './ext_shots.js';
import { int, intProg } from './int_shots.js';

const tp = (s, h = 0, lat = 0) => { const [x, z] = trailPoint(s, lat); return above(x, z, h); };
const NIGHT = GRADE_NIGHT, INT = GRADE_INT;
const DREAD = { ...GRADE_INT, tint: 0.22, exposure: 1.1 };
const DREAD_EXT = { ...GRADE_NIGHT, tint: 0.16 };
const step = (t, t0) => (t >= t0 ? 1 : 0);
const off = (lt, at) => 1 - smooth((lt - at) / 0.08);   // a light switching off at shot time `at`

const maid = walker([-17, 18], [-4, 7], 1.0, 0);
const LAMP = [-0.5, 1.005, -0.18];

const list = [
  // 01 "Imagine finding footprints in the snow..."
  { d: 3.3, prog: 'hk_ext', grade: NIGHT, u: ext({ dur: 3.5, cam: [tp(23.6, 0.55, 0.5), tp(25.4, 0.5, 0.42)], ta: [tp(31, 0), tp(32.6, 0)], fov: 0.75, winL: [1, 0, 1, 0], smoke: 0.6, snow: 0.5 }) },
  // 02 "leading from the forest... to your house."
  { d: 2.85, prog: 'hk_ext', grade: NIGHT, u: ext({ dur: 3.0, cam: [above(30, 50, 4.5), above(27.5, 46.5, 8.5)], ta: [[0, 1, 4], [-3, 2.5, 4]], fov: 0.7, winL: [1, 0, 1, 0], smoke: 0.6, snow: 0.5 }) },
  // 03 "And none leading back."  (flash cut, reverse angle from the door)
  { d: 2.6, prog: 'hk_ext', grade: NIGHT, in: { type: 'flash', amt: 1.6 }, u: ext({ dur: 2.8, cam: [[-1.4, 1.45, 9.0], [-0.4, 1.4, 11.2]], ta: [[34, 4.5, 64], [34, 4.5, 64]], fov: 0.66, snow: 0.6, wind: 0.6 }) },
  // 04 "Germany. 1922. A lonely farm called Hinterkaifeck."
  { d: 3.0, prog: 'hk_ext', grade: NIGHT, in: { type: 'dip', dur: 0.4 }, u: ext({ dur: 3.4, cam: [[-62, 46, 82], [-50, 33, 64]], ta: [[0, 3, 0], [0, 3, 0]], fov: 0.72, winL: [1, 0, 1, 0], winU: [0, 0, 1, 0], smoke: 0.9, fog: 0.009, snow: 0.35 }) },
  { d: 3.25, prog: 'hk_ext', grade: NIGHT, u: ext({ dur: 3.4, cam: [[-5, 3.0, 36], [-5.5, 3.3, 28.5]], ta: [[-6, 6, 0], [-6.3, 6.4, 0]], fov: 0.8, winL: [1, 0, 1, 0], winU: [0, 0, 1, 0], smoke: 1.0, snow: 0.5 }) },
  // 05 "That night, the farmer heard footsteps."  (bedroom ceiling, dust shaken loose)
  { d: 2.75, prog: intProg(0), grade: INT, in: { type: 'dip', dur: 0.35 }, u: int({ mode: 0, dur: 3.0, cam: [[-1.4, 0.8, 1.45], [-1.4, 0.82, 1.3]], ta: [[0.2, 2.5, -0.5], [0.25, 2.5, -0.75]], fov: 0.9,
    L1: [-0.6, 0.77, 0.6, 3.0], anim: (lt) => [[1.2, 1.75, 2.3].reduce((a, t) => a + Math.max(0, Math.exp(-(lt - t) * 1.6)) * step(lt, t), 0.0), 0, 0, 0] }) },
  // 06 "Above him. In the attic."  (dark attic, moonlight through the tiles)
  { d: 2.1, prog: intProg(1), grade: INT, u: int({ mode: 1, dur: 2.4, cam: [[0.6, 1.45, 2.6], [0.4, 1.45, 1.9]], ta: [[-0.4, 1.1, -5], [-0.6, 1.1, -5]], fov: 0.85, win: [0, 0, 0, 1.6], anim2: [1.4, 0, 0, 0] }) },
  // 07 "He climbed up with a lantern."  (rising through the hatch)
  { d: 2.1, prog: intProg(1), grade: INT, u: int({ mode: 1, dur: 2.2, cam: (lt, k) => [0.85, lerp(0.15, 1.45, smooth(lt / 1.9)), 4.15], ta: (lt, k) => [0.9, lerp(0.6, 1.2, smooth(lt / 1.9)), -3], fov: 0.9,
    L1: (lt) => [1.1, lerp(0.0, 1.25, smooth(lt / 1.9)), 3.75, 2.6], win: [0, 0, 0, 0.7], anim2: [1, 0, 0, 0] }) },
  // "No one was there."  (lantern light swings across an empty attic, the draped sheet)
  { d: 2.1, prog: intProg(1), grade: INT, u: int({ mode: 1, dur: 2.4, cam: (lt, k) => [0.7, 1.5, 3.6 - 0.25 * k], ta: (lt, k) => [lerp(1.4, -1.0, k), 1.1, -3.5], fov: 0.85,
    L1: (lt) => [0.45 + 0.05 * Math.sin(lt * 3), 1.22, 3.3 - 0.1 * lt, 2.6], win: [0, 0, 0, 0.6], anim2: [1, 0, 0, 0] }) },
  // 08 "Days later, a newspaper appeared on the table..."
  { d: 2.85, prog: intProg(2), grade: INT, in: { type: 'dip', dur: 0.3 }, u: int({ mode: 2, dur: 3.0, cam: [[1.45, 1.5, 1.35], [1.2, 1.38, 1.1]], ta: [[0.1, 0.8, 0.0], [0.1, 0.8, 0.0]], fov: 0.7, L1: [...LAMP, 1.6], win: [0.8, 1.5, -3.0, 1], anim2: [1, 0, 1, 0] }) },
  { d: 2.75, prog: intProg(2), grade: INT, in: { type: 'cross', dur: 0.4 }, u: int({ mode: 2, dur: 3.0, cam: [[0.24, 1.05, 0.28], [0.2, 0.98, 0.2]], ta: [[0.08, 0.787, -0.12], [0.07, 0.787, -0.13]], fov: 0.6, L1: [...LAMP, 1.6], win: [0.8, 1.5, -3.0, 1], anim2: [1, 0, 1, 0] }) },
  // 09 "Then the house keys vanished."
  { d: 2.3, prog: intProg(3), grade: INT, u: int({ mode: 3, dur: 2.5, cam: [[-2.33, 1.62, 1.38], [-2.42, 1.58, 1.28]], ta: [[-2.95, 1.47, 1.02], [-2.95, 1.47, 1.0]], fov: 0.6, L1: [-2.3, 1.35, 1.7, 1.2], win: [0.8, 1.5, -3.0, 0.6], anim2: [1, 1, 0, 0] }) },
  // 10 "Their last maid had already quit. She said the house was haunted."
  { d: 2.25, prog: intProg(6), grade: INT, in: { type: 'dip', dur: 0.3 }, u: int({ mode: 6, dur: 2.5, cam: [[0.0, 1.5, 0.6], [0.0, 1.48, -0.3]], ta: [[0.0, 1.1, -7], [0.0, 1.1, -7]], fov: 0.8,
    L1: [0.55, 1.0, -3.4, 2.2], anim: (lt) => [0.15 + 0.9 * smooth((lt - 0.4) / 1.8), 0, 0, 0], anim2: [1, 0, 0, 0] }) },
  { d: 2.35, prog: 'hk_ext', grade: DREAD_EXT, u: ext({ dur: 2.6, cam: [above(9, 49.5, 2.0), above(8.6, 48.3, 2.0)], ta: [[-6, 3, 4], [-6, 3, 4]], fov: 0.6, winU: [0, 1, 0, 0], smoke: 0.5, snow: 0.6, hand: 2.2 }) },
  // 11 "On March 31st, a new maid arrived."  (a lantern crossing the snow)
  { d: 3.45, prog: 'hk_ext', grade: NIGHT, in: { type: 'dip', dur: 0.3 }, u: ext({ dur: 3.6, cam: [[-15.5, 1.7, 27.5], [-14.6, 1.65, 26.2]], ta: (lt) => { const f = maid(lt); return [f[0] + 0.8, 1.1, f[1]]; }, fov: 0.6, winL: [0, 1, 0, 0], snow: 0.7, figure: maid }) },
  // 12 "She unpacked. She went to bed."
  { d: 3.1, prog: intProg(4), grade: INT, u: int({ mode: 4, dur: 3.3, cam: [[1.45, 1.36, 2.0], [1.25, 1.3, 1.8]], ta: [[-1.1, 0.5, -0.5], [-1.15, 0.5, -0.6]], fov: 0.85, L1: [-1.45, 0.775, -1.6, 1.3], win: [0.5, 1.45, -2.5, 1], anim2: [1, 0, 1, 0] }) },
  // 13 "She never saw the morning."  (the candle goes out)
  { d: 2.3, prog: intProg(4), grade: DREAD, u: int({ mode: 4, dur: 2.4, cam: [[-1.0, 0.9, -1.05], [-1.06, 0.87, -1.12]], ta: [[-1.45, 0.75, -1.6], [-1.45, 0.76, -1.6]], fov: 0.55,
    L1: (lt) => [-1.45, 0.775, -1.6, 1.3 * off(lt, 1.75)], win: [0.5, 1.45, -2.5, 0.7], anim2: (lt) => [1, 0, off(lt, 1.75), 0] }) },
  // 14 "And neither did anyone else."  (the windows go dark one by one) + end card
  { d: 4.57, prog: 'hk_ext', grade: DREAD_EXT, in: { type: 'cut' }, u: ext({ dur: 4.6, cam: [[10, 7.5, 47], [8, 6.5, 40]], ta: [[-4, 3.5, 0], [-4, 3.5, 0]], fov: 0.72, smoke: 0.6, snow: 0.5, fog: 0.008,
    winL: (lt) => [off(lt, 0.45), off(lt, 1.9), 0, off(lt, 1.4)], winU: (lt) => [0, off(lt, 0.9), 0, 0] }) },
];
let t = 0;
export const SHOTS = list.map((s) => { const o = { prog: s.prog, grade: s.grade, uniforms: s.u, in: s.in, t0: t, t1: t + s.d }; t += s.d; return o; });
export const DURATION = 49.9667;
export const FRAMES = 1499;
SHOTS[SHOTS.length - 1].t1 = DURATION + 1;

export const TITLES = [
  { t0: 6.45, t1: 8.6, y: 400, main: 'NONE WENT BACK.', scrim: 0.55 },
  { t0: 9.0, t1: 12.9, y: 400, main: 'GERMANY • 1922', sub: 'HINTERKAIFECK FARM  ·  BAVARIA', scrim: 0.55 },
  { t0: 18.0, t1: 20.0, y: 400, main: 'IN THE ATTIC', scrim: 0.5 },
  { t0: 36.8, t1: 39.7, y: 400, main: 'MARCH 31, 1922', sub: 'ONE NIGHT LEFT', scrim: 0.5 },
];
export const LABEL = { t0: 2.0, t1: 1e9, text: 'DRAMATIZED RECONSTRUCTION' };
export const END = { t0: 47.75, y: 860, size: 150, main: 'PART 2', sub: "FOLLOW · DON'T MISS IT", arrow: true };

const PUNCH = [6.15, 15.0, 17.75, 43.1, 45.4];
const HITS = [[6.15, 1.0, 6], [16.2, 0.35, 9], [16.75, 0.4, 9], [17.3, 0.45, 9], [44.85, 0.7, 6], [47.4, 0.6, 5], [47.75, 0.9, 5]];
export function camFx(t) {
  let zoom = 1;
  for (const p of PUNCH) { const u = t - p; if (u >= 0 && u < 0.6) zoom += 0.07 * (1 - smooth(u / 0.45)); }
  zoom += 0.04 * smooth((t - 45.4) / 4.5);
  const [sx, sy, rot] = shakeAt(t, HITS);
  return { zoom, sx, sy, rot };
}
export function flash(t) { return 0; }
export function pictureFade(t) { return 1 - 0.62 * smooth((t - 47.55) / 0.7); }
