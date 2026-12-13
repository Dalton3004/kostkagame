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
  {
    id: 5,
    name: "Parroquia del Barrio",
    subtitle: "Acople de sonido y pasillos laterales",
    timeLimit: 135,
    starRatios: { three: 0.38, two: 0.18 },
    chaosEvents: [
      { triggerAtRemaining: 90, type: "acople_sonido", message: "🔊 ¡Acople en los parlantes! Calibrar el equipo de sonido." },
      { triggerAtRemaining: 52, type: "gotera", col: 7, row: 5, message: "💧 ¡Filtración en la alfombra central!" },
    ],
    map: [
      "WWVWWVWWVWWVWWW",
      "WTT....A....TTW",
      "WT.....R.....TW",
      "VT..TT.R.TT..TV",
      "WT..TT.R.TT..TW",
      "WT.....R.....TW",
      "VT..TT.R.TT..TV",
      "WT..TT.R.TT..TW",
      "WT.....R.....TW",
      "WTT....R....TTW",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [...DEFAULT_SPAWNS],
    objects: [
      { type: "panel_electrico", col: 1, row: 1, state: "broken" },
      { type: "sonido", col: 4, row: 1, state: "broken" },
      { type: "sonido", col: 10, row: 1, state: "broken" },
      { type: "banco", col: 4, row: 3, state: "broken" },
      { type: "banco", col: 10, row: 3, state: "broken" },
      { type: "banco", col: 4, row: 7, state: "broken" },
      { type: "mancha", col: 7, row: 3, state: "broken" },
      { type: "mancha", col: 10, row: 6, state: "broken" },
      { type: "pared_rota", col: 1, row: 5, state: "broken" },
      { type: "pared_rota", col: 13, row: 5, state: "broken" },
      { type: "mesa_mate", col: 13, row: 9, state: "fixed" },
    ],
  },
  {
    id: 6,
    name: "Gran Basílica",
    subtitle: "Desafío Maestro — Doble ronda y apagón",
    timeLimit: 155,
    starRatios: { three: 0.35, two: 0.15 },
    chaosEvents: [
      { triggerAtRemaining: 112, type: "acople_sonido", message: "🔊 ¡Rebote acústico en la Basílica! Revisar consolas." },
      { triggerAtRemaining: 76, type: "corte_luz", message: "⚡ ¡Apagón en las naves de la Basílica!" },
      { triggerAtRemaining: 40, type: "gotera", col: 7, row: 6, message: "💧 ¡Gotera de último minuto frente al altar!" },
    ],
    map: [
      "WWVWWVWWVWWVWWW",
      "WTTTTTTATTTTTTW",
      "WTRRRRRRRRRRRTW",
      "VTR..TTTTT..RTV",
      "WTR..TTTTT..RTW",
      "WTR....R....RTW",
      "VTR..TTTTT..RTV",
      "WTR..TTTTT..RTW",
      "WTRRRRRRRRRRRTW",
      "WTTTTTTRTTTTTTW",
      "WWWWWWWDWWWWWWW",
    ],
    spawns: [...DEFAULT_SPAWNS],
    objects: [
      { type: "panel_electrico", col: 1, row: 1, state: "broken" },
      { type: "panel_electrico", col: 13, row: 1, state: "broken" },
      { type: "sonido", col: 5, row: 1, state: "broken" },
      { type: "sonido", col: 9, row: 1, state: "broken" },
      { type: "banco", col: 5, row: 3, state: "broken" },
      { type: "banco", col: 9, row: 3, state: "broken" },
      { type: "banco", col: 5, row: 7, state: "broken" },
      { type: "banco", col: 9, row: 7, state: "broken" },
      { type: "mancha", col: 2, row: 5, state: "broken" },
      { type: "mancha", col: 12, row: 5, state: "broken" },
      { type: "pared_rota", col: 1, row: 4, state: "broken" },
      { type: "pared_rota", col: 13, row: 6, state: "broken" },
      { type: "mesa_mate", col: 1, row: 9, state: "fixed" },
      { type: "mesa_mate", col: 13, row: 9, state: "fixed" },
    ],
  },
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
];

function emptyStats() {
  return {
    gamesWon: 0,
    totalFixes: 0,
    specFixes: 0,
    matesServed: 0,
    blackoutsFixed: 0,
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