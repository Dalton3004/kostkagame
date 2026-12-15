// 6 Iglesias Emblemáticas con múltiples fases y sectores (Exteriores + Interiores)
// Cada fase mide 18 columnas x 12 filas = 1152x768 px a 64px por tile
// W = wall_brick | V = wall_window | A = altar | D = door
// . = floor_wood | T = floor_tile  | R = carpet_red
// G = grass_outdoor | P = patio_stone | H = hedge_tree | F = fence_iron

export const TILE_CODES = {
  W: "wall_brick",
  V: "wall_window",
  A: "altar",
  D: "door",
  ".": "floor_wood",
  T: "floor_tile",
  R: "carpet_red",
  G: "grass_outdoor",
  P: "patio_stone",
  H: "hedge_tree",
  F: "fence_iron",
};

export const SOLID_TILES = new Set(["W", "V", "A", "D", "H", "F"]);

const DEFAULT_SPAWNS = [
  { col: 7, row: 10 },
  { col: 10, row: 10 },
  { col: 6, row: 10 },
  { col: 11, row: 10 },
  { col: 8, row: 10 },
  { col: 9, row: 10 },
];

const OUTDOOR_SPAWNS = [
  { col: 7, row: 9 },
  { col: 10, row: 9 },
  { col: 6, row: 9 },
  { col: 11, row: 9 },
  { col: 8, row: 10 },
  { col: 9, row: 10 },
];

function buildLevel(def) {
  const first = def.phases[0];
  return {
    ...def,
    map: first.map,
    spawns: first.spawns || [...DEFAULT_SPAWNS],
    objects: first.objects,
    chaosEvents: first.chaosEvents || [],
  };
}

