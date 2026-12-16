# CHANGELOG — Brigada de Servicio

## [3.2.0] — Dirección Artística: Cozy · Artisan · Hybrid (Completa, Fases 0–8)
### Fase 8 — Revisión integral y consistencia
- Barrido final en `css/style.css`: eliminados los últimos colores violeta/neón residuales en pistas de minijuegos (`.mg-hammer-track`, `.mg-paint-bar`, `.mg-paint-fill`, `.mg-action-pill`, `.mg-progress-fill`) y chips `.task-chip` del HUD.
- QA integral en navegador **Desktop (`1280×860`)** y **Móvil Horizontal (`844×390`)** recorriendo Menú → Selección → Cinemática de lore → Partida → Poder `[Q]` → Pausa: `0` violetas residuales, `0` overflow horizontal y `0` errores JS/página.
- Actualizado `package.json` a `v3.2.0` (`0` dependencias externas, `npm test` `10/10`).

### Fase 7 — Animaciones y sonido
- **Música cálida de menú (`SoundFX.startMenuMusic`)** en `js/engine.js` y `js/main.js`: arpegio acústico suave (`C → Am → F → G`) con bajo cálido que suena en menú/lobby y transiciona limpiamente a la música de partida (sin librerías externas).
- **Audio de partida y herramientas**: línea de bajo cálida en `startMusic()`, timbre de madera/marimba en `playSelect()` (reemplazando onda cuadrada) y armónico final en `playComplete()`.
- **Micro-animaciones con intención** (`css/style.css`): `@keyframes starBloom` en `.result-stars` y elevación suave en tarjetas de logros desbloqueados (respetando `prefers-reduced-motion`).

### Fase 6 — Escenarios y recursos gráficos
- Armonizado `prerenderMap()` y `render()` en `js/engine.js` hacia la paleta oficial: pasto y arbustos en oliva/salvia (`#555943`/`#73795C`/`#A9B49A`) con floraciones crema/mostaza/terracota, adoquines artesanales en arena/crema/madera (`#D8CBB5`/`#EDE9DC`/`#8C6656`), rejas y faroles coloniales en carbón/mostaza (`#292B26`/`#C9AE67`), sombras AO cálidas, velo solar pre-renderizado (`0` costo por frame) y cartel cinemático de fase en carbón + mostaza.
- Verificado en navegador (`1280×860`): alto contraste en personajes y objetos interactivos, `0` errores JS/consola.

### Fase 5 — Pausa, resultados, logros, guía y ajustes
- Unificados todos los modales (`#modal-pause`, `#modal-result`, `#modal-stats`, `#modal-guide`, `#modal-settings`) en `css/style.css` y `js/main.js` con tarjetas `--color-white-warm`, marcos `--color-wood`, filas `--color-cream`/`--color-sand`, botones `.mg-close` y títulos `.mg-title` en `--color-charcoal`, pestañas activas en `--color-olive`, tarjetas de logros en salvia/oliva y `#btn-test-sfx` en mostaza/carbón.
- Verificado en navegador (`1280×860`) en los 4 modales interactivos: alto contraste en todos los textos y `0` errores JS.

### Fase 4 — HUD y pantallas durante la partida
- Renovados en `css/style.css` y `js/story.js`: `.hud-bar` en `--color-white-warm`, temporizador en `--color-charcoal`/`--color-wood`, `.hud-score`/`.hud-combo` en salvia y mostaza con tinta carbón de alto contraste, `.hud-emote-bar` y `.skill-hud-btn` (terracota/madera), `#hud-missions`, `#hud-active-event`, marco de madera en `#game-canvas`, controles táctiles (`.dpad`, `.action-btn`, `.skill-btn`, `.dash-btn`), `#minigame-overlay` y la cinemática de lore `#story-overlay` (`SPEAKER_META` armonizado).
- Verificado en Desktop (`1280×860`) y Móvil Horizontal (`844×390`): `0` errores JS/consola y `0` overflow horizontal.

