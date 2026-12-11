import { LEVELS, getLevelRecord, getTotalStars, saveLevelResult } from "./levels.js";
import { OBJECT_LABELS } from "./entities.js";
import { SoundFX, InputHandler, GameEngine } from "./engine.js";

const screens = {
  menu: document.getElementById("screen-menu"),
  select: document.getElementById("screen-select"),
  game: document.getElementById("screen-game"),
};

let onScreenChange = () => {};

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle("active", key === name);
  });
  document.body.dataset.screen = name;
  onScreenChange(name);
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function formatBestTime(sec) {
  if (sec == null) return "—";
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
}

function starsText(n) {
  return "⭐".repeat(n) + "☆".repeat(3 - n);
}

async function loadAssets() {
  const [configRes, sheetImg] = await Promise.all([
    fetch("./assets/sprites_config.json"),
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = "./assets/spritesheet.png";
    }),
  ]);
  if (!configRes.ok) {
    throw new Error(`No se pudo cargar sprites_config.json (${configRes.status})`);
  }
  const config = await configRes.json();
  return { config, sheet: sheetImg };
}

/** Avisa en consola (solo si algo falta) para detectar desincronías con el manifiesto. */
function validateConfig(config) {
  const required = ["idle", "walk_down", "walk_up", "walk_side", "action"];
  const problems = [];
  Object.entries(config.characters || {}).forEach(([id, c]) => {
    const missing = required.filter((a) => !c.animations || !c.animations[a]);
    if (missing.length) problems.push(`${id}: faltan animaciones ${missing.join(", ")}`);
  });
  LEVELS.forEach((lvl) => {
    lvl.objects.forEach((o) => {
      if (!config.objects || !config.objects[o.type]) problems.push(`Nivel ${lvl.id}: objeto "${o.type}" sin sprite`);
    });
  });
  if (problems.length) console.warn("[sprites_config] Revisar:\n- " + problems.join("\n- "));
}

