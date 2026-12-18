import { BAND_TO_RGB, PAPER_R } from '../color/km';
import { FULL_STRENGTH_MASS, spectralOf, type PigmentDef } from '../color/pigments';
import { FullscreenQuad, RenderTarget, type TargetSet } from '../gl/framebuffer';
import { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import { PAPER_PRESETS } from '../paper/presets';

/**
 * Vista del papel con relieve de luz rasante y, opcionalmente, brillo de humedad
 * a partir del estado del agua (w en el canal r de uState).
 * Más adelante será la base sobre la que se componen las capas de pigmento.
 */
const VIEW_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPaper;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uRelief;
uniform vec3 uLight;
uniform float uWet;     // 0 apaga el brillo de humedad (p. ej. al exportar PNG)
uniform float uDebug;   // 1 = falso color de w y s
uniform float uWcap;
// Pigmento como mezcla espectral (ver spectralShaders.ts): 0 = K bandas 0-3, 1 = K bandas 4-7,
// 2 = (m, S, ρm, σm). K y S ya están en unidades de fuerza completa.
uniform sampler2D uG0, uG1, uG2;   // en suspensión
uniform sampler2D uD0, uD1, uD2;   // fijado
uniform float uMassScale;          // 1 / masa de "fuerza completa" (para la tinta)
uniform sampler2D uIG;             // tinta en suspensión (r)
uniform sampler2D uID;             // tinta fijada (r)
uniform vec4 uKInk[2];             // K de la tinta por unidad de fuerza completa
uniform float uSInk;
uniform vec4 uPaperR[2];           // reflectancia del papel
uniform vec4 uM[6];                // bandas → sRGB lineal: canal c en uM[2c], uM[2c+1]
uniform sampler2D uGum;            // líquido de enmascarar
uniform float uGumOn;
in vec2 vUv;
out vec4 outColor;

// Capa de absorción KX y dispersión SX sobre un fondo Rg (por banda). Sin dispersión: filtro (e^(−2KX)).
vec4 layerKM(vec4 KX, vec4 SX, vec4 Rg) {
  vec4 a = 1.0 + KX / max(SX, vec4(1e-6));
  vec4 b = sqrt(max(a * a - 1.0, vec4(1e-8)));
  vec4 coth = 1.0 / tanh(min(b * SX, 20.0));
  vec4 Rs = (1.0 - Rg * (a - b * coth)) / (a - Rg + b * coth);
  return mix(Rs, Rg * exp(-2.0 * KX), lessThan(SX, vec4(1e-4)));
}

// Una capa (mezcla K lo/hi, dispersión s, más ink fuerzas completas de tinta) sobre Rlo/Rhi.
void glaze(vec4 klo, vec4 khi, float s, float ink, inout vec4 Rlo, inout vec4 Rhi) {
  klo += ink * uKInk[0];
  khi += ink * uKInk[1];
  vec4 sv = vec4(s + ink * uSInk);
  Rlo = layerKM(klo, sv, Rlo);
  Rhi = layerKM(khi, sv, Rhi);
}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Papel con sus veladuras visto en uv (sin agua encima).
vec3 surface(vec2 uv) {
  float h  = texture(uPaper, uv).r;
  float hx = texture(uPaper, uv + vec2(uTexel.x, 0.0)).r - texture(uPaper, uv - vec2(uTexel.x, 0.0)).r;
  float hy = texture(uPaper, uv + vec2(0.0, uTexel.y)).r - texture(uPaper, uv - vec2(0.0, uTexel.y)).r;
  vec3 n = normalize(vec3(-hx * uRelief * 1.6, -hy * uRelief * 1.6, 1.0));
  vec3 l = normalize(uLight);
  // Superficie plana = 1.0; crestas hacia la luz aclaran, valles oscurecen (compresión suave).
  float shade = 1.0 + 0.16 * tanh((dot(n, l) - l.z) * 3.0);
  float valley = mix(1.0 - 0.05 * uRelief, 1.0, h);
  // Veladuras (Kubelka-Munk espectral): la capa fijada (mezcla + tinta) y encima la húmeda.
  vec4 Rlo = uPaperR[0], Rhi = uPaperR[1];
  glaze(texture(uD0, uv), texture(uD1, uv), texture(uD2, uv).g, texture(uID, uv).r * uMassScale, Rlo, Rhi);
  glaze(texture(uG0, uv), texture(uG1, uv), texture(uG2, uv).g, texture(uIG, uv).r * uMassScale, Rlo, Rhi);
  vec3 lin = vec3(dot(uM[0], Rlo) + dot(uM[1], Rhi), dot(uM[2], Rlo) + dot(uM[3], Rhi), dot(uM[4], Rlo) + dot(uM[5], Rhi));
  return toSrgb(lin) * shade * valley;
}

float WS(vec2 uv) { return texture(uState, uv).r; }

void main() {
  vec4 st = texture(uState, vUv);
  vec3 col;
  if (uDebug > 0.5) {
    col = surface(vUv);
    float w = clamp(st.r / uWcap, 0.0, 1.0);
    float s = clamp(st.a * 10.0, 0.0, 1.0);
    col = mix(col, vec3(0.1, 0.35 + 0.5 * s, 0.9 * w + 0.1), clamp(w * 3.0, 0.0, 1.0) * 0.85);
  } else if (uWet > 0.0 && st.r > 0.0) {
    vec3 l = normalize(uLight);
    // Pendiente de la lámina de agua (por texel), con un poco de suavizado (radio 1.5 texels).
    vec2 e = uTexel * 1.5;
    vec2 g = vec2(WS(vUv + vec2(e.x, 0.0)) - WS(vUv - vec2(e.x, 0.0)),
                  WS(vUv + vec2(0.0, e.y)) - WS(vUv - vec2(0.0, e.y))) / 3.0;
    float slope = length(g);
    // «Grueso» = gota o charco con cúpula; la película fina de la hoja mojada no hace lente.
    // Solo gotas (el pincel no pasa de wcap); se mira 4 texels alrededor para cubrir también su falda.
    float wNear = st.r;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.785398;
      wNear = max(wNear, WS(vUv + vec2(cos(ang), sin(ang)) * uTexel * 5.0));
    }
    float thick = smoothstep(1.0 * uWcap, 1.3 * uWcap, wNear) * smoothstep(0.0, 0.03, st.r);
    // Lente: la cúpula aumenta el papel de debajo (se mira hacia el centro de la gota).
    vec2 ruv = vUv + g * 50.0 * uTexel * thick;
    col = surface(ruv);
    // Papel mojado: un poco más oscuro y saturado, casi sin tinte.
    float wet = smoothstep(0.0, 0.012, st.r);
    col = mix(col, pow(col, vec3(1.06)) * 0.975, wet * uWet);
    // Normal del agua: solo la pendiente del agua (sin la del papel, que daba un brillo aceitoso).
    vec3 nw = normalize(vec3(-g * 55.0, 1.0));
    vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
    float ndh = max(dot(nw, hv), 0.0);
    // Brillo especular pequeño y nítido en la cúpula; en la película fina, apenas un satinado.
    float spec = pow(ndh, 600.0) * 1.1 * thick + pow(ndh, 80.0) * 0.05 * (1.0 - thick) * wet;
    // Borde de la gota: más oscuro donde la superficie se inclina mucho (la luz se refracta fuera).
    // Borde de la gota: la franja exterior (agua aún fina junto a la cúpula) se ve más oscura, como
    // la línea de contacto de una gota real; en un charco de pincel, solo un poco donde hay pendiente.
    float rim = thick * (1.0 - smoothstep(0.3 * uWcap, 0.9 * uWcap, st.r))
              + 0.2 * smoothstep(0.004, 0.03, slope) * smoothstep(0.01, 0.08, st.r) * (1.0 - thick);
    col *= 1.0 - 0.28 * rim * uWet;
    // Cáustica: la gota concentra la luz en su lado opuesto a la luz.
    float away = max(-dot(normalize(g + 1e-6), normalize(l.xy)), 0.0);
    col += vec3(0.05) * thick * smoothstep(0.01, 0.03, slope) * away * uWet;
    col *= 1.0 - 0.04 * thick * uWet;   // el agua gruesa apaga un poco el papel de debajo
    // Sombra que proyecta la gota sobre el papel, del lado contrario a la luz.
    float wl = WS(vUv + normalize(l.xy) * uTexel * 8.0);
    float shadow = smoothstep(1.03 * uWcap, 1.35 * uWcap, wl) * (1.0 - smoothstep(0.02, 0.08, st.r)); // solo sobre el papel junto a la gota, no dentro
    col *= 1.0 - 0.38 * shadow * uWet;
    col += vec3(spec) * uWet;
  } else {
    col = surface(vUv);
    if (uWet > 0.0) {
      // Sombra de una gota vecina sobre papel seco.
      vec3 l = normalize(uLight);
      float wl = WS(vUv + normalize(l.xy) * uTexel * 8.0);
      col *= 1.0 - 0.38 * smoothstep(1.03 * uWcap, 1.35 * uWcap, wl) * uWet;
    }
  }
  if (uGumOn > 0.5) {
    // Película de goma: azulada y translúcida, con un canto que brilla hacia la luz y sombrea al otro lado.
    float k = smoothstep(0.25, 0.75, texture(uGum, vUv).r);
    vec2 e = uTexel * 1.2;
    vec2 g = vec2(texture(uGum, vUv + vec2(e.x, 0.0)).r - texture(uGum, vUv - vec2(e.x, 0.0)).r,
                  texture(uGum, vUv + vec2(0.0, e.y)).r - texture(uGum, vUv - vec2(0.0, e.y)).r);
    float lit = -dot(g, normalize(uLight.xy));
    col = mix(col, mix(col, vec3(0.50, 0.70, 0.78), 0.62) + 0.22 * lit, k);
    col *= 1.0 - 0.22 * (1.0 - k) * max(-lit, 0.0); // sombra fina sobre el papel
  }
  outColor = vec4(col, 1.0);
}
`;

export interface PigmentLayers {
  /** Mezcla espectral en suspensión y fijada (ver spectralShaders.ts). */
  g: TargetSet;
  d: TargetSet;
  /** Tinta de la pluma (canal r de sus G y D) y su color. */
  ink?: { g: RenderTarget; d: RenderTarget; def: PigmentDef };
}

export interface ViewOptions {
  /** 0..1, intensidad del brillo de humedad. 0 al exportar. */
  wet: number;
  debug: boolean;
  wcap: number;
  /** Líquido de enmascarar a la vista (null al exportar). */
  gum?: RenderTarget | null;
}

export class PaperView {
  private readonly program: Program;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
  ) {
    this.program = new Program(gl, VIEW_FRAG);
  }

  draw(
    paper: Paper,
    state: RenderTarget,
    pigments: PigmentLayers,
    opts: ViewOptions = { wet: 1, debug: false, wcap: 0.25 },
  ): void {
    const preset = PAPER_PRESETS[paper.kind];
    const { gl } = this;
    state.bindTexture(1);
    const g = pigments.g.bindTextures(2); // 2, 3, 4 (la goma, 5ª textura de G, no se dibuja)
    const d = pigments.d.bindTextures(6); // 6, 7, 8
    // Sin tinta se enlaza la masa fijada como relleno con K = S = 0 (no tiñe).
    (pigments.ink?.g ?? pigments.d.targets[0]).bindTexture(9);
    (pigments.ink?.d ?? pigments.d.targets[0]).bindTexture(10);
    const ink = pigments.ink ? spectralOf(pigments.ink.def) : null;
    gl.useProgram(this.program.program);
    gl.uniform4fv(this.program.loc("uKInk"), ink ? new Float32Array(ink.K) : new Float32Array(8));
    gl.uniform1f(this.program.loc('uSInk'), ink ? ink.S[0] : 0);
    gl.uniform4fv(this.program.loc('uPaperR'), new Float32Array(PAPER_R));
    gl.uniform4fv(this.program.loc('uM'), new Float32Array(BAND_TO_RGB.flat()));
    this.program
      .use()
      .set1i('uPaper', paper.target.bindTexture(0))
      .set1i('uState', 1)
      .set1i('uG0', g[0]).set1i('uG1', g[1]).set1i('uG2', g[2])
      .set1i('uD0', d[0]).set1i('uD1', d[1]).set1i('uD2', d[2])
      .set1i('uIG', 9)
      .set1i('uID', 10)
      .set1f('uMassScale', 1 / FULL_STRENGTH_MASS)
      .set2f('uTexel', 1 / paper.width, 1 / paper.height)
      .set1f('uRelief', preset.relief)
      .set1f('uWet', opts.wet)
      .set1f('uDebug', opts.debug ? 1 : 0)
      .set1f('uWcap', opts.wcap);
    this.program.set1f('uGumOn', opts.gum ? 1 : 0);
    if (opts.gum) this.program.set1i('uGum', opts.gum.bindTexture(11));
    gl.uniform3f(this.program.loc('uLight'), -0.55, 0.6, 0.45);
    this.quad.pass(this.program, null);
  }
}
