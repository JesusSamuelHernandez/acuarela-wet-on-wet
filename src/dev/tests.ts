import { PALETTE, pigmentFromColor, srgbToHex, swatchSrgb } from '../color/pigments';
import type { GLCaps } from '../gl/context';
import { readTarget, type FullscreenQuad } from '../gl/framebuffer';
import type { Paper } from '../paper/paper';
import { DEFAULT_WATER_PARAMS } from '../sim/params';
import { ShallowWater } from '../sim/shallowWater';
import type { WaterSim } from '../sim/water';
import type { SimStats } from '../sim/stats';
import type { Watercolor } from '../sim/watercolor';
import { FillTool } from '../tools/fill';
import { SCENES, touch, wetCircle } from './scenes';

export interface TestApi {
  gl: WebGL2RenderingContext;
  caps: GLCaps;
  quad: FullscreenQuad;
  paper: Paper;
  sim: WaterSim;
  wc: Watercolor;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n < 3) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/**
 * Las pruebas se calibraron con el secado físico (dryRate = 1) y sin Flujo (flow = 0); la app seca
 * más lento y mueve más el agua. Se respetan los valores pasados explícitamente con ?o=dryRate:x / flow:x.
 */
function calibratedDrying(sim: WaterSim): void {
  if (!/dryRate/.test(location.search)) sim.params.dryRate = 1;
  if (!/flow/.test(location.search)) sim.params.flow = 0;
}

/** Ejecuta `fn` con parámetros del agua o del pigmento cambiados y los restaura después. */
function withParams<T>(wc: Watercolor, over: Record<string, number>, fn: () => T): T {
  const wp = wc.water.params as unknown as Record<string, number>;
  const pp = wc.pigments.params as unknown as Record<string, number>;
  const saved: [Record<string, number>, string, number][] = [];
  for (const [k, v] of Object.entries(over)) {
    const target = k in wp ? wp : pp;
    saved.push([target, k, target[k]]);
    target[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [t, k, v] of saved) t[k] = v;
  }
}

/**
 * Métricas radiales del pigmento k fijado: extensión, borde frente a interior y correlación
 * con la altura del papel (negativa = se acumula en los valles = granulación).
 */
function radialMetrics(d: Float32Array, h: Float32Array, W: number, H: number, k: number, cx: number, cy: number) {
  // Perfil radial medio (1 texel por anillo). El borde es el último anillo con > 20 % del pico
  // del perfil (el máximo puntual no sirve: con granulación es un pico aislado).
  const NB = Math.floor(Math.min(W, H) / 2);
  const sum = new Array<number>(NB).fill(0);
  const cnt = new Array<number>(NB).fill(0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const b = Math.floor(Math.hypot(x - cx, y - cy));
      if (b < NB) { sum[b] += d[(y * W + x) * 4 + k]; cnt[b]++; }
    }
  }
  const prof = sum.map((s, i) => s / Math.max(cnt[i], 1));
  const peak = Math.max(...prof);
  let rMax = 0;
  prof.forEach((v, i) => { if (v > 0.2 * peak) rMax = i + 1; });
  let inner = 0, nIn = 0, rim = 0;
  for (let i = 1; i < rMax; i++) { // el anillo 0 tiene ~4 celdas: solo ruido
    if (i < 0.5 * rMax) { inner += prof[i]; nIn++; }
    else if (i >= 0.6 * rMax) rim = Math.max(rim, prof[i]);
  }
  const dv: number[] = [];
  const hv: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (Math.hypot(x - cx, y - cy) >= 0.8 * rMax) continue;
      const i = (y * W + x) * 4;
      dv.push(d[i + k]);
      hv.push(h[i]);
    }
  }
  // Contraste fino (granulación visible): desviación de d respecto a su media local 7×7,
  // relativa a esa media, en el interior de la mancha. Independiente de la escala de masa.
  let acc = 0, nAcc = 0;
  for (let y = 3; y < H - 3; y++) {
    for (let x = 3; x < W - 3; x++) {
      if (Math.hypot(x - cx, y - cy) > 0.6 * rMax) continue;
      let m = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) m += d[((y + j) * W + x + i) * 4 + k];
      m /= 49;
      if (m <= 0) continue;
      acc += (d[(y * W + x) * 4 + k] / m - 1) ** 2;
      nAcc++;
    }
  }
  const innerMean = inner / Math.max(nIn, 1);
  return {
    rMax,
    profile: prof.slice(0, rMax + 3).map((v) => round(v, 4)),
    inner: round(innerMean, 4),
    rimPeak: round(rim, 4),
    rimOverInner: round(rim / Math.max(innerMean, 1e-9), 2),
    corr_d_vs_h: round(pearson(dv, hv), 3),
    fineContrast: round(Math.sqrt(acc / Math.max(nAcc, 1)), 3),
  };
}

/** Forma de la mancha (masa > 25 % del máximo): circularidad 4πA/P². Más baja = más vetas/dedos. */
function shapeOf(field: Float32Array, W: number, H: number) {
  let max = 0;
  for (const v of field) max = Math.max(max, v);
  const thr = 0.25 * max;
  const inside = (x: number, y: number): boolean => field[y * W + x] > thr;
  let area = 0, perim = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      area++;
      if (x > 0 && !inside(x - 1, y)) perim++;
      if (x < W - 1 && !inside(x + 1, y)) perim++;
      if (y > 0 && !inside(x, y - 1)) perim++;
      if (y < H - 1 && !inside(x, y + 1)) perim++;
    }
  }
  return { area, perimeter: perim, circ: round(perim > 0 ? (4 * Math.PI * area) / (perim * perim) : 0, 4) };
}

