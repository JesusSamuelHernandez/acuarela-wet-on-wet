/**
 * Marco de las imágenes guardadas: la misma tarjeta que las pinturas de «Dibújame algo» (papel claro de
 * esquinas redondeadas, margen fino y parejo, la pintura también redondeada y debajo, a la izquierda,
 * el título en negrita y un dato en gris). Fuera de la tarjeta el PNG es transparente.
 */
const CARD = '#fdfcfe';
const INK = '#2f2d2a';
const MUTED = '#8a857c';
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Enmarca `picture`. Medidas en proporción a su ancho, como las de la tarjeta de la galería. */
export function framePicture(picture: HTMLCanvasElement, title: string, subtitle: string): HTMLCanvasElement {
  const w = picture.width, h = picture.height;
  const u = w / 768;
  const margin = 40 * u;
  const out = document.createElement('canvas');
  out.width = Math.round(w + 2 * margin);
  out.height = Math.round(h + margin + 176 * u);
  const c = out.getContext('2d');
  if (!c) throw new Error('No se pudo crear el lienzo del marco');

  c.fillStyle = CARD;
  c.beginPath();
  c.roundRect(0, 0, out.width, out.height, 80 * u);
  c.fill();

  c.save();
  c.beginPath();
  c.roundRect(margin, margin, w, h, 52 * u);
  c.clip();
  c.drawImage(picture, margin, margin);
  c.restore();

  // Un título largo se encoge hasta caber en el ancho de la pintura.
  const x = margin + 12 * u, maxW = w - 24 * u;
  let size = 52 * u;
  c.font = `600 ${size}px ${FONT}`;
  size *= Math.min(1, maxW / Math.max(c.measureText(title).width, 1));
  c.font = `600 ${size}px ${FONT}`;
  c.textBaseline = 'alphabetic';
  c.fillStyle = INK;
  c.fillText(title, x, margin + h + 72 * u);
  c.font = `${36 * u}px ${FONT}`;
  c.fillStyle = MUTED;
  c.fillText(subtitle, x, margin + h + 124 * u);
  return out;
}