// starRatios: fracción del tiempo total que debe SOBRAR para obtener 3 o 2 estrellas.
// Terminar a tiempo siempre otorga como mínimo 1 estrella.
export const LEVELS = [
  buildLevel({
    id: 1,
    name: "Parroquia San José",
    subtitle: "Jardín exterior y capilla con sacristía",
    timeLimit: 180,
    starRatios: { three: 0.42, two: 0.2 },
    phases: [
      {
        name: "🌳 Patio y Jardín Exterior",
        theme: "exterior",
        map: [
          "WWVWWWWWDDWWWWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGPPGGGGPPGGGGPPGH",
          "HGPPGHGGPPGGHGPPGH",
          "HGPPPPPPPPPPPPPPGH",
          "HGGGPPGGGGGGPPGGGH",
          "HGGPPPGGGGGGPPPGGH",
          "HGGPPGGPPPPGGPPGGH",
          "HGGPPGGPPPPGGPPGGH",
          "HGPPPPPPPPPPPPPPGH",
          "FGGGGGGPPPPGGGGGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "pared_rota", col: 3, row: 1, state: "broken" },
          { type: "banco", col: 5, row: 4, state: "broken" },
          { type: "banco", col: 12, row: 4, state: "broken" },
          { type: "mancha", col: 8, row: 6, state: "broken" },
          { type: "mesa_mate", col: 15, row: 9, state: "fixed" },
        ],
      },
      {
        name: "⛪ Capilla y Sacristía",
        theme: "interior",
        map: [
          "WWVWWWWWWWWWWWWVWW",
          "W.......AA...WTTTW",
          "W.......RR...WTTTW",
          "V.......RR...WTTTV",
          "W.......RR...WTTTW",
          "W.......RR....TTTW",
          "V.......RR....TTTV",
          "W.......RR...WTTTW",
          "W.......RR...WTTTW",
          "V.......RR...WTTTV",
          "W.......RR...WTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "banco", col: 4, row: 4, state: "broken" },
          { type: "pared_rota", col: 11, row: 2, state: "broken" },
          { type: "sonido", col: 15, row: 2, state: "broken" },
          { type: "panel_electrico", col: 15, row: 9, state: "broken" },
          { type: "mesa_mate", col: 2, row: 10, state: "fixed" },
        ],
      },
    ],
  }),

  buildLevel({
    id: 2,
    name: "Nuestra Señora de los Milagros",
    subtitle: "Atrio histórico y tres salas jesuitas",
    timeLimit: 200,
    starRatios: { three: 0.38, two: 0.18 },
    phases: [
      {
        name: "🌳 Atrio Histórico Jesuita",
        theme: "exterior",
        map: [
          "WWVWWWWWDDWWWWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGGPGGPPPPPPGGPGGH",
          "HGHPGPPPPPPPPGPHGH",
          "HPPPPPPPPPPPPPPPPH",
          "HGGPGPPGGGGPPGPGGH",
          "HGGPGPPGGGGPPGPGGH",
          "HPPPPPPPPPPPPPPPPH",
          "HGHPGPPPPPPPPGPHGH",
          "HGGPPGGPPPPGGPPGGH",
          "FGGPPPPPPPPPPPPGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 140, type: "gotera", col: 8, row: 7, message: "💧 ¡Charco en el atrio histórico!" },
        ],
        objects: [
          { type: "sonido", col: 3, row: 1, state: "broken" },
          { type: "pared_rota", col: 14, row: 1, state: "broken" },
          { type: "banco", col: 5, row: 4, state: "broken" },
          { type: "banco", col: 12, row: 4, state: "broken" },
          { type: "mancha", col: 8, row: 5, state: "broken" },
          { type: "mesa_mate", col: 15, row: 10, state: "fixed" },
        ],
      },
      {
        name: "🏛️ Claustro, Sacristía y Nave",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTW...AA...WTTTW",
          "WTTTW...RR...WTTTW",
          "VTTTW...RR...WTTTV",
          "WTTTW...RR...WTTTW",
          "WTTT....RR....TTTW",
          "VTTT....RR....TTTV",
          "WTTTW...RR...WTTTW",
          "WTTTW...RR...WTTTW",
          "VTTTW...RR...WTTTV",
          "WTTTW...RR...WTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 80, type: "gotera", col: 8, row: 5, message: "💧 ¡Humedad en la nave jesuita!" },
        ],
        objects: [
          { type: "panel_electrico", col: 1, row: 1, state: "broken" },
          { type: "pared_rota", col: 2, row: 9, state: "broken" },
          { type: "banco", col: 6, row: 4, state: "broken" },
          { type: "sonido", col: 15, row: 2, state: "broken" },
          { type: "mancha", col: 15, row: 8, state: "broken" },
          { type: "mesa_mate", col: 12, row: 10, state: "fixed" },
        ],
      },
    ],
  }),

  buildLevel({
    id: 3,
    name: "Convento San Francisco",
    subtitle: "Patio de naranjos, coro y capilla",
    timeLimit: 210,
    starRatios: { three: 0.36, two: 0.17 },
    phases: [
      {
        name: "🍊 Patio de los Naranjos",
        theme: "exterior",
        map: [
          "WWVWWVWWDDWWVWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGGGGGGPPPPGGGGGGH",
          "HGHGHGGPPPPGGHGHGH",
          "HGGGGGGPPPPGGGGGGH",
          "HPPPPPPPPPPPPPPPPH",
          "HPPPPPPPPPPPPPPPPH",
          "HGGGGGGPPPPGGGGGGH",
          "HGHGHGGPPPPGGHGHGH",
          "HGPPPPPPPPPPPPPPGH",
          "FGGPPPPPPPPPPPPGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "pared_rota", col: 2, row: 1, state: "broken" },
          { type: "sonido", col: 15, row: 1, state: "broken" },
          { type: "banco", col: 5, row: 5, state: "broken" },
          { type: "banco", col: 12, row: 5, state: "broken" },
          { type: "mancha", col: 8, row: 6, state: "broken" },
          { type: "mesa_mate", col: 15, row: 10, state: "fixed" },
        ],
      },
      {
        name: "⛪ Templo y Sala de Coro",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTTW.AA...WTTTW",
          "WTTTTTW.RR...WTTTW",
          "VTTTTTW.RR...WTTTV",
          "WW.WWWW.RR...WTTTW",
          "W.......RR....TTTW",
          "V.......RR....TTTV",
          "W.......RR...WTTTW",
          "W..WWWW.RR...WTTTW",
          "V..TTTT.RR...WTTTV",
          "W..TTTT.RR...WTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 105, type: "corte_luz", message: "⚡ ¡Saltó la térmica en la Sala de Coro!" },
          { triggerAtRemaining: 55, type: "gotera", col: 8, row: 6, message: "💧 ¡Gotera en el pasillo conventual!" },
        ],
        objects: [
          { type: "sonido", col: 2, row: 1, state: "broken" },
          { type: "panel_electrico", col: 5, row: 1, state: "broken" },
          { type: "banco", col: 10, row: 4, state: "broken" },
          { type: "banco", col: 15, row: 3, state: "broken" },
          { type: "mancha", col: 4, row: 10, state: "broken" },
          { type: "pared_rota", col: 16, row: 9, state: "broken" },
          { type: "mesa_mate", col: 2, row: 6, state: "fixed" },
        ],
      },
    ],
  }),

  buildLevel({
    id: 4,
    name: "La Catedral",
    subtitle: "Explanada, 4 sacristías y altar mayor",
    timeLimit: 235,
    starRatios: { three: 0.34, two: 0.15 },
    phases: [
      {
        name: "⛲ Explanada de la Catedral",
        theme: "exterior",
        map: [
          "WWVWWVWWDDWWVWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGGPPPPPPPPPPPPGGH",
          "HGHPPGGGGGGGGPPHGH",
          "HGGPPPPPPPPPPPPGGH",
          "HPPPPGGPPPPGGPPPPH",
          "HPPPPGGPPPPGGPPPPH",
          "HGGPPPPPPPPPPPPGGH",
          "HGHPPGGGGGGGGPPHGH",
          "HGPPPPPPPPPPPPPPGH",
          "FGGPPPPPPPPPPPPGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "sonido", col: 4, row: 1, state: "broken" },
          { type: "banco", col: 3, row: 5, state: "broken" },
          { type: "banco", col: 14, row: 5, state: "broken" },
          { type: "mancha", col: 8, row: 6, state: "broken" },
          { type: "mesa_mate", col: 15, row: 9, state: "fixed" },
        ],
      },
      {
        name: "🕯️ Sacristías y Capillas",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTT..RR..TTTTTW",
          "WTTTTTW.RR.WTTTTTW",
          "VTTTTTW.RR.WTTTTTV",
          "WWW..WW.RR.WW..WWW",
          "W.......RR.......W",
          "V.......RR.......V",
          "WWW..WW.RR.WW..WWW",
          "WTTTTTW.RR.WTTTTTW",
          "VTTTTTW.RR.WTTTTTV",
          "WTTTTT..RR..TTTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 135, type: "gotera", col: 9, row: 6, message: "💧 ¡Filtración entre las capillas!" },
        ],
        objects: [
          { type: "panel_electrico", col: 2, row: 2, state: "broken" },
          { type: "sonido", col: 15, row: 2, state: "broken" },
          { type: "banco", col: 3, row: 9, state: "broken" },
          { type: "pared_rota", col: 14, row: 9, state: "broken" },
          { type: "mancha", col: 8, row: 5, state: "broken" },
          { type: "mesa_mate", col: 1, row: 6, state: "fixed" },
        ],
      },
      {
        name: "👑 Nave Mayor de La Catedral",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTTTTAATTTTTTTW",
          "WT...RTTTTTTR...TW",
          "VT...RTTTTTTR...TV",
          "WT...RTTTTTTR...TW",
          "WT...RTTTTTTR...TW",
          "VT...RTTTTTTR...TV",
          "WT...RTTTTTTR...TW",
          "WT...RTTTTTTR...TW",
          "VT...RTTTTTTR...TV",
          "WTTTTRRRRRRRRTTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 75, type: "corte_luz", message: "⚡ ¡Apagón general en La Catedral!" },
        ],
        objects: [
          { type: "panel_electrico", col: 1, row: 1, state: "broken" },
          { type: "panel_electrico", col: 16, row: 1, state: "broken" },
          { type: "banco", col: 3, row: 4, state: "broken" },
          { type: "banco", col: 14, row: 4, state: "broken" },
          { type: "pared_rota", col: 1, row: 7, state: "broken" },
          { type: "mesa_mate", col: 16, row: 10, state: "fixed" },
        ],
      },
    ],
  }),

  buildLevel({
    id: 5,
    name: "Basílica de Guadalupe",
    subtitle: "Plaza de peregrinos, camarín y santuario",
    timeLimit: 235,
    starRatios: { three: 0.34, two: 0.16 },
    phases: [
      {
        name: "🌹 Plaza de los Peregrinos",
        theme: "exterior",
        map: [
          "WWVWWVWWDDWWVWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGGGGPPPPPPPPGGGGH",
          "HGHGGPPGGGGPPGGHGH",
          "HGGGGPPPPPPPPGGGGH",
          "HPPPPGGPPPPGGPPPPH",
          "HPPPPGGPPPPGGPPPPH",
          "HGGGGPPPPPPPPGGGGH",
          "HGHGGPPGGGGPPGGHGH",
          "HGPPPPPPPPPPPPPPGH",
          "FGGPPPPPPPPPPPPGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "pared_rota", col: 2, row: 1, state: "broken" },
          { type: "banco", col: 5, row: 4, state: "broken" },
          { type: "banco", col: 12, row: 4, state: "broken" },
          { type: "mancha", col: 8, row: 6, state: "broken" },
          { type: "mesa_mate", col: 15, row: 9, state: "fixed" },
        ],
      },
      {
        name: "🎨 Camarín y Salón Parroquial",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTW..RR..WTTTTW",
          "WTTTTW..RR..WTTTTW",
          "VTTTTW..RR..WTTTTV",
          "WTTTT...RR...TTTTW",
          "WTTTT...RR...TTTTW",
          "VTTTTW..RR..WTTTTV",
          "WTTTTW..RR..WTTTTW",
          "WW..WW..RR..WW..WW",
          "VTTTT...RR...TTTTV",
          "WTTTT...RR...TTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 145, type: "acople_sonido", message: "🔊 ¡Acople en el Salón Parroquial!" },
        ],
        objects: [
          { type: "pared_rota", col: 2, row: 2, state: "broken" },
          { type: "pared_rota", col: 15, row: 2, state: "broken" },
          { type: "sonido", col: 14, row: 6, state: "broken" },
          { type: "banco", col: 3, row: 9, state: "broken" },
          { type: "mancha", col: 15, row: 9, state: "broken" },
          { type: "mesa_mate", col: 12, row: 10, state: "fixed" },
        ],
      },
      {
        name: "✨ Santuario de Guadalupe",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTT.....AA.....TTW",
          "WT......RR......TW",
          "VT..TT..RR..TT..TV",
          "WT..TT..RR..TT..TW",
          "WT......RR......TW",
          "VT..TT..RR..TT..TV",
          "WT..TT..RR..TT..TW",
          "WT......RR......TW",
          "VT..TT..RR..TT..TV",
          "WTT.....RR.....TTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 65, type: "gotera", col: 8, row: 5, message: "💧 ¡Gotera en la alfombra del Santuario!" },
        ],
        objects: [
          { type: "panel_electrico", col: 1, row: 1, state: "broken" },
          { type: "sonido", col: 4, row: 1, state: "broken" },
          { type: "sonido", col: 13, row: 1, state: "broken" },
          { type: "banco", col: 4, row: 4, state: "broken" },
          { type: "banco", col: 13, row: 7, state: "broken" },
          { type: "mesa_mate", col: 16, row: 10, state: "fixed" },
        ],
      },
    ],
  }),

  buildLevel({
    id: 6,
    name: "Basílica de Luján",
    subtitle: "Recova exterior, galerías y gran nave",
    timeLimit: 255,
    starRatios: { three: 0.32, two: 0.14 },
    phases: [
      {
        name: "🌳 Gran Atrio y Recova Exterior",
        theme: "exterior",
        map: [
          "WWVWWVWWDDWWVWWVWW",
          "HPPPPPPPPPPPPPPPPH",
          "HGGPPGGPPPPGGPPGGH",
          "HGHPPGHPPPPHGPPHGH",
          "HPPPPPPPPPPPPPPPPH",
          "HGGPPPPGGGGPPPPGGH",
          "HGGPPPPGGGGPPPPGGH",
          "HPPPPPPPPPPPPPPPPH",
          "HGHPPGHPPPPHGPPHGH",
          "HGPPPPPPPPPPPPPPGH",
          "FGGPPPPPPPPPPPPGGF",
          "FFFFFFFFPPFFFFFFFF",
        ],
        spawns: [...OUTDOOR_SPAWNS],
        chaosEvents: [],
        objects: [
          { type: "sonido", col: 4, row: 1, state: "broken" },
          { type: "pared_rota", col: 13, row: 1, state: "broken" },
          { type: "banco", col: 4, row: 4, state: "broken" },
          { type: "banco", col: 13, row: 4, state: "broken" },
          { type: "mancha", col: 8, row: 6, state: "broken" },
          { type: "mesa_mate", col: 15, row: 9, state: "fixed" },
        ],
      },
      {
        name: "🏛️ Cripta y Galerías Técnicas",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTW..RR..WTTTTW",
          "WTTTTW..RR..WTTTTW",
          "VTTTT...RR...TTTTV",
          "WTTTT...RR...TTTTW",
          "WTTTTW..RR..WTTTTW",
          "VTTTTW..RR..WTTTTV",
          "WTTTTW..RR..WTTTTW",
          "WTTTT...RR...TTTTW",
          "VTTTT...RR...TTTTV",
          "WTTTTW..RR..WTTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 170, type: "acople_sonido", message: "🔊 ¡Rebote acústico en las galerías!" },
        ],
        objects: [
          { type: "panel_electrico", col: 2, row: 1, state: "broken" },
          { type: "panel_electrico", col: 15, row: 1, state: "broken" },
          { type: "sonido", col: 2, row: 7, state: "broken" },
          { type: "sonido", col: 15, row: 7, state: "broken" },
          { type: "mancha", col: 8, row: 4, state: "broken" },
          { type: "mesa_mate", col: 1, row: 9, state: "fixed" },
        ],
      },
      {
        name: "👑 Gran Nave Basílica",
        theme: "interior",
        map: [
          "WWVWWVWWWWWWVWWVWW",
          "WTTTTTTTAATTTTTTTW",
          "WTRRRRRRRRRRRRRRTW",
          "VTR..TTTTTTTT..RTV",
          "WTR..TTTTTTTT..RTW",
          "WTR.....RR.....RTW",
          "VTR.....RR.....RTV",
          "WTR..TTTTTTTT..RTW",
          "WTR..TTTTTTTT..RTW",
          "VTRRRRRRRRRRRRRRTV",
          "WTTTTTTTRRTTTTTTTW",
          "WWWWWWWWDDWWWWWWWW",
        ],
        spawns: [...DEFAULT_SPAWNS],
        chaosEvents: [
          { triggerAtRemaining: 95, type: "corte_luz", message: "⚡ ¡Apagón en las naves de la Basílica!" },
          { triggerAtRemaining: 50, type: "gotera", col: 9, row: 6, message: "💧 ¡Gotera de último minuto frente al altar!" },
        ],
        objects: [
          { type: "panel_electrico", col: 1, row: 1, state: "broken" },
          { type: "sonido", col: 13, row: 1, state: "broken" },
          { type: "banco", col: 5, row: 3, state: "broken" },
          { type: "banco", col: 12, row: 3, state: "broken" },
          { type: "banco", col: 5, row: 8, state: "broken" },
          { type: "banco", col: 12, row: 8, state: "broken" },
          { type: "mancha", col: 2, row: 5, state: "broken" },
          { type: "pared_rota", col: 16, row: 6, state: "broken" },
          { type: "mesa_mate", col: 1, row: 10, state: "fixed" },
          { type: "mesa_mate", col: 16, row: 10, state: "fixed" },
        ],
      },
    ],
  }),
];