function hasNonFinite(a: Float32Array): boolean {
  for (const v of a) if (!Number.isFinite(v)) return true;
  return false;
}

/**
 * Pruebas del pigmento. Cada efecto se mide contra un control con su mecanismo desactivado:
 * conservación, borde oscuro (anclaje), granulación (deriva a valles), bloom, vetas (densidad +
 * vorticidad), escena A (ref-3) y estabilidad.
 */
export function runPigmentTests(api: TestApi): Record<string, unknown> {
  const { wc, gl, paper } = api;
  const sim = wc.water;
  const W = sim.width, H = sim.height;
  const cx = W / 2, cy = H / 2;
  const out: Record<string, unknown> = { grid: `${W}x${H}`, paper: paper.kind };
  const hMap = readTarget(gl, paper.target);
  // ?only=ring,bloom,... ejecuta solo esas secciones (para iterar más rápido).
  const only = new URLSearchParams(location.search).get('only');
  const want = (name: string): boolean => !only || only.split(',').includes(name);
  const puddleP = (pig: number, conc: number): void => {
    for (let i = 0; i < 8; i++) wc.inject(cx, cy, cx, cy, 10, 0.03, pig, conc);
  };
  calibratedDrying(sim);

  // 0. Secado: sub-pasos hasta que no queda agua en superficie y hasta que el papel está seco del
  // todo (s = 0), con la calibración física, la velocidad por defecto de la app y "secar ya".
  if (want('drying')) {
    const timeToDry = (rate: number, boost: boolean) =>
      withParams(wc, { dryRate: rate }, () => {
        wc.clear();
        puddleP(0, 0.3);
        if (boost) sim.dryNow();
        let steps = 0, surface = -1, damp = -1;
        while (steps < 40000 && damp < 0) {
          wc.step(boost ? 4 : 200);
          steps += boost ? 4 : 200;
          const st = sim.readBack();
          let wet = 0, sMax = 0;
          for (let i = 0; i < st.length; i += 4) {
            if (st[i] > sim.params.wmin) wet++;
            sMax = Math.max(sMax, st[i + 3]);
          }
          if (surface < 0 && wet === 0) surface = steps;
          if (surface >= 0 && sMax <= 0) damp = steps;
        }
        const t = wc.pigments.totals();
        return { surface, damp, gLeft: round(t.g[0], 5) };
      });
    out.drying = {
      rate1: timeToDry(1, false),
      rateApp: timeToDry(DEFAULT_WATER_PARAMS.dryRate, false),
      dryNow: timeToDry(DEFAULT_WATER_PARAMS.dryRate, true),
      note: 'sub-pasos (240/s a 60 fps): hasta sin agua en superficie / hasta papel seco',
    };
  }

  // 1. Conservación y fijación (ultramarino, parámetros por defecto: kDark = 0)
  if (want('conservation')) {
    wc.clear();
    puddleP(0, 0.3);
    const t0 = wc.pigments.totals();
    const total0 = t0.g[0] + t0.d[0];
    const rows: unknown[] = [];
    let done = 0;
    for (const target of [0, 40, 200, 800, 1600, 3200]) {
      wc.step(target - done);
      done = target;
      const t = wc.pigments.totals();
      rows.push({
        step: target,
        g: round(t.g[0], 4),
        d: round(t.d[0], 4),
        relDrift: round((t.g[0] + t.d[0] - total0) / total0, 5),
        wetArea: sim.stats().area,
      });
    }
    out.conservation = { total0: round(total0, 4), rows };
  }

  // Mojar y tocar: círculo de agua limpia, se asienta, se toca el centro con el pincel cargado.
  // Se mide cuánto se abre el pigmento (radio que contiene el 90 % de la masa) frente al radio
  // mojado, la masa que se sale de lo mojado y la forma del frente (rough = perímetro/círculo).
  if (want('touch')) {
    const touchRun = (pig: number, over: Record<string, number>) =>
      withParams(wc, over, () => {
        wc.clear();
        wetCircle(wc, cx, cy, 0.2 * H);
        wc.step(300);
        const st = sim.readBack();
        const wet = new Uint8Array(W * H);
        let wetArea = 0;
        for (let i = 0; i < W * H; i++) if (st[i * 4] > sim.params.wmin) { wet[i] = 1; wetArea++; }
        const rWet = Math.sqrt(wetArea / Math.PI);
        const wC0 = st[(Math.floor(cy) * W + Math.floor(cx)) * 4];
        touch(wc, cx, cy, pig, 0.03 * H, 4);
        const rows: unknown[] = [];
        let done = 0;
        for (const target of [100, 400, 1200, 4000]) {
          wc.step(target - done);
          done = target;
          const { g, d } = wc.pigments.readBack();
          const m: number[] = [];
          const rs: number[] = [];
          let total = 0, outside = 0, peak = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const v = g[i * 4 + pig] + d[i * 4 + pig];
            if (v <= 0) continue;
            total += v;
            peak = Math.max(peak, v);
            if (!wet[i]) outside += v;
            m.push(v);
            rs.push(Math.hypot(x - cx, y - cy));
          }
          const order = rs.map((_, i) => i).sort((a, b) => rs[a] - rs[b]);
          let acc = 0, r90 = 0;
          for (const i of order) { acc += m[i]; if (acc >= 0.9 * total) { r90 = rs[i]; break; } }
          const field = new Float32Array(W * H);
          for (let i = 0; i < W * H; i++) field[i] = g[i * 4 + pig] + d[i * 4 + pig];
          const sh = shapeOf(field.map((v) => (v > 0.15 * peak ? 1 : 0)), W, H);
          let gSum = 0;
          for (let i = 0; i < W * H; i++) gSum += g[i * 4 + pig];
          const stNow = sim.readBack();
          rows.push({
            step: target,
            wC: round(stNow[(Math.floor(cy) * W + Math.floor(cx)) * 4], 4),
            susp: round(gSum / total, 3),
            r90OverWet: round(r90 / rWet, 3),
            outside: round(outside / total, 4),
            rough: round(sh.perimeter / Math.max(8 * Math.sqrt(sh.area / Math.PI), 1e-9), 3),
          });
        }
        return { rWet: round(rWet, 1), wC0: round(wC0, 4), rows };
      });
    out.touch = {
      ultra: touchRun(0, {}),
      ftalo: touchRun(1, {}),
      ultra_sinApertura: touchRun(0, { kSpread: 0 }),
      ultra_sinPlumas: touchRun(0, { spreadGrain: 0 }),
    };
  }

  // Arrastre: charco con una mancha de pigmento a la izquierda; un pincel de agua lo cruza hacia la
  // derecha. Se mide cuánto se desplaza el centro de masa del pigmento en x (en radios de mancha),
  // cuánto se estira (σx/σy) y si algo sale de lo mojado.
  if (want('drag')) {
    const dragRun = (over: Record<string, number>, speed = 1) =>
      withParams(wc, over, () => {
        wc.clear();
        wetCircle(wc, cx, cy, 0.3 * H);
        wc.step(300);
        const st = sim.readBack();
        const x0 = cx - 0.12 * H, rDab = 0.04 * H;
        touch(wc, x0, cy, 0, rDab, 4);
        wc.step(60);
        const sub = sim.params.substeps;
        const frames = Math.round(30 / speed), x1 = cx + 0.15 * H, xs = cx - 0.2 * H;
        for (let f = 0; f < frames; f++) {
          const a = xs + ((x1 - xs) * f) / frames, b = xs + ((x1 - xs) * (f + 1)) / frames;
          wc.paint(a, cy, b, cy, 0.05 * H, 0.004, -1, 0, [(b - a) / sub, 0]);
          wc.step(sub);
        }
        wc.step(1200);
        const { g, d } = wc.pigments.readBack();
        let m = 0, mx = 0, my = 0, outside = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x, v = g[i * 4] + d[i * 4];
          m += v; mx += v * x; my += v * y;
          if (st[i * 4] <= sim.params.wmin) outside += v;
        }
        mx /= m; my /= m;
        let sx = 0, sy = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const v = g[(y * W + x) * 4] + d[(y * W + x) * 4];
          sx += v * (x - mx) ** 2; sy += v * (y - my) ** 2;
        }
        return {
          shift: round((mx - x0) / rDab, 2),
          stretch: round(Math.sqrt(sx / Math.max(sy, 1e-9)), 2),
          outside: round(outside / m, 4),
        };
      });
    out.drag = {
      sinArrastre: dragRun({ kDrag: 0 }),
      arrastre: dragRun({}),
      arrastreFuerte: dragRun({ kDrag: 0.6 }),
      arrastreLento: dragRun({}, 0.3),
    };
  }

  // 2-3. Borde oscuro y granulación tras secar un charco
  const dried = (k: number, over: Record<string, number>) =>
    withParams(wc, over, () => {
      wc.clear();
      puddleP(k, 0.3);
      wc.step(3200);
      return radialMetrics(wc.pigments.readBack().d, hMap, W, H, k, cx, cy);
    });
  if (want('ring')) {
    const ultra = dried(0, {});
    const ftalo = dried(1, {});
    out.ring = { ultra, ftalo, ultra_sinAnclaje: dried(0, { wadv: 1e-4 }) };
    out.granulation = {
      ultra: [ultra.fineContrast, ultra.corr_d_vs_h],
      ftalo: [ftalo.fineContrast, ftalo.corr_d_vs_h],
      ultra_sinDeriva: ((m) => [m.fineContrast, m.corr_d_vs_h])(dried(0, { kGran: 0 })),
      note: '[contraste fino, corr(d,h)]',
    };
  }

  // Diagnóstico (solo con only=dryseq): perfiles radiales de w, g y velocidad radial durante el secado.
  if (only?.split(',').includes('dryseq')) {
    wc.clear();
    puddleP(0, 0.3);
    const seq: unknown[] = [];
    let done = 0;
    for (const target of [100, 300, 500, 700, 900, 1100, 1300]) {
      wc.step(target - done);
      done = target;
      const st = sim.readBack();
      const g = wc.pigments.readBack().g;
      const NB = 18;
      const sw = new Array<number>(NB).fill(0), sg = new Array<number>(NB).fill(0);
      const su = new Array<number>(NB).fill(0), sn = new Array<number>(NB).fill(0);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const r = Math.hypot(x - cx, y - cy);
          const b = Math.floor(r);
          if (b >= NB) continue;
          const i = (y * W + x) * 4;
          sw[b] += st[i];
          sg[b] += g[i];
          if (r > 0.5) su[b] += (st[i + 1] * (x - cx) + st[i + 2] * (y - cy)) / r;
          sn[b]++;
        }
      }
      const f = (a: number[], s: number): number[] => a.map((v, i) => round((v / Math.max(sn[i], 1)) * s, 1));
      seq.push({ step: target, area: sim.stats().area, w_e3: f(sw, 1e3), g_e3: f(sg, 1e3), ur_e4: f(su, 1e4) });
    }
    out.dryseq = seq;
  }

  // 4. Bloom: perfil radial del lavado con gota de agua frente al mismo lavado sin gota
  if (want('bloom')) {
  const bw = Math.max(1, 0.03 * H);
  const profileOf = (scene: string): number[] => {
    wc.clear();
    SCENES[scene](wc);
    wc.step(3200);
    const d = wc.pigments.readBack().d;
    const sum = new Array<number>(9).fill(0);
    const cnt = new Array<number>(9).fill(0);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const b = Math.floor(Math.hypot(x - cx, y - cy) / bw);
        if (b < 9) { sum[b] += d[(y * W + x) * 4]; cnt[b]++; }
      }
    }
    return sum.map((s, i) => round(s / Math.max(cnt[i], 1), 4));
  };
  const pb = profileOf('bloom');
  const pc = profileOf('bloomBase');
  const ratios = pb.map((v, i) => round(v / Math.max(pc[i], 1e-9), 2));
  out.bloom = {
    binTexels: round(bw, 1),
    withDrop: pb,
    control: pc,
    ratio: ratios,
    centerRatio: ratios[0],
    peakRatio: Math.max(...ratios.slice(1)),
  };
  }

  // 5. Vetas: forma de la mancha de pigmento en agua profunda, con y sin los mecanismos
  if (want('filaments')) {
  const dropShape = (over: Record<string, number>) =>
    withParams(wc, over, () => {
      wc.clear();
      SCENES.drop(wc);
      wc.step(240);
      const { g, d } = wc.pigments.readBack();
      const field = new Float32Array(W * H);
      for (let i = 0; i < field.length; i++) {
        field[i] = g[i * 4] + g[i * 4 + 1] + g[i * 4 + 2] + d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2];
      }
      return shapeOf(field, W, H);
    });
  out.filaments = {
    completo: dropShape({}),
    soloDensidad: dropShape({ vort: 0 }),
    sinDensidadNiVorticidad: dropShape({ kDense: 0, vort: 0 }),
  };
  }

  // 6. Escena A (ref-3): perfil vertical del azul y del verde-azul en la franja central
  if (want('sceneA')) {
    wc.clear();
    SCENES.wash(wc);
    wc.step(3200);
    const d = wc.pigments.readBack().d;
    const col: { y: number; ultra: number; ftalo: number }[] = [];
    for (let y = 0; y < H; y++) {
      let u = 0, f = 0, n = 0;
      for (let x = Math.floor(0.35 * W); x < 0.65 * W; x++) {
        const i = (y * W + x) * 4;
        u += d[i];
        f += d[i + 1];
        n++;
      }
      col.push({ y, ultra: u / n, ftalo: f / n });
    }
    const maxU = Math.max(...col.map((c) => c.ultra));
    const band = col.filter((c) => c.ultra > 0.1 * maxU);
    const bottom = Math.min(...band.map((c) => c.y));
    const edgeRows = band.filter((c) => c.y < bottom + 3).map((c) => c.ultra);
    const midRows = band.filter((c) => c.y >= bottom + 6 && c.y < bottom + 14).map((c) => c.ultra);
    const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / Math.max(a.length, 1);
    const gapRows = col.filter((c) => c.y < bottom && c.y >= bottom - 6);
    out.sceneA = {
      blueBottomRow: bottom,
      edgeOverMid: round(mean(edgeRows) / Math.max(mean(midRows), 1e-9), 2),
      gapMinTotal: round(Math.min(...gapRows.map((c) => c.ultra + c.ftalo)), 5),
      bandMean: round(mean(band.map((c) => c.ultra)), 4),
      profile: col.filter((c) => c.y % 2 === 0).map((c) => [c.y, round(c.ultra, 4), round(c.ftalo, 4)]),
    };
  }

  // 7. Estabilidad con pigmento: 200 toques aleatorios de los 3 pigmentos y 1000 pasos
  if (!want('stability')) return out;
  wc.clear();
  const rand = rng(11);
  for (let i = 0; i < 200; i++) {
    const x = rand() * W, y = rand() * H;
    wc.inject(x, y, x, y, 3 + rand() * 10, 0.03, Math.floor(rand() * 3), 0.4);
  }
  // A los 200 sub-pasos el agua aún se mueve (máximos de velocidad); a los 1000 se comprueba que nada diverge.
  wc.step(200);
  const early = sim.stats();
  wc.step(800);
  const st = sim.stats();
  const rb = wc.pigments.readBack();
  out.stability = {
    waterNonFinite: st.nonFinite,
    pigmentNonFinite: hasNonFinite(rb.g) || hasNonFinite(rb.d),
    maxU: round(Math.max(early.maxSpeed, st.maxSpeed)),
    umax: sim.params.umax,
    maxW: round(Math.max(early.maxW, st.maxW)),
    nonFinite200: early.nonFinite,
  };
  return out;
}

