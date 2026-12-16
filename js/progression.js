// ============================================================================
// PROGRESIÓN, COSMÉTICOS (AURAS) Y DESAFÍO DEL DÍA (Fase 4)
// 100% local/determinista, retrocompatible con localStorage existente.
// ============================================================================

import { LEVELS } from "./levels.js";

const COSMETIC_KEY = "brigada_cosmetic_v1";
const DAILY_KEY = "brigada_daily_v1";

export const AURA_CATALOG = [
  { id: "none", icon: "✨", name: "Clásico", minStars: 0, color: "#7dd3fc" },
  { id: "dorado", icon: "🌟", name: "Aura Dorada", minStars: 3, color: "#facc15" },
  { id: "mate", icon: "🧉", name: "Brisa Matera", minStars: 6, color: "#4ade80" },
  { id: "celeste", icon: "⚡", name: "Chispa Celeste", minStars: 9, color: "#38bdf8" },
  { id: "arcoiris", icon: "🌈", name: "Brigada de Honor", minStars: 12, color: "#f472b6" },
];

export const DAILY_MODIFIERS = [
  { id: "relampago", icon: "⚡", label: "Ritmo Relámpago", difficulty: "caos", bonusPts: 350 },
  { id: "clasico", icon: "⛪", label: "Servicio Ejemplar", difficulty: "normal", bonusPts: 300 },
  { id: "fuego", icon: "🔥", label: "Desafío Caos", difficulty: "caos", bonusPts: 400 },
];

export function getUnlockedAuras(totalStars = 0) {
  const s = Math.max(0, Number(totalStars) || 0);
  return AURA_CATALOG.map((a) => ({ ...a, unlocked: s >= a.minStars }));
}

export function getSelectedAura(totalStars = 0) {
  let saved = "none";
  try {
    saved = localStorage.getItem(COSMETIC_KEY) || "none";
  } catch {
    saved = "none";
  }
  const found = AURA_CATALOG.find((a) => a.id === saved);
  if (!found || (Number(totalStars) || 0) < found.minStars) return "none";
  return found.id;
}

export function saveSelectedAura(id) {
  const valid = AURA_CATALOG.some((a) => a.id === id) ? id : "none";
  try {
    localStorage.setItem(COSMETIC_KEY, valid);
  } catch {
    /* ignorar storage bloqueado */
  }
  return valid;
}

export function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyChallenge(date = new Date()) {
  const dateKey = getDateKey(date);
  const h = hashString(`brigada_daily_${dateKey}`);
  const levelIdx = h % LEVELS.length;
  const mod = DAILY_MODIFIERS[(h >>> 4) % DAILY_MODIFIERS.length];
  const level = LEVELS[levelIdx] || LEVELS[0];
  return {
    dateKey,
    levelIdx,
    levelId: level.id,
    levelName: level.name,
    difficulty: mod.difficulty,
    modifier: mod,
    completed: isDailyCompleted(dateKey),
  };
}

export function isDailyCompleted(dateKey = getDateKey()) {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return !!(data && data.done && data.done[dateKey]);
  } catch {
    return false;
  }
}

export function markDailyCompleted(dateKey = getDateKey(), score = 0) {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    const data = raw ? JSON.parse(raw) : { done: {} };
    if (!data.done || typeof data.done !== "object") data.done = {};
    const firstTime = !data.done[dateKey];
    data.done[dateKey] = Math.max(Number(data.done[dateKey]) || 0, Math.round(score || 0) || 1);
    localStorage.setItem(DAILY_KEY, JSON.stringify(data));
    return firstTime;
  } catch {
    return false;
  }
}
