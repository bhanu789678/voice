// Final pass: sharpen, bloom, filmic tone map, cold horror grade, vignette, fine grain, text overlay.
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uOverlay;
// uA: exposure, bloom, grain, vignette
// uB: frame, saturation, warmth, contrast
// uC: chroma aberration, black lift, picture fade (0 = black), overlay opacity
// uD: cool, sharpen amount, red tint (danger), -

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = vUV;
  vec2 px = 1.0 / uRes;
  vec2 cc = uv - 0.5;
  float ca = uC.x;
  vec3 sc;
  sc.r = texture(uScene, uv - cc * ca).r;
  sc.g = texture(uScene, uv).g;
  sc.b = texture(uScene, uv + cc * ca).b;
  // unsharp mask (cross kernel) in linear light, clamped so it can't ring on hard edges
  vec3 nb = texture(uScene, uv + vec2(px.x, 0)).rgb + texture(uScene, uv - vec2(px.x, 0)).rgb
          + texture(uScene, uv + vec2(0, px.y)).rgb + texture(uScene, uv - vec2(0, px.y)).rgb;
  vec3 detail = sc - nb * 0.25;
  sc += clamp(detail * uD.y * 1.6, -0.08 * (sc + 0.02), 0.25 * (sc + 0.02));
  sc = max(sc, 0.0);
  vec3 bl = texture(uBloom1, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.8;
  sc += bl * uA.y * vec3(1.05, 0.97, 0.9);
  vec3 c = aces(sc * uA.x);
  c = pow(c, vec3(1.0 / 2.2));

  float l = luma(c);
  c = mix(vec3(l), c, uB.y);
  float k = uB.w;
  c = clamp((c - 0.5) * k + 0.5, 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c) * 0.3 + c * 0.7;
  float sh = (1.0 - l) * (1.0 - l);
  c += sh * vec3(-0.008, 0.002, 0.018);
  c += l * l * vec3(0.012, 0.006, -0.010) * uB.z;
  float cool = uD.x;
  vec3 coolC = c * (vec3(0.90, 0.985, 1.10) / 0.9752);
  c = mix(c, coolC, cool * (1.0 - 0.55 * smoothstep(0.55, 0.95, l)));
  // danger tint: pushes shadows / mids toward a dried-blood red
  c = mix(c, c * vec3(1.25, 0.72, 0.68), uD.z * (1.0 - l));
  c = c * (1.0 - uC.y) + uC.y * vec3(0.040, 0.050, 0.064);

  vec2 vq = cc * vec2(1.2, 1.0);
  float vig = smoothstep(0.98, 0.2, length(vq) * 1.12);
  c *= mix(1.0, vig, uA.w);

  // fine film grain at pixel scale (does not soften detail)
  float fr = uB.x;
  float g = hash12(gl_FragCoord.xy + vec2(fr * 37.1, fr * 11.7)) + hash12(gl_FragCoord.xy * 1.37 + fr * 5.3) - 1.0;
  c += g * uA.z * (0.5 + 1.6 * l * (1.0 - l));

  c *= uC.z;
  vec4 o = texture(uOverlay, vec2(uv.x, 1.0 - uv.y)) * uC.w;
  c = c * (1.0 - o.a) + o.rgb;
  c += (hash12(gl_FragCoord.xy + fr * 1.37) - 0.5) / 255.0;
  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
