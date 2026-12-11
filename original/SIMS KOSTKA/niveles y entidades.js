// Definición de las 4 iglesias (15 columnas x 11 filas = 960x704 px a 64px por tile)
// Códigos de mapa:
// W = wall_brick (pared)
// V = wall_window (vitral)
// A = altar (altar sagrado)
// D = door (puerta principal)
// . = floor_wood (piso de madera)
// T = floor_tile (baldosa de iglesia)
// R = carpet_red (alfombra roja central)

export const TILE_CODES = {
  W: "wall_brick",
  V: "wall_window",
  A: "altar",
  D: "door",
  ".": "floor_wood",
  T: "floor_tile",
  R: "carpet_red",
};

export const SOLID_TILES = new Set(["W", "V", "A", "D"]);

export const LEVELS = [
  {
    id: 1,
    name: "Capilla San José",
    subtitle: "Tutorial — Preparación del domingo",
    timeLimit: 110,
    chaosEvents: [],
    map: [
      "WWVWWWWWWWWWVWW",
      "W......A......W",
      "W......R......W",
      "V......R......V",
      "W......R......W",
      "W......R......W",
      "V......R......V",
      "W......R......W",
      "W......R......W",
      "W......R......W",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [
      { col: 6, row: 9 },
      { col: 8, row: 9 },
    ],
    objects: [
      { type: "banco", col: 3, row: 3, state: "broken" },
      { type: "banco", col: 11, row: 5, state: "broken" },
      { type: "mancha", col: 7, row: 6, state: "broken" },
      { type: "pared_rota", col: 13, row: 2, state: "broken" },
      { type: "sonido", col: 2, row: 1, state: "broken" },
      { type: "mesa_mate", col: 12, row: 9, state: "fixed" },
    ],
  },
  {
    id: 2,
    name: "Iglesia Central",
    subtitle: "Corte parcial y bancos flojos",
    timeLimit: 120,
    chaosEvents: [
      { triggerAtRemaining: 65, type: "gotera", col: 7, row: 5, message: "💧 ¡Gotera en el pasillo central!" },
    ],
    map: [
      "WWVWWWWWWWWWVWW",
      "WT.....A.....TW",
      "WT.....R.....TW",
      "VT.....R.....TV",
      "WT.....R.....TW",
      "WT.....R.....TW",
      "VT.....R.....TV",
      "WT.....R.....TW",
      "WT.....R.....TW",
      "WTTTTTTRTTTTTTW",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [
      { col: 6, row: 9 },
      { col: 8, row: 9 },
    ],
    objects: [
      { type: "panel_electrico", col: 1, row: 1, state: "broken" },
      { type: "sonido", col: 13, row: 1, state: "broken" },
      { type: "banco", col: 4, row: 3, state: "broken" },
      { type: "banco", col: 10, row: 4, state: "broken" },
      { type: "banco", col: 4, row: 7, state: "broken" },
      { type: "mancha", col: 9, row: 6, state: "broken" },
      { type: "pared_rota", col: 1, row: 8, state: "broken" },
      { type: "mesa_mate", col: 13, row: 9, state: "fixed" },
    ],
  },
  {
    id: 3,
    name: "Salón de Jóvenes",
    subtitle: "Desorden total antes del campamento",
    timeLimit: 125,
    chaosEvents: [
      { triggerAtRemaining: 75, type: "corte_luz", message: "⚡ ¡Saltó la térmica! Reparar el tablero eléctrico." },
      { triggerAtRemaining: 42, type: "gotera", col: 5, row: 6, message: "💧 ¡Se volcó un termo cerca del escenario!" },
    ],
    map: [
      "WWVWWWWWWWWWVWW",
      "WTTTTTTRTTTTTTW",
      "WTTTTTTRTTTTTTW",
      "V......R......V",
      "W......R......W",
      "W......R......W",
      "V......R......V",
      "W......R......W",
      "WTTTTTTRTTTTTTW",
      "WTTTTTTRTTTTTTW",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [
      { col: 6, row: 9 },
      { col: 8, row: 9 },
    ],
    objects: [
      { type: "panel_electrico", col: 13, row: 1, state: "broken" },
      { type: "sonido", col: 3, row: 1, state: "broken" },
      { type: "sonido", col: 11, row: 1, state: "broken" },
      { type: "banco", col: 3, row: 4, state: "broken" },
      { type: "banco", col: 11, row: 4, state: "broken" },
      { type: "mancha", col: 7, row: 3, state: "broken" },
      { type: "mancha", col: 10, row: 7, state: "broken" },
      { type: "pared_rota", col: 1, row: 5, state: "broken" },
      { type: "pared_rota", col: 13, row: 6, state: "broken" },
      { type: "mesa_mate", col: 1, row: 9, state: "fixed" },
    ],
  },
  {
    id: 4,
    name: "Catedral Histórica",
    subtitle: "Nivel Final — ¡Todo el equipo al máximo!",
    timeLimit: 140,
    chaosEvents: [
      { triggerAtRemaining: 95, type: "gotera", col: 4, row: 5, message: "💧 ¡Humedad en el ala izquierda!" },
      { triggerAtRemaining: 62, type: "corte_luz", message: "⚡ ¡Apagón general en la Catedral!" },
      { triggerAtRemaining: 35, type: "gotera", col: 10, row: 6, message: "💧 ¡Nueva gotera cerca de los bancos!" },
    ],
    map: [
      "WWVWWVWWVWWVWWW",
      "WTTTTTTATTTTTTW",
      "WT..RTTTTTR..TW",
      "VT..RTTTTTR..TV",
      "WT..RTTTTTR..TW",
      "WT..RTTTTTR..TW",
      "VT..RTTTTTR..TV",
      "WT..RTTTTTR..TW",
      "WT..RTTTTTR..TW",
      "WTTTRRRRRRRTTTW",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [
      { col: 6, row: 9 },
      { col: 8, row: 9 },
    ],
    objects: [
      { type: "panel_electrico", col: 1, row: 1, state: "broken" },
      { type: "panel_electrico", col: 13, row: 1, state: "broken" },
      { type: "sonido", col: 5, row: 1, state: "broken" },
      { type: "sonido", col: 9, row: 1, state: "broken" },
      { type: "banco", col: 2, row: 4, state: "broken" },
      { type: "banco", col: 12, row: 4, state: "broken" },
      { type: "banco", col: 2, row: 7, state: "broken" },
      { type: "banco", col: 12, row: 7, state: "broken" },
      { type: "mancha", col: 7, row: 4, state: "broken" },
      { type: "mancha", col: 7, row: 8, state: "broken" },
      { type: "pared_rota", col: 1, row: 6, state: "broken" },
      { type: "mesa_mate", col: 13, row: 9, state: "fixed" },
    ],
  },
];