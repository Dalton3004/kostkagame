// ============================================================================
// MINIJUEGOS DE SERVICIO: uno por tipo de objeto para dar dinamismo al reparar
// ============================================================================

const DIRS = [
  { key: "up", label: "▲", name: "Arriba" },
  { key: "down", label: "▼", name: "Abajo" },
  { key: "left", label: "◀", name: "Izquierda" },
  { key: "right", label: "▶", name: "Derecha" },
];

const TITLES = {
  banco: "¡A clavar el banco!",
  panel_electrico: "¡Reconectar los cables!",
  mancha: "¡Fregar el piso!",
  pared_rota: "¡Mano de pintura!",
  mesa_mate: "¡Cebar un buen mate!",
  sonido: "¡Calibrar la consola!",
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class MinigameManager {
  constructor(dom) {
    this.dom = dom; // { overlay, panel, title, badge, hint, stage, progressFill, cancelBtn }
    this.active = null;
    this.armed = false;
    this.stageDown = false;
    this.stageJustPressed = false;
    this.stageJustReleased = false;
    this.feedbackTimer = null;

    const stage = this.dom.stage;
    let stagePointer = null;

    stage.addEventListener("pointerdown", (e) => {
      // Si tocó un botón interno interactivo propio del minijuego, no disparamos el action global del stage
      if (e.target && e.target.closest && e.target.closest("[data-mg-btn]")) return;
      e.preventDefault();
      stagePointer = e.pointerId;
      this.stageDown = true;
      this.stageJustPressed = true;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* ignorar */
      }
    });

    const releaseStage = (e) => {
      if (stagePointer !== null && e.pointerId !== stagePointer) return;
      if (this.stageDown) this.stageJustReleased = true;
      stagePointer = null;
      this.stageDown = false;
    };
    stage.addEventListener("pointerup", releaseStage);
    stage.addEventListener("pointercancel", releaseStage);
    stage.addEventListener("lostpointercapture", releaseStage);
    stage.addEventListener("contextmenu", (e) => e.preventDefault());

    if (this.dom.cancelBtn) {
      this.dom.cancelBtn.addEventListener("click", () => {
        this.cancel();
      });
    }
  }

  get isOpen() {
    return !!this.active;
  }

  flashPanel(kind) {
    const p = this.dom.panel;
    if (!p) return;
    p.classList.remove("hit-good", "hit-bad", "hit-crit");
    void p.offsetWidth;
    p.classList.add(kind === "crit" ? "hit-crit" : kind === "good" ? "hit-good" : "hit-bad");
    clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => {
      p.classList.remove("hit-good", "hit-bad", "hit-crit");
    }, 280);
  }

  open({ type, specialist = false, mate = false, assisted = false, touch = false, speedMult = 1, practice = false, soundFX = null, onCrit = null, onProgress, onSuccess, onCancel }) {
    this.close(true);

    this.soundFX = soundFX;
    this.onCrit = onCrit || null;
    this.onProgress = onProgress;
    this.onSuccess = onSuccess;
    this.onCancel = onCancel;
    this.stageDown = false;
    this.stageJustPressed = false;
    this.stageJustReleased = false;
    // Evitar que el mismo pulso que abrió el minijuego dispare un golpe involuntario
    this.armed = false;

    const title = TITLES[type] || "¡Manos a la obra!";
    this.dom.title.textContent = title;
    if (this.dom.badge) {
      if (practice) {
        this.dom.badge.textContent = "🎓 Modo Práctica";
        this.dom.badge.className = "mg-badge spec";
      } else if (specialist) {
        this.dom.badge.textContent = assisted
          ? "⚡ Especialidad · 🤝 Asistido"
          : "⚡ Tu Especialidad (más fácil)";
        this.dom.badge.className = "mg-badge spec";
      } else if (mate) {
        this.dom.badge.textContent = assisted ? "🧉 Con Mate · 🤝 Asistido" : "🧉 Con Mate";
        this.dom.badge.className = "mg-badge mate";
      } else if (assisted) {
        this.dom.badge.textContent = "🤝 Asistencia Co-op";
        this.dom.badge.className = "mg-badge mate";
      } else {
        this.dom.badge.textContent = "🛠️ Servicio";
        this.dom.badge.className = "mg-badge";
      }
    }
    this.dom.progressFill.style.width = "0%";
    this.dom.stage.innerHTML = "";

    const effSpeed = assisted ? speedMult * 0.85 : speedMult;
    this.active = this.createGame(type, { specialist, mate: mate || assisted, assisted, touch, speedMult: effSpeed });
    this.dom.hint.textContent = this.active.hint;
    this.dom.overlay.classList.remove("hidden");
  }

  cancel() {
    if (!this.active) return;
    const cb = this.onCancel;
    this.close(true);
    if (cb) cb();
  }

  close(silent = true) {
    if (!this.active && this.dom.overlay.classList.contains("hidden")) return;
    const cb = !silent ? this.onCancel : null;
    this.active = null;
    this.onCrit = null;
    this.stageDown = false;
    this.stageJustPressed = false;
    this.stageJustReleased = false;
    this.dom.stage.innerHTML = "";
    this.dom.overlay.classList.add("hidden");
    clearTimeout(this.feedbackTimer);
    if (this.dom.panel) this.dom.panel.classList.remove("hit-good", "hit-bad", "hit-crit");
    if (cb) cb();
  }

  update(dt, inp) {
    if (!this.active) return;

    if (inp.escP) {
      this.cancel();
      return;
    }

    // Armamos en cuanto soltó el botón/tecla inicial o si manda un nuevo pulso distinto
    const rawActionDown = inp.action || this.stageDown;
    if (!this.armed) {
      if (!rawActionDown) {
        this.armed = true;
      }
    }

    const actionP = this.armed ? (inp.actionP || this.stageJustPressed) : false;
    const actionDown = this.armed ? rawActionDown : false;
    const actionR = this.armed ? (inp.actionR || this.stageJustReleased) : false;

    this.stageJustPressed = false;
    this.stageJustReleased = false;

    const merged = {
      ...inp,
      action: actionDown,
      actionP,
      actionR,
      stagePressed: this.stageDown,
    };

    const progress = clamp(this.active.update(dt, merged), 0, 1);
    this.dom.progressFill.style.width = `${Math.round(progress * 100)}%`;
    if (this.onProgress) this.onProgress(progress);

    if (progress >= 1) {
      if (this.soundFX) this.soundFX.playHit();
      const okCb = this.onSuccess;
      this.close(true);
      if (okCb) okCb();
    }
  }

  createGame(type, opts) {
    switch (type) {
      case "banco":
        return this.makeHammerGame(opts);
      case "panel_electrico":
        return this.makeSimonGame(opts);
      case "mancha":
        return this.makeScrubGame(opts);
      case "pared_rota":
        return this.makePaintGame({ ...opts, rounds: 2 });
      case "mesa_mate":
        return this.makeMateGame(opts);
      case "sonido":
        return this.makeTuneGame(opts);
      default:
        return this.makeHammerGame(opts);
    }
  }

  // --------------------------------------------------------------------------
  // 1. BANCO: Martillo rítmico (3 golpes en la zona verde)
  // --------------------------------------------------------------------------
  makeHammerGame({ specialist, mate, assisted = false, touch, speedMult = 1 }) {
    const hitsNeeded = 3;
    const zoneWidth = (specialist ? 0.3 : 0.21) + (assisted ? 0.06 : 0);
    let speed = (mate ? 1.05 : 1.25) * speedMult;
    let cursor = 0.1;
    let dir = 1;
    let hits = 0;
    let zoneCenter = 0.5;

    const wrap = document.createElement("div");
    wrap.className = "mg-hammer-wrap";

    const status = document.createElement("div");
    status.className = "mg-substatus";

    const track = document.createElement("div");
    track.className = "mg-hammer-track";

    const zone = document.createElement("div");
    zone.className = "mg-hammer-zone";

    const critEl = document.createElement("div");
    critEl.className = "mg-hammer-crit";
    zone.appendChild(critEl);

    const marker = document.createElement("div");
    marker.className = "mg-hammer-cursor";

    const tapBtn = document.createElement("button");
    tapBtn.type = "button";
    tapBtn.className = "mg-action-pill";
    tapBtn.textContent = "🔨 ¡CLAVAR!";

    track.append(zone, marker);
    wrap.append(status, track, tapBtn);
    this.dom.stage.appendChild(wrap);

    const placeZone = () => {
      const half = zoneWidth / 2;
      zone.style.left = `${(zoneCenter - half) * 100}%`;
      zone.style.width = `${zoneWidth * 100}%`;
    };
    const renderStatus = (critHit = false) => {
      const base = `Clavos: ${"🔨".repeat(hits)}${"▫️".repeat(Math.max(0, hitsNeeded - hits))} (${hits}/${hitsNeeded})`;
      status.textContent = critHit ? `⚡ ¡CLAVO PERFECTO! (x2) · ${base}` : base;
    };
    placeZone();
    renderStatus(false);

    const sfx = this.soundFX;
    const flash = (k) => this.flashPanel(k);
    const fireCrit = () => {
      if (this.onCrit) this.onCrit();
    };

    return {
      hint: touch
        ? "Tocá en la zona verde (centro dorado = ¡CRÍTICO x2!)"
        : "Presioná ESPACIO en la zona verde (centro dorado = ¡CRÍTICO x2!)",
      update(dt, inp) {
        cursor += dir * speed * dt;
        if (cursor >= 1) {
          cursor = 1;
          dir = -1;
        } else if (cursor <= 0) {
          cursor = 0;
          dir = 1;
        }
        marker.style.left = `${cursor * 100}%`;

        if (inp.actionP) {
          const half = zoneWidth / 2;
          const dist = Math.abs(cursor - zoneCenter);
          if (dist <= half + 0.015) {
            const isCrit = dist <= zoneWidth * 0.18 + 0.008;
            hits = Math.min(hitsNeeded, hits + (isCrit ? 2 : 1));
            speed *= 1.12;
            zoneCenter = 0.22 + Math.random() * 0.56;
            placeZone();
            renderStatus(isCrit);
            flash(isCrit ? "crit" : "good");
            if (isCrit) fireCrit();
            if (sfx && hits < hitsNeeded) sfx.playHit();
          } else {
            flash("bad");
            if (sfx) sfx.playMiss();
          }
        }
        return hits / hitsNeeded;
      },
    };
  }

  // --------------------------------------------------------------------------
  // 2. PANEL ELÉCTRICO: Secuencia de interruptores (Simón)
  // --------------------------------------------------------------------------
  makeSimonGame({ specialist, touch }) {
    const seqLen = specialist ? 3 : 4;
    const sequence = Array.from({ length: seqLen }, () => DIRS[Math.floor(Math.random() * DIRS.length)]);
    let step = 0;
    let queuedDir = null;

    const wrap = document.createElement("div");
    wrap.className = "mg-simon-wrap";

    const seqRow = document.createElement("div");
    seqRow.className = "mg-simon-seq";
    const chips = sequence.map((d, idx) => {
      const el = document.createElement("div");
      el.className = "mg-simon-chip" + (idx === 0 ? " current" : "");
      el.textContent = d.label;
      seqRow.appendChild(el);
      return el;
    });

    const pad = document.createElement("div");
    pad.className = "mg-simon-pad";
    DIRS.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mg-dir-btn dir-${d.key}`;
      btn.dataset.mgBtn = d.key;
      btn.textContent = d.label;
      btn.setAttribute("aria-label", d.name);
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        queuedDir = d.key;
        btn.classList.add("pressed");
        setTimeout(() => btn.classList.remove("pressed"), 120);
      });
      pad.appendChild(btn);
    });

    wrap.append(seqRow, pad);
    this.dom.stage.appendChild(wrap);

    const refreshChips = () => {
      chips.forEach((el, idx) => {
        el.classList.toggle("done", idx < step);
        el.classList.toggle("current", idx === step);
      });
    };

    const sfx = this.soundFX;
    const flash = (k) => this.flashPanel(k);

    return {
      hint: touch
        ? "Tocá las flechas en el orden indicado (o usá el D-Pad)"
        : "Repetí la secuencia con WASD, Flechas o clic en los botones",
      update(_dt, inp) {
        let dir = queuedDir;
        queuedDir = null;
        if (!dir) {
          if (inp.upP) dir = "up";
          else if (inp.downP) dir = "down";
          else if (inp.leftP) dir = "left";
          else if (inp.rightP) dir = "right";
        }
        if (dir) {
          if (dir === sequence[step].key) {
            step++;
            refreshChips();
            flash("good");
            if (sfx && step < seqLen) sfx.playHit();
          } else {
            step = 0;
            refreshChips();
            flash("bad");
            if (sfx) sfx.playMiss();
          }
        }
        return step / seqLen;
      },
    };
  }

  // --------------------------------------------------------------------------
  // 3. MANCHA: Fregado rápido alternando izquierda / derecha
  // --------------------------------------------------------------------------
  makeScrubGame({ specialist, mate, touch }) {
    const baseGain = (specialist ? 0.12 : 0.085) * (mate ? 1.15 : 1);
    let progress = 0;
    let lastSide = null;
    let spongeSide = 0; // -1 izq, 1 der
    let queuedSide = null;

    const wrap = document.createElement("div");
    wrap.className = "mg-scrub-wrap";

    const btns = document.createElement("div");
    btns.className = "mg-scrub-btns";

    const btnL = document.createElement("button");
    btnL.type = "button";
    btnL.className = "mg-scrub-btn";
    btnL.dataset.mgBtn = "left";
    btnL.textContent = "◀ Fregar";

    const sponge = document.createElement("div");
    sponge.className = "mg-sponge";
    sponge.textContent = "🧽";

    const btnR = document.createElement("button");
    btnR.type = "button";
    btnR.className = "mg-scrub-btn";
    btnR.dataset.mgBtn = "right";
    btnR.textContent = "Fregar ▶";

    btnL.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      queuedSide = "left";
    });
    btnR.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      queuedSide = "right";
    });

    btns.append(btnL, sponge, btnR);
    wrap.appendChild(btns);
    this.dom.stage.appendChild(wrap);

    const sfx = this.soundFX;

    return {
      hint: touch
        ? "Alterná rápido ◀ y ▶ (en pantalla o con el D-Pad)"
        : "Alterná rápido A / D (o ◀ / ▶) para fregar la mancha",
      update(dt, inp) {
        progress = Math.max(0, progress - 0.05 * dt);

        let side = queuedSide;
        queuedSide = null;
        if (!side) {
          if (inp.leftP) side = "left";
          else if (inp.rightP) side = "right";
          else if (inp.actionP) side = lastSide === "left" ? "right" : "left";
        }

        if (side) {
          const alternated = lastSide !== side;
          const mult = inp.actionP && !inp.leftP && !inp.rightP ? 0.6 : alternated ? 1 : 0.6;
          progress = Math.min(1, progress + baseGain * mult);
          lastSide = side;
          spongeSide = side === "left" ? -1 : 1;
          sponge.style.transform = `translateX(${spongeSide * 26}px) rotate(${spongeSide * 12}deg)`;
          btnL.classList.toggle("active", side === "left");
          btnR.classList.toggle("active", side === "right");
          if (sfx && progress < 1) sfx.playTick();
        }
        return progress;
      },
    };
  }

  // --------------------------------------------------------------------------
  // 4. PARED ROTA (pintura): mantener y soltar en la zona
  // --------------------------------------------------------------------------
  makePaintGame({ specialist, mate, assisted = false, touch, speedMult = 1, rounds = 2 }) {
    const bandWidth = (specialist ? 0.24 : 0.17) + (assisted ? 0.05 : 0);
    const fillSpeed = (mate ? 0.85 : 0.98) * speedMult;
    let round = 0;
    let charge = 0;
    let holding = false;
    let bandStart = 0.56;

    const pickBand = () => {
      bandStart = 0.48 + Math.random() * Math.max(0.05, 0.88 - bandWidth - 0.48);
    };
    pickBand();

    const wrap = document.createElement("div");
    wrap.className = "mg-paint-wrap";

    const status = document.createElement("div");
    status.className = "mg-substatus";

    const bar = document.createElement("div");
    bar.className = "mg-paint-bar";

    const fill = document.createElement("div");
    fill.className = "mg-paint-fill";

    const band = document.createElement("div");
    band.className = "mg-paint-band";

    const critEl = document.createElement("div");
    critEl.className = "mg-paint-crit";
    band.appendChild(critEl);

    const actionPill = document.createElement("div");
    actionPill.className = "mg-action-pill";
    actionPill.textContent = "🖌️ Soltar en lo dorado (centro = ¡CRÍTICO!)";

    bar.append(band, fill);
    wrap.append(status, bar, actionPill);
    this.dom.stage.appendChild(wrap);

    const refresh = (critHit = false) => {
      band.style.left = `${bandStart * 100}%`;
      band.style.width = `${bandWidth * 100}%`;
      const base = `Pasadas de rodillo: ${round} / ${rounds}`;
      status.textContent = critHit ? `⚡ ¡TRAZO PERFECTO! (x2) · ${base}` : base;
    };
    refresh(false);

    const sfx = this.soundFX;
    const flash = (k) => this.flashPanel(k);
    const fireCrit = () => {
      if (this.onCrit) this.onCrit();
    };

    return {
      hint: touch
        ? "Mantené apretado y soltá en la franja (centro dorado = ¡CRÍTICO!)"
        : "Mantené ESPACIO y soltá justo en la franja (centro dorado = ¡CRÍTICO!)",
      update(dt, inp) {
        if (inp.action) {
          holding = true;
          charge += fillSpeed * dt;
          if (charge > 1.03) {
            charge = 0;
            holding = false;
            flash("bad");
            if (sfx) sfx.playMiss();
          }
        } else if (holding || inp.actionR) {
          const c = charge;
          holding = false;
          charge = 0;
          if (c >= bandStart - 0.015 && c <= bandStart + bandWidth + 0.015) {
            const bandMid = bandStart + bandWidth * 0.5;
            const isCrit = Math.abs(c - bandMid) <= bandWidth * 0.18 + 0.008;
            round = Math.min(rounds, round + (isCrit ? 2 : 1));
            pickBand();
            refresh(isCrit);
            flash(isCrit ? "crit" : "good");
            if (isCrit) fireCrit();
            if (sfx && round < rounds) sfx.playHit();
          } else if (c > 0.03) {
            flash("bad");
            if (sfx) sfx.playMiss();
          }
        }
        fill.style.width = `${clamp(charge, 0, 1) * 100}%`;
        return round / rounds;
      },
    };
  }

  // --------------------------------------------------------------------------
  // 5. MESA DE MATE (FASE 5): Ritual de 2 pasos — Termo a 80°C + Cebado con Espuma
  // --------------------------------------------------------------------------
  makeMateGame({ specialist, mate, assisted = false, touch, speedMult = 1 }) {
    const tempZoneWidth = (specialist ? 0.28 : 0.21) + (assisted ? 0.06 : 0);
    const tempCenter = 0.5; // 80°C (escala 60°C..100°C)
    const tempSpeed = (specialist ? 0.92 : mate ? 0.98 : 1.12) * speedMult;

    const pourBandWidth = (specialist ? 0.26 : 0.21) + (assisted ? 0.05 : 0);
    const pourBandStart = 0.58;
    const pourSpeed = (specialist ? 0.88 : 1.02) * speedMult;

    let step = 0; // 0 = temperatura del termo, 1 = cebar el mate, 2 = listo
    let tempPos = 0.08;
    let tempDir = 1;
    let pourLevel = 0;
    let pouring = false;
    let btnTapped = false;

    const wrap = document.createElement("div");
    wrap.className = "mg-mate-wrap";

    const status = document.createElement("div");
    status.className = "mg-substatus";

    const grid = document.createElement("div");
    grid.className = "mg-mate-grid";

    // Columna 1: Termómetro 60°C–100°C
    const thermoBox = document.createElement("div");
    thermoBox.className = "mg-mate-thermo-box";
    const thermoLabel = document.createElement("div");
    thermoLabel.className = "mg-mate-label";
    thermoLabel.textContent = "🌡️ Termo: 63°C";

    const thermoTrack = document.createElement("div");
    thermoTrack.className = "mg-mate-thermo";
    const thermoZone = document.createElement("div");
    thermoZone.className = "mg-mate-thermo-zone";
    thermoZone.style.left = `${(tempCenter - tempZoneWidth / 2) * 100}%`;
    thermoZone.style.width = `${tempZoneWidth * 100}%`;
    const thermoCrit = document.createElement("div");
    thermoCrit.className = "mg-mate-thermo-crit";
    thermoZone.appendChild(thermoCrit);
    const thermoNeedle = document.createElement("div");
    thermoNeedle.className = "mg-mate-thermo-needle";
    thermoTrack.append(thermoZone, thermoNeedle);
    thermoBox.append(thermoLabel, thermoTrack);

    // Columna 2: Mate vertical (cebado hasta la espuma)
    const cupBox = document.createElement("div");
    cupBox.className = "mg-mate-cup-box";
    const cupLabel = document.createElement("div");
    cupLabel.className = "mg-mate-label";
    cupLabel.textContent = "🧉 Cebado";

    const cup = document.createElement("div");
    cup.className = "mg-mate-cup";
    const liquid = document.createElement("div");
    liquid.className = "mg-mate-liquid";
    const foam = document.createElement("div");
    foam.className = "mg-mate-foam";
    liquid.appendChild(foam);
    const pourBand = document.createElement("div");
    pourBand.className = "mg-mate-band";
    pourBand.style.bottom = `${pourBandStart * 100}%`;
    pourBand.style.height = `${pourBandWidth * 100}%`;
    const pourCrit = document.createElement("div");
    pourCrit.className = "mg-mate-crit";
    pourBand.appendChild(pourCrit);
    cup.append(liquid, pourBand);
    cupBox.append(cupLabel, cup);

    grid.append(thermoBox, cupBox);

    const actionPill = document.createElement("button");
    actionPill.type = "button";
    actionPill.className = "mg-action-pill";

    wrap.append(status, grid, actionPill);
    this.dom.stage.appendChild(wrap);

    const refreshUI = (critMsg = "") => {
      if (step === 0) {
        status.textContent = critMsg || "Paso 1/2 · Frená el agua en 80°C (zona verde)";
        actionPill.textContent = "🌡️ ¡CORTAR A 80°C!";
      } else if (step === 1) {
        status.textContent = critMsg || "Paso 2/2 · Mantené para cebar y soltá en la espuma";
        actionPill.textContent = "🧉 MANTENER Y SOLTAR";
      } else {
        status.textContent = critMsg || "🧉 ¡Mate listo para la brigada!";
        actionPill.textContent = "✅ ¡LISTO!";
      }
    };
    refreshUI();

    actionPill.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (step === 0) btnTapped = true;
      else if (step === 1) pouring = true;
    });
    const stopPour = () => {
      if (step === 1 && pouring) {
        btnTapped = true;
      }
    };
    actionPill.addEventListener("pointerup", stopPour);
    actionPill.addEventListener("pointercancel", stopPour);

    const sfx = this.soundFX;
    const flash = (k) => this.flashPanel(k);
    const fireCrit = () => {
      if (this.onCrit) this.onCrit();
    };

    return {
      hint: touch
        ? "1) Tocá en 80°C · 2) Mantené y soltá en la franja verde (centro dorado = ¡CRÍTICO!)"
        : "1) ESPACIO en 80°C · 2) Mantené ESPACIO para cebar y soltá en la espuma",
      update(dt, inp) {
        if (step === 0) {
          tempPos += tempDir * tempSpeed * dt;
          if (tempPos >= 0.96) {
            tempPos = 0.96;
            tempDir = -1;
          } else if (tempPos <= 0.04) {
            tempPos = 0.04;
            tempDir = 1;
          }
          const deg = Math.round(60 + tempPos * 40);
          thermoLabel.textContent = `🌡️ Termo: ${deg}°C`;
          thermoNeedle.style.left = `${tempPos * 100}%`;

          const hit = inp.actionP || btnTapped;
          btnTapped = false;
          if (hit) {
            const dist = Math.abs(tempPos - tempCenter);
            if (dist <= tempZoneWidth / 2 + 0.015) {
              const isCrit = dist <= tempZoneWidth * 0.18 + 0.008;
              if (isCrit && specialist) {
                step = 2;
                pourLevel = pourBandStart + pourBandWidth * 0.5;
                liquid.style.height = `${pourLevel * 100}%`;
                refreshUI("⚡ ¡CEBADO MAESTRO 80°C! (x2)");
                flash("crit");
                fireCrit();
                return 1;
              }
              step = 1;
              thermoLabel.textContent = `🌡️ Termo: ${deg}°C ✓`;
              refreshUI(isCrit ? "⚡ ¡80°C PERFECTO! · Ahora cebá el mate" : "");
              flash(isCrit ? "crit" : "good");
              if (isCrit) fireCrit();
              if (sfx) sfx.playHit();
            } else {
              flash("bad");
              if (sfx) sfx.playMiss();
            }
          }
          return 0.12;
        }

        if (step === 1) {
          const isHolding = inp.action || pouring;
          const released = (pouring && !inp.action && btnTapped) || inp.actionR;
          if (isHolding && !released) {
            pouring = true;
            pourLevel += pourSpeed * dt;
            if (pourLevel > 1.03) {
              pourLevel = 0;
              pouring = false;
              btnTapped = false;
              flash("bad");
              if (sfx) sfx.playMiss();
            }
          } else if (pouring || released) {
            const lvl = pourLevel;
            pouring = false;
            btnTapped = false;
            pourLevel = 0;
            if (lvl >= pourBandStart - 0.018 && lvl <= pourBandStart + pourBandWidth + 0.018) {
              const mid = pourBandStart + pourBandWidth * 0.5;
              const isCrit = Math.abs(lvl - mid) <= pourBandWidth * 0.18 + 0.008;
              step = 2;
              liquid.style.height = `${clamp(lvl, 0, 1) * 100}%`;
              refreshUI(isCrit ? "⚡ ¡MATE PERFECTO! (+Bonus)" : "🧉 ¡Mate a punto!");
              flash(isCrit ? "crit" : "good");
              if (isCrit) fireCrit();
              return 1;
            } else if (lvl > 0.03) {
              flash("bad");
              if (sfx) sfx.playMiss();
            }
          }
          liquid.style.height = `${clamp(pourLevel, 0, 1) * 100}%`;
          return 0.5 + clamp(pourLevel, 0, 1) * 0.45;
        }

        return 1;
      },
    };
  }

  // --------------------------------------------------------------------------
  // 6. SONIDO: Sintonía de consola (mantener la aguja centrada)
  // --------------------------------------------------------------------------
  makeTuneGame({ specialist, mate, assisted = false, touch, speedMult = 1 }) {
    const tolerance = (specialist ? 0.16 : 0.115) + (assisted ? 0.03 : 0);
    const holdNeeded = specialist ? 1.4 : 1.9;
    const driftSpeed = (mate ? 0.55 : 0.72) * speedMult;
    let needle = 0.5 + (Math.random() < 0.5 ? -0.18 : 0.18);
    let heldTime = 0;
    let t = Math.random() * 6;
    let pushDir = 0;

    const wrap = document.createElement("div");
    wrap.className = "mg-tune-wrap";

    const status = document.createElement("div");
    status.className = "mg-substatus";

    const track = document.createElement("div");
    track.className = "mg-tune-track";

    const zone = document.createElement("div");
    zone.className = "mg-tune-zone";
    zone.style.left = `${(0.5 - tolerance) * 100}%`;
    zone.style.width = `${tolerance * 2 * 100}%`;

    const critEl = document.createElement("div");
    critEl.className = "mg-tune-crit";
    zone.appendChild(critEl);

    const pin = document.createElement("div");
    pin.className = "mg-tune-needle";

    const btns = document.createElement("div");
    btns.className = "mg-tune-btns";

    const mkPush = (label, dirVal) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mg-scrub-btn";
      b.dataset.mgBtn = dirVal < 0 ? "left" : "right";
      b.textContent = label;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        pushDir = dirVal;
        b.classList.add("active");
      });
      const stop = () => {
        if (pushDir === dirVal) pushDir = 0;
        b.classList.remove("active");
      };
      b.addEventListener("pointerup", stop);
      b.addEventListener("pointercancel", stop);
      b.addEventListener("pointerleave", stop);
      return b;
    };

    btns.append(mkPush("◀ Bajar", -1), mkPush("Subir ▶", 1));
    track.append(zone, pin);
    wrap.append(status, track, btns);
    this.dom.stage.appendChild(wrap);

    const fireCrit = () => {
      if (this.onCrit) this.onCrit();
    };
    let tuneCritFired = false;

    return {
      hint: touch
        ? "Mantené la aguja en la zona azul (centro dorado = ¡x1.5!)"
        : "Centrá la aguja con A / D (centro dorado = ¡x1.5!)",
      update(dt, inp) {
        t += dt;
        // Deriva orgánica suave que intenta sacar la aguja del centro
        const drift = (Math.sin(t * 2.1) * 0.6 + Math.cos(t * 3.7) * 0.4) * driftSpeed;
        let control = pushDir;
        if (inp.left) control -= 1;
        if (inp.right) control += 1;
        if (control === 0 && inp.action) {
          // Si mantiene ESPACIO/🛠️, empuja suavemente hacia el centro
          control = needle > 0.5 ? -0.9 : 0.9;
        }

        needle = clamp(needle + (drift + control * 1.15) * dt, 0.03, 0.97);
        const distCenter = Math.abs(needle - 0.5);
        const inZone = distCenter <= tolerance;
        const inCrit = distCenter <= tolerance * 0.35;
        if (inZone) {
          heldTime = Math.min(holdNeeded, heldTime + dt * (inCrit ? 1.5 : 1.0));
          if (inCrit && !tuneCritFired && heldTime >= holdNeeded * 0.7) {
            tuneCritFired = true;
            fireCrit();
          }
        } else {
          heldTime = Math.max(0, heldTime - dt * 0.35);
        }

        pin.style.left = `${needle * 100}%`;
        track.classList.toggle("locked", inZone);
        status.textContent = inCrit
          ? "⚡ ¡Frecuencia Perfecta! (x1.5)"
          : inZone
            ? "🔊 ¡Señal estable! Mantenela ahí"
            : "📡 Buscando frecuencia...";
        return heldTime / holdNeeded;
      },
    };
  }
}
