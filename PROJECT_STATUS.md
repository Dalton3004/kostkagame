# PROJECT_STATUS — Brigada de Servicio

## Estado actual
- **Versión base**: `3.0.0` (HTML5 Canvas + Vanilla JS ES6 + CSS3 + Node.js WS + Cloud MQTT/WSS, 0 dependencias externas).
- **Ramas activas**: `etapa-2-pulido` / `main` (GitHub Pages: https://dalton3004.github.io/kostkagame/).

## Fases completadas
- **FASE 0 — Auditoría y Roadmap**: Completada.
- **FASE 1 — Gameplay y Misiones Secundarias**: Completada (`js/missions.js`, HUD `#hud-missions`, modal `#result-missions`, sync compacto en `broadcastState`/`applySnapshot`).

## Funcionalidades implementadas
- **Motor Canvas 2D** (`js/engine.js`): mapas `18×12` (`1152×768`), 6 iglesias multifase (exterior + interior), apagón con canvas auxiliar, `screenShake`, partículas, pings tácticos y `SoundFX` procedural.
- **7 Personajes** (`assets/sprites_config.json`, `js/entities.js`): `Cata`, `Feli`, `Mati`, `Pili Villa`, `Iri`, `Gero Baroni` y `Pato`, cada uno con especialidad y habilidad activa `[Q]` (`SKILL_META`).
- **Misiones Secundarias** (`js/missions.js`, `js/engine.js`, `js/main.js`, `css/style.css`, `index.html`): 2 objetivos opcionales por partida (6 tipos en catálogo), bonus de puntaje (`+200/+250 pts`), chips compactos sin solapamiento en desktop/móvil y resumen en modal de resultado.
- **Compas Bot** (`js/entities.js`): hasta 6 bots simultáneos, BFS, anti-amontonamiento, sinergia co-op y órdenes tácticas (`1–4`).
- **Minijuegos** (`js/minigames.js`): 6 minijuegos con golpes críticos dorados (`⚡ ¡PERFECTO!`) y modo práctica.
- **Multijugador Online** (`js/net.js`, `server/server.js`): salas hasta 7 jugadores, WS dedicado + Cloud Serverless, Partida Rápida, ping RTT en vivo, *Late-Join*, failover de host, auto-reconexión, chat rápido de lobby y Netcode 2.0 (18 Hz + *dead-reckoning*).
- **Progresión base** (`js/levels.js`): récords por iglesia, estrellas, logros y rangos en `localStorage`.

## Problemas conocidos / Deuda técnica
- `js/engine.js` (~2.8k L) y `js/main.js` (~1.8k L) siguen siendo extensos; las nuevas fases deben seguir extrayendo módulos dedicados (`js/events.js`, etc.).
- Las suites de prueba actuales viven fuera del repo (se consolidarán en `npm test` en Fase 9).

## Próxima tarea
- **FASE 2 — Eventos Dinámicos de Iglesia** (esperando aprobación): crear `js/events.js` con lluvia exterior, pedidos en cadena y Hora Pico.
