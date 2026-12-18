/**
 * Iconos de vidrio (glassmorphism): una forma de color con degradado detrás y, delante, una pieza de
 * vidrio esmerilado (el color de detrás difuminado y aclarado) con un símbolo blanco. Debajo, un
 * resplandor suave del mismo color. SVG en línea, 48×48.
 */

export interface GlassSpec {
  /** Degradado de la forma de detrás (de arriba-izquierda a abajo-derecha). */
  from: string;
  to: string;
  /** Forma de detrás (SVG, sin relleno: lo pone el icono). */
  back: string;
  /** Forma de vidrio delante (SVG, sin relleno). Por defecto, una tarjeta redondeada abajo-izquierda. */
  front?: string;
  /** Símbolo blanco sobre el vidrio (SVG con trazo; hereda stroke blanco). */
  glyph: string;
}

let uid = 0;

const CARD = '<rect x="5" y="15" width="29" height="28" rx="8"/>';

export function glassIcon(spec: GlassSpec): string {
  const id = `gi${++uid}`;
  const front = spec.front ?? CARD;
  return `<svg class="glass-icon" viewBox="0 0 48 48" aria-hidden="true">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${spec.from}"/><stop offset="1" stop-color="${spec.to}"/>
    </linearGradient>
    <linearGradient id="${id}v" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.18"/><stop offset="1" stop-color="#fff" stop-opacity="0.08"/>
    </linearGradient>
    <filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>
    <filter id="${id}s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4.5"/></filter>
    <clipPath id="${id}c">${front}</clipPath>
    <filter id="${id}d" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0.8" stdDeviation="0.8" flood-color="${spec.to}" flood-opacity="0.7"/></filter>
  </defs>
  <g filter="url(#${id}s)" opacity="0.45" transform="translate(0 5)" fill="url(#${id}g)">${spec.back}${front}</g>
  <g fill="url(#${id}g)">${spec.back}</g>
  <g fill="url(#${id}g)" opacity="0.5">${front}</g>
  <g clip-path="url(#${id}c)"><g filter="url(#${id}b)" fill="url(#${id}g)">${spec.back}</g></g>
  <g fill="url(#${id}v)" stroke="#fff" stroke-opacity="0.75" stroke-width="0.8">${front}</g>
  <g fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}d)">${spec.glyph}</g>
</svg>`;
}

// Formas de detrás.
const BLOB = '<circle cx="31" cy="17" r="13"/>';
const SQUARE = '<rect x="17" y="4" width="27" height="27" rx="8"/>';
const DROP = '<path d="M31 3 C31 3 43 16 43 23.5 A12 12 0 0 1 19 23.5 C19 16 31 3 31 3Z"/>';

