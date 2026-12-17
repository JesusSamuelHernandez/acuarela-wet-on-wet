# Especificación Técnica: Motor de Simulación Física de Acuarela (Técnica Mojado sobre Mojado)

## 1. Objetivo del Proyecto
Desarrollar un simulador web de pintura en acuarela de alta fidelidad visual y física (basado en **WebGL2 / GLSL Shaders** con arquitectura *ping-pong framebuffers* o motores de cómputo en GPU) enfocado en la técnica **mojado sobre mojado (*wet-on-wet*)**, veladuras transparentes (*glazing*) y dinámicas de fluido sobre papel de algodón.

El motor debe permitir al usuario mojar el papel con agua limpia, depositar cargas variables de pigmento mediante pinceles o goteros, provocar salpicaduras y observar cómo el pigmento se advecta, se difunde, se granula, se mezcla ópticamente y se fija al evaporarse el agua.

---

## 2. Análisis Visual de Referencias Artísticas (Fenómenos a Reproducir)
A partir del estudio de las obras objetivo, el motor debe ser capaz de reproducir cuatro comportamientos físicos simultáneos e interdependientes:

1. **Vetas de Flujo Laminar y Turbulento (Efecto Tinta / Marmoleado en Agua Profunda):**
   - Cuando se deposita pigmento concentrado en una zona con alta carga de agua libre, el fluido desarrolla corrientes internas con vorticidad que estiran el pigmento en filamentos orgánicos, pliegues translúcidos y bordes ondulados de alta definición (sin perder suavidad en las zonas diluidas).
2. **Degradados Atmosféricos y Granulación en Papel Cold-Press:**
   - Transiciones ultracontinuas de tono donde la concentración de pigmento disminuye al aumentar la proporción de agua.
   - A medida que el pigmento se asienta, las partículas más pesadas se acumulan en los micro-valles del papel de algodón prensado en frío, generando textura granulada visible y preservando micro-puntos blancos ("reservas de luz" donde el agua no alcanzó a mojar las crestas del papel).
3. **Bordes Duros, "Anillo de Café" (*Coffee Ring Effect*) y Coliflores (*Blooms / Backruns*):**
   - **Bordes nítidos externos:** Donde termina el charco de agua (límite de tensión superficial), la evaporación es más rápida y arrastra pigmento hacia el perímetro, formando una línea oscura y definida al secarse.
   - **Blooms / Backruns:** Cuando se añade agua limpia o una gota muy diluida sobre un área parcialmente húmeda, el frente de presión empuja el pigmento existente hacia afuera creando aureolas orgánicas.
   - **Salpicaduras (*Splatter*):** Micro-gotas proyectadas que aterrizan tanto en papel seco (formando puntos nítidos saturados) como en papel húmedo (estallando y difuminándose en estrellas suaves).
4. **Veladuras Superpuestas (*Glazing*) y Transparencia Luminosa:**
   - Una vez que una capa se seca, el pigmento queda fijado a las fibras de celulosa. Pintar encima con un nuevo lavado húmedo no borra la capa inferior, sino que filtra la luz a través de ambas capas preservando la luminosidad blanca del papel de fondo.

---

## 3. Modelo Físico y Matemático (Basado en Curtis et al. — *Computer-Generated Watercolor*)

Para lograr estos resultados a 60 FPS, la simulación debe dividirse en **tres capas acopladas** en una grilla 2D de punto flotante (`RGBA32F` / `RGBA16F`):

### Capa A: Propiedades del Sustrato (Papel de Algodón)
Un mapa estático (generado proceduralmente con *Fractal Brownian Motion* + ruido celular) que define:
- **$h(x,y) \in [0, 1]$:** Micro-topografía del papel (crestas y valles de las fibras).
- **$c(x,y) \in [0, 1]$:** Capacidad de absorción capilar local.
- **Tensión superficial / Umbral de mojado:** El agua solo invade celdas vecinas secas si la presión hidrostática local supera una barrera proporcional a $h(x,y)$. Esto produce bordes irregulares naturales que siguen el grano del papel en lugar de círculos geométricos perfectos.

