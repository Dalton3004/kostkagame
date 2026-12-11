import { LEVELS } from "./levels.js";
import { OBJECT_LABELS } from "./entities.js";
import { SoundFX, InputHandler, GameEngine } from "./engine.js";

const screens = {
  menu: document.getElementById("screen-menu"),
  select: document.getElementById("screen-select"),
  game: document.getElementById("screen-game"),
};

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle("active", key === name);
  });
}

function formatTime(sec) {
  const s = Math.ceil(sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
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
  const config = await configRes.json();
  return { config, sheet: sheetImg };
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
  const soundFX = new SoundFX();
  const input = new InputHandler();
  input.bindTouchControls(
    document.getElementById("virtual-dpad"),
    document.getElementById("btn-mobile-action")
  );

  // Estado de selección
  let currentLevelIdx = 0;
  let isTwoPlayer = false;
  const charIds = Object.keys(config.characters);
  const customNames = {};
  charIds.forEach((id) => {
    customNames[id] = config.characters[id].name;
  });

  let selectedP1 = charIds[0];
  let selectedP2 = charIds[1] || charIds[0];

  // Poblar selector de nivel inicial
  const levelSelectEl = document.getElementById("start-level-select");
  LEVELS.forEach((lvl, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = `${lvl.id}. ${lvl.name}`;
    levelSelectEl.appendChild(opt);
  });
  levelSelectEl.addEventListener("change", (e) => {
    currentLevelIdx = Number(e.target.value);
  });

  // Renderizar tarjetas de personajes con preview animado
  const gridEl = document.getElementById("character-grid");
  const previewCanvases = [];

  function renderCharacterCards() {
    gridEl.innerHTML = "";
    previewCanvases.length = 0;

    charIds.forEach((cid) => {
      const cSpec = config.characters[cid];
      const card = document.createElement("div");
      card.className = "char-card";
      if (cid === selectedP1) card.classList.add("selected-p1");
      if (isTwoPlayer && cid === selectedP2) card.classList.add("selected-p2");

      if (cid === selectedP1) {
        const b1 = document.createElement("span");
        b1.className = "player-badge p1";
        b1.textContent = "J1";
        card.appendChild(b1);
      } else if (isTwoPlayer && cid === selectedP2) {
        const b2 = document.createElement("span");
        b2.className = "player-badge p2";
        b2.textContent = "J2";
        card.appendChild(b2);
      }

      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      canvas.className = "char-preview";
      previewCanvases.push({ canvas, anim: cSpec.animations.walk_down });
      card.appendChild(canvas);

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.maxLength = 14;
      nameInput.className = "char-name-input";
      nameInput.value = customNames[cid];
      nameInput.addEventListener("click", (e) => e.stopPropagation());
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

      card.addEventListener("click", () => {
        soundFX.playMate();
        if (!isTwoPlayer) {
          selectedP1 = cid;
        } else {
          if (cid === selectedP1) return;
          if (cid === selectedP2) return;
          // Alternar selección de J1 y J2 de forma intuitiva
          selectedP2 = selectedP1;
          selectedP1 = cid;
        }
        renderCharacterCards();
        updateSelectedSummary();
      });

      gridEl.appendChild(card);
    });
  }

  function updateSelectedSummary() {
    const sumEl = document.getElementById("selected-summary");
    if (!isTwoPlayer) {
      sumEl.textContent = `Jugador: ${customNames[selectedP1]} (${config.characters[selectedP1].role})`;
    } else {
      sumEl.textContent = `J1: ${customNames[selectedP1]}  •  J2: ${customNames[selectedP2]}`;
    }
  }

  // Loop de animación para las vistas previas del selector
  function animatePreviews(now) {
    previewCanvases.forEach(({ canvas, anim }) => {
      const pctx = canvas.getContext("2d");
      pctx.imageSmoothingEnabled = false;
      pctx.clearRect(0, 0, 64, 64);
      const frame = Math.floor((now / 1000) * anim.fps) % anim.frames;
      pctx.drawImage(
        sheet,
        anim.x + frame * anim.w,
        anim.y,
        anim.w,
        anim.h,
        0,
        0,
        64,
        64
      );
    });
    requestAnimationFrame(animatePreviews);
  }
  requestAnimationFrame(animatePreviews);

  // Botones de navegación y modo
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
    coopHint.classList.add("hidden");
    renderCharacterCards();
    updateSelectedSummary();
  });

  btn2p.addEventListener("click", () => {
    isTwoPlayer = true;
    btn2p.classList.add("active");
    btn1p.classList.remove("active");
    coopHint.classList.remove("hidden");
    if (selectedP2 === selectedP1) {
      selectedP2 = charIds.find((id) => id !== selectedP1) || charIds[0];
    }
    renderCharacterCards();
    updateSelectedSummary();
  });

  // UI del HUD y Modales
  const timerEl = document.getElementById("hud-timer");
  const progressEl = document.getElementById("hud-progress");
  const progressBarEl = document.getElementById("hud-progress-bar");
  const buffEl = document.getElementById("hud-buff");
  const eventBannerEl = document.getElementById("hud-event-banner");
  const modalEl = document.getElementById("modal-result");

  const uiBridge = {
    updateHUD({ timeRemaining, completed, total, hasMateBuff }) {
      timerEl.textContent = formatTime(timeRemaining);
      timerEl.classList.toggle("danger", timeRemaining <= 20);
      progressEl.textContent = `${completed} / ${total}`;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      progressBarEl.style.width = `${pct}%`;
      buffEl.classList.toggle("hidden", !hasMateBuff);
    },
    showEventBanner(msg) {
      eventBannerEl.textContent = msg;
      eventBannerEl.classList.remove("hidden");
    },
    hideEventBanner() {
      eventBannerEl.classList.add("hidden");
    },
    showResultModal({ won, stars, timeRemaining }) {
      const badge = document.getElementById("result-badge");
      const title = document.getElementById("result-title");
      const starsEl = document.getElementById("result-stars");
      const desc = document.getElementById("result-desc");
      const nextBtn = document.getElementById("btn-next-level");

      if (won) {
        badge.textContent = "¡MISIÓN CUMPLIDA!";
        badge.classList.remove("fail");
        title.textContent = `¡${LEVELS[currentLevelIdx].name} quedó impecable!`;
        starsEl.textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
        desc.textContent = `Sobraron ${timeRemaining} segundos antes de que suene la campana.`;
        nextBtn.classList.remove("hidden");
        nextBtn.textContent =
          currentLevelIdx < LEVELS.length - 1 ? "Siguiente Iglesia →" : "¡Completaste Todas! 🎉";
      } else {
        badge.textContent = "¡SONÓ LA CAMPANA!";
        badge.classList.add("fail");
        title.textContent = "¡Empezó la reunión y faltaron tareas!";
        starsEl.textContent = "☆☆☆";
        desc.textContent = "Probá usar la Mesa de Mate y aprovechar las especialidades del equipo.";
        nextBtn.classList.add("hidden");
      }

      modalEl.classList.remove("hidden");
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
      showScreen("menu");
    }
  });

  document.getElementById("btn-back-menu").addEventListener("click", () => {
    engine.stop();
    showScreen("menu");
  });

  const muteBtn = document.getElementById("btn-mute");
  muteBtn.addEventListener("click", () => {
    const isMuted = soundFX.toggleMute();
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
  });

  const touchBtn = document.getElementById("btn-toggle-touch");
  const mobileControlsEl = document.getElementById("mobile-controls");
  touchBtn.addEventListener("click", () => {
    mobileControlsEl.classList.toggle("force-show");
  });
}

init();