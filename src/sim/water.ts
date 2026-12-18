import type { PingPong, RenderTarget } from '../gl/framebuffer';
import type { Program } from '../gl/program';
import type { Paper } from '../paper/paper';
import type { GumMask } from './gumMask';
import type { WaterParams } from './params';
import type { SimStats } from './stats';

export interface StepHooks {
  afterVel?: () => void;
  afterDry?: (substeps: number) => void;
}

/** Pigmento en suspensión que hace el agua más densa (lo aporta PigmentField). */
export interface DensitySource {
  texture: () => RenderTarget;
  /** Exceso de densidad por unidad de masa de cada pigmento (canales r, g, b). */
  weights: [number, number, number];
}

/**
 * Lo que el pigmento, las herramientas y el render necesitan de un modelo de agua. Estado común:
 * r = w (agua en superficie), g, b = u, v (texel/sub-paso), a = s (humedad del papel).
 * Modelos: ShallowWater (aguas someras, `?agua=someras`) y FilmWater (película, por defecto).
 */
export interface WaterSim {
  readonly state: PingPong;
  readonly params: WaterParams;
  readonly width: number;
  readonly height: number;
  readonly paper: Paper;
  /** Humedad suavizada (r) y profundidad media (g). */
  readonly mask: RenderTarget;
  /** true = modelo de película (el pigmento usa movilidad suave y línea de marea). */
  readonly film: boolean;
  density: DensitySource | null;
  /** Líquido de enmascarar (solo lo respeta del todo el modelo de película). */
  gum: GumMask | null;
  clear(): void;
  setContactUniforms(program: Program, maskUnit: number): void;
  inject(ax: number, ay: number, bx: number, by: number, r: number, q: number, drag?: [number, number], radial?: number, cap?: number, rb?: number, cont?: number): void;
  injectField(field: WebGLTexture, from: number, to: number, width: number, q: number): void;
  step(n?: number, hooks?: StepHooks): void;
  dryNow(frames?: number): void;
  readBack(): Float32Array;
  stats(): SimStats;
}
