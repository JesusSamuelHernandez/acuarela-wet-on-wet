import { FullscreenQuad, readTarget, RenderTarget, rgba16f } from '../gl/framebuffer';
import { Program } from '../gl/program';
import { PAPER_PRESETS, type PaperKind } from './presets';

/**
 * Genera proceduralmente el sustrato: textura RGBA16F con
 *  r = h(x,y) micro-topografía en [0,1] (la que se VE: luz rasante)
 *  g = c(x,y) capacidad de absorción capilar en [0,1]
 *  b = hφ(x,y) relieve FÍSICO: h suavizado (gaussiana de PHYS_SIGMA texels)
 * Es estática: solo se regenera al cambiar de papel.
 *
 * Por qué dos relieves: el grano real (~1-2 mm) es más fino que lo que la rejilla resuelve. Si la
 * física viera el ruido a escala de texel, el agua y el pigmento avanzarían por canales de una celda
 * alineados con la rejilla (escalones). La física solo debe ver el relieve que la rejilla resuelve.
 */
const PAPER_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform float uAspect;
uniform float uScale;
uniform float uCellular;
uniform float uFine;
uniform float uContrast;
uniform float uSeed;
in vec2 vUv;
out vec4 outColor;

uvec2 pcg2d(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v = v ^ (v >> 16u);
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v = v ^ (v >> 16u);
  return v;
}

vec2 hash22(vec2 p, float seed) {
  uvec2 q = uvec2(ivec2(floor(p)) + ivec2(int(seed * 37.0) + 1000));
  return vec2(pcg2d(q)) / 4294967295.0;
}

float hash12(vec2 p, float seed) {
  return hash22(p, seed).x;
}

float vnoise(vec2 p, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(i, seed);
  float b = hash12(i + vec2(1.0, 0.0), seed);
  float c = hash12(i + vec2(0.0, 1.0), seed);
  float d = hash12(i + vec2(1.0, 1.0), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p, float seed) {
  float sum = 0.0, amp = 0.5, norm = 0.0;
  for (int i = 0; i < 5; i++) {
    sum += amp * vnoise(p, seed + float(i));
    norm += amp;
    p = p * 2.03 + vec2(17.1, 9.2);
    amp *= 0.5;
  }
  return sum / norm;
}

// Distancia al punto de Worley más cercano, aprox. en [0,1].
float worley(vec2 p, float seed) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float dmin = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g, seed);
      vec2 r = g + o - f;
      dmin = min(dmin, dot(r, r));
    }
  }
  return clamp(sqrt(dmin), 0.0, 1.0);
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y) * uScale;

  float smoothN = fbm(p * 0.35, uSeed);
  // "Fibras": 1 - distancia → montículos; se combina con fBm para romper regularidad.
  float cell = 1.0 - worley(p * 0.9, uSeed + 11.0);
  float fine = fbm(p * 3.0, uSeed + 23.0);

  float base = mix(smoothN, cell, uCellular);
  base = mix(base, fine, uFine);

  float h = clamp((base - 0.5) * uContrast + 0.5, 0.0, 1.0);

  // Absorción: variación suave e independiente, algo correlacionada con los valles.
  float c = fbm(p * 0.18, uSeed + 41.0);
  c = clamp(0.5 + (c - 0.5) * 1.6 + (0.5 - h) * 0.25, 0.0, 1.0);

  outColor = vec4(h, c, h, 1.0);
}
`;

/** Gaussiana separable sobre el canal b (relieve físico); r, g pasan intactos. */
const PHYS_BLUR_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform float uSigma;
uniform int uAxis;
out vec4 outColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(uSrc, 0);
  ivec2 dir = uAxis == 0 ? ivec2(1, 0) : ivec2(0, 1);
  float sum = 0.0, wsum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float wt = exp(-float(i * i) / (2.0 * uSigma * uSigma));
    sum += wt * texelFetch(uSrc, clamp(p + dir * i, ivec2(0), sz - 1), 0).b;
    wsum += wt;
  }
  vec4 c = texelFetch(uSrc, p, 0);
  outColor = vec4(c.rg, sum / wsum, c.a);
}
`;