### Capa B: Dinámica de Fluidos Poco Profundos (*Shallow Water* + Vorticidad)
Cada celda almacena:
- **$w(x,y)$:** Altura de agua libre sobre la superficie del papel.
- **$\mathbf{u} = (u, v)$:** Campo de velocidad del fluido.
- **$s(x,y)$:** Saturación húmeda absorbida dentro de las fibras.

**Ecuaciones de evolución por paso de tiempo $\Delta t$:**
1. **Aceleración por gradiente de presión y topografía:**
   $$\frac{\partial \mathbf{u}}{\partial t} = -g \nabla (w + \alpha h) - \mu \mathbf{u} + \mathbf{F}_{\text{vorticity}}$$
   - $\alpha h$: Hace que el agua fluya preferentemente por los micro-canales del papel.
   - $\mu$: Viscosidad / fricción del papel (aumenta drásticamente cuando $w$ es bajo, frenando el flujo antes de secarse).
   - $\mathbf{F}_{\text{vorticity}}$ (*Vorticity Confinement*): Preserva los remolinos y vetas filamentosas características cuando se inyecta una gota en agua profunda, evitando que la simulación numérica disipe los detalles finos.
2. **Conservación de masa y evaporación no uniforme:**
   $$\frac{\partial w}{\partial t} + \nabla \cdot (w \mathbf{u}) = -E_{\text{evap}}(x, y)$$
   - **Efecto Anillo de Café:** La tasa de evaporación $E_{\text{evap}}$ es mayor en el perímetro de las manchas húmedas (donde los vecinos tienen $w \approx 0$). Al evaporarse más rápido en el borde, se crea un gradiente de altura que succiona agua y pigmento desde el centro hacia el borde, concentrando color en la frontera.

### Capa C: Transporte, Dilución y Fijación de Pigmentos
Cada pigmento $k$ en el sistema tiene propiedades físicas propias:
- **Concentración en suspensión líquida:** $g_k(x,y)$ (se mueve con el agua).
- **Concentración fijada en el papel seco:** $d_k(x,y)$ (inmóvil una vez depositada).
- **Densidad / Peso específico ($\rho_k$)** y **Poder de tinción (*Staining power*, $\sigma_k$):**
  - Los pigmentos pesados (ej. Azul Ultramar, Sombra Tostada) se depositan más rápido en los valles del papel ($1 - h(x,y)$), creando granulación.
  - Los pigmentos ligeros y muy tintantes (ej. Azul Ftalo, Carmesí Alizarina) viajan más lejos con el agua y tiñen uniformemente.

**Ecuación de Advección-Difusión del Pigmento:**
$$\frac{\partial g_k}{\partial t} + (\mathbf{u} \cdot \nabla) g_k = D_k(w) \nabla^2 g_k - \Phi_{\text{dep}} + \Phi_{\text{lift}}$$
- **Relación Agua / Dilución:** La opacidad visual no es lineal respecto a $g_k$; sigue una curva exponencial (Ley de Beer-Lambert). A mayor volumen de agua $w$ para una misma cantidad de pigmento depositado, la densidad volumétrica $C_k = g_k / w$ cae, generando lavados cristalinos muy pálidos; a mayor carga de pigmento con poca agua, $C_k$ es alta y produce tonos profundos y oscuros.
- **Advección Semi-Lagrangiana (MacCormack / BFECC):** Indispensable para mover $g_k$ a lo largo de $\mathbf{u}$ sin difuminar artificialmente las vetas nítidas de tinta/acuarela.
- **Deposición ($\Phi_{\text{dep}}$) y Levantamiento (*Lifting*, $\Phi_{\text{lift}}$):**
  - Al evaporarse el agua, una fracción proporcional de $g_k$ pasa permanentemente a $d_k$.
  - Si un pigmento tiene bajo poder de tinción ($\sigma_k$ bajo), volver a pasar agua limpia por encima puede re-humedecer una pequeña fracción de $d_k$ de vuelta a $g_k$.

---

## 4. Modelo Óptico de Mezcla de Color (Kubelka-Munk / Espacios Sustractivos)
**Prohibido mezclar colores en RGB lineal o sRGB**, ya que el azul y el amarillo producen gris apagado en lugar de verde luminoso, y las capas superpuestas pierden transparencia.