export const ICONS = {
  brush: glassIcon({
    from: '#ff6fd8', to: '#6a5cff', back: BLOB,
    glyph: '<path d="M28 20 L17 31"/><path d="M17 31 c-3 0 -5 2 -5 5 c0 1 -1 2 -2 2 c3 2 8 1 9 -2 c1 -1 0 -3 -2 -5"/>',
  }),
  pen: glassIcon({
    from: '#7f8cff', to: '#1e2a78', back: SQUARE,
    glyph: '<path d="M19.5 20 L27 29 L19.5 38 L12 29 Z"/><path d="M19.5 29 L19.5 38"/><circle cx="19.5" cy="28" r="0.6"/>',
  }),
  drop: glassIcon({
    from: '#5fe0ff', to: '#2a6bff', back: DROP,
    glyph: '<path d="M22 19 l6 6"/><path d="M25 22 L15 32 c-1.5 1.5 -1.5 3 0 4"/><path d="M13 39 c0 -1.5 1 -2.5 1 -2.5 s1 1 1 2.5 a1 1 0 0 1 -2 0z"/>',
  }),
  fill: glassIcon({
    from: '#8ef0b0', to: '#1fae6a', back: SQUARE,
    // Relleno de Paint: cubo en rombo con asa y la pintura derramándose hasta una gota.
    glyph: '<path d="M18 20 L25 27 L18 34 L11 27 Z"/><path d="M11 27 C7 22 11 16 18 20"/><path d="M14.5 23.5 L21.5 30.5"/><path d="M25 27 C27 28.5 28 30 28 32"/><path d="M28 34 c-1.2 1.7 -1.7 2.6 -1.7 3.3 a1.7 1.7 0 0 0 3.4 0 c0 -0.7 -0.5 -1.6 -1.7 -3.3z" fill="#fff"/>',
  }),
  mask: glassIcon({
    from: '#b9f0e4', to: '#2f8fa8', back: BLOB,
    // Blanco reservado: una estrella de papel limpio rodeada por el borde de la máscara.
    glyph: '<circle cx="19.5" cy="29" r="9.5" stroke-width="2" stroke-dasharray="3.4 4"/><path d="M19.5 23.5 l1.7 3.6 l3.9 0.5 l-2.9 2.7 l0.8 3.9 l-3.5 -1.9 l-3.5 1.9 l0.8 -3.9 l-2.9 -2.7 l3.9 -0.5z" fill="#fff" stroke-width="0.8"/>',
  }),
  color: (hex: string): string => glassIcon({
    from: lighten(hex, 0.35), to: hex, back: BLOB,
    // Tres gotas de pintura.
    glyph: '<path d="M14 30 c0 -3 3 -6 3 -6 s3 3 3 6 a3 3 0 0 1 -6 0z"/><path d="M21 36 c0 -3 3 -6 3 -6 s3 3 3 6 a3 3 0 0 1 -6 0z"/><path d="M22 24 c0 -2.4 2.4 -4.8 2.4 -4.8 s2.4 2.4 2.4 4.8 a2.4 2.4 0 0 1 -4.8 0z"/>',
  }),
  paper: glassIcon({
    from: '#ffd36e', to: '#ff8a3d', back: SQUARE,
    front: '<rect x="6" y="12" width="24" height="31" rx="6"/>',
    glyph: '<path d="M11 21 c2 -1.5 4 1.5 6 0 s4 1.5 6 0"/><path d="M11 27 c2 -1.5 4 1.5 6 0 s4 1.5 6 0"/><path d="M11 33 c2 -1.5 4 1.5 6 0 s4 1.5 6 0"/>',
  }),
  water: glassIcon({
    from: '#7ee8fa', to: '#2f80ed', back: BLOB,
    glyph: '<path d="M10 25 c3 -3 6 3 9.5 0 s6.5 3 9.5 0"/><path d="M10 32 c3 -3 6 3 9.5 0 s6.5 3 9.5 0"/>',
  }),
  dry: glassIcon({
    from: '#ffe259', to: '#ff7a18', back: '<circle cx="31" cy="15" r="11"/>',
    front: '<path d="M12 42 a8 8 0 0 1 -1 -16 a11 11 0 0 1 21 -3 a8 8 0 0 1 3 19 Z"/>',
    glyph: '',
  }),
  wet: glassIcon({
    from: '#64d8ff', to: '#3157ff', back: DROP,
    glyph: '<path d="M10 37 h19"/><path d="M14 27 c0 -2 2 -4 2 -4 s2 2 2 4 a2 2 0 0 1 -4 0z"/><path d="M22 31 c0 -2 2 -4 2 -4 s2 2 2 4 a2 2 0 0 1 -4 0z"/>',
  }),
  clear: glassIcon({
    from: '#ffb3c7', to: '#ff4f7b', back: BLOB,
    glyph: '<path d="M14 24 l11 11"/><path d="M25 24 l-11 11"/>',
  }),
  download: glassIcon({
    from: '#ffb347', to: '#ff4e50', back: SQUARE,
    glyph: '<path d="M19.5 20 v13"/><path d="M14 28 l5.5 5.5 l5.5 -5.5"/><path d="M12 38 h15"/>',
  }),
  draw: glassIcon({
    from: '#ffd86b', to: '#ff5fa2', back: SQUARE,
    // Varita con destellos: la app pinta sola.
    glyph: '<path d="M12 37 L23 26"/><path d="M25.5 18.5 l1.2 3.3 l3.3 1.2 l-3.3 1.2 l-1.2 3.3 l-1.2 -3.3 l-3.3 -1.2 l3.3 -1.2z" fill="#fff" stroke-width="1.4"/><path d="M14 21 v4"/><path d="M12 23 h4"/>',
  }),
  help: glassIcon({
    from: '#c79bff', to: '#7a3cff', back: BLOB,
    glyph: '<path d="M15.5 25 a4 4 0 1 1 6 3.5 c-1.5 1 -2 1.8 -2 3.5"/><circle cx="19.5" cy="36.5" r="0.5"/>',
  }),
};

/** Mezcla `hex` con blanco (0 = igual, 1 = blanco). */
export function lighten(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
