# PROJECT_STATUS — Brigada de Servicio

## Estado actual
- **Versión base**: `3.0.0` (HTML5 Canvas + Vanilla JS ES6 + CSS3 + Node.js WS + Cloud MQTT/WSS, 0 dependencias externas).
- **Ramas activas**: `etapa-2-pulido` / `main` (GitHub Pages: https://dalton3004.github.io/kostkagame/).

## Fases completadas
- **FASE 0 — Auditoría y Roadmap**: Completada.
- **FASE 1 — Gameplay y Misiones Secundarias**: Completada (`js/missions.js`, HUD `#hud-missions`, modal `#result-missions`, sync `st.ms`).
- **FASE 2 — Eventos Dinámicos de Iglesia**: Completada (`js/events.js`, `🌧️ Chaparrón`, `⛪ Primeros Fieles`, `🔔 Hora Pico x2`, overlay Canvas y badge `#hud-active-event`, sync `st.ev`).
- **FASE 3 — Cooperación Activa**: Completada (*Cadena de Brigada* por relevos en `≤ 4.5s` con bonus creciente `+75..+300 pts`, y *Asistencia en Vivo* `🤝 ASISTIDO` en `js/minigames.js` / `js/engine.js`).

## Funcionalidades implementadas
- **Motor Canvas 2D** (`js/engine.js`): mapas `18×12` (`1152×768`), 6 iglesias multifase (exterior + interior), apagón con canvas auxiliar, `screenShake`, partículas, pings tácticos y `SoundFX` procedural.
- **7 Personajes** (`assets/sprites_config.json`, `js/entities.js`): `Cata`, `Feli`, `Mati`, `Pili Villa`, `Iri`, `Gero Baroni` y `Pato`, cada uno con especialidad y habilidad activa `[Q]` (`SKILL_META`).
- **Misiones Secundarias** (`js/missions.js`): 2 objetivos opcionales por partida, bonus `+200/+250 pts`, chips `#hud-missions` y resumen en `#result-missions`.
- **Eventos Dinámicos** (`js/events.js`): lluvia exterior con gotas animadas y bonus `+50 pts` en manchas, pedidos urgentes en cadena (`Primeros Fieles`) y `Hora Pico x2` en el tramo final, con sincronización `st.ev`.
- **Cooperación Activa** (`js/engine.js`, `js/minigames.js`): relevos *Cadena de Brigada* entre jugadores/bots distintos en `≤ 4.5s` y asistencia en vivo (`🤝 ASISTIDO`, cursor 15% más controlable y zona verde ampliada).
- **Compas Bot** (`js/entities.js`): hasta 6 bots simultáneos, BFS, anti-amontonamiento, sinergia co-op y órdenes tácticas (`1–4`).
- **Minijuegos** (`js/minigames.js`): 6 minijuegos con golpes críticos dorados (`⚡ ¡PERFECTO!`), modo asistido y modo práctica.
- **Multijugador Online** (`js/net.js`, `server/server.js`): salas hasta 7 jugadores, WS dedicado + Cloud Serverless, Partida Rápida, ping RTT en vivo, *Late-Join*, failover de host, auto-reconexión, chat rápido de lobby y Netcode 2.0 (18 Hz + *dead-reckoning*).
- **Progresión base** (`js/levels.js`): récords por iglesia, estrellas, logros y rangos en `localStorage`.

## Problemas conocidos / Deuda técnica
- `js/engine.js` (~2.9k L) y `js/main.js` (~1.8k L) siguen siendo extensos; mantener lógica nueva en módulos dedicados.
- Las suites de prueba actuales viven fuera del repo (se consolidarán en `npm test` en Fase 9).

## Próxima tarea
- **FASE 4 — Progresión, Cosméticos y Desafíos** (esperando aprobación): cosméticos desbloqueables por estrellas/logros (auras de pies y títulos de brigada) + Desafío del Día determinista.
