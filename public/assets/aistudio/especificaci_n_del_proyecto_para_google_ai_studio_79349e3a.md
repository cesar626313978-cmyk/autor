# Especificación Técnica y Prompt Maestro: MonoStream Radio

> **Instrucciones de uso en Google AI Studio:** Copia y pega el contenido completo de este documento en el modo **Build / App Builder** de Google AI Studio (o como System Instructions + Prompt inicial) para generar y desplegar la aplicación web completa de una sola vez.

---

## 1. Visión General del Proyecto

Construye una aplicación web llamada **MonoStream Radio**, un reproductor de radio online **monotemático y sin publicidad**, diseñado con estética *Dark Glassmorphism* para funcionar de forma nativa y fluida en **todo tipo de pantallas**: smartphones (vertical/horizontal), tablets, ordenadores de escritorio y pantallas táctiles de vehículos (como Tesla Browser o Android Automotive).

La aplicación funciona como una **consola táctil directa de exactamente 20 botones programables (`#01` al `#20`)**, donde cada botón está dedicado a un único grupo o cantante (ej. *Queen, Julio Iglesias, Frank Sinatra, U2, AC/DC, Pink Floyd, Depeche Mode, The Beatles, Michael Jackson, Metallica*, etc.).

---

## 2. Arquitectura de Layout (Cabecera Fija + Scroll Independiente)

La pantalla principal debe utilizar una estructura de altura completa bloqueada (`100dvh`, `overflow: hidden`) dividida en dos zonas estrictas:

### A. Bloque Superior Completamente Fijo (`shrink-0`)
Permanece siempre anclado en la parte superior de la pantalla sin desplazarse nunca al hacer scroll:
1. **Barra de Marca Compacta:**
   - Logotipo e identidad **MonoStream** con distintivo `20 Presets • Sin Anuncios`.
   - Botón **Ecualizador** (abre/cierra un cajón desplegable dentro de la propia cabecera fija para no ocupar espacio permanente).
   - Botón **Modo Coche** (abre una interfaz a pantalla completa de alto contraste con botones gigantes `>= 92px` para conducción segura).
2. **Reproductor Principal Fijo:**
   - **Icono / Avatar dinámico** del botón activo con su insignia numérica (`#01` – `#20`).
   - **Jerarquía tipográfica clara:**
     - **Título principal grande:** Nombre personalizado del botón asignado por el usuario (ej. `Julio Iglesias`).
     - **Subtítulo pequeño debajo:** Nombre real de la emisora y género/país (ej. `Julio Eterno FM • España`).
   - **Visualizador de espectro reactivo** a 60fps (`<canvas>`) sincronizado con el `AnalyserNode`.
   - **Controles táctiles principales (`>= 48px–54px`):** `Anterior`, `Sintonizar / Pausar` (resaltado con el color dinámico del artista activo) y `Siguiente`.
   - **Control de Volumen Maestro:** Botón `Mute` + deslizador táctil (`0%` a `100%`).
3. **Cajón Desplegable del Ecualizador (Oculto por defecto):**
   - Ecualizador DSP de 3 bandas (`Graves 100Hz`, `Medios 1kHz`, `Agudos 8kHz` de `-12dB` a `+12dB`).
   - Presets instantáneos: `Flat`, `Bass Boost`, `Car Audio` y `Vocal`, más botón `Cerrar ✕`.

### B. Área Inferior con Scroll Independiente (`flex-1 min-h-0 overflow-y-auto`)
- Contiene exclusivamente la **parrilla fija de 20 botones (`#01` a `#20`)**:
  - **Móvil:** 2 columnas.
  - **Tablet:** 4 columnas.
  - **Escritorio / Pantalla Coche:** 5 columnas (4 filas × 5 columnas = 20 botones).
- **Anatomía de cada tarjeta/botón:**
  - Avatar SVG dinámico con siglas y color temático del artista + número de preset (`01`–`20`).
  - **Nombre del botón en grande** (texto principal).
  - **Nombre real de la emisora en pequeñito debajo** (texto secundario).
  - Icono de lápiz (`✎`) en la esquina superior derecha para editar ese botón sin iniciar su reproducción accidentalmente.
  - Botón global `Restaurar 20 originales` en la cabecera de la rejilla.

---

## 3. Editor por Botón con Buscador Global (+35.000 Emisoras)

Al pulsar el icono de edición (`✎`) en cualquiera de los 20 botones, se abre un modal con dos pasos:

1. **Buscador Integrado en Tiempo Real (`Radio Browser API`):**
   - Consulta el directorio abierto de más de 35.000 emisoras (`https://de1.api.radio-browser.info/json/stations/search?name=...&hidebroken=true&order=votes&reverse=true&limit=25`) con respaldo local instantáneo.
   - Incluye chips de búsqueda rápida (*Julio Iglesias, Frank Sinatra, Queen, U2, AC/DC, Pink Floyd, Beatles*).
   - Al hacer clic en **Elegir** sobre cualquier resultado de búsqueda, se autorrellenan automáticamente:
     - **Nombre del Botón** (texto principal editable por el usuario).
     - **Emisora / Subtítulo** (texto pequeño que aparece debajo).
     - **URL del Stream de Audio** (`url_resolved`).
     - **Siglas del Icono** (2–3 letras generadas automáticamente) y **Color Acento** según el género detectado.
