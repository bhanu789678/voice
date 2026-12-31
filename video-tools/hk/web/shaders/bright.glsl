// Downsample + soft-knee threshold for bloom / halation.
uniform sampler2D uSrc;
void main() {
  vec2 px = 1.0 / uRes;
  vec3 c = texture(uSrc, vUV + px * vec2(-0.5, -0.5)).rgb + texture(uSrc, vUV + px * vec2(0.5, -0.5)).rgb
         + texture(uSrc, vUV + px * vec2(-0.5, 0.5)).rgb + texture(uSrc, vUV + px * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float knee = uA.x;
  float soft = clamp(l - knee * 0.5, 0.0, knee);
  soft = soft * soft / (2.0 * knee + 1e-4);
  float contrib = max(soft, l - knee) / max(l, 1e-4);
  fragColor = vec4(c * contrib, 1.0);
}
