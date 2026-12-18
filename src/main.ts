import './style.css';
import { PALETTE_SETS } from './color/palettes';
import { INK, pigmentFromColor, srgbToHex, swatchSrgb, type PigmentDef } from './color/pigments';
import { GUM, toolCursor } from './ui/cursors';
import { PAINTINGS, type Painting } from './paintings';
import { Performer } from './paintings/performer';
import { Dock, type DockItem } from './ui/dock';
import { ICONS } from './ui/icons';
import { ToolBadge } from './ui/toolBadge';
import { WetBadge } from './ui/wetBadge';
import { WetnessMeter } from './sim/wetness';
import { SCENES } from './dev/scenes';
import { createGL, showUnsupported, UnsupportedError } from './gl/context';
import { FullscreenQuad } from './gl/framebuffer';
import { Paper } from './paper/paper';
import { PAPER_PRESETS, type PaperKind } from './paper/presets';
import { framePicture } from './render/frame';
import { PaperView } from './render/paperView';
import { WET_ALL_DEPTH, Watercolor } from './sim/watercolor';
import { FillTool } from './tools/fill';
import { BRUSH_PRESETS, WaterBrush, type ToolKind } from './tools/waterBrush';

const DEFAULT_GRID_LONG_SIDE = 512;
/** Proporción de la hoja (ancho / alto): 3:4 vertical. No depende de la ventana. */
const SHEET_ASPECT = 3 / 4;
/** Margen mínimo de mesa alrededor de la hoja (px CSS). */
const DESK_MARGIN = 40;
/** Flujo con el que arranca la app (las pruebas usan 0, la física calibrada). */
const APP_FLOW = 0.6;
// Configuración con la que abre la app: hoja ya mojada, secado lo más lento posible (Mojar la hoja
// una vez: ~3 min 45 s a 60 fps; con el agua al tope, ~12 min), relieve más suave y grano más grande.
const APP_DRY_RATE = 0.01;
const APP_ROUGHNESS = 0.3;
const APP_GRAIN = 2.5;
/** La imagen descargada mide este múltiplo de la rejilla de simulación (512 de alto → 1024). */
const EXPORT_SCALE = 2;
/** Título del marco si no se escribe ninguno. */
const DEFAULT_TITLE = 'Mi acuarela';

/**
 * Ajusta el lienzo (= la hoja) al hueco de la mesa conservando la proporción. El búfer de dibujo
 * sigue a los píxeles de pantalla (con devicePixelRatio); la rejilla física no cambia.
 */
function fitSheet(canvas: HTMLCanvasElement, desk: HTMLElement): void {
  // La bandeja de colores flota a un lado (vertical) o abajo (horizontal, pantallas estrechas): se
  // reserva su hueco a ambos lados para que la hoja siga centrada y no quede debajo.
  const tray = desk.querySelector<HTMLElement>('.tray');
  const vertical = !!tray && tray.offsetHeight > tray.offsetWidth;
  const mx = vertical ? Math.max(DESK_MARGIN, tray.offsetWidth + 28) : DESK_MARGIN;
  const my = tray && !vertical ? Math.max(DESK_MARGIN, tray.offsetHeight + 20) : DESK_MARGIN;
  const availW = Math.max(desk.clientWidth - 2 * mx, 100);
  const availH = Math.max(desk.clientHeight - 2 * my, 100);
  const h = Math.min(availH, availW / SHEET_ASPECT);
  const w = h * SHEET_ASPECT;
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
}

