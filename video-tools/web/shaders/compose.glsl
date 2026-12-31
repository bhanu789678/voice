// Mixes up to two shot renders (crossfade), applies dips to black / white flashes.
uniform sampler2D uSA;
uniform sampler2D uSB;
// uA: x mix (0 = A, 1 = B), y fade multiplier, z additive flash, w whiteout amount
// uB: xy weave offset in UV
void main() {
  vec2 uv = vUV + uB.xy;
  vec3 a = texture(uSA, uv).rgb;
  vec3 b = uA.x > 0.0 ? texture(uSB, uv).rgb : a;
  vec3 c = mix(a, b, uA.x);
  c = mix(c, vec3(0.9, 0.93, 0.96), uA.w);
  c = c * uA.y + vec3(uA.z);
  fragColor = vec4(max(c, 0.0), 1.0);
}
