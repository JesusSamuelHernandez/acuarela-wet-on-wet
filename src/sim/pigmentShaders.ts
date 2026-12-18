import { GUM_GLSL } from './gumShaders';
import { CONTACT_GLSL } from './shaders';

/**
 * Pasadas GLSL del pigmento. Cada pigmento k vive en un canal (r,g,b) de dos texturas:
 *   G = masa en suspensión por celda (se mueve con el agua)
 *   D = masa depositada/fijada en el papel
 * Concentración en el agua: C = g / w.
 * El estado del agua (uState) es: r = w, g = u, b = v, a = s.
 */
const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 outColor;
`;

/**
 * Inyección: añade g += f · uMass (perfil del pincel f ∈ [0,1], masa one-hot por pigmento).
 * La masa NO depende de cuánta agua quepa: un pincel cargado que toca un charco lleno suelta su
 * pigmento igual (antes se escalaba con el Δw de la inyección de agua y sobre agua al tope no entraba).
 */
export const PIG_INJECT_FRAG = HEADER + GUM_GLSL + /* glsl */ `
uniform sampler2D uSrc;    // G
uniform vec2 uA;
uniform vec2 uB;
uniform float uR, uRb;   // radio en a y en b
uniform float uCont;     // 0..1: cuánto se descuenta del disco en a, ya cubierto por el tramo anterior
uniform vec3 uMass;        // masa en el centro por pigmento (one-hot)
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 g = texelFetch(uSrc, p, 0);
  vec2 ab = uB - uA;
  float len2 = dot(ab, ab);
  float t = len2 > 0.0 ? clamp(dot(gl_FragCoord.xy - uA, ab) / len2, 0.0, 1.0) : 0.0;
  float d = length(gl_FragCoord.xy - (uA + ab * t));
  float f = max((1.0 - smoothstep(0.0, mix(uR, uRb, t), d)) - uCont * (1.0 - smoothstep(0.0, uR, length(gl_FragCoord.xy - uA))), 0.0) * (1.0 - gum(p));
  // La goma (canal a) entra con el pigmento, en la misma cantidad que su masa.
  outColor = vec4(g.rgb + f * uMass, g.a + f * (uMass.r + uMass.g + uMass.b));
}
`;

/**
 * Relleno: deposita pigmento (y su goma) donde el frente de un lavado pasa entre uFrom y uTo.
 * uField.r = distancia desde el punto tocado a través de la zona (−1 fuera). El frente es una rampa
 * de uWidth texels: sumando todos los frames, cada celda recibe exactamente una vez uMass.
 */
export const PIG_FILL_FRAG = HEADER + GUM_GLSL + /* glsl */ `
uniform sampler2D uSrc;    // G
uniform highp sampler2D uField;
uniform float uFrom, uTo, uWidth;
uniform vec3 uMass;
float ramp(float x) { return smoothstep(0.0, 1.0, clamp(x / uWidth, 0.0, 1.0)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 g = texelFetch(uSrc, p, 0);
  float d = texelFetch(uField, p, 0).r;
  float f = d < 0.0 ? 0.0 : (ramp(uTo - d) - ramp(uFrom - d)) * (1.0 - gum(p));
  outColor = vec4(g.rgb + f * uMass, g.a + f * (uMass.r + uMass.g + uMass.b));
}
`;

/**
 * Advección conservativa del pigmento con los mismos flujos por cara que el agua (incluida la
 * línea de contacto anclada), difusión proporcional al espesor y, entre celdas mojadas, una deriva
 * por pigmento hacia los valles del papel en capa fina, proporcional a su densidad (granulación).
 */
export const PIG_ADV_FRAG = HEADER + CONTACT_GLSL + /* glsl */ `
uniform sampler2D uSrc;    // G
uniform sampler2D uState;  // tras la pasada de velocidad
uniform sampler2D uPaper;
uniform float uVmax, uKGran, uGranFine, uKSpread, uSpreadGrain, uGamSat;
uniform vec3 uDiff, uRho;
uniform float uDiffGum, uDiffDepth;

ivec2 cl(ivec2 p) { return clamp(p, ivec2(0), textureSize(uSrc, 0) - 1); }
vec4 G(ivec2 p) { return texelFetch(uSrc, cl(p), 0); } // rgb pigmento, a goma
vec4 W(ivec2 p) { return texelFetch(uState, cl(p), 0); }
float H(ivec2 p) { return texelFetch(uPaper, cl(p), 0).b; } // relieve físico (suavizado)
// Relieve que ve la deriva de granulación: con parte del grano fino (entre celdas mojadas no abre
// canales de agua, solo reparte el pigmento entre crestas y valles a escala del grano).
float HG(ivec2 p) { vec4 q = texelFetch(uPaper, cl(p), 0); return mix(q.b, q.r, uGranFine); }

// Flujo de pigmento a través de la cara entre a (lado −) y b (lado +), positivo hacia b.
// Cota: |v| ≤ vmax por canal y difusión ≤ 0.04 → las salidas de una celda nunca superan g.
vec4 faceFlux(vec4 a, vec4 b, vec4 ga, vec4 gb, float va, float vb, float ha, float hb, ivec2 pa, ivec2 pb, bool border) {
  if (border) return vec4(0.0);
  float v0 = clamp(0.5 * (va + vb), -uVmax, uVmax);
  // Película: la cara deja pasar según la movilidad de ambos lados (suave, sin umbral por celda).
  float gate = uFilm > 0.5 ? mob(a.r) * mob(b.r) : 1.0;
  if (uFilm > 0.5 && gate <= 0.0) return vec4(0.0);
  if (uFilm > 0.5 || (a.r > uWmin && b.r > uWmin)) {
    a.r = max(a.r, 1e-4);
    b.r = max(b.r, 1e-4);
    // Ambas mojadas: la cara está abierta. El pigmento denso resbala de crestas a valles en capa fina.
    float thin = 1.0 - smoothstep(0.02, 0.10, 0.5 * (a.r + b.r));
    float hga = HG(pa), hgb = HG(pb);
    // Apertura (Marangoni): la goma que acompaña al pigmento baja la tensión superficial y la
    // superficie tira del agua con goma hacia el agua limpia. En un modelo promediado en profundidad
    // el agua apenas se mueve (la presión lo equilibra), pero pigmento y goma viajan con la
    // superficie: reciben una velocidad propia ∝ diferencia de tensoactivo Γ = min(goma/w / Γsat, 1).
    // La goma es un campo aparte que se agota (se adsorbe en las fibras, ver SETTLE): la apertura es
    // un fenómeno de pintura fresca. Un lavado viejo ya no se abre hacia una gota limpia, y la gota
    // puede empujar su pigmento hacia fuera (bloom). Solo en película brillante (en húmedo mate, sin
    // agua en superficie, no), más rápida por los valles del papel (frente plumoso), y solo entre
    // celdas mojadas: el borde seco la contiene.
    float gamA = min(ga.a / a.r / uGamSat, 1.0);
    float gamB = min(gb.a / b.r / uGamSat, 1.0);
    float grainMod = clamp(1.0 + uSpreadGrain * (1.0 - hga - hgb), 0.2, 2.0);
    float deep = smoothstep(uWmin, 0.02, min(a.r, b.r)); // película brillante: se abre; mate: no
    float vMar = uKSpread * (gamA - gamB) * grainMod * deep;
    vec3 vk = clamp(vec3(v0 + vMar) + uKGran * uRho * (hga - hgb) * thin, -uVmax, uVmax);
    float vg = clamp(v0 + vMar, -uVmax, uVmax);
    float dmin = min(a.r, b.r);
    // Más agua, más difusión: el pigmento viaja más lejos en una hoja muy mojada.
    float kd = 1.0 + uDiffDepth * clamp((dmin - 0.02) / 0.1, 0.0, 1.0);
    vec3 fp = vk * mix(gb.rgb, ga.rgb, step(0.0, vk)) + min(uDiff * kd, vec3(0.05)) * dmin * (ga.rgb / a.r - gb.rgb / b.r);
    float fg = vg * (vg > 0.0 ? ga.a : gb.a) + min(uDiffGum * kd, 0.04) * dmin * (ga.a / a.r - gb.a / b.r);
    if (uFilm < 0.5) return vec4(fp, fg);
    // Línea de marea: el agua acude a reponer lo que se evapora en la orilla, más fina, y arrastra
    // pigmento hacia el lado más seco; donde la movilidad se apaga, queda varado.
    // Marea capilar hacia el borde solo en agua fina (al evaporarse); en una gota gruesa no.
    float e = clamp(uTide * (a.r - b.r), -0.04, 0.04) * (1.0 - smoothstep(0.04, 0.08, max(a.r, b.r)));
    return (vec4(fp, fg) + e * (e > 0.0 ? ga : gb)) * gate;
  }
  // Hacia o desde una celda seca: solo lo que el agua pueda cruzar.
  float o = v0 > 0.0 ? openFace(a.r, b.r, ha, hb, b.a, pb) : openFace(b.r, a.r, hb, ha, a.a, pa);
  return v0 * (v0 > 0.0 ? ga : gb) * o;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0);
  ivec2 dx = ivec2(1, 0), dy = ivec2(0, 1);
  vec4 c = W(p), e = W(p + dx), w = W(p - dx), n = W(p + dy), s = W(p - dy);
  vec4 gc = G(p), ge = G(p + dx), gw = G(p - dx), gn = G(p + dy), gs = G(p - dy);
  float hc = H(p), he = H(p + dx), hw = H(p - dx), hn = H(p + dy), hs = H(p - dy);

  vec4 Fe = faceFlux(c, e, gc, ge, c.g, e.g, hc, he, p, p + dx, p.x == sz.x - 1);
  vec4 Fw = faceFlux(w, c, gw, gc, w.g, c.g, hw, hc, p - dx, p, p.x == 0);
  vec4 Fn = faceFlux(c, n, gc, gn, c.b, n.b, hc, hn, p, p + dy, p.y == sz.y - 1);
  vec4 Fs = faceFlux(s, c, gs, gc, s.b, c.b, hs, hc, p - dy, p, p.y == 0);

  outColor = max(gc - (Fe - Fw) - (Fn - Fs), vec4(0.0));
}
`;

/**
 * Asentamiento, levantado y fijación (una vez por frame, tras el secado).
 * Las dos pasadas (G y D) calculan lo mismo y escriben cada una su textura.
 */
const SETTLE_COMMON = HEADER + /* glsl */ `
uniform sampler2D uSrc;    // G
uniform sampler2D uD;
uniform sampler2D uState;  // tras el secado
uniform sampler2D uPaper;
uniform sampler2D uMask;   // humedad suavizada
uniform float uWmin, uDt, uKS, uKStain, uKL, uKEdge, uKDark, uGranFine, uGumLife;
uniform float uFilm;       // 1 = modelo de película: borde por la humedad suavizada, no por vecinos
uniform vec3 uRho, uSigma;