/**
 * Métricas de forma del borde de una máscara binaria (1 = pintado):
 *  - thinFrac: fracción de celdas que desaparecen con una apertura 3×3 (dedos/canales de 1 texel).
 *  - axisAlign: media de cos(4θ) de las normales del borde, ponderada por |∇|. +1 = todas alineadas
 *    con los ejes (escalones), 0 = isótropo, −1 = todas diagonales.
 *  - rough: perímetro (aristas 4-conexas) / el de un disco digital de igual área (≈ 8r). 1 = disco liso.
 */
function edgeShape(mask: Uint8Array, W: number, H: number) {
  const at = (m: Uint8Array, x: number, y: number): number =>
    x < 0 || y < 0 || x >= W || y >= H ? 0 : m[y * W + x];
  const ero = new Uint8Array(W * H);
  const opn = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let all = 1;
      for (let j = -1; j <= 1 && all; j++) for (let i = -1; i <= 1; i++) if (!at(mask, x + i, y + j)) { all = 0; break; }
      ero[y * W + x] = all;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let any = 0;
      for (let j = -1; j <= 1 && !any; j++) for (let i = -1; i <= 1; i++) if (at(ero, x + i, y + j)) { any = 1; break; }
      opn[y * W + x] = any;
    }
  }
  let area = 0, thin = 0, perim = 0, sc = 0, sw = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const m = at(mask, x, y);
      if (m) {
        area++;
        if (!opn[y * W + x]) thin++;
        perim += 4 - at(mask, x + 1, y) - at(mask, x - 1, y) - at(mask, x, y + 1) - at(mask, x, y - 1);
      }
      // Normal del borde: gradiente Sobel de la máscara.
      const gx = at(mask, x + 1, y - 1) + 2 * at(mask, x + 1, y) + at(mask, x + 1, y + 1)
               - at(mask, x - 1, y - 1) - 2 * at(mask, x - 1, y) - at(mask, x - 1, y + 1);
      const gy = at(mask, x - 1, y + 1) + 2 * at(mask, x, y + 1) + at(mask, x + 1, y + 1)
               - at(mask, x - 1, y - 1) - 2 * at(mask, x, y - 1) - at(mask, x + 1, y - 1);
      const g = Math.hypot(gx, gy);
      if (g > 0) {
        sc += g * Math.cos(4 * Math.atan2(gy, gx));
        sw += g;
      }
    }
  }
  return {
    area,
    thinFrac: round(thin / Math.max(area, 1), 3),
    axisAlign: round(sc / Math.max(sw, 1e-9), 3),
    rough: round(perim / Math.max(8 * Math.sqrt(area / Math.PI), 1e-9), 3),
  };
}

