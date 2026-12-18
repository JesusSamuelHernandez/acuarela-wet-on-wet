import type { Performer, Script } from './performer';
import { paintBicycle } from './bici';
import { paintCherry } from './cerezo';
import { paintHedgehog } from './erizo';
import { paintCats } from './gatos';
import { paintAutumn } from './otono';
import { paintSunLake } from './sol';
import biciThumb from './thumbs/bici.jpg';
import cerezoThumb from './thumbs/cerezo.jpg';
import erizoThumb from './thumbs/erizo.jpg';
import gatosThumb from './thumbs/gatos.jpg';
import otonoThumb from './thumbs/otono.jpg';
import solThumb from './thumbs/sol.jpg';

/** Una pintura que la app sabe recrear en vivo. */
export interface Painting {
  /** Identificador para la URL (?pintar=<id>). */
  id: string;
  name: string;
  /** Miniatura del resultado. */
  thumb: string;
  /** Duración aproximada a 1× (el menú la muestra a la velocidad por defecto, 2×). */
  minutes: number;
  /** Instrucciones paso a paso: usa la interfaz como una persona (ver docs/pinturas.md). */
  script: (p: Performer) => Script;
}

/** Catálogo de «Dibújame algo». Para añadir una pintura basta con su guion, su miniatura y una línea aquí. */
export const PAINTINGS: Painting[] = [
  { id: 'sol', name: 'Sol sobre el lago', thumb: solThumb, minutes: 7, script: paintSunLake },
  { id: 'otono', name: 'Árboles de otoño', thumb: otonoThumb, minutes: 7, script: paintAutumn },
  { id: 'cerezo', name: 'Cerezo en flor', thumb: cerezoThumb, minutes: 9, script: paintCherry },
  { id: 'erizo', name: 'Erizo con hoja de otoño', thumb: erizoThumb, minutes: 7, script: paintHedgehog },
  { id: 'bici', name: 'Bicicleta en el muro naranja', thumb: biciThumb, minutes: 8, script: paintBicycle },
  { id: 'gatos', name: 'Torre de gatos en el loto', thumb: gatosThumb, minutes: 10, script: paintCats },
];
