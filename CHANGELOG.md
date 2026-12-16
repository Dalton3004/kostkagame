# CHANGELOG — Brigada de Servicio

## [3.1.0] — En desarrollo (Roadmap Profesional)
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