2. **Personalización Manual y Persistencia:**
   - Permite modificar el nombre del botón, el subtítulo, las siglas del icono, la URL y elegir entre 7 colores temáticos.
   - Todos los cambios de los 20 botones y el último botón seleccionado se guardan automáticamente en `localStorage`.

---

## 4. Ingeniería de Audio Web y Resiliencia

El motor de audio (`MonoStreamAudioEngine`) debe implementar:

1. **Cadena de Procesamiento Web Audio API:**
   `AudioElement (MediaElementSource)` $\rightarrow$ `BiquadFilter (Lowshelf 100Hz)` $\rightarrow$ `BiquadFilter (Peaking 1000Hz)` $\rightarrow$ `BiquadFilter (Highshelf 8000Hz)` $\rightarrow$ `DynamicsCompressor` $\rightarrow$ `Master Gain` $\rightarrow$ `AnalyserNode` $\rightarrow$ `AudioContext.destination`.
2. **Tolerancia a Fallos y CORS:**
   - Intenta reproducir el stream primero con `crossOrigin = "anonymous"` para alimentar el ecualizador y el visualizador de espectro.
   - Si el servidor externo bloquea cabeceras CORS o falla la conexión, reintenta automáticamente sin `crossOrigin` y aplica **reconexión con Backoff Exponencial**.
   - Si un stream está temporalmente caído o bloqueado por políticas de red, activa un **sintetizador polifónico Web Audio de respaldo** adaptado al tempo y escala musical del artista seleccionado para garantizar continuidad sonora sin silencios abruptos.
3. **Integración con Hardware y Vehículos:**
   - **Media Session API:** Sincroniza título, emisora, carátula SVG y acciones (`play`, `pause`, `previoustrack`, `nexttrack`) con los mandos del volante del coche, auriculares Bluetooth y pantalla de bloqueo del móvil.
   - **Atajos de teclado multimedia** con *debounce* de `300ms` (`Space`, `MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`).

---

## 5. Catálogo Inicial Preconfigurado (20 Presets)

| # | Nombre del Botón | Emisora / Subtítulo | Siglas | Color |
|---|---|---|---|---|
| **01** | Queen | Queen Radio Official • Reino Unido | `QU` | `#f59e0b` |
| **02** | Julio Iglesias | Julio Eterno FM • España | `JI` | `#e11d48` |
| **03** | Frank Sinatra | Sinatra 101 Lounge • EE. UU. | `FS` | `#d97706` |
| **04** | U2 | Joshua Tree Radio • Irlanda | `U2` | `#ea580c` |
| **05** | AC/DC | High Voltage Rock • Australia | `AC` | `#dc2626` |
| **06** | Pink Floyd | Floydian Slip Stream • Reino Unido | `PF` | `#ec4899` |
| **07** | Depeche Mode | Mode 101 Synth • Reino Unido | `DM` | `#8b5cf6` |
| **08** | The Beatles | Fab Four 24/7 • Liverpool | `TB` | `#3b82f6` |
| **09** | Michael Jackson | King of Pop 24/7 • EE. UU. | `MJ` | `#a855f7` |
| **10** | Metallica | Master of Riff FM • San Francisco | `MT` | `#94a3b8` |
| **11** | Elvis Presley | Graceland Gold • Memphis | `EP` | `#14b8a6` |
| **12** | Madonna | Material Club Radio • EE. UU. | `MD` | `#f43f5e` |
| **13** | Elton John | Rocket Man Classics • Reino Unido | `EJ` | `#fb923c` |
| **14** | Joaquín Sabina | 19 Días y 500 Noches FM • Madrid | `JS` | `#6366f1` |
| **15** | Daft Punk | Daft Punk Forever • París | `DP` | `#06b6d4` |
| **16** | Coldplay | Parachutes FM • Londres | `CP` | `#38bdf8` |
| **17** | Hans Zimmer | Zimmer Score Radio • Berlín | `HZ` | `#eab308` |
| **18** | Bob Marley | Tuff Gong Reggae • Kingston | `BM` | `#10b981` |
| **19** | Dire Straits | Sultans of Guitar FM • Reino Unido | `DS` | `#f97316` |
| **20** | Héroes del Silencio | Avalancha Rock FM • Zaragoza | `HS` | `#ef4444` |

---

## 6. Stack Tecnológico y Restricciones

- **Entrega Autocontenida:** Archivo único HTML5 + Tailwind CSS + JavaScript ES6+ modular limpio (o componente React único si AI Studio solicita entorno React/Vite, manteniendo exactamente la misma interfaz y lógica).
- **Tipografía:** `Inter` para interfaz y `JetBrains Mono` para indicadores técnicos y numeración de botones.
- **Sin diálogos bloqueantes:** Prohibido el uso de `alert()`, `confirm()` o `prompt()`; todas las notificaciones deben mostrarse mediante *toasts* flotantes no intrusivos.