function main(): void {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const desk = document.getElementById('desk') as HTMLElement;
  const panel = document.getElementById('panel') as HTMLElement;

  const params = new URLSearchParams(location.search);
  let ctx;
  try {
    ctx = createGL(canvas, { simulateMissingFloat: params.has('noext') });
  } catch (e) {
    if (e instanceof UnsupportedError) {
      showUnsupported(e.message);
      return;
    }
    throw e;
  }
  const { gl, caps } = ctx;
  console.info('[gl] capacidades', caps);

  // Rejilla con la proporción de la hoja; el lado largo (alto) mide `res` (512 por defecto).
  const gh = Number(params.get('res')) || DEFAULT_GRID_LONG_SIDE;
  const gw = Math.round(gh * SHEET_ASPECT);

  const quad = new FullscreenQuad(gl);
  const paper = new Paper(gl, quad, gw, gh);
  // ?agua=someras: el modelo de agua anterior (aguas someras, ver docs/fisica/agua_aguas_someras.md).
  const wc = new Watercolor(gl, quad, paper, {
    pigmentFormat: caps.floatRenderable ? 'float' : 'half',
    water: params.get('agua') === 'someras' ? 'shallow' : 'film',
  });
  const sim = wc.water;
  const view = new PaperView(gl, quad);
  const brush = new WaterBrush(canvas, wc);
  const fill = new FillTool(gl, wc);
  // Relleno con el agua del pincel y una carga mayor (un solo paso por celda, frente a las varias
  // pasadas de un trazo); sin pigmento elegido, rellena con agua limpia.
  brush.onTap = (x, y) => fill.start(x, y, brush.settings.water, brush.settings.pigment, brush.settings.load * 4);
  const layers = () => ({
    g: wc.pigments.G.read, d: wc.pigments.D.read,
    ink: { g: wc.ink.G.read, d: wc.ink.D.read, def: INK },
  });
  const clearSheet = (): void => {
    fill.cancel();
    wc.clear();
  };
  const newSheet = (): void => {
    clearSheet();
    titleInput.value = '';
  };

  // ?paper=rough&rough=1.5&grain=2: tipo de papel, rugosidad y tamaño de grano iniciales.
  const initial = params.get('paper');
  paper.roughness = params.has('rough') ? Number(params.get('rough')) || 1 : APP_ROUGHNESS;
  paper.grain = params.has('grain') ? Number(params.get('grain')) || 1 : APP_GRAIN;
  paper.generate(initial && initial in PAPER_PRESETS ? (initial as PaperKind) : paper.kind);

  let debug = params.has('debug');
  let wet = 1;
  let paused = false;
  const render = (): void =>
    view.draw(
      paper,
      sim.state.read,
      layers(),
      { wet, debug, wcap: sim.params.wcap, gum: wc.gum.used ? wc.gum.target : null },
    );

  // Barra de iconos de vidrio: herramientas, acciones y grupos de opciones que se despliegan.
  const dock = new Dock(panel);
  let bar: HTMLElement = panel;
  const pane = (item: DockItem): void => { bar = item.body!; };
  // Hoja: tocar la hoja cierra cualquier tarjeta abierta (lo hace el Dock con pointerdown fuera).

  // Herramientas.
  const toolItems = new Map<ToolKind, DockItem>();
  // El cursor y el indicador dependen de la herramienta y del color cargado (sección Color).
  let updateCursor = (): void => {};
  const selectTool = (tool: ToolKind): void => {
    brush.settings.tool = tool;
    for (const [k, it] of toolItems) it.setActive(k === tool);
    updateCursor();
  };
  const brushItem = dock.item({ label: 'Pincel', key: 'B', icon: ICONS.brush, popover: 'Pincel', onClick: () => selectTool('brush') });
  toolItems.set('brush', brushItem);
  const penItem = dock.item({ label: 'Pluma de tinta', key: 'F', icon: ICONS.pen, popover: 'Pluma de tinta', onClick: () => selectTool('pen') });
  toolItems.set('pen', penItem);
  toolItems.set('drop', dock.item({ label: 'Gotero', key: 'G', icon: ICONS.drop, onClick: () => selectTool('drop') }));
  toolItems.set('fill', dock.item({ label: 'Relleno', key: 'R', icon: ICONS.fill, onClick: () => selectTool('fill') }));
  const maskItem = dock.item({ label: 'Enmascarar', key: 'E', icon: ICONS.mask, popover: 'Enmascarar', onClick: () => selectTool('mask') });
  toolItems.set('mask', maskItem);

  // Deslizador con etiqueta; `log` = escala logarítmica (para tasas). Devuelve un setter.
  const slider = (label: string, title: string, min: number, max: number, value: number,
    onChange: (v: number) => void, log = false): ((v: number) => void) => {
    const wrap = document.createElement('label');
    wrap.title = title;
    wrap.className = 'slider';
    wrap.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    const f = (v: number): number => (log ? Math.log(v) : v);
    input.min = String(f(min));
    input.max = String(f(max));
    input.step = String((f(max) - f(min)) / 100);
    input.value = String(f(value));
    input.addEventListener('input', () => onChange(log ? Math.exp(Number(input.value)) : Number(input.value)));
    wrap.appendChild(input);
    bar.appendChild(wrap);
    return (v) => { input.value = String(f(v)); };
  };
  const button = (label: string, tip: string, fn: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = tip;
    b.addEventListener('click', fn);
    bar.appendChild(b);
    return b;
  };

  // Pincel: agua y carga de pigmento por separado. "Tocar" = escurrido y cargado (mojar y tocar).
  pane(brushItem);
  const setWater = slider('Agua', 'Agua que suelta el pincel (izquierda = escurrido)', 0.001, 0.06,
    brush.settings.water, (v) => (brush.settings.water = v), true);
  const setLoad = slider('Carga', 'Pigmento que suelta el pincel', 0.002, 0.05,
    brush.settings.load, (v) => (brush.settings.load = v), true);
  const setRadius = slider('Grosor', 'Grosor del pincel y tamaño de las gotas del gotero', 0.004, 0.1,
    brush.settings.radius, (v) => (brush.settings.radius = v), true);
  let touching = false;
  const touchBtn = button('Tocar · T', 'Pincel escurrido y muy cargado: para tocar en mojado', () => setTouch((touching = !touching)));
  const setTouch = (on: boolean): void => {
    Object.assign(brush.settings, on ? BRUSH_PRESETS.touch : BRUSH_PRESETS.paint);
    setWater(brush.settings.water);
    setLoad(brush.settings.load);
    touchBtn.classList.toggle('on', on);
    updateCursor();
  };
  setTouch(false);
  // Punta afinada: entra fina, se abre y remata en punta al levantar.
  const refreshTaper: (() => void)[] = [];
  const taperButton = (key: 'taper' | 'penTaper', tip: string): void => {
    const b = button('Punta afinada', tip, () => {
      brush.settings[key] = !brush.settings[key];
      refresh();
    });
    const refresh = (): void => { b.classList.toggle('on', brush.settings[key]); };
    refresh();
    refreshTaper.push(refresh);
  };
  taperButton('taper', 'El trazo entra fino, se abre y termina en punta (hojas, hierba, ramas)');
  pane(penItem);
  slider('Grosor', 'Grosor de la línea', 0.0015, 0.015,
    brush.settings.penRadius, (v) => (brush.settings.penRadius = v), true);
  taperButton('penTaper', 'La línea entra fina, se abre y termina en punta');

  // Líquido de enmascarar: se pone donde el papel debe quedar blanco, se pinta encima y se retira.
  pane(maskItem);
  slider('Grosor', 'Grosor del trazo de líquido', 0.003, 0.06,
    brush.settings.maskRadius, (v) => (brush.settings.maskRadius = v), true);
  button('Retirar máscara · Q', 'Quita todo el líquido y deja ver el papel reservado', () => wc.gum.clear());
  const maskHint = document.createElement('p');
  maskHint.className = 'hint';
  maskHint.textContent = 'Cubre lo que deba quedar blanco, pinta encima, seca la hoja y retira la máscara.';
  bar.appendChild(maskHint);

  dock.separator();

  // Color: agua limpia o el color actual (el último elegido) y las paletas. Sin límite de colores húmedos.
  const hexOf = (def: PigmentDef): string => srgbToHex(swatchSrgb(def));
  const INK_HEX = hexOf(INK);
  // Bandeja flotante siempre visible sobre la mesa: agua, los colores de la paleta y cualquier color.
  const tray = document.createElement('div');
  tray.className = 'tray';
  tray.setAttribute('aria-label', 'Colores');
  desk.appendChild(tray);
  bar = tray;
  const waterBtn = document.createElement('button');
  waterBtn.className = 'tray-water';
  waterBtn.innerHTML = '<i></i>Agua';
  waterBtn.title = 'Pincel con agua limpia · 4';
  waterBtn.addEventListener('click', () => selectPigment(-1));
  bar.appendChild(waterBtn);
  let lastColor = -1;

  // Paletas propuestas: cambian los colores de la cuadrícula.
  const paletteSelect = document.createElement('select');
  paletteSelect.className = 'tray-select';
  paletteSelect.title = 'Paleta de colores propuesta';
  for (const set of PALETTE_SETS) {
    const o = document.createElement('option');
    o.value = set.id;
    o.textContent = set.name;
    o.title = set.hint;
    paletteSelect.appendChild(o);
  }
  const grid = document.createElement('div');
  grid.className = 'palette';
  bar.append(grid, paletteSelect);
  const paletteButtons = new Map<string, HTMLButtonElement>();
  const chip = (def: PigmentDef): HTMLButtonElement => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.title = def.name;
    b.style.setProperty('--c', hexOf(def));
    b.addEventListener('click', () => chooseColor(def));
    return b;
  };
  const showPalette = (id: string): void => {
    const set = PALETTE_SETS.find((p) => p.id === id) ?? PALETTE_SETS[0];
    for (const b of paletteButtons.values()) b.remove();
    paletteButtons.clear();
    for (const def of set.colors) {
      const b = chip(def);
      grid.insertBefore(b, custom);
      paletteButtons.set(def.id, b);
    }
    paletteSelect.value = set.id;
    paletteSelect.title = set.hint;
    refreshColor();
  };
  paletteSelect.addEventListener('change', () => showPalette(paletteSelect.value));
  // Cualquier color: el selector del navegador; se vuelve un pigmento de comportamiento medio.
  const custom = document.createElement('label');
  custom.className = 'chip custom';
  custom.title = 'Cualquier color (selector)';
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.value = '#7a4fa0';
  picker.addEventListener('change', () => chooseColor(pigmentFromColor(picker.value, { name: `Color ${picker.value}` })));
  custom.appendChild(picker);
  grid.appendChild(custom);
  // Indicador de herramienta (arriba a la izquierda): qué se usa y con qué pinta.
  const toolBadge = new ToolBadge(desk);
  const TOOL_INFO: Record<ToolKind, { name: string; icon: string }> = {
    brush: { name: 'Pincel', icon: ICONS.brush },
    pen: { name: 'Pluma de tinta', icon: ICONS.pen },
    drop: { name: 'Gotero', icon: ICONS.drop },
    fill: { name: 'Relleno', icon: ICONS.fill },
    mask: { name: 'Enmascarar', icon: ICONS.mask },
  };
  updateCursor = (): void => {
    const sel = brush.settings.pigment;
    const tool = brush.settings.tool;
    const hex = sel >= 0 ? hexOf(wc.colors[sel]) : null;
    canvas.style.cursor = toolCursor(tool, hex);
    const info = TOOL_INFO[tool];
    if (tool === 'pen') toolBadge.update(info.icon, info.name, 'Tinta negra', INK_HEX);
    else if (tool === 'mask') toolBadge.update(info.icon, info.name, 'Reserva el blanco', GUM);
    else {
      const what = sel >= 0 ? wc.colors[sel].name : 'Agua limpia';
      toolBadge.update(info.icon, info.name, tool === 'brush' && touching ? `${what} · tocar` : what, hex);
    }
  };

  const refreshColor = (): void => {
    const sel = brush.settings.pigment;
    waterBtn.classList.toggle('on', sel < 0);
    const selId = sel >= 0 ? wc.colors[sel].id : '';
    for (const [id, b] of paletteButtons) b.classList.toggle('on', id === selId);
    const isCustom = selId.startsWith('custom-');
    custom.classList.toggle('on', isCustom);
    custom.style.setProperty('--c', isCustom ? hexOf(wc.colors[sel]) : '');
    updateCursor();
  };
  const selectPigment = (index: number): void => {
    brush.settings.pigment = index;
    if (index >= 0) lastColor = index;
    refreshColor();
  };
  const chooseColor = (def: PigmentDef): void => {
    selectPigment(wc.useColor(def));
  };
  showPalette(PALETTE_SETS[0].id);

  // Papel y flujo del agua: quedan fijos con la configuración de arranque (sin icono); las teclas
  // 1-3 aún cambian el tipo de papel.
  const selectPaper = (kind: PaperKind): void => paper.generate(kind);
  sim.params.flow = APP_FLOW;

  // Secado: la hoja no se seca sola; queda mojada hasta «Secar ya», salvo con el secado natural.
  pane(dock.item({ label: 'Secado', key: 'S', icon: ICONS.dry, popover: 'Secado' }));
  let dryRate = APP_DRY_RATE;
  let natural = false;
  sim.params.dryRate = 0;
  const naturalBtn = button('', '', () => setNatural(!natural));
  const setNatural = (on: boolean): void => {
    natural = on;
    sim.params.dryRate = on ? dryRate : 0;
    naturalBtn.textContent = on ? 'Secado natural: sí' : 'Secado natural: no';
    naturalBtn.title = on ? 'El agua se evapora sola a la velocidad elegida' : 'Todo queda mojado hasta pulsar «Secar ya»';
    naturalBtn.classList.toggle('on', on);
  };
  setNatural(false);
  slider('Velocidad', 'Velocidad del secado natural: izquierda = lo más lento (hoja mojada una vez: ~4 min), derecha = rápido (~2 s)',
    0.01, 1.2, dryRate, (v) => { dryRate = v; if (natural) sim.params.dryRate = v; }, true);
  button('Secar ya · S', 'Seca toda la hoja en unos segundos', () => sim.dryNow());

  dock.separator();

  /**
   * Descarga la hoja como PNG enmarcada (ver render/frame.ts), sin brillo de humedad ni máscara (como
   * quedará seca) y al doble de la resolución de la simulación. Se redibuja a ese tamaño y se restaura.
   */
  const download = (): void => {
    canvas.width = gw * EXPORT_SCALE;
    canvas.height = gh * EXPORT_SCALE;
    view.draw(paper, sim.state.read, layers(),
      { wet: 0, debug: false, wcap: sim.params.wcap });
    const date = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
    framePicture(canvas, titleInput.value.trim() || DEFAULT_TITLE, date).toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `acuarela-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
    fitSheet(canvas, desk);
  };
  dock.item({ label: 'Mojar la hoja (más agua cada vez)', key: 'M', icon: ICONS.wet, onClick: () => wc.wetAll() });
  dock.item({ label: 'Hoja nueva', key: 'C', icon: ICONS.clear, onClick: newSheet });
  pane(dock.item({ label: 'Descargar', key: 'P', icon: ICONS.download, popover: 'Descargar enmarcada' }));
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'title-input';
  titleInput.maxLength = 40;
  titleInput.placeholder = DEFAULT_TITLE;
  titleInput.setAttribute('aria-label', 'Título de la acuarela');
  titleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') download(); });
  bar.appendChild(titleInput);
  button('Descargar PNG · P', 'Guarda la acuarela en su marco, con el título y la fecha', download);

  // «Dibújame algo»: la app pinta en vivo una de las pinturas guardadas, en una hoja nueva.
  pane(dock.item({ label: 'Dibújame algo', icon: ICONS.draw, popover: 'Dibújame algo' }));
  const SHOW_SPEED = 2; // velocidad por defecto
  const gallery = document.createElement('div');
  gallery.className = 'gallery';
  for (const painting of PAINTINGS) {
    const b = document.createElement('button');
    b.className = 'gallery-item';
    const img = document.createElement('img');
    img.src = painting.thumb;
    img.alt = '';
    const name = document.createElement('b');
    name.textContent = painting.name;
    const time = document.createElement('span');
    time.textContent = `unos ${Math.round(painting.minutes / SHOW_SPEED)} min`;
    b.append(img, name, time);
    b.addEventListener('click', () => perform(painting));
    gallery.appendChild(b);
  }
  bar.appendChild(gallery);
  button('Sorpréndeme', 'Elige una pintura al azar', () => perform(PAINTINGS[Math.floor(Math.random() * PAINTINGS.length)]));
  const note = document.createElement('p');
  note.className = 'hint';
  note.textContent = 'Empieza en una hoja nueva: descarga antes la tuya si quieres guardarla.';
  bar.appendChild(note);

  // Barra de la pintura en curso: nombre, pausa, velocidad y terminar.
  let performer: Performer | null = null;
  let speed = SHOW_SPEED;
  const show = document.createElement('div');
  show.className = 'show-bar';
  show.hidden = true;
  document.body.appendChild(show);
  const setPaused = (on: boolean): void => {
    paused = on;
    pauseBtn.textContent = on ? 'Continuar' : 'Pausa';
  };
  const setSpeed = (v: number): void => {
    speed = v;
    speedBtn.textContent = `${v}×`;
  };
  const showTitle = document.createElement('b');
  show.appendChild(showTitle);
  bar = show;
  const pauseBtn = button('Pausa', 'Pausar o continuar · espacio', () => setPaused(!paused));
  const speedBtn = button(`${SHOW_SPEED}×`, 'Cambiar la velocidad', () => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1));
  button('Terminar', 'Dejar de pintar y seguir tú · Escape', () => performer?.stop());

  const perform = (painting: Painting): void => {
    if (performer) return;
    dock.close();
    clearSheet();
    titleInput.value = painting.name;
    setPaused(false);
    setNatural(false);
    if (touching) setTouch((touching = false));
    // Al terminar se recuperan los ajustes del pincel que tenía el usuario.
    const mine = { ...brush.settings };
    // Las pinturas guardadas se ensayaron con la punta redonda y la pluma fina.
    Object.assign(brush.settings, { taper: false, penTaper: false, penRadius: 0.003, penLoad: 0.036 });
    refreshTaper.forEach((f) => f());
    const flow = sim.params.flow;
    sim.params.flow = 0; // sin corrientes: en una pintura de minutos arrastrarían el color fuera de su sitio
    sim.dryNow(0);
    showTitle.textContent = painting.name;
    show.hidden = false;
    performer = new Performer(canvas, panel, tray, brush, () => {
      performer = null;
      sim.params.flow = flow;
      show.hidden = true;
      setPaused(false);
      dock.close();
      Object.assign(brush.settings, mine);
      refreshTaper.forEach((f) => f());
      setWater(mine.water);
      setLoad(mine.load);
      setRadius(mine.radius);
      selectTool(mine.tool);
      selectPigment(mine.pigment);
    });
    performer.quick = params.has('ensayo');
    performer.play(painting.script(performer));
  };

  pane(dock.item({ label: 'Ayuda', icon: ICONS.help, popover: 'Atajos' }));
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.innerHTML =
    'Moja con <b>Agua</b> y toca con un pigmento en modo <b>Tocar</b>.<br>' +
    '<kbd>B</kbd> pincel · <kbd>F</kbd> pluma · <kbd>G</kbd> gotero · <kbd>R</kbd> relleno<br>' +
    '<kbd>E</kbd> enmascarar · <kbd>Q</kbd> retirar la máscara<br>' +
    '<kbd>4</kbd> agua · <kbd>5</kbd> último color · <kbd>T</kbd> tocar · <kbd>1-3</kbd> papel<br>' +
    '<kbd>M</kbd> mojar la hoja · <kbd>S</kbd> secar · <kbd>C</kbd> hoja nueva · <kbd>P</kbd> descargar<br>' +
    '<kbd>W</kbd> ver humedad · <kbd>D</kbd> depurar · <kbd>espacio</kbd> pausa';
  bar.appendChild(hint);

  // Indicador de humedad de la hoja (esquina superior derecha de la mesa).
  const meter = new WetnessMeter(gl, quad);
  const wetBadge = new WetBadge(desk);
  fitSheet(canvas, desk);
  window.addEventListener('resize', () => fitSheet(canvas, desk));
  // ?pop=Color: abre esa tarjeta al arrancar (capturas sin ratón).
  const popAt = params.get('pop');
  if (popAt) setTimeout(() => (panel.querySelector(`[aria-label="${popAt}"]`) as HTMLButtonElement | null)?.click(), 50);
  selectTool('brush');
  selectPigment(params.has('demo') ? 0 : -1);

  window.addEventListener('keydown', (e) => {
    if (e.target === titleInput) return; // escribiendo el título
    const k = e.key.toLowerCase();
    if (performer) {
      // Mientras la app pinta, solo pausa y terminar.
      if (e.key === ' ') {
        setPaused(!paused);
        e.preventDefault();
      }
      if (e.key === 'Escape') performer.stop();
      return;
    }
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      selectPaper((Object.keys(PAPER_PRESETS) as PaperKind[])[Number(e.key) - 1]);
    }
    if (e.key === '4') selectPigment(-1); // 4 = agua
    if (e.key === '5' && lastColor >= 0) selectPigment(lastColor); // 5 = color actual
    if (k === 'c') newSheet();
    if (k === 'b') selectTool('brush');
    if (k === 'f') selectTool('pen');
    if (k === 'g') selectTool('drop');
    if (k === 'r') selectTool('fill');
    if (k === 'e') selectTool('mask');
    if (k === 'q') wc.gum.clear();
    if (k === 's') sim.dryNow();
    if (k === 'm') wc.wetAll();
    if (k === 'p') download();
    if (k === 't') setTouch((touching = !touching));
    if (k === 'd') debug = !debug;
    if (k === 'w') wet = wet > 0 ? 0 : 1;
    if (e.key === ' ') {
      paused = !paused;
      e.preventDefault();
    }
  });

  // Ajuste de parámetros desde la URL para experimentar: ?o=kcap:0.4,e1:3,kEdge:2
  // (el nombre se busca primero en los parámetros del agua y luego en los del pigmento).
  const overrides = params.get('o');
  if (overrides) {
    for (const pair of overrides.split(',')) {
      const [name, raw] = pair.split(':');
      const value = Number(raw);
      if (name in sim.params) (sim.params as unknown as Record<string, number>)[name] = value;
      else if (name in wc.pigments.params) (wc.pigments.params as unknown as Record<string, number>)[name] = value;
      else console.warn(`[o] parámetro desconocido: ${name}`);
    }
  }

  const api = { gl, caps, quad, paper, sim, wc, view, brush };
  (window as unknown as Record<string, unknown>).__acuarela = api;

  // Modo prueba: ?test ejecuta las verificaciones y vuelca el JSON en #result.
  if (params.has('test')) {
    setTimeout(async () => {
      const pre = document.createElement('pre');
      pre.id = 'result';
      try {
        const { runTests, runDiag, runPigmentTests, runEdgeTests, runColorTests, runWetAllTest, runSpreadTest, runMaskTest } = await import('./dev/tests');
        const mode = params.get('test');
        const result =
          mode === 'diag'
            ? runDiag(api)
            : mode === 'pigment'
              ? runPigmentTests(api)
              : mode === 'edges'
                ? runEdgeTests(api)
                : mode === 'colors'
                  ? runColorTests(api)
                  : mode === 'wetall'
                    ? runWetAllTest(api)
                  : mode === 'mask'
                    ? runMaskTest(api)
                  : mode === 'spread'
                    ? runSpreadTest(api)
                  : runTests(api);
        pre.textContent = JSON.stringify(result);
      } catch (e) {
        pre.textContent = `ERROR: ${e instanceof Error ? e.stack : String(e)}`;
      }
      document.body.appendChild(pre);
      render();
    }, 0);
    return;
  }

  // ?demo[=strokes|wash|bloom|drop]: escena de prueba al arrancar (comprobar la simulación sin ratón).
  if (params.has('demo')) {
    const name = params.get('demo') || 'strokes';
    const scene = SCENES[name];
    if (scene) scene(wc);
    else console.warn(`[demo] escena desconocida: ${name} (hay: ${Object.keys(SCENES).join(', ')})`);
    selectPigment(brush.settings.pigment); // la escena puede haber cambiado los godetes
  } else if (params.has('pintar')) {
    // ?pintar[=id][&v=velocidad]: empieza a pintar una obra del catálogo («Dibújame algo»).
    setSpeed(Math.min(Math.max(Number(params.get('v')) || SHOW_SPEED, 0.25), 20));
    perform(PAINTINGS.find((x) => x.id === params.get('pintar')) ?? PAINTINGS[0]);
  } else {
    // La app abre con la hoja mojada, lista para pintar mojado sobre mojado (?mojar=N: N pasadas).
    const passes = Math.max(1, Number(params.get('mojar')) || 1);
    for (let i = 0; i < passes; i++) wc.wetAll();
  }

  // ?warm=N avanza N sub-pasos antes de empezar (para ver el resultado seco en capturas).
  // ?fillat=x,y (fracciones de la hoja): relleno al arrancar con el pigmento elegido (pruebas sin ratón).
  const fillAt = params.get('fillat');
  if (fillAt) {
    const [fx, fy] = fillAt.split(',').map(Number);
    fill.start(fx * wc.width, fy * wc.height, brush.settings.water, brush.settings.pigment, brush.settings.load * 4);
  }
  const warm = Number(params.get('warm')) || 0;
  for (let i = 0; i < warm; i += sim.params.substeps) {
    fill.update();
    wc.step();
  }

  // Bucle: paso fijo con `substeps` sub-pasos por frame. Si un frame se alarga, la
  // simulación se ralentiza en vez de acumular pasos y explotar.
  const tick = (): void => {
    performer?.tick();
    brush.flush();
    fill.update();
    wc.step();
  };

  // La pintura en vivo va a 60 pasos por segundo (por su velocidad) sea cual sea la pantalla.
  let last = performance.now();
  let due = 0;

  let frames = 0;
  const frame = (now: number): void => {
    if (performer) {
      due = Math.min(due + ((now - last) * 60 * speed) / 1000, 3 * Math.max(speed, 1));
      if (paused) due = 0;
      for (; due >= 0.95; due -= 1) tick();
    } else if (!paused) {
      tick();
    } else {
      brush.flush();
      fill.update();
    }
    last = now;
    render();
    if (frames++ % 20 === 0) wetBadge.update(meter.measure(sim.state.read, sim.params.wmin, sim.params.wcap, WET_ALL_DEPTH));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main();