/**
 * ?test=edges: forma del borde del pigmento fijado (canales cuadrados, escalones).
 * Mancha redonda y escena de trazos, secadas; control con α = 0 (sin relieve en la física).
 */
export function runEdgeTests(api: TestApi): Record<string, unknown> {
  const { wc, paper } = api;
  const W = wc.width, H = wc.height;
  const out: Record<string, unknown> = { grid: `${W}x${H}`, paper: paper.kind, physGain: round(paper.physGain, 2) };
  const maskOf = (): Uint8Array => {
    const d = wc.pigments.readBack().d;
    let s = 0, n = 0;
    for (let i = 0; i < W * H; i++) {
      const v = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2];
      if (v > 0) { s += v; n++; }
    }
    const thr = 0.1 * (s / Math.max(n, 1));
    const m = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) m[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > thr ? 1 : 0;
    return m;
  };
  calibratedDrying(wc.water);
  // `rough` (opcional) regenera el papel con esa rugosidad solo para el caso.
  const run = (scene: string, over: Record<string, number>, rough?: number) => {
    const saved = paper.roughness;
    if (rough !== undefined) { paper.roughness = rough; paper.generate(paper.kind); }
    try {
      return withParams(wc, over, () => {
        wc.clear();
        if (scene === 'dab') {
          for (let i = 0; i < 8; i++) wc.inject(W / 2, H / 2, W / 2, H / 2, 0.12 * H, 0.03, 0, 0.3);
        } else {
          SCENES[scene](wc);
        }
        wc.step(4000);
        return edgeShape(maskOf(), W, H);
      });
    } finally {
      if (rough !== undefined) { paper.roughness = saved; paper.generate(paper.kind); }
    }
  };
  // ?cases=dab,strokes_t0,... para ejecutar solo algunos; ?o= se aplica a todos.
  const cases: Record<string, [string, Record<string, number>, number?]> = {
    dab: ['dab', {}],
    dab_t0: ['dab', { tension: 0 }],
    dab_alpha0: ['dab', { alpha: 0 }],
    dab_r05: ['dab', {}, 0.5],
    dab_r2: ['dab', {}, 2],
    strokes: ['strokes', {}],
    strokes_t0: ['strokes', { tension: 0 }],
    strokes_alpha0: ['strokes', { alpha: 0 }],
    strokes_r2: ['strokes', {}, 2],
    wash: ['wash', {}],
    wash_t0: ['wash', { tension: 0 }],
  };
  const pick = new URLSearchParams(location.search).get('cases');
  for (const [name, [scene, over, rough]] of Object.entries(cases)) {
    if (!pick || pick.split(',').includes(name)) out[name] = run(scene, over, rough);
  }
  return out;
}