### Fase 3 — Selección de personajes y lobby
- Renovado `#screen-select` en `css/style.css`: `.select-container` en `--color-white-warm`, tarjetas de los 7 personajes (`.char-card`) en crema/arena con selección en oliva (`--color-olive`), retratos pixel-art nítidos (`image-rendering: pixelated`) sobre fondo cálido, insignias de rol en `--color-terracotta`, panel de sala `#room-panel`, badges de red/RTT, chat rápido de lobby y selectores de Compas Bot y Auras cosméticas.
- Verificado en Desktop (`1280×860`) y Móvil Horizontal (`844×390`): `0` errores JS/consola y `0` overflow horizontal.

### Fase 2 — Menú principal
- Renovado integralmente `#screen-menu` en `css/style.css`: `.menu-card` en `--color-white-warm` con borde `--color-sand`, título en `--color-charcoal` + `--color-terracotta`, `.level-card` artesanales con sello pixel-art `--color-wood`/`--color-terracotta`, `#daily-challenge-card` en crema/mostaza (y salvia al completarlo), `.open-rooms-box` y botones `.btn-quick` (terracota) / `.btn-solo` (oliva).
- Verificado visualmente en Desktop (`1280×860`) y Móvil Horizontal (`844×390`): `0` errores JS, `0` restos violetas y `0` overflow horizontal.

### Fase 1 — Sistema de diseño y variables CSS
- Centralizada la paleta oficial de 10 variables (`--color-olive` a `--color-wood`) y tokens semánticos (`--surface-*`, `--ink-*`, `--border-*`, `--shadow-*`, `--radius-*`) en `css/style.css`.
- Fondo base migrado a lienzo cálido artesanal (`--color-cream` con trama punteada discreta en `--color-wood`), tinta `--color-charcoal` y tipografía principal `Nunito`.
- Renovados los primitivos globales `.btn-primary`, `.btn-ghost`, `.btn-mini`, `.rank-chip`, `.toast` y `#cors-warning` sin dependencias nuevas (`0`).

## [3.1.1] — Cinemáticas de Introducción y Lore por Iglesia
- Nuevo módulo `js/story.js` (`CHURCH_STORIES`, `SPEAKER_META`, `StoryPlayer`) con diálogos animados de los 7 personajes contando el lore y explicando las tareas de cada una de las 6 iglesias (`Parroquia San José`, `Nuestra Señora de los Milagros`, `Convento San Francisco`, `La Catedral`, `Basílica de Guadalupe`, `Basílica de Luján`).
- Overlay `#story-overlay` (`index.html`, `css/style.css`, `js/main.js`) con retrato pixel-art animado (`imageSmoothingEnabled = false`), rebote parlante, tipeo progresivo con tonos de voz procedurales por personaje, avance con clic/`ESPACIO` y botón `Saltar ⏭️` sin descontar tiempo del reloj.
- Adaptación compacta para móvil horizontal (`844×390`) y nueva prueba en `tests/run_all.mjs` (10/10 en `npm test`). Sin dependencias externas (`0`).

## [3.1.0] — Evolución Profesional Completa (Fases 0–9)
### Fase 9 — Pruebas Integrales y Cierre `3.1.0`
- Nueva suite portable sin dependencias `tests/run_all.mjs` ejecutada mediante `npm test` (`package.json` actualizado a `3.1.0`), cubriendo sintaxis, manifiesto de 7 personajes, balance de 6 iglesias, misiones, eventos, minijuegos, progresión/auras/desafío diario, personalidad/confeti, audio procedural y optimizaciones de motor.
- **Corrección detectada por pruebas integrales**: `SoundFX.playEventAlert()` en `js/engine.js` ahora reconoce `visita_parroco` (además de `fieles`) para la alerta sonora del evento *Primeros Fieles*.
- Validación integral en navegador **Desktop (`1280×860`)** y **Móvil Horizontal (`844×390`)** con `0` errores de consola/página y `0` overflow horizontal.
- Sin dependencias externas (`0`).

