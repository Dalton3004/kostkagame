// ============================================================================
// DIRECTOR DE EVENTOS DINÁMICOS DE IGLESIA (Fase 2)
// Gestiona lluvia exterior, pedidos en cadena y Hora Pico (x2 pts).
// Autoritativo en Host y sincronizado de forma compacta a los clientes.
// ============================================================================

export const DYNAMIC_EVENTS = {
  lluvia: {
    id: "lluvia",
    icon: "🌧️",
    label: "Chaparrón",
    banner: "🌧️ ¡Chaparrón en el patio! Limpiá manchas (+50 pts extra)",
    duration: 16,
    color: "#38bdf8",
  },
  visita_parroco: {
    id: "visita_parroco",
    icon: "⛪",
    label: "Primeros Fieles",
    banner: "⛪ ¡Llegaron los primeros fieles! 2 tareas urgentes en cadena",
    duration: 18,
    color: "#fb923c",
  },
  hora_pico: {
    id: "hora_pico",
    icon: "🔔",
    label: "HORA PICO x2",
    banner: "🔔 ¡ÚLTIMO MINUTO — HORA PICO! Doble puntaje en reparaciones",
    duration: 40,
    color: "#facc15",
  },
};

export class EventDirector {
  constructor() {
    this.activeId = null; // "lluvia" | "visita_parroco" | null
    this.activeTimer = 0;
    this.rushActive = false;
    this.nextEventTimer = 15;
    this.phaseFired = new Set();
    // Gotas pre-alocadas para cero garbage collection por frame
    this.rainDrops = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 97) % 1152),
      y: ((i * 73) % 768),
      len: 10 + (i % 4) * 3,
      speed: 420 + (i % 5) * 45,
    }));
  }

  resetForPhase(phaseIdx = 0) {
    if (this.activeId === "lluvia") {
      this.activeId = null;
      this.activeTimer = 0;
    }
    this.nextEventTimer = phaseIdx === 0 ? 15 : 13;
  }

  /**
   * Actualiza timers en el Host y devuelve eventos recién activados
   * ({ id, meta }) para que GameEngine aplique efectos/sonido/banner.
   */
  updateHost(dt, { timeRemaining, timeLimit, phaseIdx, phaseTheme, brokenCount }) {
    const triggered = [];

    if (this.activeTimer > 0) {
      this.activeTimer = Math.max(0, this.activeTimer - dt);
      if (this.activeTimer <= 0) {
        this.activeId = null;
      }
    }

    // 1. Hora Pico cuando queda <= 35s (o <= 30% del tiempo) y aún faltan tareas
    const rushThreshold = Math.min(35, Math.max(22, Math.round((timeLimit || 120) * 0.3)));
    if (!this.rushActive && brokenCount > 0 && timeRemaining > 0 && timeRemaining <= rushThreshold) {
      this.rushActive = true;
      triggered.push({ id: "hora_pico", meta: DYNAMIC_EVENTS.hora_pico });
    }

    // 2. Evento dinámico de sector (1 vez por fase, sin pisar otro activo)
    if (!this.activeId && brokenCount >= 2 && timeRemaining > 18) {
      this.nextEventTimer -= dt;
      if (this.nextEventTimer <= 0) {
        const key = `${phaseIdx}:${phaseTheme}`;
        if (!this.phaseFired.has(key)) {
          const chosen = phaseTheme === "exterior" ? "lluvia" : "visita_parroco";
          this.phaseFired.add(key);
          this.activeId = chosen;
          this.activeTimer = DYNAMIC_EVENTS[chosen].duration;
          this.nextEventTimer = 24;
          triggered.push({ id: chosen, meta: DYNAMIC_EVENTS[chosen] });
        } else {
          this.nextEventTimer = 20;
        }
      }
    }

    return triggered;
  }

  /** Actualiza solo animaciones visuales en clientes no-host. */
  updateClient(dt) {
    if (this.activeTimer > 0) {
      this.activeTimer = Math.max(0, this.activeTimer - dt);
      if (this.activeTimer <= 0) this.activeId = null;
    }
  }

  /** Activa manualmente un evento (útil para tests o eventos especiales). */
  trigger(id) {
    const meta = DYNAMIC_EVENTS[id];
    if (!meta) return null;
    if (id === "hora_pico") {
      this.rushActive = true;
      return { id, meta };
    }
    this.activeId = id;
    this.activeTimer = meta.duration;
    return { id, meta };
  }

  getScoreMultiplier() {
    return this.rushActive ? 2 : 1;
  }

  getRainBonus(objType) {
    return this.activeId === "lluvia" && objType === "mancha" ? 50 : 0;
  }

  getHudBadge() {
    if (this.activeId && this.activeTimer > 0) {
      const m = DYNAMIC_EVENTS[this.activeId];
      return {
        id: m.id,
        icon: m.icon,
        label: m.label,
        secs: Math.ceil(this.activeTimer),
        rush: this.rushActive,
        color: m.color,
      };
    }
    if (this.rushActive) {
      const m = DYNAMIC_EVENTS.hora_pico;
      return {
        id: m.id,
        icon: m.icon,
        label: m.label,
        secs: null,
        rush: true,
        color: m.color,
      };
    }
    return null;
  }

  serialize() {
    return {
      k: this.activeId || "",
      t: Math.round(this.activeTimer * 10) / 10,
      hp: this.rushActive ? 1 : 0,
    };
  }

  applyRemote(raw) {
    if (!raw || typeof raw !== "object") return [];
    const newlyTriggered = [];
    const nextId = raw.k && DYNAMIC_EVENTS[raw.k] ? raw.k : null;
    const nextRush = !!raw.hp;
    if (nextId && nextId !== this.activeId) {
      newlyTriggered.push({ id: nextId, meta: DYNAMIC_EVENTS[nextId] });
    }
    if (nextRush && !this.rushActive) {
      newlyTriggered.push({ id: "hora_pico", meta: DYNAMIC_EVENTS.hora_pico });
    }
    this.activeId = nextId;
    this.activeTimer = nextId ? Math.max(0, Number(raw.t) || 0) : 0;
    this.rushActive = nextRush;
    return newlyTriggered;
  }

  drawOverlay(ctx, W, H, time) {
    // 1. Lluvia exterior diagonal ligera
    if (this.activeId === "lluvia" && this.activeTimer > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(30, 58, 138, 0.14)";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(186, 230, 253, 0.48)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        const y = (d.y + time * d.speed) % (H + 24) - 12;
        const x = ((d.x - time * 95) % W + W) % W;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + d.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Borde dorado pulsante durante Hora Pico (x2 pts)
    if (this.rushActive) {
      const pulse = 0.22 + 0.16 * Math.sin(time * 7);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
      ctx.restore();
    }
  }
}
