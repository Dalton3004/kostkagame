// ============================================================================
// CINEMÁTICAS DE INTRODUCCIÓN Y LORE POR IGLESIA
// Diálogos animados con retratos pixel-art y voces procedurales por personaje.
// ============================================================================

export const SPEAKER_META = {
  char_1: { name: "Cata", role: "Líder y Carpintería", color: "#B87559", pitch: 520 },
  char_2: { name: "Feli", role: "Sonido y Electricidad", color: "#555943", pitch: 380 },
  char_3: { name: "Mati", role: "Pintura y Orden", color: "#73795C", pitch: 410 },
  char_4: { name: "Pili Villa", role: "Arte y Murales", color: "#8C6656", pitch: 580 },
  char_5: { name: "Iri", role: "Limpieza y Brillo", color: "#555943", pitch: 560 },
  char_6: { name: "Gero Baroni", role: "Cebador Oficial", color: "#555943", pitch: 350 },
  char_7: { name: "Pato", role: "Fuerza y Bancos", color: "#B87559", pitch: 330 },
};

export const CHURCH_STORIES = {
  1: {
    badge: "IGLESIA 1 · ORIGEN DE LA BRIGADA",
    title: "Parroquia San José",
    subtitle: "La capilla del barrio donde empezó todo",
    lines: [
      {
        charId: "char_1",
        text: "¡Bienvenidos a la Parroquia San José! Acá nació nuestra Brigada de Servicio: generaciones del barrio celebraron su fe entre estos bancos de madera.",
      },
      {
        charId: "char_2",
        text: "La reunión arranca en minutos. Primero vamos a dejar impecable el Patio y Jardín Exterior, y después pasamos a la Nave Principal.",
      },
      {
        charId: "char_6",
        text: "Si necesitan velocidad extra, pásense por la Mesa de Mate: frenen el termo en 80°C y ceben hasta la espuma para ganar +50% de velocidad.",
      },
    ],
  },
  2: {
    badge: "IGLESIA 2 · HERENCIA COLONIAL",
    title: "Nuestra Señora de los Milagros",
    subtitle: "Historia jesuítica, atrio de piedra y campanas antiguas",
    lines: [
      {
        charId: "char_4",
        text: "Llegamos a Nuestra Señora de los Milagros, una joya colonial con siglos de historia, paredes de adobe y un atrio que vio pasar a toda la ciudad.",
      },
      {
        charId: "char_3",
        text: "La humedad dejó manchas en las galerías y varias paredes necesitan una mano de pintura fresca antes de que suenen las campanas.",
      },
      {
        charId: "char_7",
        text: "Yo me encargo de los bancos flojos con mi Martillazo Pro [Q]. ¡Acuérdense de trabajar cerca para activar la Asistencia Co-op!",
      },
    ],
  },
  3: {
    badge: "IGLESIA 3 · CLAUSTROS DE PAZ",
    title: "Convento San Francisco",
    subtitle: "Patios de naranjos y pasillos centenarios",
    lines: [
      {
        charId: "char_5",
        text: "El Convento San Francisco guarda una paz única entre sus claustros y arcos antiguos, pero la tormenta de anoche dejó el patio lleno de charcos.",
      },
      {
        charId: "char_2",
        text: "¡Ojo con el tablero eléctrico viejo! Si ocurre un apagón, corran al panel eléctrico para devolver la luz a todo el convento.",
      },
      {
        charId: "char_1",
        text: "Si alternamos reparaciones entre distintos compañeros en menos de 4 segundos activamos la Cadena de Brigada. ¡Vamos con todo!",
      },
    ],
  },
  4: {
    badge: "IGLESIA 4 · GRAN CELEBRACIÓN",
    title: "La Catedral",
    subtitle: "Tres sectores monumentales para restaurar contrarreloj",
    lines: [
      {
        charId: "char_7",
        text: "¡Miren esa fachada! La Catedral es el corazón de la diócesis y hoy se llena hasta el último rincón para la fiesta patronal.",
      },
      {
        charId: "char_4",
        text: "Acá el desafío sube de nivel: tenemos 3 fases seguidas — Explanada, Nave Principal y el Altar Mayor — con mucho por restaurar.",
      },
      {
        charId: "char_6",
        text: "No se olviden de las Misiones Secundarias arriba a la izquierda y de mi Ronda Dorada [Q] para que nadie baje el ritmo.",
      },
    ],
  },
  5: {
    badge: "IGLESIA 5 · SANTUARIO DE PEREGRINOS",
    title: "Basílica de Guadalupe",
    subtitle: "Luz, cantos y devoción de toda la región",
    lines: [
      {
        charId: "char_2",
        text: "Estamos en la Basílica de Guadalupe, punto de encuentro de miles de peregrinos que llegan caminando con fe y alegría cada año.",
      },
      {
        charId: "char_5",
        text: "Puede caer un Chaparrón en el exterior o llegar los Primeros Fieles con pedidos urgentes. ¡Atentos a los carteles de evento!",
      },
      {
        charId: "char_1",
        text: "Si aciertan el centro dorado en los minijuegos meten golpe crítico (+100 pts y progreso doble). ¡Dejemos el santuario brillando!",
      },
    ],
  },
  6: {
    badge: "IGLESIA 6 · DESAFÍO FINAL",
    title: "Basílica de Luján",
    subtitle: "El gran templo neogótico de la Patrona de la Argentina",
    lines: [
      {
        charId: "char_1",
        text: "¡Llegamos a la imponente Basílica de Luján! Sus torres neogóticas reciben a millones de fieles y hoy toda la brigada tiene su prueba definitiva.",
      },
      {
        charId: "char_7",
        text: "Son 3 fases intensas: Plaza Belgrano, Nave Monumental y el Altar de la Virgen. Cada segundo y cada especialidad cuentan.",
      },
      {
        charId: "char_6",
        text: "En el último minuto suena la Hora Pico x2 con puntaje doble. ¡Pongan la pava a 80°C, usen sus poderes [Q] y hagamos historia juntos!",
      },
    ],
  },
};

