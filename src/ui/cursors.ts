import type { ToolKind } from '../tools/waterBrush';
import { lighten } from './icons';

/**
 * Cursores de vidrio, con el mismo lenguaje que los iconos de la barra: cuerpo con degradado del color
 * de la herramienta, brillo blanco translúcido, borde claro y un resplandor suave del mismo color. Un
 * halo blanco los separa de la pintura. Lo que lleva la herramienta (agua limpia o el color cargado) se
 * ve en la punta como vidrio teñido. SVG de 44×44; el punto activo es la punta (abajo a la izquierda; en el relleno, la gota abajo a la derecha).
 */
const SIZE = 44;
const WATER = '#8fc8f2';
const INK = '#2f2d2a';
/** Líquido de enmascarar. */
export const GUM = '#8fbccb';

interface Tool {
  from: string;
  to: string;
}
const TOOLS: Record<ToolKind, Tool> = {
  brush: { from: '#ff6fd8', to: '#6a5cff' },
  pen: { from: '#7f8cff', to: '#1e2a78' },
  drop: { from: '#5fe0ff', to: '#2a6bff' },
  fill: { from: '#8ef0b0', to: '#1fae6a' },
  mask: { from: '#b9f0e4', to: '#2f8fa8' },
};

/** Definiciones comunes: degradado del cuerpo, brillo, degradado del contenido y resplandor. */
function defs(t: Tool, content: string): string {
  return `<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.from}"/><stop offset="1" stop-color="${t.to}"/></linearGradient>
<linearGradient id="v" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.75"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="p" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="${lighten(content, 0.55)}"/><stop offset="0.6" stop-color="${content}"/><stop offset="1" stop-color="${content}"/></radialGradient>
<filter id="s" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="${t.to}" flood-opacity="0.55"/></filter>
</defs>`;
}

/** Pieza de vidrio: halo blanco (contraste sobre la pintura), cuerpo con `fill`, brillo y borde claro. */
function glass(d: string, fill: string, opacity = 0.92): string {
  return (
    `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="3.2" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="${fill}" fill-opacity="${opacity}"/>` +
    `<path d="${d}" fill="url(#v)" stroke="#fff" stroke-opacity="0.85" stroke-width="1" stroke-linejoin="round"/>`
  );
}

/** Mango redondeado de vidrio (un trazo grueso con brillo). */
function handle(x1: number, y1: number, x2: number, y2: number, w: number): string {
  const line = `M${x1} ${y1} L${x2} ${y2}`;
  return (
    `<path d="${line}" stroke="#fff" stroke-opacity="0.9" stroke-width="${w + 3.2}" stroke-linecap="round"/>` +
    `<path d="${line}" stroke="url(#g)" stroke-width="${w}" stroke-linecap="round"/>` +
    `<path d="M${x1 - 1} ${y1 - 1} L${x2 - 1} ${y2 - 1}" stroke="#fff" stroke-opacity="0.55" stroke-width="${w * 0.3}" stroke-linecap="round"/>`
  );
}

function brush(): string {
  return (
    handle(39, 5, 24, 20, 5) +
    glass('M16 21 L22 17 L27 22 L23 28 Z', 'url(#g)') +
    glass('M4 40 C4 33 9 26 16 23 L21 28 C18 35 11 40 4 40Z', 'url(#p)', 0.95) +
    // Reflejo en las cerdas cargadas.
    '<path d="M8 36 C9 32 12 28 15 26.5" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1.4" stroke-linecap="round"/>'
  );
}

function pen(): string {
  return (
    glass('M25 11 L30 6 L38 14 L33 19 Z', 'url(#g)') +
    glass('M4 40 L9 27 L25 11 L33 19 L17 35 Z', 'url(#g)') +
    '<path d="M4 40 L14 30" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="15.5" cy="28.5" r="2" fill="#fff"/>'
  );
}

function dropper(): string {
  const tube = 'M4 40 L7 32 L26 13 L31 18 L12 37 Z';
  return (
    glass(tube, '#ffffff', 0.35) +
    '<path d="M4 40 L7 32 L15 24 L20 29 L12 37 Z" fill="url(#p)" fill-opacity="0.95"/>' +
    `<path d="${tube}" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="1" stroke-linejoin="round"/>` +
    glass('M24 11 L33 20 L36 17 L27 8 Z', 'url(#g)') +
    glass('M28 7 A7 7 0 1 1 37 16 Z', 'url(#g)') +
    '<path d="M8 35 L13 30" stroke="#fff" stroke-opacity="0.8" stroke-width="1.3" stroke-linecap="round"/>'
  );
}

function bucket(): string {
  // Como el relleno de Paint: cubo cuadrado inclinado (un rombo) con asa, la boca arriba a la derecha
  // llena del contenido, que se derrama por la esquina derecha hasta una gota (la punta, abajo a la derecha).
  const spill = 'M31 18 C35 21 37 25 37 31';
  return (
    '<path d="M7.5 17.5 C3.5 10 10 3.5 16.5 7.5" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="4.6" stroke-linecap="round"/>' +
    '<path d="M7.5 17.5 C3.5 10 10 3.5 16.5 7.5" fill="none" stroke="url(#g)" stroke-width="2" stroke-linecap="round"/>' +
    glass('M18 6 L31 19 L18 32 L5 19 Z', 'url(#g)') +
    '<path d="M18 6 L31 19 L27 23 C22 22 17 16 14 10 Z" fill="url(#p)" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>' +
    `<path d="${spill}" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="5.6" stroke-linecap="round"/>` +
    `<path d="${spill}" fill="none" stroke="url(#p)" stroke-width="3.2" stroke-linecap="round"/>` +
    glass('M37 33 C35 36 34.5 38 34.5 39 A2.5 2.5 0 0 0 39.5 39 C39.5 38 39 36 37 33 Z', 'url(#p)', 0.95)
  );
}

/** El SVG del cursor de la herramienta, con el color que lleva (null = agua limpia). */
export function toolCursorSvg(tool: ToolKind, color: string | null): string {
  const content = tool === 'pen' ? INK : tool === 'mask' ? GUM : color ?? WATER;
  const body = tool === 'pen' ? pen() : tool === 'drop' ? dropper() : tool === 'fill' ? bucket() : brush();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">` +
    `${defs(TOOLS[tool], content)}<g filter="url(#s)">${body}</g></svg>`;
}

/** Valor CSS de `cursor` para la herramienta. */
export function toolCursor(tool: ToolKind, color: string | null): string {
  const hot = tool === 'fill' ? [37, 41] : [4, 40];
  return `url("data:image/svg+xml,${encodeURIComponent(toolCursorSvg(tool, color))}") ${hot[0]} ${hot[1]}, crosshair`;
}
