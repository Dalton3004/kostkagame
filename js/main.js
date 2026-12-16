import {
  LEVELS,
  DIFFICULTIES,
  ACHIEVEMENTS,
  getLevelRecord,
  getTotalStars,
  saveLevelResult,
  getSettings,
  saveSettings,
  getStats,
  recordStatEvent,
  getBrigadeRank,
  resetProgress,
} from "./levels.js";
import {
  getUnlockedAuras,
  getSelectedAura,
  saveSelectedAura,
  getDailyChallenge,
  markDailyCompleted,
} from "./progression.js";
import { OBJECT_LABELS, PLAYER_COLORS, SKILL_META } from "./entities.js";
import { SoundFX, InputHandler, GameEngine } from "./engine.js";
import { MinigameManager } from "./minigames.js";
import { StoryPlayer } from "./story.js";
import {
  MAX_PLAYERS,
  LocalSession,
  OnlineSession,
  buildInviteLink,
  readInviteCode,
  clearInviteFromUrl,
  fetchOpenRooms,
} from "./net.js";

const NAME_STORAGE_KEY = "brigada_player_name_v1";

const GUIDE_MINIGAMES = [
  {
    type: "banco",
    icon: "🪑",
    title: "Clavar el Banco",
    spec: "Pili Villa (Logística y Bancos)",
    desc: "Presioná ESPACIO o tocá el martillo 3 veces justo cuando la aguja pasa por la zona verde.",
  },
  {
    type: "panel_electrico",
    icon: "⚡",
    title: "Reconectar Tablero",
    spec: "Mati (Electricista)",
    desc: "Repetí la secuencia de flechas (3 pasos con especialidad, 4 normal) usando WASD, Flechas o botones.",
  },
  {
    type: "mancha",
    icon: "💧",
    title: "Fregar Mancha",
    spec: "Iri (Limpieza Express)",
    desc: "Alterná rápido ◀ y ▶ (A/D o botones en pantalla) para pasar el trapo antes de que baje la barra.",
  },
  {
    type: "pared_rota",
    icon: "🎨",
    title: "Pintar la Pared",
    spec: "Cata (Pintura y Arte)",
    desc: "Mantené apretado ESPACIO/táctil para cargar el rodillo y soltá justo dentro de la franja dorada (2 pasadas).",
  },
  {
    type: "sonido",
    icon: "🔊",
    title: "Calibrar Consola",
    spec: "Feli (Sonido y Luces)",
    desc: "Mantené la aguja centrada en la zona azul usando ◀ y ▶ mientras se estabiliza la señal.",
  },
  {
    type: "mesa_mate",
    icon: "🧉",
    title: "Cebar un Buen Mate",
    spec: "Gero Baroni (Buff +50% Vel.)",
    desc: "Frená el termo en 80°C y cebá hasta la línea de espuma (centro dorado = ¡CRÍTICO! y Gero completa de una).",
  },
];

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

  let settings = getSettings();
  const soundFX = new SoundFX();
  soundFX.setVolumes(settings);
  const input = new InputHandler();
  input.bindTouchControls(
    document.getElementById("virtual-dpad"),
    document.getElementById("btn-mobile-action"),
    document.getElementById("btn-mobile-dash"),
    document.getElementById("btn-mobile-skill")
  );

  const mgOverlayEl = document.getElementById("minigame-overlay");
  const minigames = new MinigameManager({
    overlay: mgOverlayEl,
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

  function showUnlockedAchievements(list) {
    if (!list || !list.length) return;
    const first = list[0];
    showToast(`🏆 ¡Logro desbloqueado: ${first.icon} ${first.title}!`, 3400);
  }

  // ===================== RANGO Y BARRA SUPERIOR =====================
  const rankChipEl = document.getElementById("player-rank-chip");
  function refreshRankChip() {
    const stars = getTotalStars();
    const stats = getStats();
    const rank = getBrigadeRank(stars, stats);
    rankChipEl.textContent = `${rank.icon} ${rank.title} · ⭐ ${stars}/${LEVELS.length * 3}`;
  }
  refreshRankChip();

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

  // ===================== EXPLORADOR DE SALAS ABIERTAS =====================
  const openRoomsBoxEl = document.getElementById("open-rooms-box");
  const openRoomsListEl = document.getElementById("open-rooms-list");

  async function refreshOpenRooms(manual = false) {
    if (document.body.dataset.screen !== "menu" && !manual) return;
    const rooms = await fetchOpenRooms();
    openRoomsListEl.innerHTML = "";
    if (!rooms.length) {
      openRoomsBoxEl.classList.add("hidden");
      if (manual) showToast("No hay salas abiertas esperando ahora");
      return;
    }
    openRoomsBoxEl.classList.remove("hidden");
    rooms.forEach((r) => {
      const row = document.createElement("div");
      row.className = "open-room-card";

      const meta = document.createElement("div");
      meta.className = "open-room-meta";
      const lvlName = LEVELS[r.levelIdx]?.name || `Iglesia ${r.levelIdx + 1}`;
      const diffLabel = DIFFICULTIES[r.difficulty]?.label || "⛪ Normal";

      const title = document.createElement("strong");
      title.textContent = `Sala ${r.code} · ${r.hostName}`;

      const sub = document.createElement("small");
      sub.textContent = `${lvlName} · ${diffLabel} · 👥 ${r.playerCount}/${r.maxPlayers}`;

      meta.append(title, sub);

      const joinBtn = document.createElement("button");
      joinBtn.type = "button";
      joinBtn.className = "btn-mini";
      joinBtn.textContent = "Unirme →";
      joinBtn.addEventListener("click", () => joinRoomByCode(r.code));

      row.append(meta, joinBtn);
      openRoomsListEl.appendChild(row);
    });
  }

  document.getElementById("btn-refresh-rooms").addEventListener("click", () => refreshOpenRooms(true));
  setInterval(() => {
    if (document.body.dataset.screen === "menu" && !document.hidden) {
      refreshOpenRooms(false);
    }
  }, 4500);
  refreshOpenRooms(false);

  // ===================== SELECTOR DE NIVEL (con récords) =====================
  const levelSelectEl = document.getElementById("start-level-select");
  const lobbyLevelSelectEl = document.getElementById("lobby-level-select");
  const lobbyDiffSelectEl = document.getElementById("lobby-difficulty-select");
  const lobbyDiffBadgeEl = document.getElementById("lobby-difficulty-badge");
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
      const numPhases = Array.isArray(lvl.phases) ? lvl.phases.length : 1;
      tag.textContent = `IGLESIA ${lvl.id} · ${numPhases} ${numPhases === 1 ? "FASE" : "FASES"}`;

      const name = document.createElement("strong");
      name.className = "level-name";
      name.textContent = lvl.name;

      const stars = document.createElement("span");
      stars.className = "level-stars";
      stars.textContent = starsText(rec.stars);
      stars.setAttribute("aria-label", `${rec.stars} de 3 estrellas`);

      const best = document.createElement("span");
      best.className = "level-best";
      if (rec.bestTime != null) {
        best.textContent =
          rec.bestScore > 0
            ? `⏱ ${formatBestTime(rec.bestTime)} · 🏅 ${rec.bestScore}`
            : `⏱ ${formatBestTime(rec.bestTime)}`;
      } else {
        best.textContent = "Sin jugar";
      }

      card.append(tag, name, stars, best);
      card.addEventListener("click", () => {
        soundFX.playSelect();
        setCurrentLevel(idx);
      });
      levelListEl.appendChild(card);
    });

    totalStarsEl.textContent = `⭐ ${getTotalStars()} / ${LEVELS.length * 3}`;
    setCurrentLevel(currentLevelIdx);
    refreshRankChip();
  }

  levelSelectEl.addEventListener("change", (e) => setCurrentLevel(Number(e.target.value)));
  lobbyLevelSelectEl.addEventListener("change", (e) => {
    const idx = Number(e.target.value);
    setCurrentLevel(idx);
    if (session && session.isHost) session.setLevel(idx);
  });
  lobbyDiffSelectEl.addEventListener("change", (e) => {
    if (session && session.isHost) session.setDifficulty(e.target.value);
  });

  renderLevelPicker();

  // ===================== DESAFÍO DEL DÍA Y AURAS (FASE 4) =====================
  let activeDailyChallenge = null;
  const dailyCardEl = document.getElementById("daily-challenge-card");
  const dailyTitleEl = document.getElementById("daily-title");
  const dailyMetaEl = document.getElementById("daily-meta");
  const playDailyBtn = document.getElementById("btn-play-daily");
  const auraSelectEl = document.getElementById("cosmetic-aura-select");

  function refreshDailyCard() {
    if (!dailyCardEl) return;
    const daily = getDailyChallenge();
    const diffLabel = DIFFICULTIES[daily.difficulty]?.label || "Normal";
    if (dailyTitleEl) {
      dailyTitleEl.textContent = `${daily.levelName} · ${daily.modifier.icon} ${daily.modifier.label}`;
    }
    if (dailyMetaEl) {
      dailyMetaEl.textContent = daily.completed
        ? `✅ Completado hoy · Bonus +${daily.modifier.bonusPts} pts · ${diffLabel}`
        : `Dificultad ${diffLabel} · Bonus +${daily.modifier.bonusPts} pts · Hoy (${daily.dateKey})`;
    }
    dailyCardEl.classList.toggle("done", !!daily.completed);
    if (playDailyBtn) {
      playDailyBtn.textContent = daily.completed ? "REJUGAR →" : "JUGAR →";
    }
  }

  function refreshAuraPicker() {
    if (!auraSelectEl) return;
    const totalStars = getTotalStars();
    const auras = getUnlockedAuras(totalStars);
    const current = getSelectedAura(totalStars);
    auraSelectEl.innerHTML = "";
    auras.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.disabled = !a.unlocked;
      opt.textContent = a.unlocked
        ? `${a.icon} ${a.name}`
        : `🔒 ${a.name} (${a.minStars}⭐)`;
      auraSelectEl.appendChild(opt);
    });
    auraSelectEl.value = current;
  }

  if (auraSelectEl) {
    auraSelectEl.addEventListener("change", () => {
      saveSelectedAura(auraSelectEl.value);
      soundFX.playSelect();
    });
  }
  refreshDailyCard();

  // ===================== LOBBY Y SELECTOR DE PERSONAJE ÚNICO =====================
  const gridEl = document.getElementById("character-grid");
  const roomPanelEl = document.getElementById("room-panel");
  const soloBotRowEl = document.getElementById("solo-bot-row");
  const soloBotSelectEl = document.getElementById("solo-bot-select");
  if (soloBotSelectEl) {
    soloBotSelectEl.addEventListener("change", () => {
      if (session && session.isHost && session.setBotCount) {
        session.setBotCount(Number(soloBotSelectEl.value) || 0);
      }
    });
  }
  const roomCodeEl = document.getElementById("room-code");
  const roomNetBadgeEl = document.getElementById("room-net-badge");
  const lobbyChatMap = new Map();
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
    refreshAuraPicker();
    const room = session.room;
    const isOnline = session.online;
    const isHost = session.isHost;
    const me = room.players.find((p) => p.id === session.selfId) || room.players[0];
    const myCharId = me ? me.charId : null;
    const roomDiff = room.difficulty || settings.difficulty || "normal";

    if (Number.isFinite(room.levelIdx)) {
      setCurrentLevel(room.levelIdx);
    }

    selectHeadingEl.textContent = isOnline ? `SALA ${room.code}` : "ELEGÍ TU PERSONAJE";
    selectSubtitleEl.textContent = isOnline
      ? "Cada jugador maneja un único personaje — compartí el link para invitar amigos"
      : `Modo solitario (${DIFFICULTIES[roomDiff]?.label || "Normal"}) — elegí tu servidor para ${LEVELS[currentLevelIdx].name}`;

    roomPanelEl.classList.toggle("hidden", !isOnline);
    const freeSlots = Math.max(0, charIds.length - room.players.length);
    const showBots = !isOnline || (isHost && freeSlots > 0);
    if (soloBotRowEl) {
      soloBotRowEl.classList.toggle("hidden", !showBots);
      const lbl = soloBotRowEl.querySelector("label");
      if (lbl) {
        lbl.textContent = isOnline
          ? "🤖 Compas Bot para completar equipo:"
          : "🤖 Compas Bot (Modo Solo):";
      }
    }
    if (soloBotSelectEl) {
      if (isOnline && isHost) {
        const clamped = Math.min(room.botCount || 0, freeSlots);
        soloBotSelectEl.value = String(clamped);
      } else if (!isOnline && Number.isFinite(room.botCount)) {
        soloBotSelectEl.value = String(room.botCount);
      }
      Array.from(soloBotSelectEl.options).forEach((opt) => {
        const v = Number(opt.value) || 0;
        opt.disabled = isOnline && v > freeSlots;
      });
    }
    if (isOnline) {
      roomCodeEl.textContent = room.code;
      updateRoomNetBadge();
      lobbyCountEl.textContent = `${room.players.length} / ${MAX_PLAYERS}`;
      lobbyLevelRowEl.classList.toggle("hidden", !isHost);
      lobbyDiffBadgeEl.classList.toggle("hidden", isHost);
      lobbyDiffBadgeEl.textContent = DIFFICULTIES[roomDiff]?.label || "⛪ Normal";
      lobbyDiffSelectEl.value = roomDiff;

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
        const chatEntry = lobbyChatMap.get(p.id);
        if (chatEntry && chatEntry.until > Date.now()) {
          const b = document.createElement("span");
          b.className = "lobby-chat-bubble";
          b.textContent = chatEntry.text;
          pill.appendChild(b);
        }
        lobbyPlayersEl.appendChild(pill);
      });
    }

    const ownerByChar = new Map();
    room.players.forEach((p) => {
      if (p.charId) ownerByChar.set(p.charId, p);
    });

    gridEl.innerHTML = "";
    previewCanvases.length = 0;
    gridEl.dataset.count = String(Math.min(charIds.length, 8));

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

      const sk = SKILL_META[cSpec.specialty] || SKILL_META.banco;
      if (sk) {
        const skillEl = document.createElement("div");
        skillEl.className = "char-bonus";
        skillEl.textContent = `${sk.icon} Poder [Q]: ${sk.name}`;
        card.appendChild(skillEl);
      }

      const choose = () => {
        if (isTaken || !session) return;
        soundFX.playSelect();
        if (!session.online) {
          const curName = (me?.name || playerNameEl.value || "").trim().toLowerCase();
          const defaultCharNames = new Set(
            Object.values(config.characters || {}).map((c) => String(c.name || "").trim().toLowerCase())
          );
          if (!curName || defaultCharNames.has(curName)) {
            playerNameEl.value = cSpec.name;
            savePlayerName(cSpec.name);
            session.rename(cSpec.name);
          }
        }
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
    if (name === "menu") {
      renderLevelPicker();
      refreshOpenRooms(false);
    }
    if (name === "menu" || name === "select") {
      soundFX.startMenuMusic();
    } else if (name === "game") {
      soundFX.stopMusic();
    }
  };
  document.body.dataset.screen = "menu";
  soundFX.startMenuMusic();

  // ===================== CONTROLES TÁCTILES Y MODALES EXTRA =====================
  const mobileControlsEl = document.getElementById("mobile-controls");
  const syncTouchClass = () => {
    const wasHidden = !screens.game.classList.contains("active");
    if (wasHidden) screens.game.classList.add("active");
    const visible = getComputedStyle(mobileControlsEl).display !== "none";
    if (wasHidden) screens.game.classList.remove("active");
    document.body.classList.toggle("touch-hidden", !visible);
    return visible;
  };

  function applyTouchSetting(mode) {
    mobileControlsEl.classList.remove("force-show", "force-hide");
    if (mode === "show") mobileControlsEl.classList.add("force-show");
    else if (mode === "hide") mobileControlsEl.classList.add("force-hide");
    syncTouchClass();
  }
  applyTouchSetting(settings.touchMode);

  // Modales secundarios
  const modalPauseEl = document.getElementById("modal-pause");
  const modalSettingsEl = document.getElementById("modal-settings");
  const modalGuideEl = document.getElementById("modal-guide");
  const modalStatsEl = document.getElementById("modal-stats");
  let practiceActive = false;
  let practiceRaf = null;
  let practiceLast = 0;

  function isModalBlocking() {
    return (
      !modalSettingsEl.classList.contains("hidden") ||
      !modalGuideEl.classList.contains("hidden") ||
      !modalStatsEl.classList.contains("hidden")
    );
  }

  // ===================== HUD, MODAL RESULTADO Y ENGINE =====================
  const timerEl = document.getElementById("hud-timer");
  const progressEl = document.getElementById("hud-progress");
  const progressBarEl = document.getElementById("hud-progress-bar");
  const taskChipsEl = document.getElementById("hud-task-chips");
  const buffEl = document.getElementById("hud-buff");
  const scoreEl = document.getElementById("hud-score");
  const comboEl = document.getElementById("hud-combo");
  const levelTagEl = document.getElementById("hud-level-tag");
  const phaseStepsEl = document.getElementById("hud-phase-steps");
  const squadStripEl = document.getElementById("hud-squad-strip");
  const hudRoomEl = document.getElementById("hud-room");
  const eventBannerEl = document.getElementById("hud-event-banner");
  const modalEl = document.getElementById("modal-result");
  const actionBtnEl = document.getElementById("btn-mobile-action");
  const dashBtnEl = document.getElementById("btn-mobile-dash");
  const skillBtnEl = document.getElementById("btn-mobile-skill");
  const mobileSkillIconEl = document.getElementById("mobile-skill-icon");
  const mobileSkillLabelEl = document.getElementById("mobile-skill-label");
  const hudSkillBtnEl = document.getElementById("btn-hud-skill");
  const hudSkillIconEl = document.getElementById("hud-skill-icon");
  const hudSkillNameEl = document.getElementById("hud-skill-name");
  const actionLabelEl = document.getElementById("action-label");
  const retryBtn = document.getElementById("btn-retry-level");
  const nextBtn = document.getElementById("btn-next-level");
  const modalLobbyBtn = document.getElementById("btn-modal-lobby");
  const modalMenuBtn = document.getElementById("btn-modal-menu");
  const resultWaitEl = document.getElementById("result-wait");
  const resultMvpEl = document.getElementById("result-mvp");
  const resultMissionsEl = document.getElementById("result-missions");
  const hudMissionsEl = document.getElementById("hud-missions");
  const hudActiveEventEl = document.getElementById("hud-active-event");

  const hudCache = {
    time: "",
    progress: "",
    pct: -1,
    danger: null,
    buff: null,
    score: -1,
    combo: -1,
    dashReady: null,
    dashPct: -1,
    skillReady: null,
    skillPct: -1,
    skillKey: "",
    chipsKey: "",
    phaseKey: "",
    squadKey: "",
    missionsKey: "",
    activeEventKey: "",
  };

  const uiBridge = {
    isPracticeOpen: () => practiceActive,
    isModalBlocking,
    onPauseChange(paused) {
      if (!paused) {
        modalPauseEl.classList.add("hidden");
        return;
      }
      const isOnline = !!(session && session.online);
      const isHost = !session || session.isHost;
      const lvl = LEVELS[currentLevelIdx];
      const diff = session?.room?.difficulty || settings.difficulty || "normal";

      document.getElementById("pause-title").textContent = isOnline ? "📋 MENÚ DE SALA" : "⏸️ PAUSA";
      document.getElementById("pause-room-info").textContent = isOnline
        ? `Sala ${session.room.code} · ${lvl.name} · ${DIFFICULTIES[diff]?.label || "Normal"}`
        : `${lvl.name} · ${DIFFICULTIES[diff]?.label || "Normal"}`;
      document.getElementById("btn-pause-copy").classList.toggle("hidden", !isOnline);
      document.getElementById("btn-pause-restart").classList.toggle("hidden", !isHost);
      modalPauseEl.classList.remove("hidden");
    },
    onTaskDone({ type, isSpec, restoredLight }) {
      const { newlyUnlocked } = recordStatEvent({ type, isSpec, restoredLight });
      showUnlockedAchievements(newlyUnlocked);
    },
    updateHUD({
      timeRemaining,
      completed,
      total,
      phaseIdx = 1,
      phaseTotal = 1,
      phaseName = "",
      phasesList = [],
      squadStatus = [],
      hasMateBuff,
      dashReady,
      dashCooldownRatio = 1,
      skillReady = true,
      skillCooldownRatio = 1,
      skillIcon = "⚡",
      skillName = "Poder",
      skillColor = "#c084fc",
      score = 0,
      combo = 1,
      taskBreakdown,
      missions = [],
      activeEvent = null,
    }) {
      const lvl = LEVELS[currentLevelIdx];
      const pKey = `${lvl ? lvl.id : 1}|${phaseIdx}|${phaseTotal}|${phaseName}`;
      if (levelTagEl && pKey !== hudCache.phaseKey) {
        hudCache.phaseKey = pKey;
        levelTagEl.textContent = phaseName
          ? `IGLESIA ${lvl ? lvl.id : 1}/${LEVELS.length} · FASE ${phaseIdx}/${phaseTotal}: ${phaseName}`
          : `IGLESIA ${lvl ? lvl.id : 1}/${LEVELS.length} · FASE ${phaseIdx}/${phaseTotal}`;
        if (phaseStepsEl) {
          phaseStepsEl.innerHTML = "";
          const list = Array.isArray(phasesList) && phasesList.length
            ? phasesList
            : [{ idx: phaseIdx, name: phaseName || `Fase ${phaseIdx}`, theme: "interior", state: "active" }];
          list.forEach((ph) => {
            const pill = document.createElement("b");
            pill.className = `phase-step-pill ${ph.state || "pending"}`;
            const icon = ph.state === "done" ? "✓" : ph.theme === "exterior" ? "🌳" : "🏛️";
            pill.textContent = `${icon} F${ph.idx}`;
            pill.title = ph.name || `Fase ${ph.idx}`;
            phaseStepsEl.appendChild(pill);
          });
        }
      }
      if (squadStripEl && Array.isArray(squadStatus)) {
        const sKey = squadStatus.map((s) => `${s.id}:${s.name}:${s.state}`).join("|");
        if (sKey !== hudCache.squadKey) {
          hudCache.squadKey = sKey;
          squadStripEl.innerHTML = "";
          squadStatus.forEach((s) => {
            const pill = document.createElement("span");
            pill.className = `squad-pill ${s.state || "ready"}`;
            const dot = document.createElement("span");
            dot.className = "squad-dot";
            dot.style.background = s.color || "#38bdf8";
            const nm = document.createElement("b");
            nm.textContent = `${s.specIcon || "🛠️"} ${s.name}`;
            const st = document.createElement("em");
            st.textContent =
              s.state === "work" ? "🛠️" : s.state === "mate" ? "🧉" : s.state === "dash" ? "💨" : "•";
            pill.append(dot, nm, st);
            squadStripEl.appendChild(pill);
          });
        }
      }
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
      const sc = Math.max(0, Math.round(score || 0));
      if (scoreEl && sc !== hudCache.score) {
        const grew = sc > (hudCache.score || 0);
        hudCache.score = sc;
        scoreEl.textContent = `${sc} pts`;
        if (grew) {
          scoreEl.classList.remove("hud-pop");
          void scoreEl.offsetWidth;
          scoreEl.classList.add("hud-pop");
        }
      }
      const cb = Math.max(1, Number(combo) || 1);
      if (comboEl && cb !== hudCache.combo) {
        hudCache.combo = cb;
        comboEl.classList.toggle("hidden", cb <= 1);
        if (cb > 1) comboEl.textContent = `🔥 x${cb}`;
      }
      const dr = !!dashReady;
      const dpct = Math.max(0, Math.min(100, Math.round((dashCooldownRatio ?? (dr ? 1 : 0)) * 100)));
      if (dashBtnEl) {
        if (dr !== hudCache.dashReady) {
          hudCache.dashReady = dr;
          dashBtnEl.classList.toggle("ready", dr);
        }
        if (dpct !== hudCache.dashPct) {
          hudCache.dashPct = dpct;
          dashBtnEl.style.setProperty("--dash-pct", `${dpct}%`);
        }
      }
      const sr = !!skillReady;
      const spct = Math.max(0, Math.min(100, Math.round((skillCooldownRatio ?? (sr ? 1 : 0)) * 100)));
      const sKey = `${skillIcon}|${skillName}|${skillColor}`;
      if (skillBtnEl) {
        if (sr !== hudCache.skillReady) {
          hudCache.skillReady = sr;
          skillBtnEl.classList.toggle("ready", sr);
        }
        if (spct !== hudCache.skillPct) {
          hudCache.skillPct = spct;
          skillBtnEl.style.setProperty("--skill-pct", `${spct}%`);
        }
        if (sKey !== hudCache.skillKey) {
          if (mobileSkillIconEl) mobileSkillIconEl.textContent = skillIcon;
          if (mobileSkillLabelEl) mobileSkillLabelEl.textContent = skillName.split(" ")[0].toUpperCase();
        }
      }
      if (hudSkillBtnEl) {
        hudSkillBtnEl.classList.toggle("ready", sr);
        hudSkillBtnEl.classList.toggle("cooldown", !sr);
        hudSkillBtnEl.style.setProperty("--skill-pct", `${spct}%`);
        if (sKey !== hudCache.skillKey) {
          if (hudSkillIconEl) hudSkillIconEl.textContent = skillIcon;
          if (hudSkillNameEl) hudSkillNameEl.textContent = skillName;
          hudSkillBtnEl.title = `Habilidad especial (${skillName}) [Q]`;
        }
      }
      if (sKey !== hudCache.skillKey) hudCache.skillKey = sKey;
      if (Array.isArray(taskBreakdown)) {
        const key = taskBreakdown.map((c) => `${c.type}:${c.remaining}/${c.total}`).join("|");
        if (key !== hudCache.chipsKey) {
          hudCache.chipsKey = key;
          taskChipsEl.innerHTML = "";
          taskBreakdown.forEach((c) => {
            const chip = document.createElement("span");
            chip.className = "task-chip" + (c.remaining === 0 ? " done" : "");
            chip.textContent = `${c.icon} ${c.remaining}`;
            chip.title = `${c.name}: faltan ${c.remaining} de ${c.total}`;
            taskChipsEl.appendChild(chip);
          });
        }
      }
      if (hudMissionsEl && Array.isArray(missions)) {
        const mKey = missions.map((m) => `${m.id}:${m.progress}/${m.target}:${m.done ? 1 : 0}`).join("|");
        if (mKey !== hudCache.missionsKey) {
          hudCache.missionsKey = mKey;
          hudMissionsEl.innerHTML = "";
          missions.forEach((m) => {
            const chip = document.createElement("div");
            chip.className = "mission-chip" + (m.done ? " done" : "");
            chip.title = `${m.desc} (+${m.reward} pts)`;
            const ic = document.createElement("span");
            ic.textContent = m.done ? "✅" : m.icon;
            const lbl = document.createElement("span");
            lbl.textContent = m.label;
            const prog = document.createElement("b");
            prog.textContent = m.done ? `+${m.reward}` : `${m.progress}/${m.target}`;
            chip.append(ic, lbl, prog);
            hudMissionsEl.appendChild(chip);
          });
        }
      }
      if (hudActiveEventEl) {
        const evKey = activeEvent
          ? `${activeEvent.id}|${activeEvent.secs ?? ""}|${activeEvent.rush ? 1 : 0}`
          : "";
        if (evKey !== hudCache.activeEventKey) {
          hudCache.activeEventKey = evKey;
          if (!activeEvent) {
            hudActiveEventEl.classList.add("hidden");
          } else {
            const timePart = activeEvent.secs != null ? ` ${activeEvent.secs}s` : "";
            const rushPart = activeEvent.rush && activeEvent.id !== "hora_pico" ? " · x2" : "";
            hudActiveEventEl.textContent = `${activeEvent.icon} ${activeEvent.label}${timePart}${rushPart}`;
            hudActiveEventEl.style.setProperty("--ev-color", activeEvent.color || "#38bdf8");
            hudActiveEventEl.classList.toggle("rush", !!activeEvent.rush);
            hudActiveEventEl.classList.remove("hidden");
          }
        }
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
    showResultModal({ won, stars, timeRemaining, timeUsed, score = 0, maxCombo = 1, rosterStats, missions = [] }) {
      const badge = document.getElementById("result-badge");
      const title = document.getElementById("result-title");
      const starsEl = document.getElementById("result-stars");
      const desc = document.getElementById("result-desc");
      const recordEl = document.getElementById("result-record");
      const lvl = LEVELS[currentLevelIdx];
      const canControl = !session || session.isHost;

      modalPauseEl.classList.add("hidden");

      if (won) {
        const sc = Math.max(0, Math.round(score || 0));
        const { record, newBestTime, newBestStars, newBestScore } = saveLevelResult(
          lvl.id,
          stars,
          timeUsed,
          sc
        );
        const { newlyUnlocked } = recordStatEvent({
          wonLevel: true,
          stars,
          totalStars: getTotalStars(),
          maxCombo,
          score: sc,
          teamSize: Array.isArray(rosterStats) ? rosterStats.length : 1,
        });
        showUnlockedAchievements(newlyUnlocked);
        refreshRankChip();
        if (activeDailyChallenge) {
          const bonusPts = activeDailyChallenge.modifier?.bonusPts || 0;
          markDailyCompleted(activeDailyChallenge.dateKey, sc + bonusPts);
          showToast(`🏆 ¡Desafío del Día completado! (+${bonusPts} pts)`);
          activeDailyChallenge = null;
        }
        refreshDailyCard();

        badge.textContent = "¡MISIÓN CUMPLIDA!";
        badge.classList.remove("fail");
        title.textContent = `¡${lvl.name} quedó impecable!`;
        starsEl.textContent = starsText(stars);
        desc.textContent = `Tiempo: ${formatBestTime(timeUsed)} (sobraron ${timeRemaining} s) · 🏅 ${sc} pts${
          maxCombo > 1 ? ` · 🔥 Combo máx x${maxCombo}` : ""
        }`;
        const notes = [];
        if (newBestStars || newBestTime || newBestScore) notes.push("🏆 ¡Nuevo récord!");
        notes.push(
          `Mejor: ${starsText(record.stars)} · ⏱ ${formatBestTime(record.bestTime)}${
            record.bestScore ? ` · 🏅 ${record.bestScore} pts` : ""
          }`
        );
        recordEl.textContent = notes.join("  ");
        recordEl.classList.toggle("new", newBestStars || newBestTime || newBestScore);
        recordEl.classList.remove("hidden");
        nextBtn.textContent =
          currentLevelIdx < LEVELS.length - 1 ? "Siguiente Iglesia →" : "¡Completaste Todas! 🎉";
      } else {
        const sc = Math.max(0, Math.round(score || 0));
        const rec = getLevelRecord(lvl.id);
        badge.textContent = "¡SONÓ LA CAMPANA!";
        badge.classList.add("fail");
        title.textContent = "¡Empezó la reunión y faltaron tareas!";
        starsEl.textContent = "☆☆☆";
        desc.textContent =
          sc > 0
            ? `Puntaje parcial: ${sc} pts — probá usar Mate y encadenar combos rápidos.`
            : "Probá usar la Mesa de Mate y aprovechar las especialidades del equipo.";
        if (rec.stars) {
          recordEl.textContent = `Tu mejor marca: ${starsText(rec.stars)} · ⏱ ${formatBestTime(rec.bestTime)}${
            rec.bestScore ? ` · 🏅 ${rec.bestScore} pts` : ""
          }`;
          recordEl.classList.remove("hidden", "new");
        } else {
          recordEl.classList.add("hidden");
        }
      }

      // Resumen de misiones secundarias
      if (resultMissionsEl) {
        if (Array.isArray(missions) && missions.length > 0) {
          resultMissionsEl.innerHTML = "";
          const mh = document.createElement("div");
          mh.className = "result-missions-head";
          const doneCount = missions.filter((m) => m.done).length;
          mh.textContent = `MISIONES SECUNDARIAS (${doneCount}/${missions.length})`;
          resultMissionsEl.appendChild(mh);
          missions.forEach((m) => {
            const row = document.createElement("div");
            row.className = "result-mission-row" + (m.done ? " done" : "");
            const left = document.createElement("span");
            left.textContent = `${m.done ? "✅" : m.icon} ${m.desc}`;
            const right = document.createElement("span");
            right.textContent = m.done ? `+${m.reward} pts` : `${m.progress}/${m.target}`;
            row.append(left, right);
            resultMissionsEl.appendChild(row);
          });
          resultMissionsEl.classList.remove("hidden");
        } else {
          resultMissionsEl.classList.add("hidden");
        }
      }

      // Resumen de aportes y MVP del equipo
      if (Array.isArray(rosterStats) && rosterStats.length > 0) {
        const sorted = [...rosterStats].sort((a, b) => b.fixes * 2 + b.mates - (a.fixes * 2 + a.mates));
        const topScore = sorted[0].fixes * 2 + sorted[0].mates;
        resultMvpEl.innerHTML = "";
        const head = document.createElement("div");
        head.className = "result-mvp-head";
        head.textContent = rosterStats.length > 1 ? "RESUMEN Y MVP DEL EQUIPO" : "TU DESEMPEÑO";
        const list = document.createElement("div");
        list.className = "mvp-list";
        sorted.forEach((p, idx) => {
          const row = document.createElement("div");
          const mvpPts = p.fixes * 2 + p.mates;
          const isMvp = idx === 0 && mvpPts > 0 && rosterStats.length > 1;
          row.className = "mvp-row" + (isMvp ? " mvp-winner" : "");

          const left = document.createElement("span");
          left.style.color = p.color;
          left.textContent = `${isMvp ? "🏆 MVP · " : ""}${p.name}`;

          const right = document.createElement("span");
          right.textContent = `🛠️ ${p.fixes}${p.mates ? ` · 🧉 ${p.mates}` : ""}`;

          row.append(left, right);
          list.appendChild(row);
        });
        if (topScore === 0 && rosterStats.length > 1) {
          head.textContent = "RESUMEN DE LA BRIGADA";
        }
        resultMvpEl.append(head, list);
        resultMvpEl.classList.remove("hidden");
      } else {
        resultMvpEl.classList.add("hidden");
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
  engine.setSettings({ screenShake: settings.screenShake });

  function formatNetPill(s) {
    if (!s || !s.online) return { text: "Offline", cls: "" };
    const modeLabel = s.mode === "cloud" ? "☁️ Cloud" : "⚡ WS";
    if (s.rttMs == null) return { text: `${modeLabel} · 🟢 Online`, cls: "" };
    const ms = s.rttMs;
    const dot = ms <= 90 ? "🟢" : ms <= 220 ? "🟡" : "🔴";
    const cls = ms <= 90 ? "" : ms <= 220 ? "warn" : "bad";
    return { text: `${modeLabel} · ${dot} ${ms}ms`, cls };
  }

  function updateRoomNetBadge() {
    if (!roomNetBadgeEl || !session || !session.online) return;
    const net = formatNetPill(session);
    roomNetBadgeEl.textContent = net.text;
    roomNetBadgeEl.className = "room-net-badge" + (net.cls ? ` ${net.cls}` : "");
  }

  function updateHudRoom() {
    if (session && session.online && session.room) {
      const net = formatNetPill(session);
      hudRoomEl.textContent = `SALA ${session.room.code} · 👥 ${session.players.length} · ${net.text}`;
      hudRoomEl.classList.remove("hidden");
    } else {
      hudRoomEl.classList.add("hidden");
    }
  }

  const storyPlayer = new StoryPlayer({
    overlay: document.getElementById("story-overlay"),
    badgeEl: document.getElementById("story-church-badge"),
    titleEl: document.getElementById("story-church-title"),
    subtitleEl: document.getElementById("story-church-subtitle"),
    speakerEl: document.getElementById("story-speaker-name"),
    roleEl: document.getElementById("story-speaker-role"),
    textEl: document.getElementById("story-text"),
    dotsEl: document.getElementById("story-dots"),
    portraitCanvas: document.getElementById("story-portrait"),
    nextBtn: document.getElementById("btn-story-next"),
    skipBtn: document.getElementById("btn-story-skip"),
    sheet,
    config,
    soundFX,
  });

  function launchGame({ levelIdx, room }) {
    setCurrentLevel(levelIdx);
    const lvl = LEVELS[currentLevelIdx];
    const diff = room?.difficulty || session?.room?.difficulty || settings.difficulty || "normal";
    document.getElementById("hud-level-tag").textContent = `IGLESIA ${lvl.id}/${LEVELS.length}`;
    document.getElementById("hud-level-name").textContent = lvl.name;
    updateHudRoom();

    const localAura = getSelectedAura(getTotalStars());
    const roster = (room ? room.players : session.players).map((p) => ({
      id: p.id,
      name: p.name,
      charId: p.charId || charIds[0],
      aura: p.id === session.selfId ? localAura : "none",
    }));

    const requestedBots = session.online
      ? Number(room?.botCount ?? session?.room?.botCount ?? 0)
      : Number(soloBotSelectEl?.value ?? session?.room?.botCount ?? 1);
    const botCount = Math.max(0, Math.min(6, requestedBots || 0));
    if (botCount > 0) {
      const used = new Set(roster.map((r) => r.charId));
      const avail = charIds.filter((cid) => !used.has(cid));
      for (let i = 0; i < botCount && i < avail.length; i++) {
        const cid = avail[i];
        const cConf = config.characters[cid] || {};
        roster.push({
          id: `bot_${i + 1}`,
          name: `🤖 ${cConf.name || `Bot ${i + 1}`}`,
          charId: cid,
          isBot: true,
        });
      }
    }

    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    input.releaseAll();
    modalPauseEl.classList.add("hidden");
    showScreen("game");
    const startNow = () => {
      if (!session) return;
      input.releaseAll();
      engine.startLevel({
        level: lvl,
        roster,
        selfId: session.selfId,
        session,
        difficulty: diff,
      });
    };
    storyPlayer.play(lvl, startNow);
  }

  // ===================== GESTIÓN DE SESIÓN (SOLO / ONLINE) =====================
  function closeSession() {
    storyPlayer.close();
    engine.stop();
    uiBridge.hideResultModal();
    uiBridge.hideEventBanner();
    modalPauseEl.classList.add("hidden");
    lobbyChatMap.clear();
    if (session) {
      session.close();
      session = null;
    }
    prevMemberIds = new Set();
  }

  function attachSession(s) {
    session = s;
    lobbyChatMap.clear();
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
      if (engine.running) {
        engine.syncRoster(room.players);
      }
      updateHudRoom();
      updateRoomNetBadge();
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

    s.on("ping", () => {
      if (session !== s) return;
      updateHudRoom();
      updateRoomNetBadge();
    });

    s.on("chat", ({ from, name, text }) => {
      if (session !== s || !text) return;
      const sender = s.players.find((p) => p.id === from);
      const who = name || sender?.name || "Servidor";
      const expiry = Date.now() + 5000;
      lobbyChatMap.set(from, { text, until: expiry });
      soundFX.playEmote();
      if (from !== s.selfId) {
        showToast(`💬 ${who}: ${text}`);
      }
      if (document.body.dataset.screen === "select") {
        renderLobby();
      }
      setTimeout(() => {
        const cur = lobbyChatMap.get(from);
        if (cur && cur.until <= Date.now()) {
          lobbyChatMap.delete(from);
          if (session === s && document.body.dataset.screen === "select") {
            renderLobby();
          }
        }
      }, 5100);
    });

    s.on("reconnecting", ({ code }) => {
      if (session !== s) return;
      showToast(`🔄 Reconectando a la sala ${code}…`);
    });

    s.on("left", ({ id, name }) => {
      if (session !== s) return;
      lobbyChatMap.delete(id);
      showToast(`🚪 ${name} salió de la sala`);
      engine.removePlayer(id);
      updateHudRoom();
    });

    s.on("toLobby", () => {
      if (session !== s) return;
      engine.stop();
      uiBridge.hideResultModal();
      uiBridge.hideEventBanner();
      modalPauseEl.classList.add("hidden");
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

  // Desafío del Día (1 jugador + compas bot opcionales, iglesia y dificultad determinísticas)
  if (playDailyBtn) {
    playDailyBtn.addEventListener("click", () => {
      soundFX.ensureContext();
      setNetStatus("");
      closeSession();
      const daily = getDailyChallenge();
      activeDailyChallenge = daily;
      const lvl = LEVELS[daily.levelIdx] || LEVELS[0];
      const s = new LocalSession(getMyName(), daily.levelIdx, daily.difficulty);
      attachSession(s);
      autoPickFirstFree(s);
      renderLobby();
      showScreen("select");
      showToast(`📅 Desafío del Día: ${lvl.name} (${daily.modifier.label})`);
    });
  }

  // Jugar Solo (1 jugador, offline)
  document.getElementById("btn-solo").addEventListener("click", () => {
    soundFX.ensureContext();
    setNetStatus("");
    activeDailyChallenge = null;
    closeSession();
    const s = new LocalSession(getMyName(), currentLevelIdx, settings.difficulty);
    attachSession(s);
    autoPickFirstFree(s);
    renderLobby();
    showScreen("select");
  });

  async function createOnlineRoom(toastMsg = "") {
    if (connecting) return;
    activeDailyChallenge = null;
    soundFX.ensureContext();
    setNetStatus("🌐 Conectando sala online…");
    connecting = true;
    const s = new OnlineSession();
    try {
      await s.connect();
      setNetStatus("");
      attachSession(s);
      await s.createRoom(getMyName(), currentLevelIdx, settings.difficulty);
      clearInviteFromUrl();
      inviteBannerEl.classList.add("hidden");
      autoPickFirstFree(s);
      renderLobby();
      showScreen("select");
      if (toastMsg) showToast(toastMsg);
      else if (s.mode === "cloud") showToast("☁️ Sala creada en red Cloud Online");
    } catch (err) {
      s.close();
      if (session === s) session = null;
      setNetStatus(
        err && err.code
          ? err.message
          : "No se pudo conectar para jugar online. Revisá tu conexión o levantá el juego con: node server/server.js"
      );
    } finally {
      connecting = false;
    }
  }

  // Partida Rápida Online: entra a la primera sala disponible o crea una nueva
  const quickMatchBtn = document.getElementById("btn-quick-match");
  if (quickMatchBtn) {
    quickMatchBtn.addEventListener("click", async () => {
      if (connecting) return;
      soundFX.ensureContext();
      setNetStatus("⚡ Buscando sala abierta…");
      try {
        const rooms = await fetchOpenRooms();
        if (rooms.length > 0) {
          await joinRoomByCode(rooms[0].code);
          return;
        }
      } catch {
        /* fallback a crear sala nueva */
      }
      await createOnlineRoom("⚡ Sala pública creada — ¡esperando brigada!");
    });
  }

  // Crear Sala Online
  document.getElementById("btn-create-room").addEventListener("click", () => createOnlineRoom());

  async function joinRoomByCode(rawCode) {
    if (connecting) return;
    activeDailyChallenge = null;
    const code = String(rawCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (code.length !== 4) {
      setNetStatus("Ingresá un código de sala de 4 letras o números.");
      joinCodeEl.focus();
      return;
    }
    soundFX.ensureContext();
    setNetStatus("🌐 Buscando sala online…");
    connecting = true;
    const s = new OnlineSession();
    try {
      await s.connect();
      attachSession(s);
      await s.joinRoom(code, getMyName());
      setNetStatus("");
      clearInviteFromUrl();
      inviteBannerEl.classList.add("hidden");
      if (s.room?.status === "playing") {
        if (!engine.running) launchGame({ levelIdx: s.room.levelIdx || 0, room: s.room });
      } else {
        autoPickFirstFree(s);
        renderLobby();
        showScreen("select");
      }
    } catch (err) {
      s.close();
      if (session === s) session = null;
      setNetStatus(
        err && err.code
          ? err.message
          : "No se pudo conectar para jugar online. Revisá tu conexión o levantá el juego con: node server/server.js"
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

  async function copyRoomInvite() {
    if (!session || !session.room || !session.room.code) return;
    const link = buildInviteLink(session.room.code);
    try {
      await navigator.clipboard.writeText(link);
      showToast(`📋 ¡Link de la sala ${session.room.code} copiado!`);
    } catch {
      window.prompt("Copiá este link para invitar a tus amigos:", link);
    }
  }

  const roomCodeBoxEl = document.getElementById("room-code-box");
  if (roomCodeBoxEl) {
    roomCodeBoxEl.addEventListener("click", copyRoomInvite);
    roomCodeBoxEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        copyRoomInvite();
      }
    });
  }

  document.querySelectorAll(".lobby-chat-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      soundFX.ensureContext();
      if (session && session.sendChat) session.sendChat(btn.dataset.chat);
    });
  });

  document.getElementById("btn-copy-invite").addEventListener("click", copyRoomInvite);
  document.getElementById("btn-pause-copy").addEventListener("click", copyRoomInvite);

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
  document.getElementById("btn-pause-exit").addEventListener("click", exitToMenu);

  // Pausa y emotes en partida
  document.getElementById("btn-pause").addEventListener("click", () => engine.togglePause());
  document.getElementById("btn-resume-game").addEventListener("click", () => engine.setPaused(false));
  document.getElementById("btn-pause-restart").addEventListener("click", () => {
    if (!session || !session.isHost) return;
    modalPauseEl.classList.add("hidden");
    session.start(currentLevelIdx);
  });
  document.getElementById("btn-pause-settings").addEventListener("click", openSettingsModal);
  document.getElementById("btn-pause-guide").addEventListener("click", openGuideModal);

  document.querySelectorAll(".emote-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      soundFX.ensureContext();
      engine.sendEmote(btn.dataset.emote);
      btn.blur();
    });
  });

  const hudSkillTrigger = document.getElementById("btn-hud-skill");
  if (hudSkillTrigger) {
    hudSkillTrigger.addEventListener("click", () => {
      soundFX.ensureContext();
      engine.usePlayerSkill();
      hudSkillTrigger.blur();
    });
  }

  // ===================== MODAL AJUSTES =====================
  const setMusicVolEl = document.getElementById("set-music-vol");
  const setMusicValEl = document.getElementById("set-music-val");
  const setSfxVolEl = document.getElementById("set-sfx-vol");
  const setSfxValEl = document.getElementById("set-sfx-val");
  const setDiffEl = document.getElementById("set-difficulty");
  const setShakeEl = document.getElementById("set-shake");
  const setTouchEl = document.getElementById("set-touch");

  function syncSettingsUI() {
    const mp = Math.round(settings.musicVolume * 100);
    const sp = Math.round(settings.sfxVolume * 100);
    setMusicVolEl.value = String(mp);
    setMusicValEl.textContent = `${mp}%`;
    setSfxVolEl.value = String(sp);
    setSfxValEl.textContent = `${sp}%`;
    setDiffEl.value = settings.difficulty;
    setShakeEl.checked = settings.screenShake;
    setTouchEl.value = settings.touchMode;
  }

  function openSettingsModal() {
    syncSettingsUI();
    modalSettingsEl.classList.remove("hidden");
  }

  function closeSettingsModal() {
    modalSettingsEl.classList.add("hidden");
  }

  document.getElementById("btn-open-settings").addEventListener("click", openSettingsModal);
  document.getElementById("btn-close-settings").addEventListener("click", closeSettingsModal);
  document.getElementById("btn-save-settings").addEventListener("click", closeSettingsModal);

  setMusicVolEl.addEventListener("input", () => {
    const v = Number(setMusicVolEl.value) / 100;
    setMusicValEl.textContent = `${setMusicVolEl.value}%`;
    settings = saveSettings({ musicVolume: v });
    soundFX.setVolumes(settings);
  });
  setSfxVolEl.addEventListener("input", () => {
    const v = Number(setSfxVolEl.value) / 100;
    setSfxValEl.textContent = `${setSfxVolEl.value}%`;
    settings = saveSettings({ sfxVolume: v });
    soundFX.setVolumes(settings);
  });
  const testSfxBtn = document.getElementById("btn-test-sfx");
  if (testSfxBtn) {
    testSfxBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      soundFX.ensureContext();
      soundFX.playCrit();
    });
  }
  setDiffEl.addEventListener("change", () => {
    settings = saveSettings({ difficulty: setDiffEl.value });
  });
  setShakeEl.addEventListener("change", () => {
    settings = saveSettings({ screenShake: setShakeEl.checked });
    engine.setSettings({ screenShake: settings.screenShake });
  });
  setTouchEl.addEventListener("change", () => {
    settings = saveSettings({ touchMode: setTouchEl.value });
    applyTouchSetting(settings.touchMode);
  });

  document.getElementById("btn-reset-progress").addEventListener("click", () => {
    if (!window.confirm("¿Querés borrar todas tus estrellas, récords y logros?")) return;
    resetProgress();
    renderLevelPicker();
    refreshRankChip();
    showToast("🗑️ Progreso y récords reiniciados");
  });

  // ===================== MODAL GUÍA + MODO PRÁCTICA =====================
  const guideTabMg = document.getElementById("guide-tab-mg");
  const guideTabTeam = document.getElementById("guide-tab-team");
  const guideContentEl = document.getElementById("guide-content");

  function stopPractice() {
    practiceActive = false;
    if (practiceRaf) {
      cancelAnimationFrame(practiceRaf);
      practiceRaf = null;
    }
    mgOverlayEl.classList.remove("practice-front");
    minigames.close(true);
  }

  function startPracticeMinigame(type) {
    soundFX.ensureContext();
    stopPractice();
    modalGuideEl.classList.add("hidden");
    practiceActive = true;
    mgOverlayEl.classList.add("practice-front");
    input.releaseAll();

    const speedMult = DIFFICULTIES[settings.difficulty]?.speedMult || 1;
    minigames.open({
      type,
      specialist: false,
      mate: false,
      touch: input.lastInputType === "touch",
      speedMult,
      practice: true,
      soundFX,
      onSuccess() {
        stopPractice();
        soundFX.playComplete();
        showToast("🎯 ¡Excelente práctica!");
        modalGuideEl.classList.remove("hidden");
      },
      onCancel() {
        stopPractice();
        modalGuideEl.classList.remove("hidden");
      },
    });

    practiceLast = performance.now();
    const tick = (now) => {
      if (!practiceActive || !minigames.isOpen) return;
      const dt = Math.min(0.05, Math.max(0, (now - practiceLast) / 1000));
      practiceLast = now;
      minigames.update(dt, input.snapshot());
      if (practiceActive && minigames.isOpen) {
        practiceRaf = requestAnimationFrame(tick);
      }
    };
    practiceRaf = requestAnimationFrame(tick);
  }

  function renderGuideTab(tab) {
    guideTabMg.classList.toggle("active", tab === "mg");
    guideTabTeam.classList.toggle("active", tab === "team");
    guideTabMg.setAttribute("aria-selected", tab === "mg" ? "true" : "false");
    guideTabTeam.setAttribute("aria-selected", tab === "team" ? "true" : "false");
    guideContentEl.innerHTML = "";

    if (tab === "mg") {
      const grid = document.createElement("div");
      grid.className = "guide-mg-grid";
      GUIDE_MINIGAMES.forEach((item) => {
        const card = document.createElement("div");
        card.className = "guide-mg-card";

        const title = document.createElement("strong");
        title.textContent = `${item.icon} ${item.title}`;

        const spec = document.createElement("small");
        spec.style.color = "var(--color-terracotta)";
        spec.style.fontWeight = "800";
        spec.textContent = `Especialidad: ${item.spec}`;

        const desc = document.createElement("p");
        desc.textContent = item.desc;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-mini";
        btn.textContent = "▶️ Practicar";
        btn.addEventListener("click", () => startPracticeMinigame(item.type));

        card.append(title, spec, desc, btn);
        grid.appendChild(card);
      });
      guideContentEl.appendChild(grid);
    } else {
      const grid = document.createElement("div");
      grid.className = "guide-team-grid";
      Object.values(config.characters).forEach((c) => {
        const card = document.createElement("div");
        card.className = "guide-team-card";
        const objMeta = OBJECT_LABELS[c.specialty];

        const t = document.createElement("strong");
        t.textContent = `${c.name} — ${c.role}`;

        const d = document.createElement("p");
        d.textContent = `Su especialidad (${objMeta ? objMeta.name : c.specialty}) hace ese minijuego más amplio y fácil.`;

        card.append(t, d);
        grid.appendChild(card);
      });

      const rules = document.createElement("div");
      rules.className = "guide-team-card";
      rules.style.gridColumn = "1 / -1";
      const rt = document.createElement("strong");
      rt.textContent = "⚡ Consejos para sacar 3 ⭐";
      const rp = document.createElement("p");
      rp.textContent =
        "En salas online, dividanse según la especialidad de cada uno. Si ocurre un apagón, corran al tablero eléctrico. Y usen las teclas 1-4 (o la barra superior) para avisarse rápido.";
      rules.append(rt, rp);
      grid.appendChild(rules);

      guideContentEl.appendChild(grid);
    }
  }

  function openGuideModal() {
    renderGuideTab("mg");
    modalGuideEl.classList.remove("hidden");
  }

  guideTabMg.addEventListener("click", () => renderGuideTab("mg"));
  guideTabTeam.addEventListener("click", () => renderGuideTab("team"));
  document.getElementById("btn-open-guide").addEventListener("click", openGuideModal);
  document.getElementById("btn-close-guide").addEventListener("click", () => modalGuideEl.classList.add("hidden"));

  // ===================== MODAL LOGROS Y ESTADÍSTICAS =====================
  function openStatsModal() {
    const stats = getStats();
    const stars = getTotalStars();
    const rank = getBrigadeRank(stars, stats);

    const rankBox = document.getElementById("stats-rank-box");
    rankBox.innerHTML = "";
    const left = document.createElement("div");
    const rTitle = document.createElement("strong");
    rTitle.style.fontSize = "1.05rem";
    rTitle.textContent = `${rank.icon} Rango: ${rank.title}`;
    const rSub = document.createElement("div");
    rSub.style.fontSize = "0.8rem";
    rSub.style.fontWeight = "800";
    rSub.style.color = "var(--color-olive-light)";
    rSub.textContent = `Estrellas totales: ⭐ ${stars} / ${LEVELS.length * 3}`;
    left.append(rTitle, rSub);

    const right = document.createElement("div");
    right.style.fontWeight = "900";
    right.style.color = "var(--color-olive)";
    const unlockedCount = ACHIEVEMENTS.filter((a) => !!stats.unlocked[a.id]).length;
    right.textContent = `🏆 ${unlockedCount} / ${ACHIEVEMENTS.length} logros`;
    rankBox.append(left, right);

    const sumEl = document.getElementById("stats-summary");
    sumEl.innerHTML = "";
    [
      { label: "Iglesias listas", val: stats.gamesWon },
      { label: "Reparaciones", val: stats.totalFixes },
      { label: "Especialidades", val: stats.specFixes },
      { label: "Mates cebados", val: stats.matesServed },
      { label: "Mejor Puntaje", val: `${stats.bestScore || 0} pts` },
      { label: "Combo Máximo", val: `x${stats.bestCombo || 1}` },
    ].forEach((s) => {
      const pill = document.createElement("div");
      pill.className = "stat-pill";
      const v = document.createElement("strong");
      v.textContent = String(s.val);
      const l = document.createElement("small");
      l.textContent = s.label;
      pill.append(v, l);
      sumEl.appendChild(pill);
    });

    const achGrid = document.getElementById("achievements-grid");
    achGrid.innerHTML = "";
    ACHIEVEMENTS.forEach((a) => {
      const unlocked = !!stats.unlocked[a.id];
      const card = document.createElement("div");
      card.className = "ach-card" + (unlocked ? "" : " locked");

      const ic = document.createElement("span");
      ic.className = "ach-icon";
      ic.textContent = unlocked ? a.icon : "🔒";

      const txt = document.createElement("div");
      const t = document.createElement("strong");
      t.textContent = a.title;
      const d = document.createElement("small");
      d.textContent = a.desc;
      txt.append(t, d);

      card.append(ic, txt);
      achGrid.appendChild(card);
    });

    modalStatsEl.classList.remove("hidden");
  }

  document.getElementById("btn-open-stats").addEventListener("click", openStatsModal);
  document.getElementById("btn-close-stats").addEventListener("click", () => modalStatsEl.classList.add("hidden"));

  // Escape cierra modales superiores cuando están abiertos
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || practiceActive) return;
    if (!modalSettingsEl.classList.contains("hidden")) {
      modalSettingsEl.classList.add("hidden");
    } else if (!modalGuideEl.classList.contains("hidden")) {
      modalGuideEl.classList.add("hidden");
    } else if (!modalStatsEl.classList.contains("hidden")) {
      modalStatsEl.classList.add("hidden");
    }
  });

  // ===================== BOTONES DE AUDIO Y CONTROLES TÁCTILES =====================
  const muteBtn = document.getElementById("btn-mute");
  muteBtn.addEventListener("click", () => {
    const isMuted = soundFX.toggleMute();
    muteBtn.textContent = isMuted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-pressed", isMuted ? "true" : "false");
  });

  const touchBtn = document.getElementById("btn-toggle-touch");
  touchBtn.addEventListener("click", () => {
    const visible = syncTouchClass();
    mobileControlsEl.classList.remove("force-show", "force-hide");
    const nowVisible = syncTouchClass();
    if (visible === nowVisible) {
      mobileControlsEl.classList.add(visible ? "force-hide" : "force-show");
    }
    syncTouchClass();
  });

  const fullscreenBtn = document.getElementById("btn-fullscreen");
  const rotateFsBtn = document.getElementById("btn-rotate-fs");
  async function toggleFullscreenLandscape() {
    soundFX.ensureContext();
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => document.documentElement.requestFullscreen());
        if (window.screen && window.screen.orientation && window.screen.orientation.lock) {
          window.screen.orientation.lock("landscape").catch(() => {});
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      /* fullscreen o bloqueo de orientación no soportado en este navegador */
    }
  }
  if (fullscreenBtn) fullscreenBtn.addEventListener("click", toggleFullscreenLandscape);
  if (rotateFsBtn) rotateFsBtn.addEventListener("click", toggleFullscreenLandscape);
  document.addEventListener("fullscreenchange", () => {
    if (fullscreenBtn) fullscreenBtn.textContent = document.fullscreenElement ? "🗗" : "⛶";
    syncTouchClass();
  });

  window.addEventListener("resize", syncTouchClass);
  window.addEventListener("orientationchange", syncTouchClass);
  syncTouchClass();
}

init();