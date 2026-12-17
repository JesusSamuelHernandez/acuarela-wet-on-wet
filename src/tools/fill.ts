import { FULL_STRENGTH_MASS } from '../color/pigments';
import type { Watercolor } from '../sim/watercolor';

/** Avance del frente del lavado (texels por frame) y ancho de su rampa (texels). */
const FRONT_SPEED = 3;
const FRONT_WIDTH = 6;
/**
 * Pared de la zona: una celda con más pigmento que el punto tocado más este margen (fracción de la
 * masa de fuerza completa). Las líneas de tinta pesan el doble, así que encierran bien la zona.
 */
const WALL_MARGIN = 0.3;
const INK_WEIGHT = 2;

/**
 * Relleno (bote de pintura): tocar una zona cerrada por líneas de tinta o de pintura la llena con un
 * lavado que avanza desde el punto tocado, con el agua y el pigmento del pincel. La zona y la distancia
 * recorrida se calculan una vez en CPU (camino más corto dentro de la zona, vecinos a 1 y √2, así el
 * frente es redondo); luego cada frame el frente avanza y deja su agua y pigmento una sola vez por celda.
 * El agua sigue la física a partir de ahí: se encharca y se seca como un lavado pintado a mano.
 */
export class FillTool {
  private readonly field: WebGLTexture;
  private front = -1;
  private maxDist = 0;
  private water = 0;
  private pigment = -1;
  private load = 0;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly wc: Watercolor,
  ) {
    const tex = gl.createTexture();
    if (!tex) throw new Error('No se pudo crear la textura del relleno');
    this.field = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  get active(): boolean {
    return this.front >= 0;
  }

  /**
   * Empieza un relleno en (x, y) (texels). `water` = profundidad que deja el frente; `load` = masa
   * de pigmento por celda. Lee el pigmento de la GPU (una vez por relleno).
   */
  start(x: number, y: number, water: number, pigment: number, load: number): void {
    const W = this.wc.width, H = this.wc.height;
    const cx = Math.min(Math.max(Math.floor(x), 0), W - 1);
    const cy = Math.min(Math.max(Math.floor(y), 0), H - 1);
    const p = this.wc.pigments.readBack();
    const k = this.wc.ink.readBack();
    const mass = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const j = i * 4;
      mass[i] = p.g[j] + p.g[j + 1] + p.g[j + 2] + p.d[j] + p.d[j + 1] + p.d[j + 2] + INK_WEIGHT * (k.g[j] + k.d[j]);
    }
    const wall = mass[cy * W + cx] + WALL_MARGIN * FULL_STRENGTH_MASS;
    const dist = shortestPaths(mass, wall, W, H, cy * W + cx);
    let maxDist = 0;
    for (const d of dist) if (d > maxDist) maxDist = d;

    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.field);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, W, H, 0, gl.RED, gl.FLOAT, dist);
    this.front = 0;
    this.maxDist = maxDist;
    this.water = water;
    this.pigment = pigment;
    this.load = load;
  }

  /** Avanza el frente un frame. Llamar una vez por frame. */
  update(): void {
    if (this.front < 0) return;
    const from = this.front;
    this.front += FRONT_SPEED;
    this.wc.fillStep(this.field, from, this.front, FRONT_WIDTH, this.water, this.pigment, this.load);
    if (from > this.maxDist + FRONT_WIDTH) this.front = -1;
  }

  /** Corta un relleno en curso (p. ej. al limpiar la hoja). */
  cancel(): void {
    this.front = -1;
  }
}

/**
 * Distancia por el interior de la zona (celdas con masa < `wall`, conectadas al origen), con pasos
 * de 1 y √2 (Dijkstra con montículo binario). Fuera de la zona: −1.
 */
function shortestPaths(mass: Float32Array, wall: number, W: number, H: number, start: number): Float32Array {
  const dist = new Float32Array(W * H).fill(-1);
  if (mass[start] >= wall) return dist;
  // En doble precisión: con float32 la distancia del montículo (doble) superaba a la guardada y la celda se descartaba.
  const best = new Float64Array(W * H).fill(Infinity);
  const heapIdx: number[] = [];
  const heapKey: number[] = [];
  const push = (i: number, d: number): void => {
    let n = heapIdx.length;
    heapIdx.push(i);
    heapKey.push(d);
    while (n > 0) {
      const parent = (n - 1) >> 1;
      if (heapKey[parent] <= heapKey[n]) break;
      [heapIdx[parent], heapIdx[n]] = [heapIdx[n], heapIdx[parent]];
      [heapKey[parent], heapKey[n]] = [heapKey[n], heapKey[parent]];
      n = parent;
    }
  };
  const pop = (): [number, number] => {
    const top: [number, number] = [heapIdx[0], heapKey[0]];
    const li = heapIdx.pop()!, lk = heapKey.pop()!;
    if (heapIdx.length > 0) {
      heapIdx[0] = li;
      heapKey[0] = lk;
      let n = 0;
      for (;;) {
        const l = 2 * n + 1, r = l + 1;
        let m = n;
        if (l < heapKey.length && heapKey[l] < heapKey[m]) m = l;
        if (r < heapKey.length && heapKey[r] < heapKey[m]) m = r;
        if (m === n) break;
        [heapIdx[m], heapIdx[n]] = [heapIdx[n], heapIdx[m]];
        [heapKey[m], heapKey[n]] = [heapKey[n], heapKey[m]];
        n = m;
      }
    }
    return top;
  };
  const steps: [number, number, number][] = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];
  best[start] = 0;
  push(start, 0);
  while (heapIdx.length > 0) {
    const [i, d] = pop();
    if (d > best[i]) continue;
    dist[i] = d;
    const x = i % W, y = (i - x) / W;
    for (const [dx, dy, c] of steps) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (mass[j] >= wall) continue;
      // En diagonal no se cuela entre dos paredes que se tocan por la esquina (línea de 1 texel).
      if (dx !== 0 && dy !== 0 && mass[y * W + nx] >= wall && mass[ny * W + x] >= wall) continue;
      const nd = d + c;
      if (nd < best[j]) {
        best[j] = nd;
        push(j, nd);
      }
    }
  }
  return dist;
}
