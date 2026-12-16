// ============================================================================
// MISIONES SECUNDARIAS POR PARTIDA (Fase 1)
// Módulo ligero, determinista/compacto para sincronización Host -> Clientes.
// ============================================================================

export const MISSION_CATALOG = {
  spec_fixes: {
    id: "spec_fixes",
    icon: "⚡",
    label: "Especialistas",
    desc: "Completá 2 tareas con especialista",
    target: 2,
    reward: 250,
    group: "action",
  },
  skill_uses: {
    id: "skill_uses",
    icon: "✨",
    label: "Poder [Q]",
    desc: "Activá habilidades [Q] 2 veces",
    target: 2,
    reward: 250,
    group: "action",
  },
  crit_hits: {
    id: "crit_hits",
    icon: "🎯",
    label: "Golpe Perfecto",
    desc: "Acertá 1 crítico dorado",
    target: 1,
    reward: 250,
    group: "action",
  },
  combo_reach: {
    id: "combo_reach",
    icon: "🔥",
    label: "Racha x3",
    desc: "Alcanzá un combo de equipo x3",
    target: 3,
    reward: 250,
    group: "team",
  },
  mate_rounds: {
    id: "mate_rounds",
    icon: "🧉",
    label: "Ronda Matera",
    desc: "Cebá mate o usá Ronda Dorada",
    target: 1,
    reward: 200,
    group: "team",
  },
  fast_fixes: {
    id: "fast_fixes",
    icon: "🛠️",
    label: "Manos a la Obra",
    desc: "Completá 4 reparaciones",
    target: 4,
    reward: 200,
    group: "team",
  },
};

const ACTION_IDS = ["spec_fixes", "skill_uses", "crit_hits"];
const TEAM_IDS = ["combo_reach", "mate_rounds", "fast_fixes"];

function makeMissionInstance(id, progress = 0, done = false) {
  const def = MISSION_CATALOG[id];
  if (!def) return null;
  const p = Math.max(0, Math.min(def.target, Math.floor(Number(progress) || 0)));
  return {
    id: def.id,
    icon: def.icon,
    label: def.label,
    desc: def.desc,
    target: def.target,
    reward: def.reward,
    progress: done ? def.target : p,
    done: !!done || p >= def.target,
  };
}

export function createLevelMissions(levelId = 1, seed = null) {
  const s = seed != null ? Math.abs(Math.floor(Number(seed))) : Math.floor(Math.random() * 1000);
  const base = Math.max(0, (Number(levelId) || 1) - 1) + s;
  const firstId = ACTION_IDS[base % ACTION_IDS.length];
  const secondId = TEAM_IDS[(base + Math.floor(base / 3)) % TEAM_IDS.length];
  return [makeMissionInstance(firstId), makeMissionInstance(secondId)].filter(Boolean);
}

export class MissionTracker {
  constructor(levelId = 1, seed = null) {
    this.list = createLevelMissions(levelId, seed);
  }

  /** Registra un evento de gameplay y devuelve las misiones recién completadas. */
  record(type, value = 1) {
    const completedNow = [];
    for (const m of this.list) {
      if (m.done) continue;
      let changed = false;
      if (type === "fix" && m.id === "fast_fixes") {
        m.progress = Math.min(m.target, m.progress + Math.max(1, Number(value) || 1));
        changed = true;
      } else if (type === "spec_fix" && m.id === "spec_fixes") {
        m.progress = Math.min(m.target, m.progress + Math.max(1, Number(value) || 1));
        changed = true;
      } else if (type === "skill" && m.id === "skill_uses") {
        m.progress = Math.min(m.target, m.progress + Math.max(1, Number(value) || 1));
        changed = true;
      } else if (type === "crit" && m.id === "crit_hits") {
        m.progress = Math.min(m.target, m.progress + Math.max(1, Number(value) || 1));
        changed = true;
      } else if (type === "mate" && m.id === "mate_rounds") {
        m.progress = Math.min(m.target, m.progress + Math.max(1, Number(value) || 1));
        changed = true;
      } else if (type === "combo" && m.id === "combo_reach") {
        const c = Math.max(0, Math.floor(Number(value) || 0));
        if (c > m.progress) {
          m.progress = Math.min(m.target, c);
          changed = true;
        }
      }
      if (changed && m.progress >= m.target) {
        m.done = true;
        completedNow.push(m);
      }
    }
    return completedNow;
  }

  /** Serialización compacta para broadcastState() (ahorra ancho de banda en Cloud). */
  serialize() {
    return this.list.map((m) => [m.id, m.progress, m.done ? 1 : 0]);
  }

  /** Aplica snapshot del Host y devuelve misiones recién completadas en el cliente. */
  applyRemote(raw) {
    if (!Array.isArray(raw) || !raw.length) return [];
    const prevDone = new Set(this.list.filter((m) => m.done).map((m) => m.id));
    const next = [];
    const newlyDone = [];
    for (const item of raw) {
      if (!Array.isArray(item)) continue;
      const [id, progress, doneFlag] = item;
      const inst = makeMissionInstance(id, progress, !!doneFlag);
      if (!inst) continue;
      next.push(inst);
      if (inst.done && !prevDone.has(inst.id)) newlyDone.push(inst);
    }
    if (next.length) this.list = next;
    return newlyDone;
  }

  getList() {
    return this.list.map((m) => ({
      id: m.id,
      icon: m.icon,
      label: m.label,
      desc: m.desc,
      progress: m.progress,
      target: m.target,
      done: m.done,
      reward: m.reward,
    }));
  }

  getCompletedCount() {
    return this.list.filter((m) => m.done).length;
  }
}
