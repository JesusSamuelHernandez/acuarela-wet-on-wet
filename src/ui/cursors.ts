import type { ToolKind } from '../tools/waterBrush';

/**
 * Cursores de las herramientas (SVG de 32×32 con contorno blanco para verse sobre papel y pintura).
 * El punto activo está en la punta de cada herramienta. `color` = color cargado (CSS) o null = agua.
 */
const OUTLINE = 'stroke="#fff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const INK = '#2f2d2a';
const WATER = '#5b9bd5';

/** Gota de agua (contorno) o punto de color, el indicador de lo que lleva la herramienta. */
function badge(color: string | null, cx: number, cy: number): string {
  if (!color) {
    const d = `M${cx} ${cy - 6} C${cx + 4} ${cy - 1} ${cx + 5} ${cy + 1} ${cx + 5} ${cy + 3} A5 5 0 0 1 ${cx - 5} ${cy + 3} C${cx - 5} ${cy + 1} ${cx - 4} ${cy - 1} ${cx} ${cy - 6}Z`;
    return `<path d="${d}" fill="#fff" ${OUTLINE}/><path d="${d}" fill="#dcecfa" stroke="${WATER}" stroke-width="1.6"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${color}" ${OUTLINE}/><circle cx="${cx}" cy="${cy}" r="5.5" fill="${color}" stroke="${INK}" stroke-width="1"/>`;
}

function brush(color: string | null): string {
  const tip = color ?? '#e9f2fb';
  const shape = (extra: string): string =>
    `<path d="M29 3 L17 15" ${extra}/>` +
    `<path d="M3 29 C3 24 7 18 12 16 L16 20 C14 25 8 29 3 29Z" ${extra}/>` +
    `<path d="M12 16 L17 14 L18 15 L16 20Z" ${extra}/>`;
  return (
    shape(`fill="#fff" ${OUTLINE}`) +
    `<path d="M29 3 L17 15" stroke="#8a5a34" stroke-width="3.4" stroke-linecap="round"/>` +
    `<path d="M12 16 L17 14 L18 15 L16 20Z" fill="#b9b4aa" stroke="${INK}" stroke-width="1"/>` +
    `<path d="M3 29 C3 24 7 18 12 16 L16 20 C14 25 8 29 3 29Z" fill="${tip}" stroke="${INK}" stroke-width="1"/>` +
    badge(color, 24, 23)
  );
}

function pen(): string {
  const nib = 'M3 29 L7 18 L19 6 L26 13 L14 25 Z';
  return (
    `<path d="${nib}" fill="#fff" ${OUTLINE}/>` +
    `<path d="M19 6 L23 2 L30 9 L26 13Z" fill="#fff" ${OUTLINE}/>` +
    `<path d="M19 6 L23 2 L30 9 L26 13Z" fill="${INK}"/>` +
    `<path d="${nib}" fill="#c9a24a" stroke="${INK}" stroke-width="1"/>` +
    `<path d="M3 29 L11 21" stroke="${INK}" stroke-width="1.2"/><circle cx="12" cy="20" r="1.6" fill="${INK}"/>`
  );
}

function dropper(color: string | null): string {
  const liquid = color ?? WATER;
  const tube = 'M3 29 L5 23 L19 9 L23 13 L9 27 Z';
  return (
    `<path d="${tube}" fill="#fff" ${OUTLINE}/>` +
    `<circle cx="25" cy="7" r="5" fill="#fff" ${OUTLINE}/>` +
    `<path d="${tube}" fill="#eef3f6" stroke="${INK}" stroke-width="1"/>` +
    `<path d="M3 29 L5 23 L11 17 L15 21 L9 27Z" fill="${liquid}"/>` +
    `<path d="M17 11 L21 15" stroke="${INK}" stroke-width="2.4"/>` +
    `<circle cx="25" cy="7" r="5" fill="#d8573f" stroke="${INK}" stroke-width="1"/>`
  );
}

function bucket(color: string | null): string {
  const paint = color ?? WATER;
  const body = 'M11 9 L23 9 L21 25 L13 25 Z';
  return (
    `<path d="${body}" fill="#fff" ${OUTLINE} transform="rotate(-30 17 17)"/>` +
    `<path d="M11 9 C6 11 3 17 4 26" fill="none" ${OUTLINE}/>` +
    `<path d="${body}" fill="#cfd5da" stroke="${INK}" stroke-width="1" transform="rotate(-30 17 17)"/>` +
    `<path d="M11 9 C6 11 3 17 4 26" fill="none" stroke="${paint}" stroke-width="3" stroke-linecap="round"/>` +
    `<circle cx="4" cy="27" r="2.4" fill="${paint}" stroke="${INK}" stroke-width="0.8"/>`
  );
}

/** Valor CSS de `cursor` para la herramienta, con el color que lleva (null = agua limpia). */
export function toolCursor(tool: ToolKind, color: string | null): string {
  const body = tool === 'pen' ? pen() : tool === 'drop' ? dropper(color) : tool === 'fill' ? bucket(color) : brush(color);
  const hot = tool === 'fill' ? [4, 27] : [3, 29];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hot[0]} ${hot[1]}, crosshair`;
}
