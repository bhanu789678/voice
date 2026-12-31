// Mixes up to two shot renders, applies dips / flashes and the camera-shake / punch-in transform.
uniform sampler2D uSA;
uniform sampler2D uSB;
// uA: x mix (0 = A, 1 = B), y fade multiplier, z additive flash
// uB: xy shake offset (UV), z zoom (1 = none), w roll (rad)
void main() {
  vec2 c = vUV - 0.5;
  c.x *= uRes.x / uRes.y;
  c = rot(uB.w) * c / uB.z;
  c.x /= uRes.x / uRes.y;
  vec2 uv = c + 0.5 + uB.xy;
  vec3 a = texture(uSA, uv).rgb;
  vec3 b = uA.x > 0.0 ? texture(uSB, uv).rgb : a;
  vec3 col = mix(a, b, uA.x);
  col = col * uA.y + vec3(0.85, 0.9, 1.0) * uA.z;
  fragColor = vec4(max(col, 0.0), 1.0);
}