async function init() {
  if (window.location.protocol === "file:") {
    document.getElementById("cors-warning").classList.remove("hidden");
  }

  let assets;
  try {
    assets = await loadAssets();
  } catch (err) {
    document.getElementById("cors-warning").classList.remove("hidden");
    console.error("Error cargando assets:", err);
    return;
  }

  const { config, sheet } = assets;
  validateConfig(config);

  const soundFX = new SoundFX();
  const input = new InputHandler();
  input.bindTouchControls(
    document.getElementById("virtual-dpad"),
    document.getElementById("btn-mobile-action")
  );

  let currentLevelIdx = 0;
  let isTwoPlayer = false;
  let nextSlot = 1; // en 2P: qué jugador recibe el próximo toque/click
  const charIds = Object.keys(config.characters);
  const customNames = {};
  charIds.forEach((id) => {
    customNames[id] = config.characters[id].name;
  });

  let selectedP1 = charIds[0];
  let selectedP2 = charIds[1] || charIds[0];

  // ===================== SELECTOR DE NIVEL (con récords) =====================
  const levelSelectEl = document.getElementById("start-level-select");
  const levelListEl = document.getElementById("level-list");
  const totalStarsEl = document.getElementById("total-stars");

  function setCurrentLevel(idx) {
    currentLevelIdx = idx;
    levelSelectEl.value = String(idx);
    levelListEl.querySelectorAll(".level-card").forEach((card) => {
      const active = Number(card.dataset.idx) === idx;
      card.classList.toggle("selected", active);
      card.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  function renderLevelPicker() {
    levelSelectEl.innerHTML = "";
    levelListEl.innerHTML = "";

    LEVELS.forEach((lvl, idx) => {
      const rec = getLevelRecord(lvl.id);

      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${lvl.id}. ${lvl.name} ${rec.stars ? starsText(rec.stars) : ""}`.trim();
      levelSelectEl.appendChild(opt);

      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card";
      card.dataset.idx = String(idx);
      card.setAttribute("role", "radio");
      if (!rec.stars) card.classList.add("unplayed");

      const tag = document.createElement("span");
      tag.className = "level-tag";
      tag.textContent = `IGLESIA ${lvl.id}`;

      const name = document.createElement("strong");
      name.className = "level-name";
      name.textContent = lvl.name;

      const stars = document.createElement("span");
      stars.className = "level-stars";
      stars.textContent = starsText(rec.stars);
      stars.setAttribute("aria-label", `${rec.stars} de 3 estrellas`);

      const best = document.createElement("span");
      best.className = "level-best";
      best.textContent = rec.bestTime != null ? `⏱ ${formatBestTime(rec.bestTime)}` : "Sin jugar";

      card.append(tag, name, stars, best);
      card.addEventListener("click", () => {
        soundFX.playSelect();
        setCurrentLevel(idx);
      });
      levelListEl.appendChild(card);
    });

    totalStarsEl.textContent = `⭐ ${getTotalStars()} / ${LEVELS.length * 3}`;
    setCurrentLevel(currentLevelIdx);
  }

  levelSelectEl.addEventListener("change", (e) => {
    setCurrentLevel(Number(e.target.value));
  });

  renderLevelPicker();

  // ===================== SELECTOR DE PERSONAJES =====================
  const gridEl = document.getElementById("character-grid");
  const previewCanvases = [];

  function renderCharacterCards() {
    gridEl.innerHTML = "";
    previewCanvases.length = 0;
    // El CSS adapta columnas y tamaño de tarjeta según la cantidad (1 a 6+)
    gridEl.dataset.count = String(Math.min(charIds.length, 6));

    charIds.forEach((cid) => {
      const cSpec = config.characters[cid];
      const isP1 = cid === selectedP1;
      const isP2 = isTwoPlayer && cid === selectedP2;

      const card = document.createElement("div");
      card.className = "char-card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-pressed", isP1 || isP2 ? "true" : "false");
      if (isP1) card.classList.add("selected-p1");
      if (isP2) card.classList.add("selected-p2");

      if (isP1) {
        const b1 = document.createElement("span");
        b1.className = "player-badge p1";
        b1.textContent = "J1";
        card.appendChild(b1);
      }
      if (isP2) {
        const b2 = document.createElement("span");
        b2.className = "player-badge p2";
        b2.textContent = "J2";
        card.appendChild(b2);
      }

      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      canvas.className = "char-preview";
      const pctx = canvas.getContext("2d");
      pctx.imageSmoothingEnabled = false; // después de fijar width/height (que resetea el contexto)
      const anims = cSpec.animations || {};
      const anim = isP1 || isP2 ? anims.walk_down || anims.idle : anims.idle || anims.walk_down;
      if (anim) previewCanvases.push({ pctx, anim });
      card.appendChild(canvas);

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.maxLength = 14;
      nameInput.className = "char-name-input";
      nameInput.value = customNames[cid];
      nameInput.setAttribute("aria-label", `Nombre para ${cSpec.name}`);
      nameInput.addEventListener("click", (e) => e.stopPropagation());
      nameInput.addEventListener("keydown", (e) => e.stopPropagation());
      nameInput.addEventListener("input", (e) => {
        customNames[cid] = e.target.value.trim() || cSpec.name;
        updateSelectedSummary();
      });
      card.appendChild(nameInput);

      const roleEl = document.createElement("div");
      roleEl.className = "char-role";
      roleEl.textContent = cSpec.role;
      card.appendChild(roleEl);

      const specObj = OBJECT_LABELS[cSpec.specialty];
      const bonusEl = document.createElement("div");
      bonusEl.className = "char-bonus";
      bonusEl.textContent =
        cSpec.specialty === "mesa_mate"
          ? "⚡ +40% vel. preparando Mate"
          : `⚡ +40% rápido en ${specObj ? specObj.name : cSpec.specialty}`;
      card.appendChild(bonusEl);

      const choose = () => {
        soundFX.playSelect();
        if (!isTwoPlayer) {
          selectedP1 = cid;
        } else if (nextSlot === 1) {
          if (cid === selectedP2) selectedP2 = selectedP1; // intercambio
          selectedP1 = cid;
          nextSlot = 2;
        } else {
          if (cid === selectedP1) selectedP1 = selectedP2; // intercambio
          selectedP2 = cid;
          nextSlot = 1;
        }
        renderCharacterCards();
        updateSelectedSummary();
      };
      card.addEventListener("click", choose);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        }
      });

      gridEl.appendChild(card);
    });
  }

  function updateSelectedSummary() {
    const sumEl = document.getElementById("selected-summary");
    if (!isTwoPlayer) {
      sumEl.textContent = `Jugador: ${customNames[selectedP1]} (${config.characters[selectedP1].role})`;
    } else {
      sumEl.innerHTML = "";
      const main = document.createElement("span");
      main.textContent = `J1: ${customNames[selectedP1]}  •  J2: ${customNames[selectedP2]}`;
      const hint = document.createElement("small");
      hint.className = `slot-hint slot-${nextSlot}`;
      hint.textContent = `Próximo toque elige para J${nextSlot}`;
      sumEl.append(main, hint);
    }
  }

  // Loop de previews: solo corre mientras la pantalla de selección está visible
  let previewRaf = null;
  function animatePreviews(now) {
    for (const { pctx, anim } of previewCanvases) {
      pctx.imageSmoothingEnabled = false;
      pctx.clearRect(0, 0, 64, 64);
      const frames = Math.max(1, anim.frames || 1);
      const frame = Math.floor((now / 1000) * (anim.fps || 1)) % frames;
      pctx.drawImage(
        sheet,
        anim.x + frame * anim.w,
        anim.y,
        anim.w,
        anim.h,
        Math.round((64 - Math.min(64, anim.w)) / 2),
        64 - Math.min(64, anim.h),
        Math.min(64, anim.w),
        Math.min(64, anim.h)
      );
    }
    previewRaf = requestAnimationFrame(animatePreviews);
  }

  onScreenChange = (name) => {
    if (name === "select" && !previewRaf) {
      previewRaf = requestAnimationFrame(animatePreviews);
    } else if (name !== "select" && previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
    if (name === "menu") renderLevelPicker();
  };
  document.body.dataset.screen = "menu";

  document.getElementById("btn-to-select").addEventListener("click", () => {
    soundFX.ensureContext();
    renderCharacterCards();
    updateSelectedSummary();
    showScreen("select");
  });

  document.getElementById("btn-back-home").addEventListener("click", () => {
    showScreen("menu");
  });

  const btn1p = document.getElementById("btn-mode-1p");
  const btn2p = document.getElementById("btn-mode-2p");
  const coopHint = document.getElementById("coop-hint");

  btn1p.addEventListener("click", () => {
    isTwoPlayer = false;
    btn1p.classList.add("active");
    btn2p.classList.remove("active");
    btn1p.setAttribute("aria-pressed", "true");
    btn2p.setAttribute("aria-pressed", "false");
    coopHint.classList.add("hidden");
    renderCharacterCards();
    updateSelectedSummary();
  });

  btn2p.addEventListener("click", () => {
    isTwoPlayer = true;
    nextSlot = 2;
    btn2p.classList.add("active");
    btn1p.classList.remove("active");
    btn2p.setAttribute("aria-pressed", "true");
    btn1p.setAttribute("aria-pressed", "false");
    coopHint.classList.remove("hidden");
    if (selectedP2 === selectedP1) {
      selectedP2 = charIds.find((id) => id !== selectedP1) || charIds[0];
    }
    renderCharacterCards();
    updateSelectedSummary();
  });

  // ===================== HUD Y MODALES =====================
  const timerEl = document.getElementById("hud-timer");
  const progressEl = document.getElementById("hud-progress");
  const progressBarEl = document.getElementById("hud-progress-bar");
  const buffEl = document.getElementById("hud-buff");
  const eventBannerEl = document.getElementById("hud-event-banner");
  const modalEl = document.getElementById("modal-result");
  const actionBtnEl = document.getElementById("btn-mobile-action");
  const actionLabelEl = document.getElementById("action-label");
  const mobileControlsEl = document.getElementById("mobile-controls");

  // Cache para no tocar el DOM en cada frame si nada cambió
  const hudCache = { time: "", progress: "", pct: -1, danger: null, buff: null };

  const uiBridge = {
    updateHUD({ timeRemaining, completed, total, hasMateBuff }) {
      const t = formatTime(timeRemaining);
      if (t !== hudCache.time) {
        hudCache.time = t;
        timerEl.textContent = t;
      }
      const danger = timeRemaining <= 20;
      if (danger !== hudCache.danger) {
        hudCache.danger = danger;
        timerEl.classList.toggle("danger", danger);
      }
      const prog = `${completed} / ${total}`;
      if (prog !== hudCache.progress) {
        hudCache.progress = prog;
        progressEl.textContent = prog;
      }
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      if (pct !== hudCache.pct) {
        hudCache.pct = pct;
        progressBarEl.style.width = `${pct}%`;
      }
      if (hasMateBuff !== hudCache.buff) {
        hudCache.buff = hasMateBuff;
        buffEl.classList.toggle("hidden", !hasMateBuff);
      }
    },
    pulseProgress() {
      [progressEl, progressBarEl].forEach((el) => {
        el.classList.remove("bump");
        void el.offsetWidth; // reiniciar la animación CSS
        el.classList.add("bump");
      });
    },
    setActionHint({ ready, verb }) {
      actionBtnEl.classList.toggle("ready", ready);
      actionLabelEl.textContent = ready && verb ? verb.toUpperCase() : "REPARAR";
    },
    showEventBanner(msg) {
      eventBannerEl.textContent = msg;
      eventBannerEl.classList.remove("hidden");
      eventBannerEl.classList.remove("shake-in");
      void eventBannerEl.offsetWidth;
      eventBannerEl.classList.add("shake-in");
    },
    hideEventBanner() {
      eventBannerEl.classList.add("hidden");
    },
    showResultModal({ won, stars, timeRemaining, timeUsed }) {
      const badge = document.getElementById("result-badge");
      const title = document.getElementById("result-title");
      const starsEl = document.getElementById("result-stars");
      const desc = document.getElementById("result-desc");
      const recordEl = document.getElementById("result-record");
      const nextBtn = document.getElementById("btn-next-level");
      const lvl = LEVELS[currentLevelIdx];

      if (won) {
        const { record, newBestTime, newBestStars } = saveLevelResult(lvl.id, stars, timeUsed);
        badge.textContent = "¡MISIÓN CUMPLIDA!";
        badge.classList.remove("fail");
        title.textContent = `¡${lvl.name} quedó impecable!`;
        starsEl.textContent = starsText(stars);
        desc.textContent = `Tiempo: ${formatBestTime(timeUsed)} — sobraron ${timeRemaining} s antes de la campana.`;
        const notes = [];
        if (newBestStars || newBestTime) notes.push("🏆 ¡Nuevo récord!");
        notes.push(`Mejor: ${starsText(record.stars)} · ⏱ ${formatBestTime(record.bestTime)}`);
        recordEl.textContent = notes.join("  ");
        recordEl.classList.toggle("new", newBestStars || newBestTime);
        recordEl.classList.remove("hidden");
        nextBtn.classList.remove("hidden");
        nextBtn.textContent =
          currentLevelIdx < LEVELS.length - 1 ? "Siguiente Iglesia →" : "¡Completaste Todas! 🎉";
      } else {
        const rec = getLevelRecord(lvl.id);
        badge.textContent = "¡SONÓ LA CAMPANA!";
        badge.classList.add("fail");
        title.textContent = "¡Empezó la reunión y faltaron tareas!";
        starsEl.textContent = "☆☆☆";
        desc.textContent = "Probá usar la Mesa de Mate y aprovechar las especialidades del equipo.";
        if (rec.stars) {
          recordEl.textContent = `Tu mejor marca: ${starsText(rec.stars)} · ⏱ ${formatBestTime(rec.bestTime)}`;
          recordEl.classList.remove("hidden", "new");
        } else {
          recordEl.classList.add("hidden");
        }
        nextBtn.classList.add("hidden");
      }

      modalEl.classList.remove("hidden");
      (won ? nextBtn : document.getElementById("btn-retry-level")).focus({ preventScroll: true });
    },
    hideResultModal() {
      modalEl.classList.add("hidden");
    },
  };

  const engine = new GameEngine({
    canvas: document.getElementById("game-canvas"),
    sheet,
    config,
    input,
    soundFX,
    ui: uiBridge,
  });

  function launchCurrentLevel() {
    const lvl = LEVELS[currentLevelIdx];
    document.getElementById("hud-level-tag").textContent = `IGLESIA ${lvl.id}/${LEVELS.length}`;
    document.getElementById("hud-level-name").textContent = lvl.name;

    const squad = [{ charId: selectedP1, customName: customNames[selectedP1] }];
    if (isTwoPlayer) {
      squad.push({ charId: selectedP2, customName: customNames[selectedP2] });
    }

    // Evita que ESPACIO/ENTER reactiven el botón que quedó con foco
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    input.releaseAll();
    showScreen("game");
    engine.startLevel(lvl, squad, isTwoPlayer);
  }

  document.getElementById("btn-start-game").addEventListener("click", launchCurrentLevel);
  document.getElementById("btn-retry-level").addEventListener("click", launchCurrentLevel);

  document.getElementById("btn-next-level").addEventListener("click", () => {
    if (currentLevelIdx < LEVELS.length - 1) {
      currentLevelIdx++;
      launchCurrentLevel();
    } else {
      currentLevelIdx = 0;
      engine.stop();
      uiBridge.hideResultModal();
      showScreen("menu");
    }
  });

  document.getElementById("btn-back-menu").addEventListener("click", () => {
    engine.stop();
    uiBridge.hideResultModal();
    uiBridge.hideEventBanner();
    showScreen("menu");
  });

  const muteBtn = document.getElementById("btn-mute");
  muteBtn.addEventListener("click", () => {
    const isMuted = soundFX.toggleMute();
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-pressed", isMuted ? "true" : "false");
  });

  // Mostrar/ocultar controles táctiles: funciona tanto en PC (forzar) como en celular (ocultar)
  const touchBtn = document.getElementById("btn-toggle-touch");
  const syncTouchClass = () => {
    // Se evalúa con la pantalla de juego visible o no: usamos la regla CSS del propio elemento
    const wasHidden = !screens.game.classList.contains("active");
    if (wasHidden) screens.game.classList.add("active");
    const visible = getComputedStyle(mobileControlsEl).display !== "none";
    if (wasHidden) screens.game.classList.remove("active");
    document.body.classList.toggle("touch-hidden", !visible);
    return visible;
  };
  touchBtn.addEventListener("click", () => {
    const visible = syncTouchClass();
    mobileControlsEl.classList.remove("force-show", "force-hide");
    const nowVisible = syncTouchClass();
    if (visible === nowVisible) {
      mobileControlsEl.classList.add(visible ? "force-hide" : "force-show");
    }
    syncTouchClass();
  });
  window.addEventListener("resize", syncTouchClass);
  window.addEventListener("orientationchange", syncTouchClass);
  syncTouchClass();
}

init();