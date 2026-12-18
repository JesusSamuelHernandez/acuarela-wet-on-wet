import { GUM_GLSL } from './gumShaders';
import { CONTACT_GLSL } from './shaders';

/**
 * Pigmento espectral: en vez de un canal por pigmento, cada celda guarda la MEZCLA, con magnitudes que
 * se suman con la masa (así mezclar, transportar, asentar y levantar son operaciones lineales):
 *   Q0 = K de las bandas 0-3   (absorción Kubelka-Munk en unidades de fuerza completa: K·m/FULL)
 *   Q1 = K de las bandas 4-7
 *   Q2 = (m, S·m/FULL, ρ·m, σ·m): masa, dispersión, densidad (granulación) y poder de tinción
 *   Q3 = (goma, 0, 0, 0)         solo en suspensión (G)
 * Colores ilimitados: cualquier color entra en cualquier celda en cualquier momento. El comportamiento
 * de una mezcla es el promedio ponderado por masa (ρ̄ = ρm/m, σ̄ = σm/m).
 * G (en suspensión) tiene Q0..Q3; D (fijado) tiene Q0..Q2.
 */
const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
`;

const OUT4 = /* glsl */ `
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
`;

const READ_G = /* glsl */ `
uniform sampler2D uG0, uG1, uG2, uG3;
ivec2 clG(ivec2 p) { return clamp(p, ivec2(0), textureSize(uG0, 0) - 1); }
`;

/** Inyección del pincel: suma la mezcla uQ0..uQ2 (y su goma, = masa) con el perfil de la cápsula. */
export const SP_INJECT_FRAG = HEADER + OUT4 + READ_G + GUM_GLSL + /* glsl */ `
uniform vec2 uA, uB;
uniform float uR, uRb;   // radio en a y en b
uniform float uCont;     // 0..1: cuánto se descuenta del disco en a, ya cubierto por el tramo anterior
uniform vec4 uQ0, uQ1, uQ2;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 ab = uB - uA;
  float len2 = dot(ab, ab);
  float t = len2 > 0.0 ? clamp(dot(gl_FragCoord.xy - uA, ab) / len2, 0.0, 1.0) : 0.0;
  float f = 1.0 - smoothstep(0.0, mix(uR, uRb, t), length(gl_FragCoord.xy - (uA + ab * t)));
  f = max(f - uCont * (1.0 - smoothstep(0.0, uR, length(gl_FragCoord.xy - uA))), 0.0);
  f *= 1.0 - gum(p);
  o0 = texelFetch(uG0, p, 0) + f * uQ0;
  o1 = texelFetch(uG1, p, 0) + f * uQ1;
  o2 = texelFetch(uG2, p, 0) + f * uQ2;
  o3 = texelFetch(uG3, p, 0) + vec4(f * uQ2.x, 0.0, 0.0, 0.0);
}
`;

/** Relleno: como la inyección, donde el frente del lavado pasa entre uFrom y uTo (ver PIG_FILL_FRAG). */
export const SP_FILL_FRAG = HEADER + OUT4 + READ_G + GUM_GLSL + /* glsl */ `
uniform highp sampler2D uField;
uniform float uFrom, uTo, uWidth;
uniform vec4 uQ0, uQ1, uQ2;
float ramp(float x) { return smoothstep(0.0, 1.0, clamp(x / uWidth, 0.0, 1.0)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(uField, p, 0).r;
  float f = d < 0.0 ? 0.0 : ramp(uTo - d) - ramp(uFrom - d);
  f *= 1.0 - gum(p);
  o0 = texelFetch(uG0, p, 0) + f * uQ0;
  o1 = texelFetch(uG1, p, 0) + f * uQ1;
  o2 = texelFetch(uG2, p, 0) + f * uQ2;
  o3 = texelFetch(uG3, p, 0) + vec4(f * uQ2.x, 0.0, 0.0, 0.0);
}
`;

/**
 * Transporte conservativo (mismas reglas que PIG_ADV_FRAG, aplicadas a toda la mezcla a la vez):
 * advección con el agua, apertura (Marangoni) por la goma, deriva de granulación con la densidad media
 * de la mezcla, difusión y, en el modelo de película, movilidad suave y línea de marea.
 */
export const SP_ADV_FRAG = HEADER + OUT4 + READ_G + CONTACT_GLSL + /* glsl */ `
uniform sampler2D uState;
uniform sampler2D uPaper;
uniform float uVmax, uKGran, uGranFine, uKSpread, uSpreadGrain, uGamSat, uDiff, uDiffGum, uDiffDepth;

vec4 W(ivec2 p) { return texelFetch(uState, clG(p), 0); }
float HG(ivec2 p) { vec4 q = texelFetch(uPaper, clG(p), 0); return mix(q.b, q.r, uGranFine); }

// Flujo de la mezcla por la cara a (lado −) → b (lado +); F3.x = goma.
void face(vec4 a, vec4 b, ivec2 pa, ivec2 pb, float va, float vb, bool border,
          out vec4 F0, out vec4 F1, out vec4 F2, out vec4 F3) {
  F0 = vec4(0.0); F1 = vec4(0.0); F2 = vec4(0.0); F3 = vec4(0.0);
  if (border) return;
  pa = clG(pa); pb = clG(pb);
  vec4 a0 = texelFetch(uG0, pa, 0), a1 = texelFetch(uG1, pa, 0), a2 = texelFetch(uG2, pa, 0), a3 = texelFetch(uG3, pa, 0);
  vec4 b0 = texelFetch(uG0, pb, 0), b1 = texelFetch(uG1, pb, 0), b2 = texelFetch(uG2, pb, 0), b3 = texelFetch(uG3, pb, 0);
  float v0 = clamp(0.5 * (va + vb), -uVmax, uVmax);
  float gate = uFilm > 0.5 ? mob(a.r) * mob(b.r) : 1.0;
  if (uFilm > 0.5 && gate <= 0.0) return;
  if (uFilm > 0.5 || (a.r > uWmin && b.r > uWmin)) {
    float wa = max(a.r, 1e-4), wb = max(b.r, 1e-4);
    float thin = 1.0 - smoothstep(0.02, 0.10, 0.5 * (wa + wb));
    float hga = HG(pa), hgb = HG(pb);
    float gamA = min(a3.x / wa / uGamSat, 1.0);
    float gamB = min(b3.x / wb / uGamSat, 1.0);
    float grainMod = clamp(1.0 + uSpreadGrain * (1.0 - hga - hgb), 0.2, 2.0);
    float deep = smoothstep(uWmin, 0.02, min(wa, wb));
    float vMar = uKSpread * (gamA - gamB) * grainMod * deep;
    float rho = (a2.z + b2.z) / max(a2.x + b2.x, 1e-8);   // densidad media de la mezcla en la cara
    float vk = clamp(v0 + vMar + uKGran * rho * (hga - hgb) * thin, -uVmax, uVmax);
    float vg = clamp(v0 + vMar, -uVmax, uVmax);
    float dmin = min(wa, wb);
    // Más agua, más difusión: el pigmento viaja más lejos en una hoja muy mojada (tope 0.05 por cara).
    float kd = 1.0 + uDiffDepth * clamp((dmin - 0.02) / 0.1, 0.0, 1.0);
    float dif = min(uDiff * kd, 0.05), difG = min(uDiffGum * kd, 0.04);
    // Marea capilar hacia el borde solo en agua fina (al evaporarse); en una gota gruesa no.
    float e = uFilm > 0.5 ? clamp(uTide * (wa - wb), -0.04, 0.04) * (1.0 - smoothstep(0.04, 0.08, max(wa, wb))) : 0.0;
    bool up = vk >= 0.0, upe = e > 0.0;
    F0 = vk * (up ? a0 : b0) + dif * dmin * (a0 / wa - b0 / wb) + e * (upe ? a0 : b0);
    F1 = vk * (up ? a1 : b1) + dif * dmin * (a1 / wa - b1 / wb) + e * (upe ? a1 : b1);
    F2 = vk * (up ? a2 : b2) + dif * dmin * (a2 / wa - b2 / wb) + e * (upe ? a2 : b2);
    float fg = vg * (vg > 0.0 ? a3.x : b3.x) + difG * dmin * (a3.x / wa - b3.x / wb) + e * (upe ? a3.x : b3.x);
    F3 = vec4(fg, 0.0, 0.0, 0.0);
    F0 *= gate; F1 *= gate; F2 *= gate; F3 *= gate;
    return;
  }
  // Aguas someras, hacia o desde una celda seca: solo lo que el agua pueda cruzar.
  float o = v0 > 0.0 ? openFace(a.r, b.r, texelFetch(uPaper, pa, 0).b, texelFetch(uPaper, pb, 0).b, b.a, pb)
                     : openFace(b.r, a.r, texelFetch(uPaper, pb, 0).b, texelFetch(uPaper, pa, 0).b, a.a, pa);
  bool up = v0 > 0.0;
  F0 = v0 * o * (up ? a0 : b0);
  F1 = v0 * o * (up ? a1 : b1);
  F2 = v0 * o * (up ? a2 : b2);
  F3 = v0 * o * (up ? a3 : b3);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uG0, 0);
  ivec2 dx = ivec2(1, 0), dy = ivec2(0, 1);
  vec4 c = W(p), e = W(p + dx), w = W(p - dx), n = W(p + dy), s = W(p - dy);
  vec4 E0, E1, E2, E3, W0, W1, W2, W3, N0, N1, N2, N3, S0, S1, S2, S3;
  face(c, e, p, p + dx, c.g, e.g, p.x == sz.x - 1, E0, E1, E2, E3);
  face(w, c, p - dx, p, w.g, c.g, p.x == 0, W0, W1, W2, W3);
  face(c, n, p, p + dy, c.b, n.b, p.y == sz.y - 1, N0, N1, N2, N3);
  face(s, c, p - dy, p, s.b, c.b, p.y == 0, S0, S1, S2, S3);
  o0 = max(texelFetch(uG0, p, 0) - (E0 - W0) - (N0 - S0), vec4(0.0));
  o1 = max(texelFetch(uG1, p, 0) - (E1 - W1) - (N1 - S1), vec4(0.0));
  o2 = max(texelFetch(uG2, p, 0) - (E2 - W2) - (N2 - S2), vec4(0.0));
  o3 = max(texelFetch(uG3, p, 0) - (E3 - W3) - (N3 - S3), vec4(0.0));
}
`;

/**
 * Asentamiento y levantado: fracciones de la mezcla que pasan de G a D (dep) y de D a G (lift), con la
 * densidad y el poder de tinción medios de cada celda. Las dos pasadas calculan lo mismo.
 */
const SP_SETTLE_COMMON = HEADER + READ_G + /* glsl */ `
uniform sampler2D uD0, uD1, uD2;
uniform sampler2D uState, uPaper, uMask;
uniform float uWmin, uDt, uKS, uKStain, uKL, uKEdge, uGranFine, uGumLife, uFilm;