function round(n: number, d = 4): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function brief(s: SimStats): Record<string, number | boolean> {
  return {
    area: s.area,
    circ: round(s.circularity),
    hEdge: round(s.meanHEdge),
    hAll: round(s.meanH),
    rMax: round(s.maxRadius, 1),
    sumW: round(s.sumW, 3),
    maxW: round(s.maxW),
    centerW: round(s.centerW),
    maxU: round(s.maxSpeed),
    nonFinite: s.nonFinite,
  };
}

/** Pequeño PRNG determinista para que las pruebas sean repetibles. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function puddle(sim: WaterSim, radius: number): void {
  for (let i = 0; i < 8; i++) {
    sim.inject(sim.width / 2, sim.height / 2, sim.width / 2, sim.height / 2, radius, 0.03);
  }
}

/** Diagnóstico: evolución de la masa según qué términos físicos estén activos. */
export function runDiag(api: TestApi): Record<string, unknown> {
  const { gl, paper, quad, caps } = api;
  const variants: Record<string, Partial<typeof DEFAULT_WATER_PARAMS>> = {
    sinSecado: { e0: 0, e1: 0, e2: 0, kA: 0 },
    soloEvap: { kA: 0 },
    soloAbs: { e0: 0, e1: 0, e2: 0 },
    todo: {},
  };
  const out: Record<string, unknown> = {};
  for (const format of ['float', 'half'] as const) {
    if (format === 'float' && !(caps.floatLinear && caps.floatRenderable)) continue;
    for (const [name, over] of Object.entries(variants)) {
      const sim = new ShallowWater(gl, quad, paper, { format });
      calibratedDrying(sim);
      Object.assign(sim.params, over);
      puddle(sim, 10);
      const rows: Record<string, number>[] = [];
      let done = 0;
      for (const target of [0, 4, 40, 200, 400, 800, 1600, 3200]) {
        sim.step(target - done);
        done = target;
        const s = sim.stats();
        rows.push({ step: target, sumW: round(s.sumW, 3), area: s.area, maxW: round(s.maxW) });
      }
      out[`${format}/${name}`] = rows;
      sim.state.dispose();
    }
  }
  return out;
}