Se debe implementar el **modelo de reflectancia y transmitancia de Kubelka-Munk** (o una aproximación espectral / LUT estilo *Mixbox*):
1. Cada pigmento se define por sus coeficientes espectrales de **absorción ($K$)** y **dispersión ($S$)** en longitudes de onda RGB (o 6–8 bandas espectrales).
2. **Mezcla en húmedo:** Cuando dos o más pigmentos coexisten en suspensión ($g_1, g_2, \dots$), sus coeficientes $K_{\text{mix}}$ y $S_{\text{mix}}$ se suman ponderados por sus concentraciones:
   $$K_{\text{mix}} = \sum_k C_k K_k, \qquad S_{\text{mix}} = \sum_k C_k S_k$$
3. **Renderizado por capas (Veladuras):**
   - Primero se calcula la reflectancia y transmitancia de la capa seca $d_k$ sobre el blanco cálido del papel texturizado ($R_{\text{paper}}$).
   - Encima se compone ópticamente la capa húmeda en suspensión $g_k$.
   - Esto garantiza que al superponer un lavado cálido sobre uno frío (o viceversa), ambos colores vibren con la luminosidad real de la acuarela.

---

## 5. Parámetros Interactivos y Herramientas Requeridas en la UI
Para que el artista tenga control total sobre los fenómenos físicos descritos:

1. **Control de Proporción Agua / Pigmento (*Water-to-Pigment Ratio*):**
   - **Carga de Agua del Pincel (0% – 100%):** Desde pincel casi seco (*dry brush* que solo toca crestas del papel) hasta pincel saturado que deja un charco con volumen.
   - **Concentración de Pigmento (0% – 100%):** Desde agua pura (para pre-mojar o crear *blooms*) hasta pigmento denso directo de pastilla/tubo.
2. **Control de Secado y Humedad Ambiental:**
   - **Velocidad de Evaporación:** Permite trabajar largo tiempo en húmedo para mezclas suaves o acelerar el secado para fijar bordes duros (*hard edges*).
   - **Herramienta Secador de Aire:** Evapora localmente el agua y empuja ligeramente el menisco líquido.
3. **Herramientas de Aplicación:**
   - **Pincel Redondo de Marta (con punta fina):** Sensible a velocidad/presión para trazos largos, veladuras y detalles botánicos o arquitectónicos finos sobre fondos húmedos.
   - **Gotero (*Pipette*):** Deposita gotas con impulso radial controlado para disparar expansiones y *blooms*.
   - **Aspersor / Salpicadura (*Splatter*):** Proyecta micro-gotas aleatorias de distintos radios y velocidades.
   - **Esponja / Levantado (*Lifting*):** Absorbe exceso de agua y pigmento húmedo para abrir luces.
4. **Selector de Grano de Papel:**
   - *Hot-Press* (liso, bordes muy fluidos y vetas de tinta), *Cold-Press* (textura media equilibrada) y *Rough* (granulación intensa y bordes dentados).

---

## 6. Instrucciones de Implementación para el Modelo (Claude)
- **Arquitectura obligatoria:** Usar **WebGL2** con shaders GLSL (`EXT_color_buffer_float`) para ejecutar los pasos de Navier-Stokes/Shallow Water, advección MacCormack, difusión capilar y renderizado Kubelka-Munk en GPU a 60 FPS en alta resolución (mínimo `1024x1024` o adaptable al viewport).
- **Estabilidad numérica:** Utilizar múltiples sub-pasos físicos por frame (4–8 sub-steps) con condiciones de frontera de Neumann (flujo cero en los bordes del lienzo) y *clamping* suave de velocidades para evitar explosiones numéricas al hacer clics rápidos.
- **Separación de visualización:** Incluir un interruptor sutil de **"Brillo de humedad"** (reflejo especular sobre $w > 0$) para que el usuario distinga dónde está mojado el papel antes de tocar con pigmento, y asegurarse de omitirlo al exportar la obra en PNG de alta resolución.