### Fase 8 — Optimización y Balance
- **Cacheo de gradientes radiales (`js/engine.js`)**: altar (`_glowGrad`), faroles coloniales (`_glowGrad`) y viñeta de pantalla (`_vignetteGrad`) ahora se cachean y modulan por `globalAlpha`, eliminando 100% de las asignaciones de `createRadialGradient()` por frame en régimen estable.
- **Topes FIFO de efectos**: límites seguros `MAX_PARTICLES = 64`, `MAX_FLOATING_TEXTS = 24` y `MAX_PINGS = 12` (`addPing`) para mantener 60 FPS estables en celulares incluso con 7 jugadores y eventos activos.
- **Auditoría de balance**: verificada la curva de dificultad de las 6 iglesias (`22.5s/tarea` en Parroquia San José → `14.2s/tarea` en Basílica de Luján). Sin dependencias externas (`0`).

### Fase 7 — Interfaz y Sonido
- **Feedback sonoro diferenciado (`SoundFX` en `js/engine.js`)**: nuevos efectos procedurales `playCrit()` (crítico dorado), `playRelay(chain)` (armonía ascendente en Cadena de Brigada), `playMissionDone()` (fanfarria de misión secundaria) y `playEventAlert(kind)` (sonidos dedicados para `lluvia`, `fieles` y `hora_pico`).
- **Prueba de audio en Ajustes** (`index.html`, `js/main.js`, `css/style.css`): botón `#btn-test-sfx` (`🔔 Probar`) junto al control de volumen SFX para escuchar cambios al instante.
- **Pulido visual de UI/HUD**: transición suave `screenFadeIn` al cambiar de pantalla y pulso `.hud-pop` en `#hud-score` al sumar puntos (respetando `prefers-reduced-motion`).
- Sin nuevas dependencias externas (`0`).

### Fase 6 — Personalidad y Animaciones
- Nuevo módulo `js/personality.js` (`CHARACTER_BARKS`, `pickBark`, `ConfettiSystem`) con frases propias para los 7 personajes (`Cata`, `Feli`, `Mati`, `Pili Villa`, `Iri`, `Gero Baroni`, `Pato`) en especialidad, habilidad `[Q]` y victoria.
- **Barks en partida** (`js/entities.js`, `js/engine.js`): `Player.triggerBark()` muestra globos de diálogo al reparar tareas de su especialidad sin pisar emotes manuales recientes, y al activar `[Q]`.
- **Celebración de victoria**: lluvia de confeti en Canvas 2D (`ConfettiSystem`, 85 piezas animadas), saltitos sincronizados de toda la brigada (`Player.celebrating`) y gritos de festejo al completar la iglesia.
- Sin nuevas dependencias externas (`0`).

### Fase 5 — Minijuegos
- **Minijuego dedicado de Mesa de Mate (`makeMateGame`)** en `js/minigames.js` y `css/style.css`: ritual de 2 pasos con termómetro oscilante (`60°C–100°C`, objetivo `80°C`) y mate vertical con espuma y franja objetivo.
- **Crítico de Especialista (`Gero Baroni`)**: acertar el centro dorado en `80°C` completa el cebado en 1 solo paso (`⚡ ¡CEBADO MAESTRO 80°C!`).
- **Asistencia Co-op extendida**: `assisted` ahora también amplía la zona objetivo en `pared_rota` (`+0.05`) y `sonido` (`+0.03`), además de `banco` y `mesa_mate`.
- Actualizada la tarjeta de práctica de `mesa_mate` en `GUIDE_MINIGAMES` (`js/main.js`). Sin dependencias externas (`0`).