export function runTests(api: TestApi): Record<string, unknown> {
  const { sim, gl, caps, paper } = api;
  const out: Record<string, unknown> = {
    grid: `${sim.width}x${sim.height}`,
    paper: paper.kind,
    caps: { floatLinear: caps.floatLinear, floatRenderable: caps.floatRenderable },
  };
  const t0 = performance.now();
  calibratedDrying(sim);

  // 1. Expansión con borde irregular (y control con alpha = 0)
  const expansion = (alpha: number): unknown[] => {
    sim.clear();
    sim.params.alpha = alpha;
    puddle(sim, 10);
    const rows: unknown[] = [{ step: 0, ...brief(sim.stats()) }];
    let done = 0;
    for (const target of [100, 200, 400, 800]) {
      sim.step(target - done);
      done = target;
      rows.push({ step: target, ...brief(sim.stats()) });
    }
    return rows;
  };
  out.expansion_alpha_default = expansion(DEFAULT_WATER_PARAMS.alpha);
  out.expansion_alpha_0_control = expansion(0);
  sim.params.alpha = DEFAULT_WATER_PARAMS.alpha;

  // 2. Secado: la mancha debe encogerse; el centro sigue mojado más tiempo que el borde
  sim.clear();
  puddle(sim, 10);
  const drying: unknown[] = [];
  for (let k = 0; k <= 16; k++) {
    drying.push({ step: k * 200, ...brief(sim.stats()) });
    sim.step(200);
  }
  out.drying = drying;

  // 3. Sin explosión: 200 clics aleatorios en un frame y 2000 pasos
  sim.clear();
  const rand = rng(7);
  for (let i = 0; i < 200; i++) {
    const x = rand() * sim.width;
    const y = rand() * sim.height;
    sim.inject(x, y, x, y, 4 + rand() * 10, 0.03);
  }
  const burst: unknown[] = [{ step: 0, ...brief(sim.stats()) }];
  for (let k = 1; k <= 4; k++) {
    sim.step(500);
    burst.push({ step: k * 500, ...brief(sim.stats()) });
  }
  out.burst = burst;
  out.burst_limits = { wcap: sim.params.wcap, umax: sim.params.umax };

  // 4. Conservación de masa (sin evaporación ni absorción) en RGBA32F
  if (caps.floatLinear && caps.floatRenderable) {
    const f = new ShallowWater(gl, api.quad, paper, { format: 'float' });
    f.params.e0 = 0;
    f.params.e1 = 0;
    f.params.e2 = 0;
    f.params.kA = 0;
    puddle(f, 10);
    const before = f.stats().sumW;
    f.step(400);
    const after = f.stats();
    out.conservation = {
      sumBefore: round(before, 5),
      sumAfter: round(after.sumW, 5),
      relDrift: (after.sumW - before) / before,
      area: after.area,
    };
  } else {
    out.conservation = 'omitida: sin float32 filtrable en este navegador';
  }

  out.elapsedMs = Math.round(performance.now() - t0);
  return out;
}

