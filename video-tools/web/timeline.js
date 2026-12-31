// Shot list, camera moves, transitions and per-shot grading.
import { mapUV } from './textures.js';
const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
// ease-in-out with gentle start/stop, used for camera moves
const glide = (x) => { x = clamp01(x); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
const mixG = (k) => 0.35 * k + 0.65 * glide(k); // mostly constant speed, softened ends

// Illustrative travel route (continent -> Norway) as map-uv points with arc bends.
const ROUTE = (() => {
  const stops = [
    ['Paris', 48.85, 2.35, 0.10], ['Basel', 47.56, 7.59, -0.18], ['Genève', 46.2, 6.15, 0.22], ['Oslo', 59.91, 10.75, -0.16],
    ['Trondheim', 63.43, 10.4, 0.2], ['Bergen', 60.39, 5.32, 0.18], ['Stavanger', 58.97, 5.73, -0.25],
  ];
  const out = [];
  for (const [, la, lo, bend] of stops) { const [u, v] = mapUV(la, lo); out.push(u, v, bend, 0); }
  return out;
})();

const GRADE_EXT = { exposure: 1.05, bloom: 0.22, grain: 0.030, vignette: 0.85, sat: 0.72, warmth: 0.2, contrast: 1.06, ca: 0.0025, lift: 0.04, knee: 0.55, cool: 0.3 };
const GRADE_INT = { exposure: 1.2, bloom: 0.24, grain: 0.034, vignette: 1.0, sat: 0.62, warmth: 0.3, contrast: 1.08, ca: 0.003, lift: 0.03, knee: 0.5, cool: 0.75 };
// bright paper props: lower exposure and softer bloom so the sheets keep their print detail
const GRADE_PAPER = { ...GRADE_INT, exposure: 0.9, bloom: 0.15, knee: 0.65 };
const GRADE_NIGHT = { exposure: 1.3, bloom: 0.34, grain: 0.042, vignette: 1.0, sat: 0.62, warmth: 0.12, contrast: 1.1, ca: 0.003, lift: 0.022, knee: 0.42, cool: 0.85 };
// Train-pass staging: z where the train's near side enters the right edge of frame; headlight power.
const TRAIN_EDGE_Z = 2.04;
const HEADLIGHT = 60;

// Shared desk lighting: a single warm desk lamp up-left, dim cool room fill.
const deskLight = (extra = {}) => ({
  uLampPos: [-38, 78, 34], uLampTa: [4, 0, 2], uLampP: [0.93, 0.72, 3.4, 85],
  uLampCol: [1.0, 0.77, 0.50], uAmbCol: [0.018, 0.022, 0.028], uRoll: 0, ...extra,
});

export const SHOTS = [
  {
    id: 'valley-open', t0: 0.0, t1: 8.0, prog: 'terrain', scale: 0.75, grade: GRADE_EXT,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 8.6);
      const ro = lerp3([-25, 330, -980], [20, 245, -560], k);
      const ta = lerp3([80, 95, 420], [100, 70, 820], k);
      return {
        uHeight: R.tex.height, uHBlur: R.tex.hblur, uCamPos: ro, uCamTa: ta, uFov: 1.08,
        uA: [1.0, 110, 560, 0], uB: [0.02 * gt, 0.006 * gt, 0.034 * gt, -0.035 + 0.02 * k],
        uC: [0.0050, 0.0022, 0.07, 0],
      };
    },
  },
  // ---------------- Scene 2: identity erased
  {
    id: 'desk-wide', t0: 8.0, t1: 10.75, prog: 'desk_evidence', scale: 0.75, grade: GRADE_INT,
    uniforms: (lt) => {
      const k = mixG(lt / 3.2);
      return deskLight({
        uCamPos: lerp3([-2, 92, -26], [2, 70, -14], k), uCamTa: lerp3([0, 0, 2], [2, 0, 8], k), uFov: 0.82,
        uLens: [lerp(97, 72, k), 0.006, 0, 1.0], uAnim: [0, 0, 0, 0],
      });
    },
  },
  {
    id: 'desk-macro', t0: 10.75, t1: 13.4, prog: 'desk_evidence', scale: 0.75, grade: GRADE_INT,
    uniforms: (lt) => {
      const k = mixG(lt / 3.0);
      const lift = smooth((lt - 0.5) / 2.0);
      return deskLight({
        uCamPos: lerp3([-12.5, 25, 13.0], [-11.0, 22.5, 14.5], k), uCamTa: lerp3([-1.2, 0.3, 23.8], [-0.4, 1.2, 24.6], k), uFov: 0.70,
        uRoll: 0.85, uLens: [lerp(29, 26.5, k), 0.028, 0, 1.4], uAnim: [lift, 1, 0, 0],
      });
    },
  },
  {
    id: 'desk-belongings', t0: 13.4, t1: 16.0, prog: 'desk_evidence', scale: 0.75, grade: GRADE_INT,
    uniforms: (lt) => {
      const k = mixG(lt / 2.9);
      return deskLight({
        uCamPos: lerp3([-14, 40, -46], [8, 38, -45], k), uCamTa: lerp3([-6, 0, -25], [6, 0, -25], k), uFov: 0.78,
        uLens: [lerp(44, 43, k), 0.02, 0, 0.9], uAnim: [0, 0, 0, 0],
      });
    },
  },
  // ---------------- Scene 3: the suitcases
  {
    id: 'luggage-room', t0: 16.0, t1: 19.3, prog: 'luggage', scale: 0.7, grade: GRADE_INT,
    uniforms: (lt) => {
      const k = mixG(lt / 3.6);
      return {
        uCamPos: lerp3([0.45, 1.78, 3.35], [0.22, 1.62, 2.45], k), uCamTa: lerp3([0.05, 1.42, 0.1], [0.06, 1.36, 0.1], k), uFov: 0.86,
        uA: [1.0, 1.0, 1.0, 0],
      };
    },
  },
  {
    id: 'suitcase-open', t0: 19.3, t1: 22.2, prog: 'desk_suitcase', scale: 0.75, grade: GRADE_INT,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 3.3);
      return deskLight({
        uCamPos: lerp3([-13, 58, -40], [9, 52, -38], k), uCamTa: lerp3([-9, 0, -13], [8, 0, -14], k), uFov: 0.8,
        uLens: [lerp(64, 58, k), 0.008, 0, 1.0], uTexA: R.tex.notes,
        uLampPos: [-30, 95, 18], uLampTa: [0, 0, -12], uLampP: [0.94, 0.70, 4.6, 95],
      });
    },
  },
  {
    id: 'banknotes', t0: 22.2, t1: 25.0, prog: 'desk_papers', scale: 0.75, grade: GRADE_PAPER,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 3.1);
      return deskLight({
        uCamPos: lerp3([-4, 30, 2], [3, 27, -17], k), uCamTa: lerp3([-1, 0, 9], [2, 0, -7], k), uFov: 0.78,
        uLens: [lerp(32, 29.5, k), 0.03, 0, 1.0], uTexA: R.tex.notes, uAnim: [lt, 0, 0, 0], uAnim2: [0, 0, 0, 0],
        uLampPos: [-28, 62, 22], uLampTa: [0, 0, 0], uLampP: [0.95, 0.76, 1.55, 85],
      });
    },
  },
  // ---------------- Scene 4: multiple identities
  {
    id: 'hotel-cards', t0: 25.0, t1: 28.0, prog: 'desk_papers', scale: 0.75, grade: GRADE_PAPER,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 3.4);
      return deskLight({
        uCamPos: lerp3([1, 52, -16], [1, 46, -12], k), uCamTa: lerp3([0.5, 0, 1], [0.5, 0, 2], k), uFov: 0.82,
        uLens: [lerp(54, 47, k), 0.008, 0, 0.9], uTexA: R.tex.cards, uAnim: [lt + 0.25, 0, 0, 0], uAnim2: [1, 0, 0, 0],
        uLampPos: [-32, 70, 30], uLampTa: [0, 0, 0], uLampP: [0.95, 0.76, 1.65, 85],
      });
    },
  },
  {
    id: 'notebook', t0: 28.0, t1: 31.0, prog: 'desk_papers', scale: 0.75, grade: GRADE_PAPER,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 3.4);
      return deskLight({
        uCamPos: lerp3([3.5, 30, -9], [2.5, 25, -7], k), uCamTa: lerp3([3.0, 0, 0.5], [2.2, 0, 0.8], k), uFov: 0.8,
        uLens: [lerp(31, 26, k), 0.02, 0, 0.9], uTexA: R.tex.notebook, uAnim: [lt + 0.2, 0, 0, 0], uAnim2: [2, 0, 0, 0],
        uLampPos: [-26, 58, 24], uLampTa: [0, 0, 0], uLampP: [0.95, 0.76, 1.5, 85],
      });
    },
  },
  {
    id: 'map-routes', t0: 31.0, t1: 34.0, prog: 'desk_papers', scale: 0.75, grade: GRADE_PAPER,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 3.3);
      const prog = smooth(lt / 2.85);
      return deskLight({
        uCamPos: lerp3([-6, 34, -24], [-3, 30, -2], k), uCamTa: lerp3([-6, 0, -8], [-2.5, 0, 9], k), uFov: 0.82,
        uLens: [lerp(36, 32, k), 0.016, 0, 0.8], uTexA: R.tex.map, uAnim: [lt, prog, 0, 0], uAnim2: [3, 0, 0, 0],
        uRoute: ROUTE, uRouteN: ROUTE.length / 4,
        uLampPos: [-30, 66, 26], uLampTa: [-3, 0, 2], uLampP: [0.94, 0.74, 1.75, 85],
      });
    },
  },
  // ---------------- Scene 5: Cold War suspicion (night platform)
  {
    id: 'platform-walk', t0: 34.0, t1: 37.9, prog: 'platform', scale: 0.7, grade: GRADE_NIGHT,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 4.2);
      const wz = 5.4 + 1.22 * lt;
      const drag = smooth((lt - 1.1) / 0.6) * smooth((2.9 - lt) / 0.6);
      return {
        uCamPos: [-0.12 + 0.1 * k, 1.0 + 0.02 * Math.sin(lt * 1.9), 1.9 + 1.02 * lt],
        uCamTa: [-0.45, 1.22, 22.0 + lt], uFov: 0.86, uTexA: R.tex.sign,
        uWoman: [-0.62, 0, wz, 0.02], uWalk: [lt * 2 * Math.PI * 0.9 + 0.4, 1, 0, 0],
        uWatch: [0.95, 0, 21.4, 1], uTrain: [0, 0, 0, 0],
        uShot: [0, lt, 0, 0], uLights: [1, 0, 0, 0.35 + 0.65 * drag], uFog: [1, 1, 0, 0],
      };
    },
  },
  {
    id: 'train-pass', t0: 37.9, t1: 43.0, prog: 'platform', scale: 0.7, grade: GRADE_NIGHT,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 5.1);
      // she walks to the lit waiting-room door; a two-car train (38.8 m) passes at 17.5 m/s
      const v = 17.5, tE = 1.6;
      const front = TRAIN_EDGE_Z + v * (lt - tE);
      const present = front > -70 && front - 38.8 < 90 ? 1 : 0;
      const wx = -1.9 - 1.1 * lt;
      const vis = lt < 2.5 ? 1 : 0;
      const door = 1 - 0.8 * smooth((lt - 2.6) / 0.6);
      const passing = smooth((lt - tE + 0.2) / 0.3) * smooth((tE + 2.6 - lt) / 0.5);
      const after = Math.max(0, lt - (tE + 2.3));
      return {
        uCamPos: lerp3([9.0, 1.75, 3.15], [8.75, 1.72, 3.1], k), uCamTa: [-3.5, 0.7, 3.25], uFov: 0.86, uTexA: R.tex.sign,
        uWoman: [wx, 0, 3.35, -Math.PI / 2], uWalk: [lt * 2 * Math.PI * 0.85 + 1.3, vis, 0, 0],
        uWatch: [0, 0, 0, 0],
        uTrain: [front, v, present, v * (0.75 / 30)],
        uShot: [1, lt, 0.8 * smooth(after / 0.4) * Math.exp(-after * 0.6), 0.6 * smooth((lt - tE) / 1.5)],
        uLights: [door, front < 70 ? HEADLIGHT : 0, 0.04 * passing, 0], uFog: [0.5, 0.8, 0, 0],
      };
    },
  },
  {
    id: 'valley-end', t0: 43.0, t1: 51.3667, prog: 'terrain', scale: 0.75, grade: GRADE_EXT,
    uniforms: (lt, gt, R) => {
      const k = mixG(lt / 6.0);
      const ro = lerp3([150, 230, 520], [70, 390, 40], k);
      const ta = lerp3([95, 40, 1150], [100, 70, 1050], k);
      const fogUp = smooth((lt - 1.0) / 4.5);
      return {
        uHeight: R.tex.height, uHBlur: R.tex.hblur, uCamPos: ro, uCamTa: ta, uFov: 1.02,
        uA: [1.0 + fogUp * 1.2, 120 + fogUp * 300, 560 - fogUp * 110, smooth((lt - 3.6) / 2.0) * 0.55],
        uB: [0.02 * gt, 0.006 * gt, 0.034 * gt, 0.02],
        uC: [0.010, 0.0045, 0.0, 0],
      };
    },
  },
];

