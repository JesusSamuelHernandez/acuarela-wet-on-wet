import { BAND_TO_RGB, PAPER_R } from '../color/km';
import { FULL_STRENGTH_MASS, spectralOf, type PigmentDef } from '../color/pigments';
import { FullscreenQuad, RenderTarget } from '../gl/framebuffer';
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
uniform sampler2D uG;        // pigmento en suspensión (rgb = 3 pigmentos)
uniform sampler2D uD;        // pigmento fijado
uniform float uMassScale;    // 1 / masa de "fuerza completa"
uniform sampler2D uIG;       // tinta en suspensión (r)
uniform sampler2D uID;       // tinta fijada (r)
// Capa seca horneada (colores cuyo canal se reutilizó): K por banda (lo, hi) y S, ya en fuerza completa.
uniform sampler2D uBLo;
uniform sampler2D uBHi;
uniform sampler2D uBS;
uniform float uBaked;        // 0 = no hay capa horneada
// Kubelka-Munk espectral, 8 bandas en dos vec4 (lo = 400-550 nm, hi = 550-700 nm).
// Pigmento p (0..2 colores, 3 tinta): K y S por unidad de fuerza completa en uK[2p], uK[2p+1].
uniform vec4 uK[8];
uniform vec4 uS[8];
uniform vec4 uPaperR[2];     // reflectancia del papel
uniform vec4 uM[6];          // bandas → sRGB lineal: canal c en uM[2c], uM[2c+1]
in vec2 vUv;
out vec4 outColor;

// Capa de absorción KX y dispersión SX sobre un fondo Rg (por banda). Sin dispersión: filtro (e^(−2KX)).
vec4 layerKM(vec4 KX, vec4 SX, vec4 Rg) {
  vec4 a = 1.0 + KX / max(SX, vec4(1e-6));
  vec4 b = sqrt(max(a * a - 1.0, vec4(1e-8)));
  vec4 coth = 1.0 / tanh(min(b * SX, vec4(20.0)));
  vec4 Rs = (1.0 - Rg * (a - b * coth)) / (a - Rg + b * coth);
  return mix(Rs, Rg * exp(-2.0 * KX), lessThan(SX, vec4(1e-4)));
}

