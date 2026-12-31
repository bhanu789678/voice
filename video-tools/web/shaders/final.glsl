// Final pass: halation/bloom, filmic tone map, cold documentary grade,
// vignette, light chromatic aberration, film grain, text overlay, dither.
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uOverlay;
// uA: exposure, bloom, grain, vignette
// uB: frame, saturation, warmth, contrast
// uC: chroma aberration, black lift, picture fade (0 = black), overlay opacity

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = vUV;
  vec2 cc = uv - 0.5;
  float ca = uC.x;
  vec3 sc;
  sc.r = texture(uScene, uv - cc * ca).r;
  sc.g = texture(uScene, uv).g;
  sc.b = texture(uScene, uv + cc * ca).b;
  vec3 bl = texture(uBloom1, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.8;
  // halation: bloom slightly reddened like film
  sc += bl * uA.y * vec3(1.05, 0.98, 0.92);
  vec3 c = aces(sc * uA.x);
  c = pow(c, vec3(1.0 / 2.2));

  // grade
  float l = luma(c);
  c = mix(vec3(l), c, uB.y);
  float k = uB.w;
  c = clamp((c - 0.5) * k + 0.5, 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c) * 0.25 + c * 0.75; // gentle S
  float sh = (1.0 - l) * (1.0 - l);
  c += sh * vec3(-0.010, 0.004, 0.022);
  c += l * l * vec3(0.012, 0.006, -0.010) * uB.z;
  // cold documentary balance: pull mids/shadows toward blue-grey, keep lamp highlights
  float cool = uD.x;
  vec3 coolC = c * (vec3(0.90, 0.985, 1.10) / 0.9752);
  c = mix(c, coolC, cool * (1.0 - 0.55 * smoothstep(0.55, 0.95, l)));
  c = c * (1.0 - uC.y) + uC.y * vec3(0.050, 0.062, 0.078);

  // vignette (elliptical for vertical frame)
  vec2 vq = cc * vec2(1.25, 1.0);
  float vig = smoothstep(0.95, 0.22, length(vq) * 1.15);
  c *= mix(1.0, vig, uA.w);

  // film grain (soft, luminance-dependent)
  float fr = uB.x;
  vec2 gp = gl_FragCoord.xy / 1.35 + vec2(hash11(fr) * 913.0, hash11(fr + 7.3) * 517.0);
  float g = vnoise(gp) + vnoise(gp * 1.9 + 31.0) * 0.6 - 0.8;
  float ga = uA.z * (0.55 + 0.9 * l * (1.0 - l) * 2.0);
  c += g * ga;

  c *= uC.z;

  // text overlay (premultiplied, display-referred)
  vec4 o = texture(uOverlay, vec2(uv.x, 1.0 - uv.y)) * uC.w;
  c = c * (1.0 - o.a) + o.rgb;

  c += (hash12(gl_FragCoord.xy + fr * 1.37) - 0.5) / 255.0;
  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
