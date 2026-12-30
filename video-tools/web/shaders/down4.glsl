// 4x4 box downsample using texelFetch (safe for non-filterable float textures).
uniform sampler2D uSrc;
void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 4;
  float s = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texelFetch(uSrc, base + ivec2(x, y), 0).r;
  fragColor = vec4(s / 16.0, 0.0, 0.0, 1.0);
}
