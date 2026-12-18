import { GUM_GLSL } from './gumShaders';

/**
 * Pasadas GLSL del agua poco profunda.
 * Estado (uSrc):  r = w altura de agua, g = u, b = v velocidad (texel/paso), a = s saturación del papel.
 * Papel (uPaper): r = h altura visual, g = c capacidad de absorción, b = hφ altura FÍSICA (suavizada).
 * La física usa siempre hφ (ver Paper): el detalle de escala texel crea canales de una celda.
 */
export const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uSrc;
uniform sampler2D uPaper;
out vec4 outColor;

ivec2 cl(ivec2 p) { return clamp(p, ivec2(0), textureSize(uSrc, 0) - 1); }
vec4 S(ivec2 p) { return texelFetch(uSrc, cl(p), 0); }
vec4 P(ivec2 p) { return texelFetch(uPaper, cl(p), 0); }
float Hp(ivec2 p) { return texelFetch(uPaper, cl(p), 0).b; }
`;

/**
 * Línea de contacto anclada. El agua entra libremente en celdas ya mojadas, pero para invadir
 * una celda SECA la fuente necesita una profundidad efectiva mayor que un umbral de avance.
 * El umbral es mayor sobre crestas (h alto) → el frente sigue los valles y queda dentado; y
 * menor sobre papel húmedo (s alto) → el agua nueva se abre paso por zonas que se están secando.
 * Cuando el charco ya no tiene profundidad para avanzar, el borde queda anclado: al evaporarse
 * más rápido allí, el agua del interior acude a reponerlo y arrastra pigmento (anillo de café).
 *
 * Tensión superficial e isotropía: la profundidad que empuja el frente no es la de UNA vecina (eso
 * deja avanzar canales de una celda y crea escalones alineados con la rejilla), sino la profundidad
 * media del agua alrededor de la celda destino (gaussiana isótropa, canal g de la máscara),
 * normalizada para que junto a un frente recto valga la profundidad interior (factor 1/0.43 con σ=3).
 * Delante de la punta de un dedo estrecho esa media es casi 0 (no avanza) y en una muesca es mayor
 * (se rellena): la línea de contacto resiste curvarse. uTension mezcla 0 = criterio por cara antiguo,
 * 1 = criterio isótropo.
 *
 * Se comparte entre agua y pigmento para que ambos usen exactamente la misma apertura de cara.
 */
export const CONTACT_GLSL = /* glsl */ `
uniform sampler2D uMask;   // r = humedad suavizada, g = profundidad media suavizada
uniform float uWmin, uAlpha, uWadv, uSRef, uTension;
// Modelo de película (FilmWater): sin línea de contacto; el pigmento se mueve según su movilidad,
// una función suave de la humedad (sin umbrales por celda), y la línea de marea sale de un flujo
// hacia el lado más seco (uTide). uFilm = 0 en el modelo de aguas someras.
uniform float uFilm, uWmob, uTide;
float mob(float w) { return smoothstep(uWmin, uWmob, w); }
vec2 MW(ivec2 q) { return texelFetch(uMask, clamp(q, ivec2(0), textureSize(uMask, 0) - 1), 0).rg; }
float Mk(ivec2 q) { return MW(q).r; }
float openFace(float wa, float wb, float ha, float hb, float sb, ivec2 qb) {
  if (wb > uWmin) return 1.0;
  float damp = clamp(sb / uSRef, 0.0, 1.0);
  float thr = uWadv * (0.5 + hb) * (1.0 - 0.7 * damp);
  float drive = mix(wa, MW(qb).g / 0.43, uTension);
  return smoothstep(0.8 * thr, 1.2 * thr, drive + uAlpha * (ha - hb));
}
`;

/** Inyección del pincel: cápsula a→b con caída suave; satura en wcap. */
export const INJECT_FRAG = HEADER + GUM_GLSL + /* glsl */ `
uniform vec2 uA;
uniform vec2 uB;
uniform float uR, uRb;   // radio en a y en b
uniform float uCont;     // 0..1: cuánto se descuenta del disco en a, ya cubierto por el tramo anterior
uniform float uQ;
uniform float uWcap;
uniform vec2 uDrag;   // velocidad del pincel (texel/sub-paso, ya escalada y acotada)
uniform float uKDrag; // cuánto arrastra el agua que toca por inyección
uniform float uWmin;
uniform float uRadial; // gotero: velocidad hacia fuera del centro (texel/sub-paso en el borde)
void main() {
  vec4 s = S(ivec2(gl_FragCoord.xy));
  vec2 ab = uB - uA;
  float len2 = dot(ab, ab);
  float t = len2 > 0.0 ? clamp(dot(gl_FragCoord.xy - uA, ab) / len2, 0.0, 1.0) : 0.0;
  vec2 rel = gl_FragCoord.xy - (uA + ab * t);
  float d = length(rel);
  float free = 1.0 - gum(ivec2(gl_FragCoord.xy));
  float f = (1.0 - smoothstep(0.0, mix(uR, uRb, t), d)) * free;
  // El pincel que se mueve sobre agua la arrastra consigo: solo donde ya había agua (en seco no hay
  // fluido que empujar, el agua nueva sale con la velocidad del pincel al mezclarse en el paso siguiente).
  if (s.r > uWmin) s.gb = mix(s.gb, uDrag, uKDrag * f);
  float add = max(f - uCont * free * (1.0 - smoothstep(0.0, uR, length(gl_FragCoord.xy - uA))), 0.0);
  s.r = min(s.r + uQ * add, max(s.r, uWcap));
  // La gota que cae empuja el agua hacia fuera (máximo a media distancia del centro).
  if (uRadial > 0.0 && s.r > uWmin) s.gb += uRadial * 4.0 * f * (1.0 - f) * rel / max(d, 1.0);
  outColor = s;
}
`;

/** Relleno: añade agua donde pasa el frente del lavado (ver PIG_FILL_FRAG); satura en wcap. */
export const FILL_WATER_FRAG = HEADER + GUM_GLSL + /* glsl */ `
uniform highp sampler2D uField;
uniform float uFrom, uTo, uWidth, uQ, uWcap;
float ramp(float x) { return smoothstep(0.0, 1.0, clamp(x / uWidth, 0.0, 1.0)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = S(p);
  float d = texelFetch(uField, p, 0).r;
  float f = d < 0.0 ? 0.0 : ramp(uTo - d) - ramp(uFrom - d);
  f *= 1.0 - gum(p);
  s.r = min(s.r + uQ * f, max(s.r, uWcap));
  outColor = s;
}
`;

/**
 * Humedad suavizada: desenfoque gaussiano separable de la máscara mojada (dos pasadas).
 * uAxis = 0: horizontal, lee el estado del agua. uAxis = 1: vertical, lee la pasada anterior.
 * (Antes se muestreaba con paso de 3 texels, lo que producía aliasing y rayas.)
 */
export const MASK_FRAG = HEADER + /* glsl */ `
uniform float uWmin;
uniform float uSigma;
uniform int uAxis;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 dir = uAxis == 0 ? ivec2(1, 0) : ivec2(0, 1);
  vec2 sum = vec2(0.0);
  float wsum = 0.0;
  for (int i = -9; i <= 9; i++) {
    float wt = exp(-float(i * i) / (2.0 * uSigma * uSigma));
    vec4 v = S(p + dir * i);
    // Pasada 0: (indicador de mojado, profundidad); pasada 1: desenfoca ambos.
    sum += wt * (uAxis == 0 ? vec2(smoothstep(uWmin, 2.0 * uWmin, v.r), v.r) : v.rg);
    wsum += wt;
  }
  outColor = vec4(sum / wsum, 0.0, 1.0);
}
`;

/**
 * Velocidad: presión (η = w + α·h) con línea de contacto anclada, flujo capilar al borde,
 * flujo por densidad del pigmento (genera remolinos), vorticity confinement, fricción y límites.
 */
export const VEL_FRAG = HEADER + CONTACT_GLSL + /* glsl */ `
uniform sampler2D uPig;    // pigmento en suspensión (g1,g2,g3)
uniform vec3 uRhoW;        // exceso de densidad por unidad de masa de cada pigmento
uniform float uKDense, uKcap, uVort, uG, uW0, uMu0, uMu1, uUmax;