### Fase 4 — Progresión, Cosméticos y Desafío del Día
- Nuevo módulo `js/progression.js` (`AURA_CATALOG`, `DAILY_MODIFIERS`, persistencia retrocompatible en `localStorage`).
- **Cosméticos desbloqueables por estrellas**: 5 auras animadas bajo los pies del personaje (`✨ Clásico` 0⭐, `🌟 Aura Dorada` 3⭐, `🧉 Brisa Matera` 6⭐, `⚡ Chispa Celeste` 9⭐, `🌈 Brigada de Honor` 12⭐), selector `#cosmetic-aura-select` en lobby, renderizado en `js/entities.js` y sincronización en red (`au`).
- **Desafío del Día determinista**: tarjeta `#daily-challenge-card` en el menú principal con iglesia, modificador (`Ritmo Relámpago` / `Servicio Ejemplar` / `Desafío Caos`) y bonus de puntaje por fecha local, lanzamiento directo con `#btn-play-daily` y estado `✅ Completado hoy`.
- Sin nuevas dependencias externas (`0`).

### Fase 3 — Cooperación Activa
- **Cadena de Brigada (Relevos)**: en `js/engine.js`, reparaciones alternadas entre jugadores o bots distintos en `≤ 4.5s` incrementan `relayChain` (hasta `x5`), otorgan `+75..+300 pts` extra y muestran texto flotante `🤝 ¡Relevo xN!`.
- **Asistencia en Vivo (`assisted`)**: en `js/engine.js` y `js/minigames.js`, si un compañero está a `≤ 145px` al abrir un minijuego, se activa la insignia `🤝 Asistido` / `🤝 Asistencia Co-op`, cursor 15% más controlable, zona verde ampliada en martillo y etiqueta `🤝 ASISTIDO` en el vínculo co-op del canvas.
- Sin nuevas dependencias externas (`0`).

### Fase 2 — Eventos Dinámicos de Iglesia
- Nuevo módulo `js/events.js` (`DYNAMIC_EVENTS`, `EventDirector`) con 3 eventos dinámicos: `🌧️ Chaparrón` (lluvia diagonal animada + mancha extra + `+50 pts` en manchas), `⛪ Primeros Fieles` (2 tareas urgentes en cadena) y `🔔 Hora Pico x2` (doble puntaje y borde dorado pulsante en el tramo final).
- Integración en `js/engine.js` (`applyDynamicEvent`, scoring `x2` / lluvia, `drawOverlay`, sincronización compacta `st.ev`).
- Badge `#hud-active-event` en `index.html`, `css/style.css` y `js/main.js` ubicado en la esquina superior derecha sin solapar el canvas ni controles táctiles en `844×390`.
- Sin nuevas dependencias externas (`0`).

### Fase 1 — Gameplay y Misiones Secundarias
- Nuevo módulo `js/missions.js` (`MISSION_CATALOG`, `MissionTracker`) con 6 tipos de misiones secundarias (2 activas por iglesia).
- Integración en `js/engine.js` con seguimiento de reparaciones, especialistas, combos, críticos dorados, habilidades `[Q]` y rondas de mate, más bonus de puntaje (`+200/+250 pts`) y sincronización compacta en red (`st.ms` + `mev`).
- Chips compactos `#hud-missions` en partida (sin solapar el canvas ni el D-Pad en móvil `844×390`) y resumen `#result-missions` en el modal de resultado (`index.html`, `css/style.css`, `js/main.js`).
- Sin nuevas dependencias externas (`0`).

### Fase 0 — Auditoría
- Auditoría técnica completa de arquitectura, rendimiento, red y librerías.
- Creación de `PROJECT_STATUS.md` y `CHANGELOG.md`.

## [3.0.0] — Línea base estable
- 6 iglesias emblemáticas multifase (exterior + interior) con pathfinding BFS.
- 7 personajes jugables (`Cata`, `Feli`, `Mati`, `Pili Villa`, `Iri`, `Gero Baroni`, `Pato`) con habilidades activas `[Q]` y grilla adaptable.
- Golpes críticos dorados (`⚡ ¡PERFECTO!`) en minijuegos de precisión.
- Multijugador online dual (WebSocket dedicado + Cloud MQTT/WSS) con Partida Rápida, ping RTT en vivo, *Late-Join*, failover automático de host, chat de lobby y Netcode 2.0 (18 Hz).
- Sin dependencias externas (`0` paquetes npm).