/**
 * Color espectral por texel (?test=colors): `useColor` nunca se bloquea (8 colores húmedos a la vez),
 * la masa se conserva al fluir y secar, cada mancha pura guarda la densidad de su pigmento
 * (ρ·m / m) y una mancha mezclada queda entre las dos.
 */
export function runColorTests(api: TestApi): Record<string, unknown> {
  const { sim, wc } = api;
  calibratedDrying(sim);
  wc.clear();
  const H = wc.height, W = wc.width;
  const ids = ['hansa', 'gamboge', 'ochre', 'sienna', 'pyrrol', 'quinacridone', 'dioxazine', 'ultramarine'];
  const defs = ids.map((id) => PALETTE.find((d) => d.id === id)!);
  const idx = defs.map((d) => wc.useColor(d));
  const spots = defs.map((_, i) => [(0.15 + 0.23 * (i % 4)) * W, (0.3 + 0.4 * Math.floor(i / 4)) * H]);
  spots.forEach(([x, y], i) => {
    for (let k = 0; k < 6; k++) wc.inject(x, y, x, y, 0.06 * H, 0.03, idx[i], 0.3);
  });
  // Mancha mezclada: gamboge y ultramar en el centro.
  const mx = 0.5 * W, my = 0.5 * H;
  for (let k = 0; k < 4; k++) {
    wc.inject(mx, my, mx, my, 0.05 * H, 0.03, idx[1], 0.3);
    wc.inject(mx, my, mx, my, 0.05 * H, 0.03, idx[7], 0.3);
  }
  const mass = (): number => { const t = wc.pigments.totals(); return t.g[0] + t.d[0]; };
  const m0 = mass();
  sim.dryNow();
  let frames = 0;
  while (frames < 4000) {
    wc.step();
    frames++;
    if (frames % 50 === 0 && wc.pigments.totals().g[0] < 1e-6 * m0) break;
  }
  const m1 = mass();
  const d = wc.pigments.readBack().d;
  const at = (x: number, y: number): number => {
    const t = (Math.floor(y) * W + Math.floor(x)) * 4;
    return d[t] > 0 ? d[t + 2] / d[t] : -1;
  };
  const density = spots.map(([x, y], i) => ({ id: ids[i], want: defs[i].density, got: +at(x, y).toFixed(4) }));
  const mixed = at(mx, my);
  const lo = Math.min(defs[1].density, defs[7].density), hi = Math.max(defs[1].density, defs[7].density);
  const custom = pigmentFromColor('#7a4fa0');
  return {
    frames,
    indices: idx,
    neverBlocked: idx.every((i) => i >= 0),
    massBefore: m0,
    massAfter: m1,
    massRelDiff: m0 > 0 ? Math.abs(m1 - m0) / m0 : -1,
    density,
    densityMaxErr: Math.max(...density.map((r) => Math.abs(r.got - r.want))),
    mixedDensity: mixed,
    mixedBetween: mixed > lo - 1e-3 && mixed < hi + 1e-3,
    customSwatch: srgbToHex(swatchSrgb(custom)),
  };
}

/**
 * Secado de "Mojar la hoja" (?test=wetall): sub-pasos hasta que se apaga el brillo (w < 0.01), se fija
 * el pigmento (w < wmin) y no queda agua (w = 0), tras pulsar Mojar 1, 2, 3, 5 y 13 veces, con
 * dryRate = 1. El tiempo escala con 1/dryRate (las dos pérdidas del secado son ∝ dryRate).
 */
export function runWetAllTest(api: TestApi): Record<string, unknown> {
  const { sim, wc } = api;
  const out: Record<string, unknown> = { model: sim.film ? 'pelicula' : 'someras' };
  for (const n of [1, 2, 3, 5, 13]) {
    wc.clear();
    sim.params.dryRate = 1;
    for (let i = 0; i < n; i++) wc.wetAll();
    let steps = 0, shine = -1, fixed = -1, gone = -1, w0 = 0;
    while (steps < 20000 && gone < 0) {
      const st = sim.readBack();
      let mx = 0;
      for (let i = 0; i < st.length; i += 4) mx = Math.max(mx, st[i]);
      if (steps === 0) w0 = mx;
      if (shine < 0 && mx < 0.01) shine = steps;
      if (fixed < 0 && mx < sim.params.wmin) fixed = steps;
      if (mx <= 0) gone = steps;
      wc.step(20);
      steps += 20;
    }
    out[`x${n}`] = { w0: +w0.toFixed(4), brillo: shine, pigmentoFijo: fixed, seco: gone };
  }
  return out;
}

