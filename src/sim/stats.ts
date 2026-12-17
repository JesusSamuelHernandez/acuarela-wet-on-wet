export interface SimStats {
  sumW: number;
  sumS: number;
  maxW: number;
  maxSpeed: number;
  /** Hay algún NaN o Infinito en el estado. */
  nonFinite: boolean;
  /** Celdas con w > wmin. */
  area: number;
  /** Número de pares mojado-seco (4-vecindad, dentro del lienzo). */
  perimeter: number;
  /** 4πA/P² con perímetro digital. Un círculo digital da ≈0.62; más bajo = borde más irregular. */
  circularity: number;
  /** h media en las celdas mojadas del borde y en todo el papel. */
  meanHEdge: number;
  meanH: number;
  /** Radio máximo desde el centroide de lo mojado, en texeles. */
  maxRadius: number;
  /** w en la celda más cercana al centroide. */
  centerW: number;
}

/**
 * @param state RGBA por celda: w, u, v, s
 * @param paper RGBA por celda: h, c, ...
 */
export function computeStats(
  state: Float32Array,
  paper: Float32Array,
  width: number,
  height: number,
  wmin: number,
): SimStats {
  let sumW = 0, sumS = 0, maxW = 0, maxSpeed = 0, nonFinite = false;
  let area = 0, perimeter = 0, hEdgeSum = 0, hEdgeN = 0, hSum = 0;
  let cx = 0, cy = 0;

  const wAt = (x: number, y: number): number => state[(y * width + x) * 4];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const w = state[i], u = state[i + 1], v = state[i + 2], s = state[i + 3];
      if (!Number.isFinite(w) || !Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(s)) {
        nonFinite = true;
        continue;
      }
      sumW += w;
      sumS += s;
      if (w > maxW) maxW = w;
      const sp = Math.max(Math.abs(u), Math.abs(v));
      if (sp > maxSpeed) maxSpeed = sp;
      hSum += paper[i];

      if (w > wmin) {
        area++;
        cx += x;
        cy += y;
        let dryNeighbors = 0;
        if (x > 0 && wAt(x - 1, y) <= wmin) dryNeighbors++;
        if (x < width - 1 && wAt(x + 1, y) <= wmin) dryNeighbors++;
        if (y > 0 && wAt(x, y - 1) <= wmin) dryNeighbors++;
        if (y < height - 1 && wAt(x, y + 1) <= wmin) dryNeighbors++;
        if (dryNeighbors > 0) {
          perimeter += dryNeighbors;
          hEdgeSum += paper[i];
          hEdgeN++;
        }
      }
    }
  }

  let maxRadius = 0;
  let centerW = 0;
  if (area > 0) {
    cx /= area;
    cy /= area;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (wAt(x, y) > wmin) {
          const r = Math.hypot(x - cx, y - cy);
          if (r > maxRadius) maxRadius = r;
        }
      }
    }
    centerW = wAt(Math.round(cx), Math.round(cy));
  }

  return {
    sumW,
    sumS,
    maxW,
    maxSpeed,
    nonFinite,
    area,
    perimeter,
    circularity: perimeter > 0 ? (4 * Math.PI * area) / (perimeter * perimeter) : 0,
    meanHEdge: hEdgeN > 0 ? hEdgeSum / hEdgeN : 0,
    meanH: hSum / (width * height),
    maxRadius,
    centerW,
  };
}