ivec2 cl(ivec2 p) { return clamp(p, ivec2(0), textureSize(uSrc, 0) - 1); }
float M(ivec2 q) { return texelFetch(uMask, cl(q), 0).r; }

// Banda del borde del charco: solo donde la humedad suavizada tiene la pendiente más fuerte.
float rimBand(ivec2 p) {
  vec2 gr = 0.5 * vec2(M(p + ivec2(1, 0)) - M(p - ivec2(1, 0)), M(p + ivec2(0, 1)) - M(p - ivec2(0, 1)));
  return smoothstep(0.04, 0.08, length(gr));
}

// dep = pasa de suspensión a fijado; lift = vuelve a suspensión;
// dark = factor extra SOLO para lo fijado (oscurecimiento artificial, no conserva masa; 0 por defecto).
void compute(out vec3 g, out vec3 d, out vec3 dep, out vec3 lift, out float dark) {
  ivec2 p = ivec2(gl_FragCoord.xy);
  g = texelFetch(uSrc, p, 0).rgb;
  d = texelFetch(uD, p, 0).rgb;
  float w = texelFetch(uState, p, 0).r;
  dark = 1.0 + uKDark * rimBand(p);
  lift = vec3(0.0);
  if (w < uWmin) {            // sin agua: todo el pigmento se fija
    dep = g;
    return;
  }
  // Relieve para la sedimentación: el físico (suavizado) con una parte del grano fino visible.
  // Solo el fino daba un punto negro por valle de una celda; solo el suavizado, granulación borrosa.
  vec4 pp = texelFetch(uPaper, p, 0);
  float h = mix(pp.b, pp.r, uGranFine);
  float wet4 = float(texelFetch(uState, cl(p + ivec2(1, 0)), 0).r > uWmin)
             + float(texelFetch(uState, cl(p - ivec2(1, 0)), 0).r > uWmin)
             + float(texelFetch(uState, cl(p + ivec2(0, 1)), 0).r > uWmin)
             + float(texelFetch(uState, cl(p - ivec2(0, 1)), 0).r > uWmin);
  float edge = uFilm > 0.5 ? clamp(2.0 * (1.0 - M(p)), 0.0, 1.0) : 1.0 - wet4 / 4.0;

  // El flujo que llega al papel es proporcional a la CONCENTRACIÓN (g/w), no a la masa de la
  // columna: en agua profunda el pigmento sigue en suspensión (y el flujo lo lleva al borde
  // anclado); en capa fina se fija enseguida. Por eso la tasa fraccional va como 1/w.
  // Sedimentación (kS): los densos se asientan sobre todo en los valles ((1-h)², contraste fuerte
  // cresta/valle). Adsorción (kStain): los tintantes se fijan en las fibras mientras aún hay agua,
  // de forma uniforme, así no acaban todos en los valles cuando el charco colapsa al secarse.
  float valley = (1.0 - h) * (1.0 - h);
  vec3 rate = (uKS * (vec3(0.05) + 2.5 * uRho * valley) + uKStain * uSigma)
            / max(w, 0.01) * (1.0 + uKEdge * edge);
  dep = g * (1.0 - exp(-uDt * rate));
  // Los poco tintantes pueden volver a la suspensión al mojar de nuevo.
  float wetF = smoothstep(uWmin, 0.05, w);
  lift = min(uDt * uKL * (1.0 - uSigma) * d * wetF, d * 0.5);
}
`;

export const SETTLE_G_FRAG = SETTLE_COMMON + /* glsl */ `
void main() {
  vec3 g, d, dep, lift;
  float dark;
  compute(g, d, dep, lift, dark);
  // La goma se agota: se adsorbe en las fibras (vida media uGumLife sub-pasos); sin agua, desaparece.
  ivec2 p = ivec2(gl_FragCoord.xy);
  float w = texelFetch(uState, p, 0).r;
  float gum = w < uWmin ? 0.0 : texelFetch(uSrc, p, 0).a * exp(-uDt / uGumLife);
  outColor = vec4(g - dep + lift, gum);
}
`;

export const SETTLE_D_FRAG = SETTLE_COMMON + /* glsl */ `
void main() {
  vec3 g, d, dep, lift;
  float dark;
  compute(g, d, dep, lift, dark);
  outColor = vec4(d + dep * dark - lift, texelFetch(uD, ivec2(gl_FragCoord.xy), 0).a);
}
`;
