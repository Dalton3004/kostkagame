// 4 Iglesias (15 columnas x 11 filas = 960x704 px a 64px por tile)
// W = wall_brick | V = wall_window | A = altar | D = door
// . = floor_wood | T = floor_tile  | R = carpet_red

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

const DEFAULT_SPAWNS = [
  { col: 6, row: 9 },
  { col: 8, row: 9 },
  { col: 5, row: 9 },
  { col: 9, row: 9 },
  { col: 4, row: 9 },
  { col: 10, row: 9 },
];

// starRatios: fracción del tiempo total que debe SOBRAR para obtener 3 o 2 estrellas.
// Terminar a tiempo siempre otorga como mínimo 1 estrella.
export const LEVELS = [
  {
    id: 1,
    name: "Capilla San José",
    subtitle: "Tutorial — Preparación del domingo",
    timeLimit: 110,
    starRatios: { three: 0.5, two: 0.25 },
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
    spawns: [...DEFAULT_SPAWNS],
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
    starRatios: { three: 0.42, two: 0.2 },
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
    spawns: [...DEFAULT_SPAWNS],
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
    timeLimit: 130,
    starRatios: { three: 0.38, two: 0.18 },
    chaosEvents: [
      { triggerAtRemaining: 78, type: "corte_luz", message: "⚡ ¡Saltó la térmica! Reparar el tablero eléctrico." },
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
    spawns: [...DEFAULT_SPAWNS],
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
    timeLimit: 145,
    starRatios: { three: 0.35, two: 0.15 },
    chaosEvents: [
      { triggerAtRemaining: 100, type: "gotera", col: 4, row: 5, message: "💧 ¡Humedad en el ala izquierda!" },
      { triggerAtRemaining: 65, type: "corte_luz", message: "⚡ ¡Apagón general en la Catedral!" },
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
    spawns: [...DEFAULT_SPAWNS],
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

/**
 * Tiempo límite según cantidad de jugadores (solo da +15% de margen para minijuegos).
 */
export function getTimeLimit(level, playerCount = 1) {
  return playerCount <= 1 ? Math.round(level.timeLimit * 1.15) : level.timeLimit;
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

// ===================== PROGRESO PERSISTENTE (localStorage) =====================
const STORAGE_KEY = "brigada_servicio_progress_v1";

function safeRead() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    // Safari en modo privado o JSON corrupto: seguimos sin progreso guardado
    return {};
  }
}

function safeWrite(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** Devuelve { stars, bestTime } de una iglesia (bestTime en segundos usados, o null). */
export function getLevelRecord(levelId) {
  const data = safeRead();
  const rec = data[String(levelId)];
  return {
    stars: rec && Number.isFinite(rec.stars) ? rec.stars : 0,
    bestTime: rec && Number.isFinite(rec.bestTime) ? rec.bestTime : null,
  };
}

/** Suma total de estrellas obtenidas en todas las iglesias. */
export function getTotalStars() {
  return LEVELS.reduce((acc, lvl) => acc + getLevelRecord(lvl.id).stars, 0);
}

/**
 * Guarda el resultado de una victoria conservando el mejor registro.
 * @returns {{ record: {stars:number,bestTime:number}, newBestTime: boolean, newBestStars: boolean }}
 */
export function saveLevelResult(levelId, stars, timeUsed) {
  const data = safeRead();
  const key = String(levelId);
  const prev = data[key] || { stars: 0, bestTime: null };
  const roundedTime = Math.max(0, Math.round(timeUsed * 10) / 10);

  const newBestStars = stars > (prev.stars || 0);
  const newBestTime = prev.bestTime == null || roundedTime < prev.bestTime;

  const record = {
    stars: Math.max(prev.stars || 0, stars),
    bestTime: newBestTime ? roundedTime : prev.bestTime,
  };
  data[key] = record;
  safeWrite(data);

  return { record, newBestTime, newBestStars };
}

/** Borra todo el progreso guardado (útil para QA). */
export function resetProgress() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sin acceso a storage */
  }
}