/**
 * Recupera el contraste que pierde el suavizado: b' = 0.5 + (b - media)·ganancia. Así el relieve
 * físico pierde solo el detalle de escala texel, no la amplitud (si no, a baja resolución el papel
 * quedaría plano para la física y los bordes saldrían como círculos perfectos).
 * La rugosidad escala la profundidad de ambos relieves (el visible y el físico) alrededor de su media.
 */
const PHYS_GAIN_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform float uMeanR, uMean, uGain, uRough;
out vec4 outColor;
void main() {
  vec4 c = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0);
  float r = clamp(uMeanR + (c.r - uMeanR) * uRough, 0.0, 1.0);
  float b = clamp(0.5 + (c.b - uMean) * uGain * uRough, 0.0, 1.0);
  outColor = vec4(r, c.g, b, c.a);
}
`;

/** Desviación (texels) del suavizado del relieve físico: quita el detalle de escala texel. */
export const PHYS_SIGMA = 1.5;
/** Tope de la ganancia de contraste del relieve físico (evita inventar relieve donde no lo hay). */
const MAX_PHYS_GAIN = 4;

export class Paper {
  readonly target: RenderTarget;
  kind: PaperKind = 'cold';
  seed = 1;
  /**
   * Rugosidad (control del usuario): profundidad del relieve respecto a la del tipo de papel.
   * 1 = la del preset; más = bordes más dentados y más granulación; menos = papel más satinado.
   */
  roughness = 1;
  /** Tamaño del grano respecto al del preset (2 = grano el doble de grande). */
  grain = 1;
  private readonly program: Program;
  private readonly blur: Program;
  private readonly gainP: Program;
  private readonly tmpA: RenderTarget;
  private readonly tmpB: RenderTarget;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly quad: FullscreenQuad,
    readonly width: number,
    readonly height: number,
  ) {
    this.target = new RenderTarget(gl, width, height, rgba16f(gl), gl.LINEAR);
    this.tmpA = new RenderTarget(gl, width, height, rgba16f(gl), gl.NEAREST);
    this.tmpB = new RenderTarget(gl, width, height, rgba16f(gl), gl.NEAREST);
    this.program = new Program(gl, PAPER_FRAG);
    this.blur = new Program(gl, PHYS_BLUR_FRAG);
    this.gainP = new Program(gl, PHYS_GAIN_FRAG);
    this.generate(this.kind);
  }

  generate(kind: PaperKind, seed = this.seed): void {
    this.kind = kind;
    this.seed = seed;
    const p = PAPER_PRESETS[kind];
    this.program
      .use()
      .set1f('uAspect', this.width / this.height)
      .set1f('uScale', p.scale / Math.max(this.grain, 0.1))
      .set1f('uCellular', p.cellular)
      .set1f('uFine', p.fine)
      .set1f('uContrast', p.contrast)
      .set1f('uSeed', seed);
    this.quad.pass(this.program, this.tmpA);
    this.blur.use().set1f('uSigma', PHYS_SIGMA).set1i('uAxis', 0);
    this.quad.pass(this.blur, this.tmpB, this.tmpA);
    this.blur.use().set1i('uAxis', 1);
    this.quad.pass(this.blur, this.tmpA, this.tmpB);

    // Igualar la desviación típica de hφ a la de h (lectura a CPU: solo al cambiar de papel).
    const px = readTarget(this.gl, this.tmpA);
    let sr = 0, sb = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) { sr += px[i]; sb += px[i + 2]; n++; }
    const mr = sr / n, mb = sb / n;
    let vr = 0, vb = 0;
    for (let i = 0; i < px.length; i += 4) { vr += (px[i] - mr) ** 2; vb += (px[i + 2] - mb) ** 2; }
    const gain = Math.min(MAX_PHYS_GAIN, Math.sqrt(vr / Math.max(vb, 1e-12)));
    this.physGain = gain;
    this.gainP.use().set1f('uMeanR', mr).set1f('uMean', mb).set1f('uGain', gain).set1f('uRough', this.roughness);
    this.quad.pass(this.gainP, this.target, this.tmpA);
  }

  /** Ganancia aplicada al relieve físico en la última generación (diagnóstico). */
  physGain = 1;
}
