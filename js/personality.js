// ============================================================================
// PERSONALIDAD DE PERSONAJES Y CELEBRACIÓN CON CONFETI (Fase 6)
// Frases características por personaje + sistema ligero de confeti en Canvas 2D.
// ============================================================================

export const CHARACTER_BARKS = {
  char_1: {
    name: "Cata",
    spec: ["¡Banco firme! 🔨", "¡Como nuevo! ✨", "¡Clavado al toque!"],
    skill: ["¡A fondo brigada! 🔨⚡"],
    win: ["¡Quedó impecable! 🎉", "¡Gran laburo equipo! 🙌"],
  },
  char_2: {
    name: "Feli",
    spec: ["¡Volvió la luz! ⚡", "¡Sonido 10 puntos! 🔊", "¡Cero acople! 🎛️"],
    skill: ["¡Energía al palo! ⚡"],
    win: ["¡Que arranque la reunión! 🎶", "¡Luces y sonido listos! ✨"],
  },
  char_3: {
    name: "Mati",
    spec: ["¡Brilla el piso! ✨", "¡Pared impecable! 🖌️", "¡Ni una mancha!"],
    skill: ["¡Limpieza relámpago! 🧹"],
    win: ["¡Reluciente de punta a punta! 🌟", "¡Misión cumplida! 🙌"],
  },
  char_4: {
    name: "Pili Villa",
    spec: ["¡Color perfecto! 🎨", "¡Qué prolijo! ✨", "¡Pared renovada! 🖌️"],
    skill: ["¡Pincelada maestra! 🎨"],
    win: ["¡Hermosa quedó! 💛", "¡Vamos brigada! 🎉"],
  },
  char_5: {
    name: "Iri",
    spec: ["¡Limpito y seco! 🧽", "¡Brillo total! ✨", "¡Listo el sector!"],
    skill: ["¡Súper brillo activo! ✨"],
    win: ["¡Todo listo a tiempo! 🎉", "¡Equipo de diez! 🙌"],
  },
  char_6: {
    name: "Gero Baroni",
    spec: ["¡A 80°C exactos! 🧉", "¡Unos verdes y seguimos! 🧉", "¡Espuma perfecta! ✨"],
    skill: ["¡Ronda Dorada para todos! 🧉✨"],
    win: ["¡Ahora sí, unos mates! 🧉🎉", "¡Tremenda brigada! 🙌"],
  },
  char_7: {
    name: "Pato",
    spec: ["¡Martillazo pro! 🔨", "¡Firmeza total! 💪", "¡Otro banco listo!"],
    skill: ["¡Martillazo Pro! 🔨⚡"],
    win: ["¡Vamoooos brigada! 🏆", "¡Impecable equipo! 🎉"],
  },
};

const FALLBACK_BARKS = {
  spec: ["¡Listo! ✨", "¡Arreglado! 👍"],
  skill: ["¡Habilidad activa! ⚡"],
  win: ["¡Lo logramos! 🎉"],
};

export function pickBark(charId, kind = "spec", idx = null) {
  const entry = CHARACTER_BARKS[charId] || FALLBACK_BARKS;
  const pool = entry[kind] || FALLBACK_BARKS[kind] || FALLBACK_BARKS.spec;
  if (!pool.length) return "";
  const i =
    idx != null && Number.isFinite(idx)
      ? Math.abs(Math.floor(idx)) % pool.length
      : Math.floor(Math.random() * pool.length);
  return pool[i];
}

const CONFETTI_COLORS = [
  "#facc15",
  "#4ade80",
  "#38bdf8",
  "#f472b6",
  "#fb923c",
  "#a78bfa",
  "#fef08a",
];

export class ConfettiSystem {
  constructor() {
    this.pieces = [];
  }

  get active() {
    return this.pieces.length > 0;
  }

  clear() {
    this.pieces = [];
  }

  burst(width = 1152, height = 768, count = 80) {
    for (let i = 0; i < count; i++) {
      this.pieces.push({
        x: Math.random() * width,
        y: -20 - Math.random() * height * 0.45,
        vx: (Math.random() - 0.5) * 90,
        vy: 110 + Math.random() * 140,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        swayPhase: Math.random() * Math.PI * 2,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 3.2 + Math.random() * 1.4,
      });
    }
  }

  update(dt) {
    if (!this.pieces.length) return;
    const step = Math.min(0.05, Math.max(0, dt));
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.life -= step;
      if (p.life <= 0) {
        this.pieces.splice(i, 1);
        continue;
      }
      p.swayPhase += step * 5.2;
      p.x += (p.vx + Math.sin(p.swayPhase) * 42) * step;
      p.y += p.vy * step;
      p.rot += p.vrot * step;
    }
  }

  draw(ctx) {
    if (!this.pieces.length) return;
    ctx.save();
    for (const p of this.pieces) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.restore();
    }
    ctx.restore();
  }
}
