// Part 1: "None Went Back". Animated AI stills (img/p1_*.jpg, hk_img.glsl) cut to the voice-over (plan_p1.json).
// Shot lengths, transitions, titles and camera hits are the same as the procedural version (git history).
import { GRADE_NIGHT, GRADE_INT, smooth, shakeAt } from './scene.js';
import { img } from './img_shots.js';

const IMG = { bloom: 0.1, knee: 0.8, sharpen: 0.3, grain: 0.03, ca: 0.0008 };
const NIGHT = { ...GRADE_NIGHT, ...IMG, exposure: 1.15, sat: 0.8, cool: 0.45 };
const INT = { ...GRADE_INT, ...IMG, exposure: 1.3, sat: 0.85, cool: 0.3, warmth: 0.25 };
const DREAD = { ...INT, tint: 0.2, exposure: 1.15 };
const DREAD_EXT = { ...NIGHT, tint: 0.14, exposure: 1.05 };
const off = (lt, at) => 1 - smooth((lt - at) / 0.08);   // a light switching off at shot time `at`

const S = (d, name, grade, o, inn) => ({ d, img: name, grade, in: inn, u: img({ dur: d + 0.2, img: name, ...o }) });
const list = [
  // 01 "Imagine finding footprints in the snow..."  (low over the snow, pushing along the trail)
  S(3.3, 'p1_01', NIGHT, { z: [1.06, 1.16], p: [[0, -0.02], [0, 0.0]], dolly: 0.1, truck: [0, 0.015], snow: 0.8, gain: 0.85, flick: 0.15, rate: 0.5 }),
  // 02 "leading from the forest... to your house."  (high view, tilting down the trail)
  S(2.85, 'p1_02', NIGHT, { z: [1.14, 1.08], p: [[0, 0.04], [0, -0.01]], dolly: 0.05, snow: 0.7, fog: 0.2, gain: 0.8 }),
  // 03 "And none leading back."  (from the door, out into the empty night)
  S(2.6, 'p1_03', NIGHT, { z: [1.04, 1.13], depth: 2, dolly: 0.08, snow: 1.0, wind: 0.9, gain: 0.95 }, { type: 'flash', amt: 1.6 }),
  // 04 "Germany. 1922. A lonely farm called Hinterkaifeck."
  S(3.0, 'p1_04', NIGHT, { z: [1.04, 1.12], p: [[0, 0.02], [0, 0.0]], depth: 1, dolly: 0.04, snow: 0.5, fog: 0.45, gain: 0.7, flick: 0.2, rate: 0.6 }, { type: 'dip', dur: 0.4 }),
  S(3.25, 'p1_05', NIGHT, { z: [1.12, 1.18], p: [[0, -0.03], [0, 0.03]], dolly: 0.04, snow: 0.8, gain: 0.72, flick: 0.25, rate: 0.6, smoke: [0.67, 0.68, 0.08, 0.015] }),
  // 05 "That night, the farmer heard footsteps."  (camFx shakes on each step)
  S(2.75, 'p1_06', INT, { z: [1.05, 1.12], p: [[0.02, 0], [-0.01, 0.01]], depth: 3, dolly: 0.04, dust: 0.9, flick: 0.25, rate: 0.9 }, { type: 'dip', dur: 0.35 }),
  // 06 "Above him. In the attic."
  S(2.1, 'p1_07', INT, { z: [1.05, 1.11], depth: 2, dolly: 0.06, dust: 1.0, gain: 0.9 }),
  // 07 "He climbed up with a lantern."  (rising through the hatch)
  S(2.1, 'p1_08', INT, { z: [1.14, 1.08], p: [[0, -0.05], [0, 0.03]], depth: 1, truck: [0, -0.03], dust: 0.6, pool: [0.56, 0.62, 0.22], flick: 0.35, rate: 1.2 }),
  // "No one was there."  (lantern light swinging over the empty attic)
  S(2.1, 'p1_09', INT, { z: [1.1, 1.14], p: [[0.03, 0], [-0.03, 0]], depth: 1, truck: [-0.02, 0], dust: 1.0, pool: [0.37, 0.2, 0.25], flick: 0.3, rate: 1.4,
    move: (lt) => [0.5 + 0.28 * Math.sin(lt * 2.2), 0.55, 0.35, 0.35] }),
  // 08 "Days later, a newspaper appeared on the table..."
  S(2.85, 'p1_10', INT, { z: [1.04, 1.14], p: [[0, 0.0], [0.02, -0.04]], depth: 1, dolly: 0.06, dust: 0.6, pool: [0.19, 0.46, 0.25], flick: 0.2, rate: 0.8 }, { type: 'dip', dur: 0.3 }),
  S(2.75, 'p1_11', INT, { z: [1.06, 1.14], p: [[-0.02, 0.02], [0.02, -0.01]], depth: 1, dolly: 0.04, dust: 0.5, pool: [0.15, 0.9, 0.3], flick: 0.2, rate: 0.8 }, { type: 'cross', dur: 0.4 }),
  // 09 "Then the house keys vanished."
  S(2.3, 'p1_12', INT, { z: [1.12, 1.06], p: [[0.0, 0.0], [0.03, 0.0]], depth: 0, dust: 0.4, pool: [0.07, 0.16, 0.3], flick: 0.3, rate: 1.1 }),
  // 10 "Their last maid had already quit. She said the house was haunted."
  S(2.25, 'p1_13', INT, { z: [1.03, 1.1], depth: 2, dolly: 0.06, dust: 0.5, gain: 1.1 }, { type: 'dip', dur: 0.3 }),
  S(2.35, 'p1_14', DREAD_EXT, { z: [1.1, 1.14], p: [[0.02, 0], [0.0, 0]], depth: 2, truck: [0.02, 0], snow: 0.8, hand: 2.4, gain: 0.7 }),
  // 11 "On March 31st, a new maid arrived."
  S(3.45, 'p1_15', NIGHT, { z: [1.04, 1.12], p: [[0, -0.02], [0, 0.01]], depth: 1, dolly: 0.05, snow: 0.8, gain: 0.72, pool: [0.44, 0.2, 0.12], flick: 0.35, rate: 1.0 }, { type: 'dip', dur: 0.3 }),
  // 12 "She unpacked. She went to bed."
  S(3.1, 'p1_16', INT, { z: [1.05, 1.13], p: [[0.0, 0.0], [0.03, 0.01]], depth: 1, dolly: 0.04, dust: 0.6, pool: [0.71, 0.53, 0.22], flick: 0.25, rate: 0.9 }),
  // 13 "She never saw the morning."  (the candle goes out)
  S(2.3, 'p1_17', DREAD, { z: [1.06, 1.12], p: [[0.02, 0], [0.0, 0]], depth: 3, dolly: 0.04, dust: 0.5, pool: [0.2, 0.56, 0.3], flick: 0.25, rate: 1.0,
    on: (lt) => off(lt, 1.75) }),
  // 14 "And neither did anyone else."  (the windows go dark one by one) + end card
  S(4.57, 'p1_18', DREAD_EXT, { z: [1.12, 1.05], depth: 1, dolly: -0.03, snow: 0.7, fog: 0.35, gain: 0.75, bands: [0.36, 0.74],
    win: (lt) => [off(lt, 0.45), off(lt, 1.9), off(lt, 1.4), off(lt, 0.9)] }, { type: 'cut' }),
];
let t = 0;
export const SHOTS = list.map((s) => { const o = { prog: 'hk_img', grade: s.grade, uniforms: s.u, in: s.in, t0: t, t1: t + s.d }; t += s.d; return o; });
export const IMAGES = list.map((s) => s.img);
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