export const DIFFICULTIES = {
  tranqui: { id: "tranqui", label: "🌱 Tranqui", timeMult: 1.25, speedMult: 0.85 },
  normal: { id: "normal", label: "⛪ Normal", timeMult: 1.0, speedMult: 1.0 },
  caos: { id: "caos", label: "🔥 Caos", timeMult: 0.85, speedMult: 1.18 },
};

/**
 * Tiempo límite según cantidad de jugadores y dificultad
 * (jugar solo da +15% de margen para minijuegos).
 */
export function getTimeLimit(level, playerCount = 1, difficulty = "normal") {
  const diffMult = DIFFICULTIES[difficulty]?.timeMult || 1.0;
  const soloMult = playerCount <= 1 ? 1.15 : 1.0;
  return Math.max(30, Math.round(level.timeLimit * soloMult * diffMult));
}

/**
 * Calcula las estrellas (1 a 3) de una victoria según el tiempo sobrante.
 */
export function getStarRating(level, timeRemaining, timeLimit = level.timeLimit) {
  const ratios = level.starRatios || { three: 0.45, two: 0.2 };
  const total = timeLimit > 0 ? timeLimit : level.timeLimit;
  const ratio = total > 0 ? timeRemaining / total : 0;
  if (ratio >= ratios.three) return 3;
  if (ratio >= ratios.two) return 2;
  return 1;
}