/**
 * Expansión según el agua (?test=spread): moja la hoja 1, 3 y 6 veces, toca con pigmento en el centro
 * y mide tras 2400 sub-pasos (~10 s) el radio medio cuadrático de la masa y el radio donde la masa
 * cae al 10% del máximo (texels). Más agua debe dar manchas más abiertas.
 */
export function runSpreadTest(api: TestApi): Record<string, unknown> {
  const { sim, wc } = api;
  const out: Record<string, unknown> = { model: sim.film ? 'pelicula' : 'someras' };
  const hansa = wc.useColor(PALETTE.find((d) => d.id === 'hansa')!);
  const W = wc.width, H = wc.height, cx = W / 2, cy = H / 2;
  for (const n of [1, 3, 6]) {
    wc.clear();
    sim.params.dryRate = 0;
    for (let i = 0; i < n; i++) wc.wetAll();
    for (let k = 0; k < 3; k++) wc.inject(cx, cy, cx, cy, 0.03 * H, 0.004, hansa, 0.03);
    wc.step(2400);
    const { g, d } = wc.pigments.readBack();
    let sm = 0, smr2 = 0, mx = 0;
    const m = new Float32Array(W * H);
    for (let t = 0; t < W * H; t++) {
      m[t] = g[t * 4] + d[t * 4];
      mx = Math.max(mx, m[t]);
      const x = (t % W) + 0.5 - cx, y = Math.floor(t / W) + 0.5 - cy;
      sm += m[t];
      smr2 += m[t] * (x * x + y * y);
    }
    let r10 = 0;
    for (let t = 0; t < W * H; t++) {
      if (m[t] < 0.1 * mx) continue;
      const x = (t % W) + 0.5 - cx, y = Math.floor(t / W) + 0.5 - cy;
      r10 = Math.max(r10, Math.hypot(x, y));
    }
    out[`x${n}`] = { rms: +Math.sqrt(smr2 / sm).toFixed(2), r10: +r10.toFixed(1), masa: +sm.toFixed(3) };
  }
  return out;
}

/**
 * Líquido de enmascarar (?test=mask): reserva un trazo, moja toda la hoja, pinta encima con pincel,
 * gotero, pluma y relleno, seca y retira. Bajo el líquido no debe quedar pigmento, tinta ni agua en
 * ningún momento; fuera, la masa inyectada debe conservarse; y tras retirarlo se puede pintar ahí.
 */
export function runMaskTest(api: TestApi): Record<string, unknown> {
  const { sim, wc } = api;
  const hansa = wc.useColor(PALETTE.find((d) => d.id === 'hansa')!);
  const W = wc.width, H = wc.height, cx = W / 2, cy = H / 2, r = 0.03 * H;
  wc.clear();
  wc.gum.stroke(cx - 60, cy, cx + 60, cy, r);
  const mask = wc.gum.readBack();
  const inside = (f: (i: number) => number): number => {
    let m = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i] === 255) m = Math.max(m, f(i));
    return m;
  };
  const measure = (): { agua: number; pigmento: number; tinta: number; total: number } => {
    const w = sim.readBack(), { g, d } = wc.pigments.readBack(), k = wc.ink.readBack();
    let total = 0;
    for (let i = 0; i < W * H; i++) total += g[i * 4] + d[i * 4];
    return {
      agua: inside((i) => w[i * 4]), pigmento: inside((i) => g[i * 4] + d[i * 4]),
      tinta: inside((i) => k.g[i * 4] + k.d[i * 4]), total,
    };
  };
  sim.params.dryRate = 0;
  for (let i = 0; i < 3; i++) wc.wetAll();
  for (let i = 0; i < 20; i++) wc.paint(cx, cy - 100, cx, cy + 100, 0.06 * H, 0.03, hansa, 0.01, [0, 0.3]);
  wc.drop(cx + 50, cy + 20, 0.04 * H, 0.4, hansa, 0.05, rng(3));
  for (let i = 0; i < 5; i++) wc.pen(cx - 40, cy - 40, cx - 40, cy + 40, 2, 0.05);
  const start = measure();
  const fill = new FillTool(api.gl, wc);
  wc.step(1200);
  const wet = measure();
  sim.dryNow();
  wc.step(1200);
  const dry = measure();
  // Relleno fuera y sobre el líquido (este último no debe hacer nada).
  fill.start(10, 10, 0.03, hansa, 0.02);
  while (fill.active) { fill.update(); wc.step(); }
  const filled = measure();
  fill.start(cx, cy, 0.03, hansa, 0.02);
  while (fill.active) { fill.update(); wc.step(); }
  const onGum = measure();
  sim.dryNow();
  wc.step(1200);
  wc.gum.clear();
  const removed = measure();
  wc.paint(cx, cy, cx, cy, r, 0.03, hansa, 0.01);
  const repaint = measure();
  const clean = [start, wet, dry, filled, onGum, removed].every((m) => m.agua === 0 && m.pigmento === 0 && m.tinta === 0);
  const deriva = Math.abs(dry.total - start.total) / start.total;
  return {
    ok: clean && deriva < 0.005 && filled.total > dry.total * 1.5 && onGum.total - filled.total < 1e-3 * filled.total && repaint.pigmento > 0.005,
    limpio: clean, deriva, celdas: mask.filter((v) => v === 255).length,
    start, wet, dry, filled, onGum, removed, repaint,
  };
}