// Reflectancia de la mezcla x (cantidades en fuerza completa: 3 colores + tinta) sobre Rg, más una
// absorción (k0lo, k0hi) y dispersión s0 ya sumadas (la capa horneada; 0 en la capa húmeda).
void glaze(vec4 x, vec4 k0lo, vec4 k0hi, float s0, inout vec4 Rlo, inout vec4 Rhi) {
  vec4 klo = k0lo + x.x * uK[0] + x.y * uK[2] + x.z * uK[4] + x.w * uK[6];
  vec4 khi = k0hi + x.x * uK[1] + x.y * uK[3] + x.z * uK[5] + x.w * uK[7];
  vec4 slo = vec4(s0) + x.x * uS[0] + x.y * uS[2] + x.z * uS[4] + x.w * uS[6];
  vec4 shi = vec4(s0) + x.x * uS[1] + x.y * uS[3] + x.z * uS[5] + x.w * uS[7];
  Rlo = layerKM(klo, slo, Rlo);
  Rhi = layerKM(khi, shi, Rhi);
}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  float h  = texture(uPaper, vUv).r;
  float hx = texture(uPaper, vUv + vec2(uTexel.x, 0.0)).r - texture(uPaper, vUv - vec2(uTexel.x, 0.0)).r;
  float hy = texture(uPaper, vUv + vec2(0.0, uTexel.y)).r - texture(uPaper, vUv - vec2(0.0, uTexel.y)).r;

  vec3 n = normalize(vec3(-hx * uRelief * 1.6, -hy * uRelief * 1.6, 1.0));
  vec3 l = normalize(uLight);
  float lambert = dot(n, l);
  // Superficie plana = 1.0; crestas hacia la luz aclaran, valles oscurecen.
  // Compresión suave (tanh) para que el relieve nunca llegue a negro/blanco puro.
  float shade = 1.0 + 0.16 * tanh((lambert - l.z) * 3.0);
  float valley = mix(1.0 - 0.05 * uRelief, 1.0, h);

  // Veladuras (Kubelka-Munk espectral): la capa fijada sobre el papel y encima la húmeda.
  vec4 Rlo = uPaperR[0], Rhi = uPaperR[1];
  // La capa seca junta lo fijado (D, tinta) y lo horneado: K y S se suman con la masa.
  glaze(vec4(texture(uD, vUv).rgb, texture(uID, vUv).r) * uMassScale,
        texture(uBLo, vUv) * uBaked, texture(uBHi, vUv) * uBaked, texture(uBS, vUv).r * uBaked, Rlo, Rhi);
  glaze(vec4(texture(uG, vUv).rgb, texture(uIG, vUv).r) * uMassScale, vec4(0.0), vec4(0.0), 0.0, Rlo, Rhi);
  vec3 lin = vec3(dot(uM[0], Rlo) + dot(uM[1], Rhi), dot(uM[2], Rlo) + dot(uM[3], Rhi), dot(uM[4], Rlo) + dot(uM[5], Rhi));
  // El relieve y la humedad se aplican sobre el color en pantalla (como el papel calibrado de antes).
  vec3 col = toSrgb(lin) * shade * valley;

  vec4 st = texture(uState, vUv);
  if (uDebug > 0.5) {
    float w = clamp(st.r / uWcap, 0.0, 1.0);
    float s = clamp(st.a * 10.0, 0.0, 1.0);
    col = mix(col, vec3(0.1, 0.35 + 0.5 * s, 0.9 * w + 0.1), clamp(w * 3.0, 0.0, 1.0) * 0.85);
  } else if (uWet > 0.0) {
    float wet = smoothstep(0.0, 0.02, st.r);
    // Gradiente de w: inclina la normal en el borde del charco y da el brillo.
    float wx = texture(uState, vUv + vec2(uTexel.x, 0.0)).r - texture(uState, vUv - vec2(uTexel.x, 0.0)).r;
    float wy = texture(uState, vUv + vec2(0.0, uTexel.y)).r - texture(uState, vUv - vec2(0.0, uTexel.y)).r;
    vec3 nw = normalize(vec3(n.xy - vec2(wx, wy) * 40.0, 1.0));
    vec3 hv = normalize(l + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(nw, hv), 0.0), 40.0) * 0.6;
    // Papel mojado: más oscuro y con un leve tinte frío; la profundidad lo acentúa un poco.
    float depth = clamp(st.r / uWcap, 0.0, 1.0);
    vec3 wetTint = vec3(0.86, 0.9, 0.97);
    col = mix(col, col * wetTint * (1.0 - 0.10 * depth), wet * uWet);
    col += vec3(spec) * wet * uWet;
  }
  outColor = vec4(col, 1.0);
}
`;

export interface PigmentLayers {
  g: RenderTarget;
  d: RenderTarget;
  defs: PigmentDef[];
  /** Tinta de la pluma (canal r de sus G y D) y su color. */
  ink?: { g: RenderTarget; d: RenderTarget; def: PigmentDef };
  /** Capa seca horneada (ver BakedLayer). */
  baked?: { lo: RenderTarget; hi: RenderTarget; s: RenderTarget };
}

export interface ViewOptions {
  /** 0..1, intensidad del brillo de humedad. 0 al exportar. */
  wet: number;
  debug: boolean;
  wcap: number;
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
    pigments.g.bindTexture(2);
    pigments.d.bindTexture(3);
    // Sin tinta se enlaza D como relleno (su absorbancia queda a 0).
    (pigments.ink?.g ?? pigments.d).bindTexture(4);
    (pigments.ink?.d ?? pigments.d).bindTexture(5);
    (pigments.baked?.lo ?? pigments.d).bindTexture(6);
    (pigments.baked?.hi ?? pigments.d).bindTexture(7);
    (pigments.baked?.s ?? pigments.d).bindTexture(8);
    // K y S de los 3 colores y la tinta (pigmento ausente: K = S = 0, no tiñe).
    const K = new Float32Array(32), S = new Float32Array(32);
    const defs = [pigments.defs[0], pigments.defs[1], pigments.defs[2], pigments.ink?.def];
    defs.forEach((def, i) => {
      if (!def) return;
      const sp = spectralOf(def);
      K.set(sp.K, i * 8);
      S.set(sp.S, i * 8);
    });
    gl.useProgram(this.program.program);
    gl.uniform4fv(this.program.loc('uK'), K);
    gl.uniform4fv(this.program.loc('uS'), S);
    gl.uniform4fv(this.program.loc('uPaperR'), new Float32Array(PAPER_R));
    gl.uniform4fv(this.program.loc('uM'), new Float32Array(BAND_TO_RGB.flat()));
    this.program
      .use()
      .set1i('uPaper', paper.target.bindTexture(0))
      .set1i('uState', 1)
      .set1i('uG', 2)
      .set1i('uD', 3)
      .set1i('uIG', 4)
      .set1i('uID', 5)
      .set1i('uBLo', 6)
      .set1i('uBHi', 7)
      .set1i('uBS', 8)
      .set1f('uBaked', pigments.baked ? 1 : 0)
      .set1f('uMassScale', 1 / FULL_STRENGTH_MASS)
      .set2f('uTexel', 1 / paper.width, 1 / paper.height)
      .set1f('uRelief', preset.relief)
      .set1f('uWet', opts.wet)
      .set1f('uDebug', opts.debug ? 1 : 0)
      .set1f('uWcap', opts.wcap);
    gl.uniform3f(this.program.loc('uLight'), -0.55, 0.6, 0.45);
    this.quad.pass(this.program, null);
  }
}
