// Separable Gaussian blur. uA.xy = texel step direction (in UV units), uA.z = radius scale.
uniform sampler2D uSrc;
void main() {
  vec2 st = uA.xy * uA.z;
  vec4 s = texture(uSrc, vUV) * 0.1964825501511404;
  s += (texture(uSrc, vUV + st * 1.411764705882353) + texture(uSrc, vUV - st * 1.411764705882353)) * 0.2969069646728344;
  s += (texture(uSrc, vUV + st * 3.2941176470588234) + texture(uSrc, vUV - st * 3.2941176470588234)) * 0.09447039785044732;
  s += (texture(uSrc, vUV + st * 5.176470588235294) + texture(uSrc, vUV - st * 5.176470588235294)) * 0.010381362401148057;
  fragColor = s;
}
