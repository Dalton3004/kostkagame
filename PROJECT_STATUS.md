# PROJECT_STATUS — Brigada de Servicio

## Estado actual
- **Versión**: `3.1.0` — **Roadmap Profesional Completo (Fases 0–9)** (HTML5 Canvas + Vanilla JS ES6 + CSS3 + Node.js WS + Cloud MQTT/WSS, `0` dependencias externas).
- **Ramas activas**: `etapa-2-pulido` / `main` (GitHub Pages: https://dalton3004.github.io/kostkagame/).
- **Pruebas**: `npm test` (`tests/run_all.mjs`, 10/10 pruebas integrales aprobadas).

## Fases completadas
- **FASE 0 — Auditoría y Roadmap**: Completada.
- **FASE 1 — Gameplay y Misiones Secundarias**: Completada (`js/missions.js`, HUD `#hud-missions`, modal `#result-missions`, sync `st.ms`).
- **FASE 2 — Eventos Dinámicos de Iglesia**: Completada (`js/events.js`, `🌧️ Chaparrón`, `⛪ Primeros Fieles`, `🔔 Hora Pico x2`, overlay Canvas y badge `#hud-active-event`, sync `st.ev`).
- **FASE 3 — Cooperación Activa**: Completada (*Cadena de Brigada* por relevos en `≤ 4.5s` con bonus creciente `+75..+300 pts`, y *Asistencia en Vivo* `🤝 ASISTIDO` en `js/minigames.js` / `js/engine.js`).
- **FASE 4 — Progresión, Cosméticos y Desafío del Día**: Completada (`js/progression.js`, 5 auras cosméticas desbloqueables por estrellas con renderizado y sync `au`, y `#daily-challenge-card` determinista).
- **FASE 5 — Minijuegos**: Completada (minijuego dedicado de 2 pasos para **Mesa de Mate** `mesa_mate`: Termo a `80°C` + Cebado vertical con espuma y crítico de 1 tiro para Gero Baroni, más bonus `assisted` en `pared_rota` y `sonido`).
- **FASE 6 — Personalidad y Animaciones**: Completada (`js/personality.js` con frases características para los 7 personajes al reparar especialidad / activar `[Q]` / ganar, `ConfettiSystem` en Canvas 2D y saltitos de festejo grupal al vencer).
- **FASE 7 — Interfaz y Sonido**: Completada (`SoundFX`: `playCrit`, `playRelay` con tono ascendente, `playMissionDone`, `playEventAlert` por tipo de evento; botón `#btn-test-sfx` en Ajustes, pulso `.hud-pop` en puntaje y fade-in `.screen.active` con soporte `prefers-reduced-motion`).
- **FASE 8 — Optimización y Balance**: Completada (cacheo de gradientes radiales de altar, faroles y viñeta con `0` asignaciones por frame en régimen estable; topes FIFO `MAX_PARTICLES=64`, `MAX_FLOATING_TEXTS=24`, `MAX_PINGS=12`; curva de tiempos auditada en las 6 iglesias: `22.5s → 14.2s` por tarea).
- **FASE 9 — Pruebas Integrales**: Completada (`tests/run_all.mjs` + `npm test`, corrección de alerta sonora `visita_parroco`, QA integral Desktop `1280×860` y Móvil Horizontal `844×390` con `0` errores y `0` overflow).
- **Extra — Cinemáticas de Lore por Iglesia**: Completada (`js/story.js` con diálogos animados, retratos pixel-art parlantes y voces procedurales por personaje al entrar a cada una de las 6 iglesias).

## Funcionalidades implementadas
- **Cinemáticas de Lore** (`js/story.js`, `#story-overlay`): introducción animada al entrar a cada iglesia (6 historias únicas con lore real y guía de objetivos), retratos pixel-art animados con `imageSmoothingEnabled = false`, efecto máquina de escribir con voces procedurales por personaje, avance con `ESPACIO`/clic y botón `Saltar ⏭️`.
- **Motor Canvas 2D** (`js/engine.js`): mapas `18×12` (`1152×768`), 6 iglesias multifase (exterior + interior), apagón con canvas auxiliar, gradientes cacheados (`0` asignaciones/frame), topes FIFO de FX, `screenShake`, partículas, pings tácticos y `SoundFX` procedural con feedback diferenciado (`playCrit`, `playRelay`, `playMissionDone`, `playEventAlert`).
- **7 Personajes** (`assets/sprites_config.json`, `js/entities.js`, `js/personality.js`): `Cata`, `Feli`, `Mati`, `Pili Villa`, `Iri`, `Gero Baroni` y `Pato`, cada uno con especialidad, habilidad activa `[Q]` (`SKILL_META`), frases propias (`CHARACTER_BARKS`) y celebración de victoria con confeti y saltitos.
- **Misiones Secundarias** (`js/missions.js`): 2 objetivos opcionales por partida, bonus `+200/+250 pts`, chips `#hud-missions` y resumen en `#result-missions`.
- **Eventos Dinámicos** (`js/events.js`): lluvia exterior con gotas animadas y bonus `+50 pts` en manchas, pedidos urgentes en cadena (`Primeros Fieles`) y `Hora Pico x2` en el tramo final, con sincronización `st.ev`.
- **Cooperación Activa** (`js/engine.js`, `js/minigames.js`): relevos *Cadena de Brigada* entre jugadores/bots distintos en `≤ 4.5s` y asistencia en vivo (`🤝 ASISTIDO`, cursor 15% más controlable y zona verde ampliada).
- **Progresión, Cosméticos y Desafío del Día** (`js/progression.js`, `js/entities.js`, `js/main.js`): 5 auras cosméticas bajo los pies (`Clásico` 0⭐, `Aura Dorada` 3⭐, `Brisa Matera` 6⭐, `Chispa Celeste` 9⭐, `Brigada de Honor` 12⭐) sincronizadas en red (`au`), y Desafío del Día determinista con bono de puntaje y estado completado en `localStorage`.
- **Compas Bot** (`js/entities.js`): hasta 6 bots simultáneos, BFS, anti-amontonamiento, sinergia co-op y órdenes tácticas (`1–4`).
- **Minijuegos** (`js/minigames.js`): 6 minijuegos únicos — incluido el ritual de 2 pasos de **Mesa de Mate** (`🌡️ 80°C` + `🧉 Cebado con Espuma`) — con golpes críticos dorados (`⚡ ¡PERFECTO!`), modo asistido co-op en todos los minijuegos de precisión y modo práctica.
- **Multijugador Online** (`js/net.js`, `server/server.js`): salas hasta 7 jugadores, WS dedicado + Cloud Serverless, Partida Rápida, ping RTT en vivo, *Late-Join*, failover de host, auto-reconexión, chat rápido de lobby y Netcode 2.0 (18 Hz + *dead-reckoning*).
- **Progresión base** (`js/levels.js`): récords por iglesia, estrellas, logros y rangos en `localStorage`.

## Problemas conocidos / Deuda técnica
- `js/engine.js` (~3.1k L) y `js/main.js` (~2.0k L) siguen siendo extensos; mantener toda futura funcionalidad en módulos dedicados.

## Próxima tarea
- **Dirección Artística (COZY · ARTISAN · HYBRID)**:
  - **FASES 0–5 (Auditoría, Design System, Menú, Selección/Lobby, HUD/Cinemática/Minijuegos y Modales)**: Completadas (`css/style.css`, `js/main.js`: `#modal-pause`, `#modal-result`, `#modal-stats`, `#modal-guide`, `#modal-settings`, `.mg-close`, `.mg-title` y `#btn-test-sfx` unificados en la paleta oficial con alto contraste; QA visual aprobado con `0` errores JS).
  - **Siguiente — FASE 6 (Escenarios y recursos gráficos)** (esperando aprobación): armonizar los tiles pre-renderizados en `preRenderMap` (`js/engine.js`) de las 6 iglesias hacia maderas cálidas (`#8C6656`), piedra/crema (`#D8CBB5`/`#EDE9DC`), vegetación (`#555943`/`#73795C`/`#A9B49A`), terracota (`#B87559`), luz solar cálida y detalles habitados sin sacrificar claridad de objetos interactivos.
