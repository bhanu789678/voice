// Part 2: "It Stayed". Animated AI stills (img/p2_*.jpg, hk_img.glsl) cut to the voice-over (plan_p2.json).
// Shot lengths, transitions, titles and camera hits are the same as the procedural version (git history).
import { GRADE_NIGHT, GRADE_INT, GRADE_DAY, smooth, shakeAt } from './scene.js';
import { img } from './img_shots.js';

const IMG = { bloom: 0.1, knee: 0.8, sharpen: 0.3, grain: 0.03, ca: 0.0008 };
const NIGHT = { ...GRADE_NIGHT, ...IMG, exposure: 1.15, sat: 0.8, cool: 0.45 };
const INT = { ...GRADE_INT, ...IMG, exposure: 1.3, sat: 0.85, cool: 0.3, warmth: 0.25 };
const DAY = { ...GRADE_DAY, ...IMG, exposure: 1.0, sat: 0.6, cool: 0.4 };
const DREAD = { ...INT, tint: 0.2, exposure: 1.15 };
const DREAD_EXT = { ...NIGHT, tint: 0.14, exposure: 1.05 };
const on = (lt, at) => smooth((lt - at) / 0.1);

const S = (d, name, grade, o, inn) => ({ d, img: name, grade, in: inn, u: img({ dur: d + 0.2, img: name, ...o }) });
const list = [
  // 01 "Footprints led to the farm. None led away."
  S(1.9, 'p2_01', NIGHT, { z: [1.06, 1.13], dolly: 0.08, truck: [0, 0.01], snow: 0.8, gain: 0.8 }),
  S(2.0, 'p2_02', NIGHT, { z: [1.08, 1.15], p: [[0, 0.02], [0, -0.01]], dolly: 0.06, snow: 0.8, gain: 0.8 }),
  // 02 "On the night of March 31st, 1922, all six people at Hinterkaifeck were killed."
  S(3.5, 'p2_03', NIGHT, { z: [1.05, 1.14], p: [[0, 0], [0.02, -0.01]], dolly: 0.05, snow: 1.0, wind: 0.8, gain: 0.75 }, { type: 'dip', dur: 0.3 }),
  S(3.55, 'p2_04', DREAD, { z: [1.12, 1.05], p: [[0, 0.01], [0, -0.01]], depth: 1, dolly: 0.08, dust: 0.9, pool: [0.45, 0.25, 0.2], flick: 0.4, rate: 1.3 }),
  // 03 "One by one."
  S(1.5, 'p2_05', DREAD, { z: [1.04, 1.1], depth: 2, dolly: 0.07, dust: 0.4, pool: [0.37, 0.5, 0.12], flick: 0.3, rate: 1.6, gain: 1.1 }, { type: 'flash', amt: 1.2 }),
  // 04 "The youngest was two years old."
  S(2.55, 'p2_06', INT, { z: [1.1, 1.04], p: [[0.02, 0], [0, 0]], depth: 1, dust: 0.7, gain: 1.05 }, { type: 'dip', dur: 0.3 }),
  // 05 "But the murders weren't the most terrifying part."
  S(3.6, 'p2_07', DREAD_EXT, { z: [1.04, 1.12], depth: 1, dolly: 0.03, snow: 0.4, fog: 0.6, gain: 0.7 }, { type: 'dip', dur: 0.4 }),
  // 06 "For days afterward, smoke rose from the chimney."  (grey daylight)
  S(3.45, 'p2_08', DAY, { z: [1.12, 1.06], p: [[0, -0.03], [0, 0.03]], depth: 1, snow: 0.25, fog: 0.15, gain: 0.85, smoke: [0.46, 0.68, 0.1, 0.02] }, { type: 'flash', amt: 0.8 }),
  // 07 "The cattle were fed."
  S(2.05, 'p2_09', INT, { z: [1.05, 1.11], p: [[0.01, 0], [-0.01, 0]], depth: 1, dolly: 0.05, dust: 1.0, pool: [0.24, 0.77, 0.25], flick: 0.2, rate: 0.8 }),
  // 08 "Someone ate the bread in the kitchen."
  S(2.5, 'p2_10', INT, { z: [1.04, 1.13], p: [[0, 0], [0.01, -0.02]], depth: 3, dolly: 0.05, dust: 0.5, gain: 1.05 }),
  // 09 "Whoever did it... didn't run."
  S(2.7, 'p2_11', DREAD_EXT, { z: [1.1, 1.15], p: [[0.0, 0], [0.02, 0]], depth: 2, truck: [-0.015, 0], snow: 0.8, hand: 2.4, gain: 0.7, pool: [0.77, 0.31, 0.04], flick: 0.6, rate: 1.4 }),
  // 10 "They stayed. Inside the house. With the bodies."  (a shadow passes the light under the door)
  S(4.2, 'p2_12', DREAD, { z: [1.03, 1.12], depth: 2, dolly: 0.06, dust: 0.3, gain: 1.1, pool: [0.51, 0.33, 0.1],
    on: (lt) => 1 - 0.85 * Math.exp(-Math.pow((lt - 2.1) / 0.25, 2)) }),
  // 11 "When neighbors finally went inside... the farm was silent."  (grey day)
  S(4.4, 'p2_13', DAY, { z: [1.04, 1.12], p: [[0, 0], [0.01, 0.01]], depth: 1, dolly: 0.04, snow: 0.2, gain: 0.85 }, { type: 'dip', dur: 0.5 }),
  // 12 "More than 100 suspects. No arrests. Ever."
  S(4.7, 'p2_14', INT, { z: [1.14, 1.05], p: [[0.02, 0.03], [-0.01, -0.02]], depth: 1, dust: 0.5, pool: [0.8, 0.85, 0.3], flick: 0.08, rate: 0.5 }, { type: 'dip', dur: 0.4 }),
  // 13 "So who was living at Hinterkaifeck?"  (a window lights up)
  S(2.5, 'p2_15', DREAD_EXT, { z: [1.06, 1.12], depth: 1, snow: 0.4, fog: 0.5, gain: 0.75, pool: [0.73, 0.47, 0.03],
    on: (lt) => on(lt, 1.2) * (0.75 + 0.25 * Math.sin(lt * 17)) }, { type: 'dip', dur: 0.4 }),
  // 14 "And where did they go?"  (backing away into the trees, someone watching)
  S(4.17, 'p2_16', DREAD_EXT, { z: [1.18, 1.05], depth: 2, dolly: -0.05, snow: 0.7, hand: 1.8, fog: 0.3, gain: 0.7, pool: [0.67, 0.36, 0.03], flick: 0.3 }),
];
let t = 0;
export const SHOTS = list.map((s) => { const o = { prog: 'hk_img', grade: s.grade, uniforms: s.u, in: s.in, t0: t, t1: t + s.d }; t += s.d; return o; });
export const IMAGES = list.map((s) => s.img);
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
