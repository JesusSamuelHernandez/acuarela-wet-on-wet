import { GUM_GLSL } from './gumShaders';
import { HEADER } from './shaders';

/**
 * Pasadas GLSL del modelo de agua «película» (FilmWater). Mismo estado que el de aguas someras:
 * r = w (agua en superficie), g, b = u, v (texel/sub-paso), a = s (humedad del papel).
 *
 * El agua de una pincelada es una película fina dominada por la tensión superficial y el papel:
 * no tiene presión hidrostática ni inercia apreciables (no se nivela ni oscila como en una alberca).
 * - w no se transporta por presión: avanza despacio por difusión (más por los valles del papel), la
 *   velocidad la arrastra un poco y se evapora de forma exponencial (las orillas finas se secan antes
 *   y el borde retrocede de forma continua, sin escalones de rejilla).
 * - La velocidad solo la crean el pincel (arrastre, remover) y la densidad del pigmento; es
 *   incompresible (proyección de presión), conserva remolinos (vorticity confinement), se amortigua
 *   sola y solo vive donde hay agua. Inspirado en watercolor-playground (msurguy, MIT).
 */

/** Velocidad: auto-advección, amortiguación, densidad del pigmento y confinamiento a lo mojado. */
export const F_VEL_FRAG = HEADER + /* glsl */ `
uniform float uK, uDamp, uThinDamp, uWmin, uWref, uKDense;
uniform sampler2D uPig;
uniform vec3 uRhoW;
float R(ivec2 q, float rc) {
  float w = S(q).r;
  return w > uWmin ? dot(texelFetch(uPig, cl(q), 0).rgb, uRhoW) / w : rc;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 sz = vec2(textureSize(uSrc, 0));
  vec4 c = S(p);
  vec2 vel = texture(uSrc, (gl_FragCoord.xy - uK * c.gb) / sz).gb;
  float thin = 1.0 - smoothstep(0.0, 0.05, c.r);
  vel *= exp(-uK * (uDamp + uThinDamp * thin));
  // Agua de densidad variable: la cargada de pigmento se mete bajo la limpia (vetas y remolinos).
  if (c.r > uWmin && uKDense > 0.0) {
    float rc = dot(texelFetch(uPig, p, 0).rgb, uRhoW) / c.r;
    vec2 gr = 0.5 * vec2(R(p + ivec2(1, 0), rc) - R(p - ivec2(1, 0), rc), R(p + ivec2(0, 1), rc) - R(p - ivec2(0, 1), rc));
    vel -= uK * uKDense * c.r * gr;
  }
  vel *= smoothstep(uWmin, uWref, c.r);
  outColor = vec4(c.r, vel, c.a);
}
`;

/** Rotacional de la velocidad (r). */
export const F_CURL_FRAG = HEADER + /* glsl */ `
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float c = 0.5 * ((S(p + ivec2(1, 0)).b - S(p - ivec2(1, 0)).b) - (S(p + ivec2(0, 1)).g - S(p - ivec2(0, 1)).g));
  outColor = vec4(c, 0.0, 0.0, 1.0);
}
`;

/** Vorticity confinement: devuelve a los remolinos lo que la advección numérica disipa. */
export const F_VORT_FRAG = HEADER + /* glsl */ `
uniform sampler2D uCurl;
uniform float uVortK, uWmin, uWref;
float C(ivec2 q) { return texelFetch(uCurl, cl(q), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = S(p);
  vec2 f = 0.5 * vec2(abs(C(p + ivec2(0, 1))) - abs(C(p - ivec2(0, 1))), abs(C(p + ivec2(1, 0))) - abs(C(p - ivec2(1, 0))));
  f /= length(f) + 1e-6;
  vec2 vel = c.gb + uVortK * C(p) * f * vec2(1.0, -1.0) * smoothstep(uWmin, uWref, c.r);
  outColor = vec4(c.r, vel, c.a);
}
`;

/** Divergencia de la velocidad (r). */
export const F_DIV_FRAG = HEADER + /* glsl */ `
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = 0.5 * (S(p + ivec2(1, 0)).g - S(p - ivec2(1, 0)).g + S(p + ivec2(0, 1)).b - S(p - ivec2(0, 1)).b);
  outColor = vec4(d, 0.0, 0.0, 1.0);
}
`;

/** Una iteración de Jacobi de la presión (uSrc = presión). uScale < 1 en la primera: arranque tibio. */
export const F_JACOBI_FRAG = HEADER + /* glsl */ `
uniform sampler2D uDiv;
uniform float uScale;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float s = S(p + ivec2(1, 0)).r + S(p - ivec2(1, 0)).r + S(p + ivec2(0, 1)).r + S(p - ivec2(0, 1)).r;
  outColor = vec4((s * uScale - texelFetch(uDiv, p, 0).r) * 0.25, 0.0, 0.0, 1.0);
}
`;