// TRANSITIONS[i] sits between SHOTS[i] and SHOTS[i + 1].
export const TRANSITIONS = [
  { type: 'dip', dur: 0.5 },     // valley -> desk wide
  { type: 'cross', dur: 0.45 },  // desk wide -> macro
  { type: 'flash', dur: 0.0 },   // macro -> belongings (police camera flash)
  { type: 'dip', dur: 0.5 },     // belongings -> luggage room
  { type: 'cross', dur: 0.5 },   // luggage room -> open suitcase
  { type: 'cross', dur: 0.5 },   // open suitcase -> banknotes
  { type: 'dip', dur: 0.5 },     // banknotes -> hotel cards
  { type: 'cross', dur: 0.5 },   // hotel cards -> notebook
  { type: 'cross', dur: 0.5 },   // notebook -> map
  { type: 'dip', dur: 0.6 },     // map -> platform walk
  { type: 'dip', dur: 0.4 },     // platform walk -> train pass
  { type: 'fog', dur: 1.0 },     // train pass -> valley end
];

export function sceneGrade(shot) { return shot.grade || GRADE_EXT; }

// Picture fade (overlay text stays visible): fade to black at the very end.
export function pictureFade(t) {
  return 1 - smooth((t - 47.55) / 0.8);
}

// Exposure flash on the opening impact.
export function globalFlash(t) {
  return t < 0.5 ? 0.12 * Math.exp(-t * 9) : 0;
}
