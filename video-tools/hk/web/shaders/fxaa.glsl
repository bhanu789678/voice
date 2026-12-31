// FXAA (luma based, single pass) to clean up raymarched edges at full resolution.
uniform sampler2D uSrc;
float lumaOf(vec3 c) { return dot(sqrt(max(c, 0.0)), vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 px = 1.0 / uRes;
  vec3 rgbM = texture(uSrc, vUV).rgb;
  float lM = lumaOf(rgbM);
  float lNW = lumaOf(texture(uSrc, vUV + vec2(-1.0, -1.0) * px).rgb);
  float lNE = lumaOf(texture(uSrc, vUV + vec2(1.0, -1.0) * px).rgb);
  float lSW = lumaOf(texture(uSrc, vUV + vec2(-1.0, 1.0) * px).rgb);
  float lSE = lumaOf(texture(uSrc, vUV + vec2(1.0, 1.0) * px).rgb);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.04, lMax * 0.12)) { fragColor = vec4(rgbM, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * px;
  vec3 rgbA = 0.5 * (texture(uSrc, vUV + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uSrc, vUV + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture(uSrc, vUV + dir * -0.5).rgb + texture(uSrc, vUV + dir * 0.5).rgb);
  float lB = lumaOf(rgbB);
  fragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}