float M(ivec2 p) { return Mk(p); }
float gate(float w) { return smoothstep(0.0, uW0, w); }
float curl(ivec2 q) {
  return 0.5 * ((S(q + ivec2(1, 0)).b - S(q - ivec2(1, 0)).b) - (S(q + ivec2(0, 1)).g - S(q - ivec2(0, 1)).g));
}
// Exceso de densidad del agua por el pigmento disuelto (concentración ponderada).
float R(ivec2 q, float w) { return dot(texelFetch(uPig, cl(q), 0).rgb, uRhoW) / w; }

// Aceleración de presión que aporta la cara entre 'lo' (lado −) y 'hi' (lado +).
// d < 0: fluye hacia + (fuente lo); d > 0: hacia − (fuente hi). La fuente debe tener agua
// y la cara debe estar abierta (si el destino está seco, hace falta superar el umbral de avance).
float faceAcc(vec4 lo, vec4 hi, float hlo, float hhi, ivec2 plo, ivec2 phi) {
  float d = (hi.r + uAlpha * hhi) - (lo.r + uAlpha * hlo);
  float k = d < 0.0 ? gate(lo.r) * openFace(lo.r, hi.r, hlo, hhi, hi.a, phi)
                    : gate(hi.r) * openFace(hi.r, lo.r, hhi, hlo, lo.a, plo);
  return -uG * d * k;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0);
  ivec2 dx = ivec2(1, 0), dy = ivec2(0, 1);
  vec4 c = S(p), e = S(p + dx), w = S(p - dx), n = S(p + dy), s = S(p - dy);
  float hc = Hp(p), he = Hp(p + dx), hw = Hp(p - dx), hn = Hp(p + dy), hs = Hp(p - dy);

  vec2 vel = c.gb + 0.5 * vec2(faceAcc(c, e, hc, he, p, p + dx) + faceAcc(w, c, hw, hc, p - dx, p),
                               faceAcc(c, n, hc, hn, p, p + dy) + faceAcc(s, c, hs, hc, p - dy, p));

  // Flujo capilar hacia el borde en capa fina (refuerza el aporte al borde anclado).
  vec2 gm = 0.5 * vec2(M(p + dx) - M(p - dx), M(p + dy) - M(p - dy));
  float thinC = 1.0 - smoothstep(0.02, 0.10, c.r);
  vel -= uKcap * gm * thinC * gate(c.r);

  // Agua con densidad variable (modelo de Ripa): el agua cargada de pigmento, más densa, se
  // extiende por debajo de la limpia (−w·∇ρ). Donde ∇ρ no es paralelo a ∇w (el papel hace w
  // irregular) aparece rotacional: remolinos y vetas en la interfaz pigmento/agua.
  if (c.r > uWmin) {
    float rc = R(p, c.r);
    float re = e.r > uWmin ? R(p + ivec2(1, 0), e.r) : rc;
    float rw = w.r > uWmin ? R(p - ivec2(1, 0), w.r) : rc;
    float rn = n.r > uWmin ? R(p + ivec2(0, 1), n.r) : rc;
    float rs = s.r > uWmin ? R(p - ivec2(0, 1), s.r) : rc;
    vel -= uKDense * c.r * 0.5 * vec2(re - rw, rn - rs);
  }

  // Vorticity confinement: realimenta los remolinos que la advección numérica disiparía.
  float wc = curl(p);
  vec2 eta = 0.5 * vec2(abs(curl(p + ivec2(1, 0))) - abs(curl(p - ivec2(1, 0))),
                        abs(curl(p + ivec2(0, 1))) - abs(curl(p - ivec2(0, 1))));
  vec2 Nn = eta / (length(eta) + 1e-6);
  vel += uVort * wc * vec2(Nn.y, -Nn.x) * smoothstep(0.03, 0.12, c.r);

  // Fricción: sube cuando la capa es fina (el papel frena el flujo antes de secarse).
  float thin = 1.0 - smoothstep(0.0, 0.05, c.r);
  vel *= exp(-(uMu0 + uMu1 * thin));

  // Neumann: sin flujo normal a los bordes del lienzo.
  if (p.x == 0 && vel.x < 0.0) vel.x = 0.0;
  if (p.x == sz.x - 1 && vel.x > 0.0) vel.x = 0.0;
  if (p.y == 0 && vel.y < 0.0) vel.y = 0.0;
  if (p.y == sz.y - 1 && vel.y > 0.0) vel.y = 0.0;

  if (c.r < uWmin) vel = vec2(0.0);
  vel = clamp(vel, vec2(-uUmax), vec2(uUmax));
  outColor = vec4(c.r, vel, c.a);
}
`;

/**
 * Advección: w con flujo upwind por caras (conserva masa) respetando la línea de contacto;
 * u,v semi-Lagrangiana.
 */
export const ADV_FRAG = HEADER + CONTACT_GLSL + /* glsl */ `
float flux(vec4 lo, vec4 hi, float hlo, float hhi, ivec2 plo, ivec2 phi, float v, bool border) {
  if (border) return 0.0;
  if (v > 0.0) return v * lo.r * openFace(lo.r, hi.r, hlo, hhi, hi.a, phi);
  return v * hi.r * openFace(hi.r, lo.r, hhi, hlo, lo.a, plo);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0);
  ivec2 dx = ivec2(1, 0), dy = ivec2(0, 1);
  vec4 c = S(p), e = S(p + dx), w = S(p - dx), n = S(p + dy), s = S(p - dy);
  float hc = Hp(p), he = Hp(p + dx), hw = Hp(p - dx), hn = Hp(p + dy), hs = Hp(p - dy);

  float Fe = flux(c, e, hc, he, p, p + dx, 0.5 * (c.g + e.g), p.x == sz.x - 1);
  float Fw = flux(w, c, hw, hc, p - dx, p, 0.5 * (w.g + c.g), p.x == 0);
  float Fn = flux(c, n, hc, hn, p, p + dy, 0.5 * (c.b + n.b), p.y == sz.y - 1);
  float Fs = flux(s, c, hs, hc, p - dy, p, 0.5 * (s.b + c.b), p.y == 0);

  float wNew = max(c.r - (Fe - Fw) - (Fn - Fs), 0.0);

  vec2 vel = texture(uSrc, (gl_FragCoord.xy - c.gb) / vec2(sz)).gb;
  if (wNew < uWmin) vel = vec2(0.0);
  outColor = vec4(wNew, vel, c.a);
}
`;

/**
 * Secado: evaporación no uniforme (más en perímetro y capa fina) y absorción hacia s.
 * Se ejecuta como mucho una vez por frame con uDt = sub-pasos acumulados × dryRate: en half float,
 * una pérdida por paso menor que ~5e-4·w se redondea a cero, así que agrupar los pasos la hace visible.
 */
export const DRY_FRAG = HEADER + /* glsl */ `
uniform float uWmin, uE0, uE1, uE2, uKA, uSCap, uES, uDt;
uniform sampler2D uMask;   // humedad suavizada (r)
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = S(p);
  float w = c.r;
  float s = c.a;
  // Sin agua en superficie, el agua absorbida también se evapora: el papel acaba secándose.
  if (w < uWmin) s = max(s - uDt * uE0 * uES, 0.0);
  if (w > 0.0) {
    float wet4 = float(S(p + ivec2(1, 0)).r > uWmin) + float(S(p - ivec2(1, 0)).r > uWmin)
               + float(S(p + ivec2(0, 1)).r > uWmin) + float(S(p - ivec2(0, 1)).r > uWmin);
    // Una gota aislada por debajo de wmin se pierde; el frente que avanza (con vecino mojado) no.
    if (w < uWmin && wet4 == 0.0) {
      w = 0.0;
    } else {
      // Perímetro continuo (humedad suavizada, banda de ~σ celdas) y algo desigual según el grano del
      // papel. Con el criterio binario (vecino seco) toda una columna junto a un borde recto se secaba a la
      // vez y el borde retrocedía en escalones de una celda: el flujo capilar dejaba una línea por escalón.
      float m = texelFetch(uMask, p, 0).r;
      float edge = (w > uWmin) ? clamp(2.0 * (1.0 - m), 0.0, 1.0) * (0.6 + 0.8 * P(p).r) : 0.0;
      w = max(w - uDt * uE0 * (1.0 + uE1 * edge + uE2 * exp(-w / 0.03)), 0.0);

      float cap = max(P(p).g * uSCap, 1e-4);
      float ds = min(w, uDt * uKA * max(1.0 - s / cap, 0.0)) * step(uWmin, w);
      s += ds;
      w -= ds;
    }
  }
  outColor = vec4(w, c.gb, s);
}
`;
