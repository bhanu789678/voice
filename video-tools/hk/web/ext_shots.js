// Exterior shot builders (hk_ext.glsl). Each returns a uniforms(lt, gt) function.
import { lerp, lerp3, mixG, smooth, above, trailPoint, ground, hand, add3 } from './scene.js';
export const W0 = [0, 0, 0, 0];
export function ext(o) {
  return (lt, gt) => {
    const d = o.dur || 3;
    const k = mixG(lt / d);
    let cam = typeof o.cam === 'function' ? o.cam(lt, k) : lerp3(o.cam[0], o.cam[1], k);
    const ta = typeof o.ta === 'function' ? o.ta(lt, k) : lerp3(o.ta[0], o.ta[1], k);
    cam = add3(cam, hand(gt, o.hand ?? 1, o.seed || 0));
    const u = {
      uCamPos: cam, uCamTa: ta, uFov: o.fov || 0.8, uRoll: o.roll || 0,
      uA: [o.light ?? 0, o.snow ?? 0.6, o.fog ?? 0.006, o.wind ?? 0.4],
      uB: [o.barn || 0, o.flicker ?? 0.6, o.age || 0, o.trail2 || 0],
      uC: [o.smoke ?? 0, o.trail ?? 1, 0, o.moon ?? 1],
      uD: [0, 0, 0, 0],
      uWinL: o.winL ? (typeof o.winL === 'function' ? o.winL(lt, gt) : o.winL) : W0,
      uWinU: o.winU ? (typeof o.winU === 'function' ? o.winU(lt, gt) : o.winU) : W0,
    };
    if (o.figure) { const f = o.figure(lt); u.uC[2] = 1; u.uD = f; }
    return u;
  };
}
// a figure walking from p0 toward p1 at speed v (m/s), cadence 1.8 steps/s
export function walker(p0, p1, v, t0 = 0) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz);
  const h = Math.atan2(dx / L, dz / L);
  return (lt) => { const s = Math.min(L, v * (lt + t0)); return [p0[0] + dx / L * s, p0[1] + dz / L * s, h, (lt + t0) * Math.PI * 1.8]; };
}
