// Animated-still shot builder (hk_img.glsl). Each returns a uniforms(lt, gt, R) function.
//   img     still name in web/img/ (also listed in the timeline's IMAGES)
//   z       [zoom start, zoom end]           p   [[x,y] start, [x,y] end] pan in image UV
//   roll    [start, end] (rad)                truck [x,y] total near-layer slide, dolly: near-layer extra zoom
//   depth   0 flat, 1 ground, 2 tunnel, 3 centre      snow, dust, fog, wind
//   pool    [x, y, radius] light pool that flickers   flick: flicker depth, rate
//   on(lt)  lights on factor   win(lt) per-band factors over bands [x0, x1]
//   move(lt) -> [x, y, r, strength] moving warm light       gain: exposure on the still
import { lerp, mixG, smooth } from './scene.js';
const val = (v, lt, gt) => (typeof v === 'function' ? v(lt, gt) : v);
// smooth pseudo-random flicker in about -1..1
export function flickerNoise(t, rate = 1, seed = 0) {
  const x = t * rate;
  return 0.5 * Math.sin(x * 11.3 + seed) + 0.3 * Math.sin(x * 23.1 + 1.7 * seed) + 0.2 * Math.sin(x * 41.7 + 3.1 + seed);
}
export function img(o) {
  return (lt, gt, R) => {
    const d = o.dur || 3;
    const k = o.linear ? Math.min(1, Math.max(0, lt / d)) : mixG(lt / d);
    const z = o.z || [1.06, 1.12];
    const p = o.p || [[0, 0], [0, 0]];
    const hand = o.hand ?? 1;
    const hx = hand * (0.0016 * Math.sin(gt * 1.3 + 0.4) + 0.0009 * Math.sin(gt * 2.9 + 1.1));
    const hy = hand * (0.0013 * Math.sin(gt * 1.7 + 2.0) + 0.0007 * Math.sin(gt * 3.7));
    const hr = hand * 0.0012 * Math.sin(gt * 1.1 + 0.7);
    const roll = o.roll ? lerp(o.roll[0], o.roll[1], k) : 0;
    const tr = o.truck || [0, 0];
    const pool = o.pool || [0, 0, 0];
    const fl = o.flick ? o.flick * flickerNoise(gt, o.rate || 1, o.seed || 0) : 0;
    const bands = o.bands || [0, 0];
    return {
      uImg: R.tex['img:' + o.img],
      uA: [lerp(z[0], z[1], k), lerp(p[0][0], p[1][0], k) + hx, lerp(p[0][1], p[1][1], k) + hy, roll + hr],
      uB: [tr[0] * k, tr[1] * k, (o.dolly || 0) * k, o.depth ?? 1],
      uC: [o.snow || 0, o.dust || 0, o.fog || 0, o.wind ?? 0.3],
      uD: [pool[0], pool[1], pool[2], fl],
      uE: [o.on ? val(o.on, lt, gt) : 1, o.gain ?? 1, bands[0], bands[1]],
      uWin: o.win ? val(o.win, lt, gt) : [1, 1, 1, 1],
      uW: o.smoke || [0, 0, 1, 0],
      uF: o.move ? val(o.move, lt, gt) : [0, 0, 1, 0],
    };
  };
}
export { smooth };
