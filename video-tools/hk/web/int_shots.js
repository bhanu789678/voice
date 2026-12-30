// Interior shot builder (hk_int.glsl).
import { lerp3, mixG, hand, add3 } from './scene.js';
const val = (v, lt, k) => (typeof v === 'function' ? v(lt, k) : v);
export const intProg = (m) => `hk_int#${m}`;
export function int(o) {
  return (lt, gt, R) => {
    const k = mixG(lt / (o.dur || 3));
    let cam = typeof o.cam === 'function' ? o.cam(lt, k) : lerp3(o.cam[0], o.cam[1], k);
    const ta = typeof o.ta === 'function' ? o.ta(lt, k) : lerp3(o.ta[0], o.ta[1], k);
    cam = add3(cam, hand(gt, (o.hand ?? 1) * 0.6, o.seed || 3));
    return {
      uCamPos: cam, uCamTa: ta, uFov: o.fov || 0.85, uRoll: o.roll || 0, uMode: o.mode,
      uL1: val(o.L1 || [0, 0, 0, 0], lt, k), uL2: val(o.L2 || [0, 0, 0, 0], lt, k),
      uAnim: val(o.anim || [0, 0, 0, 0], lt, k), uAnim2: val(o.anim2 || [1, 0, 1, 1], lt, k),
      uWin: val(o.win || [0, 0, 0, 0], lt, k), uTexA: o.tex ? R.tex[o.tex] : R.tex.news,
    };
  };
}