float M(ivec2 q) { return texelFetch(uMask, clG(q), 0).r; }

void fractions(out float dep, out float lift) {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float w = texelFetch(uState, p, 0).r;
  lift = 0.0;
  if (w < uWmin) { dep = 1.0; return; }
  vec4 g2 = texelFetch(uG2, p, 0), d2 = texelFetch(uD2, p, 0);
  float rho = g2.x > 1e-8 ? g2.z / g2.x : 0.0;
  float sigma = g2.x > 1e-8 ? g2.w / g2.x : 0.0;
  float sigmaD = d2.x > 1e-8 ? d2.w / d2.x : 1.0;
  vec4 pp = texelFetch(uPaper, p, 0);
  float h = mix(pp.b, pp.r, uGranFine);
  float wet4 = float(texelFetch(uState, clG(p + ivec2(1, 0)), 0).r > uWmin)
             + float(texelFetch(uState, clG(p - ivec2(1, 0)), 0).r > uWmin)
             + float(texelFetch(uState, clG(p + ivec2(0, 1)), 0).r > uWmin)
             + float(texelFetch(uState, clG(p - ivec2(0, 1)), 0).r > uWmin);
  float edge = uFilm > 0.5 ? clamp(2.0 * (1.0 - M(p)), 0.0, 1.0) : 1.0 - wet4 / 4.0;
  float valley = (1.0 - h) * (1.0 - h);
  float rate = (uKS * (0.05 + 2.5 * rho * valley) + uKStain * sigma) / max(w, 0.01) * (1.0 + uKEdge * edge);
  dep = 1.0 - exp(-uDt * rate);
  float wetF = smoothstep(uWmin, 0.05, w);
  lift = min(uDt * uKL * (1.0 - sigmaD) * wetF, 0.5);
}
`;

export const SP_SETTLE_G_FRAG = SP_SETTLE_COMMON + OUT4 + /* glsl */ `
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float dep, lift;
  fractions(dep, lift);
  o0 = texelFetch(uG0, p, 0) * (1.0 - dep) + texelFetch(uD0, p, 0) * lift;
  o1 = texelFetch(uG1, p, 0) * (1.0 - dep) + texelFetch(uD1, p, 0) * lift;
  o2 = texelFetch(uG2, p, 0) * (1.0 - dep) + texelFetch(uD2, p, 0) * lift;
  float w = texelFetch(uState, p, 0).r;
  o3 = vec4(w < uWmin ? 0.0 : texelFetch(uG3, p, 0).x * exp(-uDt / uGumLife), 0.0, 0.0, 0.0);
}
`;

export const SP_SETTLE_D_FRAG = SP_SETTLE_COMMON + /* glsl */ `
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float dep, lift;
  fractions(dep, lift);
  o0 = texelFetch(uD0, p, 0) * (1.0 - lift) + texelFetch(uG0, p, 0) * dep;
  o1 = texelFetch(uD1, p, 0) * (1.0 - lift) + texelFetch(uG1, p, 0) * dep;
  o2 = texelFetch(uD2, p, 0) * (1.0 - lift) + texelFetch(uG2, p, 0) * dep;
}
`;