/** Resta el gradiente de presión (velocidad sin divergencia), confina a lo mojado y acota. */
export const F_GRAD_FRAG = HEADER + /* glsl */ `
uniform sampler2D uP;
uniform float uWmin, uWref, uUmax;
float Pr(ivec2 q) { return texelFetch(uP, cl(q), 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0);
  vec4 c = S(p);
  vec2 vel = c.gb - 0.5 * vec2(Pr(p + ivec2(1, 0)) - Pr(p - ivec2(1, 0)), Pr(p + ivec2(0, 1)) - Pr(p - ivec2(0, 1)));
  vel *= smoothstep(uWmin, uWref, c.r);
  if (p.x == 0 && vel.x < 0.0) vel.x = 0.0;
  if (p.x == sz.x - 1 && vel.x > 0.0) vel.x = 0.0;
  if (p.y == 0 && vel.y < 0.0) vel.y = 0.0;
  if (p.y == sz.y - 1 && vel.y > 0.0) vel.y = 0.0;
  outColor = vec4(c.r, clamp(vel, vec2(-uUmax), vec2(uUmax)), c.a);
}
`;

/**
 * Agua: un poco arrastrada por la velocidad, avanza por difusión (más por los valles: borde
 * irregular que sigue el grano) y se seca de forma exponencial más una pérdida lineal (las capas
 * finas terminan de secarse). s = humedad del papel: recuerda dónde hubo agua y se va secando.
 */
export const F_WATER_FRAG = HEADER + GUM_GLSL + /* glsl */ `
uniform float uK, uAdv, uSpread, uGrain, uDecay, uLin, uWcut, uSDecay, uSCap, uWsp, uWpin, uPinBreak, uWcap;
// Línea de contacto anclada: entre una celda mojada y una seca la cara solo se abre si la más mojada
// supera uPinBreak (el ángulo de contacto se rompe). Así una gota o un trazo en seco conservan su borde.
float open2(float a, float b) { return (min(a, b) >= uWpin || max(a, b) >= uPinBreak) ? 1.0 : 0.0; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 sz = vec2(textureSize(uSrc, 0));
  vec4 c = S(p);
  // Bajo el líquido de enmascarar nunca hay agua: sin ella tampoco entra pigmento.
  if (gum(p) > 0.5) { outColor = vec4(0.0, 0.0, 0.0, c.a * uSDecay); return; }
  // La cúpula de una gota no se deja arrastrar por los remolinos (la tensión superficial la mantiene).
  // Solo las gotas pasan de wcap: ni el pincel ni «Mojar la hoja» llegan ahí.
  float dome = smoothstep(uWcap, 1.3 * uWcap, c.r);
  vec2 xy = gl_FragCoord.xy - uAdv * uK * c.gb * (1.0 - dome);
  float w = texture(uSrc, xy / sz).r;
  float n1 = texture(uSrc, (xy + vec2(1.6, 0.0)) / sz).r, n2 = texture(uSrc, (xy - vec2(1.6, 0.0)) / sz).r;
  float n3 = texture(uSrc, (xy + vec2(0.0, 1.6)) / sz).r, n4 = texture(uSrc, (xy - vec2(0.0, 1.6)) / sz).r;
  // La máscara es una pared: el agua no se pierde por ella.
  if (uGumOn > 0.5) {
    if (gum(ivec2(xy + vec2(1.6, 0.0))) > 0.5) n1 = w;
    if (gum(ivec2(xy - vec2(1.6, 0.0))) > 0.5) n2 = w;
    if (gum(ivec2(xy + vec2(0.0, 1.6))) > 0.5) n3 = w;
    if (gum(ivec2(xy - vec2(0.0, 1.6))) > 0.5) n4 = w;
  }
  float n = 0.25 * (n1 + n2 + n3 + n4);
  float flow = 0.25 * (open2(w, n1) * (n1 - w) + open2(w, n2) * (n2 - w)
                     + open2(w, n3) * (n3 - w) + open2(w, n4) * (n4 - w));
  vec4 pp = P(p);
  float h = mix(pp.b, pp.r, 0.6);
  // Difusión no lineal (medio poroso, D ∝ w²): la película gruesa avanza y la fina casi no, así el
  // frente es nítido y se detiene solo; la lineal dejaba una cola fina que crecía sin fin (bordes borrosos).
  float wm = 0.5 * (w + n) / uWsp;
  float sp = uSpread * min(wm * wm, 1.0) * clamp(1.0 + uGrain * (1.0 - 2.0 * h), 0.2, 2.0);
  // La cúpula de una gota (agua más gruesa que uPinBreak) conserva su forma: la tensión superficial
  // la sostiene; solo se nivela la parte fina, que se une a la película de alrededor.
  sp *= 1.0 - smoothstep(uWcap, 1.3 * uWcap, min(w, n));
  w += sp * flow;
  w = max(w * uDecay - uLin, 0.0);
  if (w < uWcut) w = 0.0;
  float s = max(c.a * uSDecay, min(w, uSCap));
  outColor = vec4(w, c.gb, s);
}
`;
