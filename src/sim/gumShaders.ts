/**
 * Líquido de enmascarar en los shaders: gum(p) = 0 papel libre, 1 papel cubierto. uGumOn = 0 (valor
 * por defecto de un uniform) lo apaga sin leer la textura. Va después de declarar la precisión.
 */
export const GUM_GLSL = /* glsl */ `
uniform sampler2D uGum;
uniform float uGumOn;
float gum(ivec2 p) {
  return uGumOn > 0.5 ? texelFetch(uGum, clamp(p, ivec2(0), textureSize(uGum, 0) - 1), 0).r : 0.0;
}
`;

/** Trazo de líquido: cápsula a→b de borde nítido (1.5 texels de transición). Se acumula con MAX. */
export const GUM_STROKE_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uA, uB;
uniform float uR;
out vec4 outColor;
void main() {
  vec2 ab = uB - uA;
  float len2 = dot(ab, ab);
  float t = len2 > 0.0 ? clamp(dot(gl_FragCoord.xy - uA, ab) / len2, 0.0, 1.0) : 0.0;
  float d = length(gl_FragCoord.xy - (uA + ab * t));
  outColor = vec4(1.0 - smoothstep(uR - 0.75, uR + 0.75, d), 0.0, 0.0, 1.0);
}
`;