// ===================== PROGRESO, AJUSTES Y LOGROS (localStorage) =====================
const STORAGE_KEY = "brigada_servicio_progress_v1";
const SETTINGS_KEY = "brigada_settings_v1";
const STATS_KEY = "brigada_stats_v1";

function storageRef() {
  try {
    return typeof window !== "undefined" ? window.localStorage : globalThis.localStorage;
  } catch {
    return null;
  }
}

function safeReadKey(key) {
  try {
    const ls = storageRef();
    const raw = ls ? ls.getItem(key) : null;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function safeWriteKey(key, data) {
  try {
    const ls = storageRef();
    if (!ls) return false;
    ls.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** Devuelve { stars, bestTime, bestScore } de una iglesia (bestTime en segundos usados, o null). */
export function getLevelRecord(levelId) {
  const data = safeReadKey(STORAGE_KEY);
  const rec = data[String(levelId)];
  return {
    stars: rec && Number.isFinite(rec.stars) ? rec.stars : 0,
    bestTime: rec && Number.isFinite(rec.bestTime) ? rec.bestTime : null,
    bestScore: rec && Number.isFinite(rec.bestScore) ? rec.bestScore : 0,
  };
}

/** Suma total de estrellas obtenidas en todas las iglesias. */
export function getTotalStars() {
  return LEVELS.reduce((acc, lvl) => acc + getLevelRecord(lvl.id).stars, 0);
}

/**
 * Guarda el resultado de una victoria conservando el mejor registro.
 */
export function saveLevelResult(levelId, stars, timeUsed, score = 0) {
  const data = safeReadKey(STORAGE_KEY);
  const key = String(levelId);
  const prev = data[key] || { stars: 0, bestTime: null, bestScore: 0 };
  const roundedTime = Math.max(0, Math.round(timeUsed * 10) / 10);
  const cleanScore = Math.max(0, Math.round(score));

  const newBestStars = stars > (prev.stars || 0);
  const newBestTime = prev.bestTime == null || roundedTime < prev.bestTime;
  const newBestScore = cleanScore > (prev.bestScore || 0);

  const record = {
    stars: Math.max(prev.stars || 0, stars),
    bestTime: newBestTime ? roundedTime : prev.bestTime,
    bestScore: newBestScore ? cleanScore : (prev.bestScore || 0),
  };
  data[key] = record;
  safeWriteKey(STORAGE_KEY, data);

  return { record, newBestTime, newBestStars, newBestScore };
}

const DEFAULT_SETTINGS = {
  musicVolume: 0.7,
  sfxVolume: 0.85,
  difficulty: "normal",
  screenShake: true,
  touchMode: "auto",
};

export function getSettings() {
  const raw = safeReadKey(SETTINGS_KEY);
  return {
    musicVolume: Number.isFinite(raw.musicVolume) ? Math.min(1, Math.max(0, raw.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
    sfxVolume: Number.isFinite(raw.sfxVolume) ? Math.min(1, Math.max(0, raw.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
    difficulty: DIFFICULTIES[raw.difficulty] ? raw.difficulty : DEFAULT_SETTINGS.difficulty,
    screenShake: typeof raw.screenShake === "boolean" ? raw.screenShake : DEFAULT_SETTINGS.screenShake,
    touchMode: ["auto", "show", "hide"].includes(raw.touchMode) ? raw.touchMode : DEFAULT_SETTINGS.touchMode,
  };
}

export function saveSettings(partial) {
  const merged = { ...getSettings(), ...(partial || {}) };
  safeWriteKey(SETTINGS_KEY, merged);
  return merged;
}

export const ACHIEVEMENTS = [
  { id: "primer_servicio", icon: "⛪", title: "Primer Domingo", desc: "Completá tu primera iglesia a tiempo." },
  { id: "matero", icon: "🧉", title: "Alma Matera", desc: "Cebá 5 mates para la brigada." },
  { id: "especialista", icon: "⚡", title: "En mi salsa", desc: "Completá 5 tareas de tu propia especialidad." },
  { id: "luz_lista", icon: "💡", title: "Hágase la luz", desc: "Restaurá la electricidad durante un apagón." },
  { id: "velocista", icon: "⭐⭐⭐", title: "Antes del sermón", desc: "Obtené 3 estrellas en cualquier iglesia." },
  { id: "capitan_todas", icon: "👑", title: "Brigada Completa", desc: "Conseguí todas las estrellas en las 6 iglesias." },
  { id: "racha_fuego", icon: "🔥", title: "En Racha", desc: "Alcanzá un combo de equipo x3 o x4." },
  { id: "puntaje_oro", icon: "🏅", title: "Brigada de Oro", desc: "Superá los 1.500 puntos en una iglesia." },
  {
    id: "escuadron_completo",
    icon: "🤝",
    title: "Escuadrón Completo",
    desc: "Completá una iglesia con 4 o más servidores (Cata, Feli, Mati, Pili Villa, Iri) en equipo.",
  },
];

function emptyStats() {
  return {
    gamesWon: 0,
    totalFixes: 0,
    specFixes: 0,
    matesServed: 0,
    blackoutsFixed: 0,
    fullSquadWins: 0,
    bestCombo: 1,
    bestScore: 0,
    byType: {},
    unlocked: {},
  };
}

export function getStats() {
  const raw = safeReadKey(STATS_KEY);
  const base = emptyStats();
  return {
    gamesWon: Number.isFinite(raw.gamesWon) ? raw.gamesWon : base.gamesWon,
    totalFixes: Number.isFinite(raw.totalFixes) ? raw.totalFixes : base.totalFixes,
    specFixes: Number.isFinite(raw.specFixes) ? raw.specFixes : base.specFixes,
    matesServed: Number.isFinite(raw.matesServed) ? raw.matesServed : base.matesServed,
    blackoutsFixed: Number.isFinite(raw.blackoutsFixed) ? raw.blackoutsFixed : base.blackoutsFixed,
    fullSquadWins: Number.isFinite(raw.fullSquadWins) ? raw.fullSquadWins : base.fullSquadWins,
    bestCombo: Number.isFinite(raw.bestCombo) ? raw.bestCombo : base.bestCombo,
    bestScore: Number.isFinite(raw.bestScore) ? raw.bestScore : base.bestScore,
    byType: raw.byType && typeof raw.byType === "object" ? { ...raw.byType } : {},
    unlocked: raw.unlocked && typeof raw.unlocked === "object" ? { ...raw.unlocked } : {},
  };
}

export function recordStatEvent({
  type = null,
  isSpec = false,
  restoredLight = false,
  wonLevel = false,
  stars = 0,
  totalStars = null,
  maxCombo = 1,
  score = 0,
  teamSize = 1,
} = {}) {
  const st = getStats();
  if (type === "mesa_mate") {
    st.matesServed += 1;
    st.byType[type] = (st.byType[type] || 0) + 1;
  } else if (type) {
    st.totalFixes += 1;
    st.byType[type] = (st.byType[type] || 0) + 1;
    if (isSpec) st.specFixes += 1;
    if (restoredLight) st.blackoutsFixed += 1;
  }
  if (wonLevel) {
    st.gamesWon += 1;
    if (teamSize >= 4) st.fullSquadWins += 1;
  }
  if (maxCombo > st.bestCombo) st.bestCombo = maxCombo;
  if (score > st.bestScore) st.bestScore = Math.round(score);

  const allStars = totalStars != null ? totalStars : getTotalStars();
  const checks = {
    primer_servicio: st.gamesWon >= 1 || allStars >= 1,
    matero: st.matesServed >= 5,
    especialista: st.specFixes >= 5,
    luz_lista: st.blackoutsFixed >= 1,
    velocista: stars >= 3,
    capitan_todas: allStars >= LEVELS.length * 3,
    racha_fuego: st.bestCombo >= 3,
    puntaje_oro: st.bestScore >= 1500,
    escuadron_completo: st.fullSquadWins >= 1 || (wonLevel && teamSize >= 4),
  };

  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (checks[ach.id] && !st.unlocked[ach.id]) {
      st.unlocked[ach.id] = Date.now();
      newlyUnlocked.push(ach);
    }
  }

  safeWriteKey(STATS_KEY, st);
  return { stats: st, newlyUnlocked };
}

export function getBrigadeRank(totalStars = getTotalStars(), stats = getStats()) {
  if (totalStars >= LEVELS.length * 3) return { icon: "👑", title: "Leyenda del Domingo" };
  if (totalStars >= 9 || stats.totalFixes >= 25) return { icon: "⚡", title: "Capitán de Brigada" };
  if (totalStars >= 5 || stats.totalFixes >= 12) return { icon: "🛠️", title: "Maestro de Obra" };
  if (totalStars >= 2 || stats.totalFixes >= 3) return { icon: "🧹", title: "Servidor Fiel" };
  return { icon: "🌱", title: "Nuevo en el Grupo" };
}

/** Borra todo el progreso y estadísticas guardadas. */
export function resetProgress() {
  try {
    const ls = storageRef();
    if (!ls) return;
    ls.removeItem(STORAGE_KEY);
    ls.removeItem(STATS_KEY);
  } catch {
    /* sin acceso a storage */
  }
}