export function getChurchStory(levelId = 1, fallbackTitle = "") {
  const story = CHURCH_STORIES[levelId];
  if (story) return story;
  return {
    badge: `IGLESIA ${levelId}`,
    title: fallbackTitle || "Iglesia de la Brigada",
    subtitle: "¡A restaurar cada rincón antes de la reunión!",
    lines: [
      {
        charId: "char_1",
        text: "¡Equipo listo! Restauren todos los sectores antes de que suene la campana.",
      },
    ],
  };
}

export class StoryPlayer {
  constructor({ overlay, badgeEl, titleEl, subtitleEl, speakerEl, roleEl, textEl, dotsEl, portraitCanvas, nextBtn, skipBtn, sheet, config, soundFX }) {
    this.dom = {
      overlay,
      badgeEl,
      titleEl,
      subtitleEl,
      speakerEl,
      roleEl,
      textEl,
      dotsEl,
      portraitCanvas,
      nextBtn,
      skipBtn,
    };
    this.sheet = sheet;
    this.config = config;
    this.soundFX = soundFX;
    this.active = false;
    this.story = null;
    this.lineIdx = 0;
    this.charCount = 0;
    this.typingDone = false;
    this.onFinish = null;
    this.rafId = null;
    this.lastTime = 0;
    this.blipAccum = 0;

    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.code === "Escape") {
        e.preventDefault();
        this.finish();
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        this.advance();
      }
    };

    if (nextBtn) {
      nextBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.advance();
      });
    }
    if (skipBtn) {
      skipBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.finish();
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (e) => {
        if (e.target === skipBtn) return;
        this.advance();
      });
    }
  }

  play(level, onFinish) {
    this.close();
    this.story = getChurchStory(level?.id, level?.name);
    this.lineIdx = 0;
    this.onFinish = typeof onFinish === "function" ? onFinish : null;
    this.active = true;

    const { overlay, badgeEl, titleEl, subtitleEl } = this.dom;
    if (badgeEl) badgeEl.textContent = this.story.badge;
    if (titleEl) titleEl.textContent = this.story.title;
    if (subtitleEl) subtitleEl.textContent = this.story.subtitle;
    if (overlay) overlay.classList.remove("hidden");

    this._loadLine(0);
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("keydown", this._onKeyDown);
    }

    if (typeof requestAnimationFrame === "function") {
      this.lastTime = performance.now();
      const tick = (now) => {
        if (!this.active) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this._update(dt, now);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  _loadLine(idx) {
    const line = this.story.lines[idx];
    if (!line) {
      this.finish();
      return;
    }
    this.lineIdx = idx;
    this.charCount = 0;
    this.typingDone = false;
    this.blipAccum = 0;

    const meta = SPEAKER_META[line.charId] || SPEAKER_META.char_1;
    const { speakerEl, roleEl, textEl, dotsEl, nextBtn, portraitCanvas } = this.dom;
    if (speakerEl) {
      speakerEl.textContent = meta.name;
      speakerEl.style.color = meta.color;
    }
    if (roleEl) roleEl.textContent = meta.role;
    if (textEl) textEl.textContent = "";
    if (portraitCanvas && portraitCanvas.parentElement) {
      portraitCanvas.parentElement.style.borderColor = meta.color;
      portraitCanvas.parentElement.style.boxShadow = `0 0 18px ${meta.color}44`;
    }
    if (dotsEl) {
      dotsEl.textContent = `${idx + 1} / ${this.story.lines.length}`;
    }
    if (nextBtn) {
      nextBtn.textContent =
        idx >= this.story.lines.length - 1 ? "¡A RESTAURAR! ▶" : "Siguiente →";
    }
  }

  _update(dt, now) {
    const line = this.story?.lines[this.lineIdx];
    if (!line) return;

    if (!this.typingDone) {
      const prevInt = Math.floor(this.charCount);
      this.charCount = Math.min(line.text.length, this.charCount + dt * 42);
      const curInt = Math.floor(this.charCount);
      if (curInt > prevInt) {
        if (this.dom.textEl) this.dom.textEl.textContent = line.text.slice(0, curInt);
        this.blipAccum += curInt - prevInt;
        if (this.blipAccum >= 3 && this.soundFX && !this.soundFX.muted) {
          this.blipAccum = 0;
          const meta = SPEAKER_META[line.charId] || SPEAKER_META.char_1;
          const jitter = (Math.random() - 0.5) * 35;
          this.soundFX.tone(meta.pitch + jitter, 0.032, "triangle", 0.04, 0);
        }
      }
      if (this.charCount >= line.text.length) {
        this.typingDone = true;
      }
    }

    this._drawPortrait(line.charId, now, !this.typingDone);
  }

  _drawPortrait(charId, now, talking) {
    const canvas = this.dom.portraitCanvas;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width || 96;
    const H = canvas.height || 96;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    const cConf = this.config?.characters?.[charId];
    if (!cConf || !this.sheet || !this.sheet.complete) return;
    const anim =
      (talking && cConf.animations?.walk) ||
      cConf.animations?.idle ||
      cConf.animations?.walk;
    if (!anim) return;

    const frames = Math.max(1, anim.frames || 1);
    const fps = talking ? Math.max(6, anim.fps || 6) : Math.max(2, anim.fps || 2);
    const frame = Math.floor((now / 1000) * fps) % frames;
    const bounce = talking ? -Math.round(Math.abs(Math.sin(now * 0.018)) * 5) : 0;

    const scale = Math.min((W - 12) / anim.w, (H - 12) / anim.h);
    const dw = Math.round(anim.w * scale);
    const dh = Math.round(anim.h * scale);
    const dx = Math.round((W - dw) / 2);
    const dy = Math.round(H - dh - 4 + bounce);

    ctx.drawImage(
      this.sheet,
      anim.x + frame * anim.w,
      anim.y,
      anim.w,
      anim.h,
      dx,
      dy,
      dw,
      dh
    );
  }

  advance() {
    if (!this.active || !this.story) return;
    const line = this.story.lines[this.lineIdx];
    if (line && !this.typingDone) {
      this.charCount = line.text.length;
      this.typingDone = true;
      if (this.dom.textEl) this.dom.textEl.textContent = line.text;
      return;
    }
    if (this.soundFX) this.soundFX.playSelect();
    if (this.lineIdx + 1 < this.story.lines.length) {
      this._loadLine(this.lineIdx + 1);
    } else {
      this.finish();
    }
  }

  finish() {
    const cb = this.onFinish;
    this.close();
    if (cb) cb();
  }

  close() {
    this.active = false;
    this.onFinish = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof window !== "undefined" && window.removeEventListener) {
      window.removeEventListener("keydown", this._onKeyDown);
    }
    if (this.dom.overlay) this.dom.overlay.classList.add("hidden");
  }
}
