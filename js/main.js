import { LEVELS, getLevelRecord, getTotalStars, saveLevelResult } from "./levels.js";
import { OBJECT_LABELS, PLAYER_COLORS } from "./entities.js";
import { SoundFX, InputHandler, GameEngine } from "./engine.js";
import { MinigameManager } from "./minigames.js";
import {
  MAX_PLAYERS,
  LocalSession,
  OnlineSession,
  buildInviteLink,
  readInviteCode,
  clearInviteFromUrl,
} from "./net.js";

const NAME_STORAGE_KEY = "brigada_player_name_v1";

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

function readSavedName() {
  try {
    return window.localStorage.getItem(NAME_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function savePlayerName(name) {
  try {
    window.localStorage.setItem(NAME_STORAGE_KEY, name);
  } catch {
    /* ignorar */
  }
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

  const minigames = new MinigameManager({
    overlay: document.getElementById("minigame-overlay"),
    panel: document.getElementById("mg-panel"),
    badge: document.getElementById("mg-badge"),
    title: document.getElementById("mg-title"),
    hint: document.getElementById("mg-hint"),
    stage: document.getElementById("mg-stage"),
    progressFill: document.getElementById("mg-progress-fill"),
    cancelBtn: document.getElementById("mg-cancel"),
  });

  const charIds = Object.keys(config.characters);
  let currentLevelIdx = 0;
  let session = null;
  let connecting = false;
  let prevMemberIds = new Set();

  // ===================== TOAST GLOBAL =====================
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(msg, ms = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), ms);
  }

  // ===================== NOMBRE DE JUGADOR E INVITACIÓN =====================
  const playerNameEl = document.getElementById("player-name");
  playerNameEl.value = readSavedName() || config.characters[charIds[0]]?.name || "Lucas";
  playerNameEl.addEventListener("input", () => {
    const val = playerNameEl.value.trim();
    if (val) savePlayerName(val);
  });

  function getMyName() {
    const clean = playerNameEl.value.trim().slice(0, 14);
    if (clean) {
      savePlayerName(clean);
      return clean;
    }
    return config.characters[charIds[0]]?.name || "Servidor";
  }

  const joinCodeEl = document.getElementById("join-code");
  const netStatusEl = document.getElementById("net-status");
  const inviteBannerEl = document.getElementById("invite-banner");
  const inviteBannerCodeEl = document.getElementById("invite-banner-code");
  const btnJoinInvite = document.getElementById("btn-join-invite");

  function setNetStatus(msg = "") {
    netStatusEl.textContent = msg;
    netStatusEl.classList.toggle("hidden", !msg);
  }

  joinCodeEl.addEventListener("input", () => {
    joinCodeEl.value = joinCodeEl.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  });

  const inviteFromUrl = readInviteCode();
  if (inviteFromUrl) {
    joinCodeEl.value = inviteFromUrl;
    inviteBannerCodeEl.textContent = inviteFromUrl;
    inviteBannerEl.classList.remove("hidden");
  }

  // ===================== SELECTOR DE NIVEL (con récords) =====================
  const levelSelectEl = document.getElementById("start-level-select");
  const lobbyLevelSelectEl = document.getElementById("lobby-level-select");
  const levelListEl = document.getElementById("level-list");
  const totalStarsEl = document.getElementById("total-stars");

  function setCurrentLevel(idx) {
    currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    levelSelectEl.value = String(currentLevelIdx);
    lobbyLevelSelectEl.value = String(currentLevelIdx);
    levelListEl.querySelectorAll(".level-card").forEach((card) => {
      const active = Number(card.dataset.idx) === currentLevelIdx;
      card.classList.toggle("selected", active);
      card.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  function renderLevelPicker() {
    levelSelectEl.innerHTML = "";
    lobbyLevelSelectEl.innerHTML = "";
    levelListEl.innerHTML = "";

    LEVELS.forEach((lvl, idx) => {
      const rec = getLevelRecord(lvl.id);

      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${lvl.id}. ${lvl.name} ${rec.stars ? starsText(rec.stars) : ""}`.trim();
      levelSelectEl.appendChild(opt);
      lobbyLevelSelectEl.appendChild(opt.cloneNode(true));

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

  levelSelectEl.addEventListener("change", (e) => setCurrentLevel(Number(e.target.value)));
  lobbyLevelSelectEl.addEventListener("change", (e) => {
    const idx = Number(e.target.value);
    setCurrentLevel(idx);
    if (session && session.isHost) session.setLevel(idx);
  });

  renderLevelPicker();

  // ===================== LOBBY Y SELECTOR DE PERSONAJE ÚNICO =====================
  const gridEl = document.getElementById("character-grid");
  const roomPanelEl = document.getElementById("room-panel");
  const roomCodeEl = document.getElementById("room-code");
  const lobbyPlayersEl = document.getElementById("lobby-players");
  const lobbyCountEl = document.getElementById("lobby-count");
  const lobbyLevelRowEl = document.getElementById("lobby-level-row");
  const selectHeadingEl = document.getElementById("select-heading");
  const selectSubtitleEl = document.getElementById("select-subtitle");
  const startGameBtn = document.getElementById("btn-start-game");
  const summaryEl = document.getElementById("selected-summary");
  const previewCanvases = [];

  function autoPickFirstFree(s) {
    if (!s || !s.room) return;
    const taken = new Set(
      s.players.filter((p) => p.id !== s.selfId && p.charId).map((p) => p.charId)
    );
    const free = charIds.find((cid) => !taken.has(cid)) || charIds[0];
    s.pick(free);
  }

  function renderLobby() {
    if (!session || !session.room) return;
    const room = session.room;
    const isOnline = session.online;
    const isHost = session.isHost;
    const me = room.players.find((p) => p.id === session.selfId) || room.players[0];
    const myCharId = me ? me.charId : null;

    if (Number.isFinite(room.levelIdx)) {
      setCurrentLevel(room.levelIdx);
    }

    selectHeadingEl.textContent = isOnline ? `SALA ${room.code}` : "ELEGÍ TU PERSONAJE";
    selectSubtitleEl.textContent = isOnline
      ? "Cada jugador maneja un único personaje — compartí el link para invitar amigos"
      : `Modo solitario — elegí qué servidor querés controlar en ${LEVELS[currentLevelIdx].name}`;

    roomPanelEl.classList.toggle("hidden", !isOnline);
    if (isOnline) {
      roomCodeEl.textContent = room.code;
      lobbyCountEl.textContent = `${room.players.length} / ${MAX_PLAYERS}`;
      lobbyLevelRowEl.classList.toggle("hidden", !isHost);
      lobbyPlayersEl.innerHTML = "";
      room.players.forEach((p, idx) => {
        const pill = document.createElement("div");
        pill.className = "lobby-pill" + (p.id === session.selfId ? " self" : "");
        const dot = document.createElement("span");
        dot.className = "lobby-dot";
        dot.style.background = PLAYER_COLORS[idx % PLAYER_COLORS.length];

        const label = document.createElement("span");
        const crown = p.id === room.hostId ? "👑 " : "";
        label.textContent = `${crown}${p.name}`;

        const charTag = document.createElement("span");
        charTag.className = "lobby-char-tag";
        const cName = p.charId && config.characters[p.charId] ? config.characters[p.charId].name : "eligiendo…";
        charTag.textContent = `· ${cName}`;

        pill.append(dot, label, charTag);
        lobbyPlayersEl.appendChild(pill);
      });
    }

    // Mapa personaje -> jugador que lo tiene
    const ownerByChar = new Map();
    room.players.forEach((p) => {
      if (p.charId) ownerByChar.set(p.charId, p);
    });

    // Tarjetas de personajes
    gridEl.innerHTML = "";
    previewCanvases.length = 0;
    gridEl.dataset.count = String(Math.min(charIds.length, 6));

    charIds.forEach((cid) => {
      const cSpec = config.characters[cid];
      const owner = ownerByChar.get(cid);
      const isMine = cid === myCharId;
      const isTaken = isOnline && !!owner && owner.id !== session.selfId;

      const card = document.createElement("div");
      card.className = "char-card";
      if (isMine) card.classList.add("selected");
      if (isTaken) card.classList.add("taken");
      card.tabIndex = isTaken ? -1 : 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-pressed", isMine ? "true" : "false");
      if (isTaken) card.setAttribute("aria-disabled", "true");

      if (isMine) {
        const b = document.createElement("span");
        b.className = "player-badge mine";
        b.textContent = "TU ELECCIÓN";
        card.appendChild(b);
      } else if (isTaken) {
        const b = document.createElement("span");
        b.className = "player-badge other";
        b.textContent = owner.name;
        card.appendChild(b);
      }

      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      canvas.className = "char-preview";
      const pctx = canvas.getContext("2d");
      pctx.imageSmoothingEnabled = false;
      const anims = cSpec.animations || {};
      const anim = isMine ? anims.walk_down || anims.idle : anims.idle || anims.walk_down;
      if (anim) previewCanvases.push({ pctx, anim });
      card.appendChild(canvas);

      const nameEl = document.createElement("div");
      nameEl.className = "char-name";
      nameEl.textContent = cSpec.name;
      card.appendChild(nameEl);

      const roleEl = document.createElement("div");
      roleEl.className = "char-role";
      roleEl.textContent = cSpec.role;
      card.appendChild(roleEl);

      const specObj = OBJECT_LABELS[cSpec.specialty];
      const bonusEl = document.createElement("div");
      bonusEl.className = "char-bonus";
      bonusEl.textContent =
        cSpec.specialty === "mesa_mate"
          ? "⚡ Minijuego más fácil en Mate"
          : `⚡ Ventaja en ${specObj ? specObj.name : cSpec.specialty}`;
      card.appendChild(bonusEl);

      const choose = () => {
        if (isTaken || !session) return;
        soundFX.playSelect();
        session.pick(cid);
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

    // Resumen inferior y botón de inicio
    const allPicked = room.players.every((p) => !!p.charId);
    const myChar = myCharId ? config.characters[myCharId] : null;
    summaryEl.textContent = myChar
      ? `${me.name}: manejás a ${myChar.name} (${myChar.role})`
      : "Tocá una tarjeta para elegir tu personaje";

    if (!isOnline || isHost) {
      startGameBtn.classList.remove("hidden");
      startGameBtn.disabled = !allPicked;
      startGameBtn.textContent = allPicked
        ? "¡EMPEZAR A SERVIR! 🔔"
        : "ESPERANDO QUE TODOS ELIJAN…";
    } else {
      startGameBtn.classList.add("hidden");
      const host = room.players.find((p) => p.id === room.hostId);
      summaryEl.textContent += ` · Esperando a ${host ? host.name : "anfitrión"}…`;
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

  // ===================== HUD, MODAL Y ENGINE =====================
  const timerEl = document.getElementById("hud-timer");
  const progressEl = document.getElementById("hud-progress");
  const progressBarEl = document.getElementById("hud-progress-bar");
  const buffEl = document.getElementById("hud-buff");
  const hudRoomEl = document.getElementById("hud-room");
  const eventBannerEl = document.getElementById("hud-event-banner");
  const modalEl = document.getElementById("modal-result");
  const actionBtnEl = document.getElementById("btn-mobile-action");
  const actionLabelEl = document.getElementById("action-label");
  const mobileControlsEl = document.getElementById("mobile-controls");
  const retryBtn = document.getElementById("btn-retry-level");
  const nextBtn = document.getElementById("btn-next-level");
  const modalLobbyBtn = document.getElementById("btn-modal-lobby");
  const modalMenuBtn = document.getElementById("btn-modal-menu");
  const resultWaitEl = document.getElementById("result-wait");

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
        void el.offsetWidth;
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
      const lvl = LEVELS[currentLevelIdx];
      const canControl = !session || session.isHost;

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
      }

      retryBtn.classList.toggle("hidden", !canControl);
      nextBtn.classList.toggle("hidden", !canControl || !won);
      modalLobbyBtn.classList.toggle("hidden", !canControl);
      resultWaitEl.classList.toggle("hidden", canControl);

      modalEl.classList.remove("hidden");
      if (canControl) {
        (won ? nextBtn : retryBtn).focus({ preventScroll: true });
      }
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
    minigames,
    ui: uiBridge,
  });

  function updateHudRoom() {
    if (session && session.online && session.room) {
      hudRoomEl.textContent = `SALA ${session.room.code} · 👥 ${session.players.length}`;
      hudRoomEl.classList.remove("hidden");
    } else {
      hudRoomEl.classList.add("hidden");
    }
  }

  function launchGame({ levelIdx, room }) {
    setCurrentLevel(levelIdx);
    const lvl = LEVELS[currentLevelIdx];
    document.getElementById("hud-level-tag").textContent = `IGLESIA ${lvl.id}/${LEVELS.length}`;
    document.getElementById("hud-level-name").textContent = lvl.name;
    updateHudRoom();

    const roster = (room ? room.players : session.players).map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId || charIds[0],
    }));

    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    input.releaseAll();
    showScreen("game");
    engine.startLevel({
      level: lvl,
      roster,
      selfId: session.selfId,
      session,
    });
  }

  // ===================== GESTIÓN DE SESIÓN (SOLO / ONLINE) =====================
  function closeSession() {
    engine.stop();
    uiBridge.hideResultModal();
    uiBridge.hideEventBanner();
    if (session) {
      session.close();
      session = null;
    }
    prevMemberIds = new Set();
  }

  function attachSession(s) {
    session = s;
    prevMemberIds = new Set(s.players.map((p) => p.id));

    s.on("lobby", (room) => {
      if (session !== s) return;
      const newIds = new Set(room.players.map((p) => p.id));
      if (s.online) {
        room.players.forEach((p) => {
          if (!prevMemberIds.has(p.id) && p.id !== s.selfId) {
            soundFX.playJoin();
            showToast(`👋 ${p.name} se unió a la sala`);
          }
        });
      }
      prevMemberIds = newIds;
      engine.setHost(s.isHost);
      updateHudRoom();
      if (document.body.dataset.screen === "select") {
        renderLobby();
      }
    });

    s.on("start", ({ levelIdx, room }) => {
      if (session !== s) return;
      launchGame({ levelIdx, room });
    });

    s.on("game", (from, data) => {
      if (session !== s) return;
      engine.onNetMessage(from, data);
    });

    s.on("left", ({ id, name }) => {
      if (session !== s) return;
      showToast(`🚪 ${name} salió de la sala`);
      engine.removePlayer(id);
      updateHudRoom();
    });

    s.on("toLobby", () => {
      if (session !== s) return;
      engine.stop();
      uiBridge.hideResultModal();
      uiBridge.hideEventBanner();
      renderLobby();
      showScreen("select");
    });

    s.on("error", ({ msg }) => {
      if (session !== s) return;
      showToast(`⚠️ ${msg}`);
    });

    s.on("closed", () => {
      if (session !== s) return;
      closeSession();
      showScreen("menu");
      setNetStatus("Se perdió la conexión con el servidor de salas.");
    });
  }

  // Jugar Solo (1 jugador, offline)
  document.getElementById("btn-solo").addEventListener("click", () => {
    soundFX.ensureContext();
    setNetStatus("");
    closeSession();
    const s = new LocalSession(getMyName(), currentLevelIdx);
    attachSession(s);
    autoPickFirstFree(s);
    renderLobby();
    showScreen("select");
  });

  // Crear Sala Online
  document.getElementById("btn-create-room").addEventListener("click", async () => {
    if (connecting) return;
    soundFX.ensureContext();
    setNetStatus("");
    connecting = true;
    const s = new OnlineSession();
    try {
      await s.connect();
      attachSession(s);
      await s.createRoom(getMyName(), currentLevelIdx);
      clearInviteFromUrl();
      inviteBannerEl.classList.add("hidden");
      autoPickFirstFree(s);
      renderLobby();
      showScreen("select");
    } catch (err) {
      s.close();
      if (session === s) session = null;
      setNetStatus(
        err && err.code
          ? err.message
          : "No se pudo conectar al servidor WebSocket. Levantá el juego con: node server/server.js"
      );
    } finally {
      connecting = false;
    }
  });

  async function joinRoomByCode(rawCode) {
    if (connecting) return;
    const code = String(rawCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (code.length !== 4) {
      setNetStatus("Ingresá un código de sala de 4 letras o números.");
      joinCodeEl.focus();
      return;
    }
    soundFX.ensureContext();
    setNetStatus("");
    connecting = true;
    const s = new OnlineSession();
    try {
      await s.connect();
      attachSession(s);
      await s.joinRoom(code, getMyName());
      clearInviteFromUrl();
      inviteBannerEl.classList.add("hidden");
      autoPickFirstFree(s);
      renderLobby();
      showScreen("select");
    } catch (err) {
      s.close();
      if (session === s) session = null;
      setNetStatus(
        err && err.code
          ? err.message
          : "No se pudo conectar al servidor WebSocket. Levantá el juego con: node server/server.js"
      );
    } finally {
      connecting = false;
    }
  }

  document.getElementById("btn-join-room").addEventListener("click", () => joinRoomByCode(joinCodeEl.value));
  btnJoinInvite.addEventListener("click", () => joinRoomByCode(inviteBannerCodeEl.textContent));
  joinCodeEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      joinRoomByCode(joinCodeEl.value);
    }
  });

  // Compartir / copiar link de invitación
  document.getElementById("btn-copy-invite").addEventListener("click", async () => {
    if (!session || !session.room || !session.room.code) return;
    const link = buildInviteLink(session.room.code);
    try {
      await navigator.clipboard.writeText(link);
      showToast(`📋 ¡Link de la sala ${session.room.code} copiado!`);
    } catch {
      window.prompt("Copiá este link para invitar a tus amigos:", link);
    }
  });

  document.getElementById("btn-share-invite").addEventListener("click", async () => {
    if (!session || !session.room || !session.room.code) return;
    const code = session.room.code;
    const link = buildInviteLink(code);
    const text = `¡Sumate a mi sala ${code} de Brigada de Servicio!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Brigada de Servicio", text, url: link });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`, "_blank", "noopener");
  });

  document.getElementById("btn-back-home").addEventListener("click", () => {
    closeSession();
    showScreen("menu");
  });

  // Botones de partida y modal
  startGameBtn.addEventListener("click", () => {
    if (!session || !session.isHost) return;
    soundFX.ensureContext();
    session.start(currentLevelIdx);
  });

  retryBtn.addEventListener("click", () => {
    if (!session || !session.isHost) return;
    session.start(currentLevelIdx);
  });

  nextBtn.addEventListener("click", () => {
    if (!session || !session.isHost) return;
    if (currentLevelIdx < LEVELS.length - 1) {
      currentLevelIdx++;
      session.start(currentLevelIdx);
    } else {
      currentLevelIdx = 0;
      session.toLobby();
    }
  });

  modalLobbyBtn.addEventListener("click", () => {
    if (!session || !session.isHost) return;
    session.toLobby();
  });

  function exitToMenu() {
    if (session && session.online && engine.running) {
      if (!window.confirm("¿Salir de la sala y volver al menú principal?")) return;
    }
    closeSession();
    showScreen("menu");
  }

  document.getElementById("btn-back-menu").addEventListener("click", exitToMenu);
  modalMenuBtn.addEventListener("click", exitToMenu);

  const muteBtn = document.getElementById("btn-mute");
  muteBtn.addEventListener("click", () => {
    const isMuted = soundFX.toggleMute();
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-pressed", isMuted ? "true" : "false");
  });

  // Mostrar/ocultar controles táctiles: funciona tanto en PC (forzar) como en celular (ocultar)
  const touchBtn = document.getElementById("btn-toggle-touch");
  const syncTouchClass = () => {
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