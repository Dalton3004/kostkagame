import { TILE_CODES, SOLID_TILES, DIFFICULTIES, getStarRating, getTimeLimit } from "./levels.js";
import { ChurchObject, ParticleFX, FloatingText, PowerUp, Player, PLAYER_COLORS, OBJECT_LABELS, SKILL_META } from "./entities.js";
import { MissionTracker } from "./missions.js";
import { EventDirector } from "./events.js";
import { pickBark, ConfettiSystem } from "./personality.js";

const PREFERS_REDUCED_MOTION =
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class SpriteAnimator {
  constructor(animationsConfig, initialAnim = "idle") {
    this.animations = animationsConfig || {};
    // Fallback robusto: si el personaje no trae "idle", usar la primera animación disponible
    this.fallback = this.animations.idle ? "idle" : Object.keys(this.animations)[0];
    this.current = this.animations[initialAnim] ? initialAnim : this.fallback;
    this.elapsed = 0;
  }

  setAnimation(name) {
    if (this.current !== name && this.animations[name]) {
      this.current = name;
      this.elapsed = 0;
    }
  }

  update(dt) {
    this.elapsed += dt;
  }

  draw(ctx, sheet, x, y, flipX = false, boxSize = 64) {
    const spec = this.animations[this.current] || this.animations[this.fallback];
    if (!spec) return;
    const frames = Math.max(1, spec.frames || 1);
    const frame = Math.floor(this.elapsed * (spec.fps || 1)) % frames;
    const sx = spec.x + frame * spec.w;
    const sy = spec.y;
    // Anclar abajo-centro dentro de la caja de 64px (soporta sprites de otro tamaño)
    const dx = x + Math.round((boxSize - spec.w) / 2);
    const dy = y + (boxSize - spec.h);

    ctx.save();
    if (flipX) {
      ctx.translate(dx + spec.w, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, spec.w, spec.h, 0, 0, spec.w, spec.h);
    } else {
      ctx.drawImage(sheet, sx, sy, spec.w, spec.h, dx, dy, spec.w, spec.h);
    }
    ctx.restore();
  }
}

/**
 * Audio sintetizado con Web Audio API.
 * El AudioContext se crea SOLO dentro de un gesto real del usuario (touchend / pointerup /
 * click / keydown) para que iOS Safari y Chrome móvil lo desbloqueen sin warnings en consola.
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicVolume = 0.7;
    this.sfxVolume = 0.85;
    this.musicInterval = null;
    this.noteIndex = 0;
    this.primed = false;
    this.wasRunningBeforeHide = false;
    this.unlockEvents = ["touchend", "pointerup", "click", "keydown"];
    this.boundUnlock = (e) => this.handleUnlockGesture(e);
    this.installUnlockListeners();

    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.wasRunningBeforeHide = this.ctx.state === "running";
        if (this.wasRunningBeforeHide) this.ctx.suspend().catch(() => {});
      } else if (this.wasRunningBeforeHide) {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  setVolumes({ musicVolume, sfxVolume } = {}) {
    if (Number.isFinite(musicVolume)) this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    if (Number.isFinite(sfxVolume)) this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
  }

  installUnlockListeners() {
    if (this.listening) return;
    this.listening = true;
    this.unlockEvents.forEach((ev) =>
      window.addEventListener(ev, this.boundUnlock, { capture: true, passive: true })
    );
  }

  removeUnlockListeners() {
    if (!this.listening) return;
    this.listening = false;
    this.unlockEvents.forEach((ev) =>
      window.removeEventListener(ev, this.boundUnlock, { capture: true })
    );
  }

  handleUnlockGesture(e) {
    // Escape y teclas modificadoras no cuentan como activación de usuario en Chrome
    if (e && e.type === "keydown") {
      if (["Escape", "Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"].includes(e.key)) return;
    }
    this.unlock();
  }

  unlock() {
    // Si el navegador expone userActivation, no crear el contexto fuera de un gesto válido
    const ua = navigator.userActivation;
    if (!this.ctx) {
      if (ua && !ua.isActive) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        this.removeUnlockListeners();
        return;
      }
      try {
        this.ctx = new AudioCtx();
      } catch {
        this.ctx = null;
        return;
      }
      this.ctx.addEventListener("statechange", () => {
        if (!this.ctx) return;
        if (this.ctx.state === "running") {
          this.removeUnlockListeners();
        } else if (!document.hidden) {
          // iOS puede pasar a "interrupted"/"suspended" (llamada, Siri): re-armar el desbloqueo
          this.installUnlockListeners();
        }
      });
    }

    if (this.ctx.state !== "running" && this.ctx.state !== "closed") {
      this.ctx.resume().catch(() => {});
    }

    // Truco iOS: reproducir un buffer silencioso dentro del gesto
    if (!this.primed) {
      try {
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.ctx.destination);
        src.start(0);
        this.primed = true;
      } catch {
        /* ignorar */
      }
    }

    if (this.ctx.state === "running") this.removeUnlockListeners();
  }

  ensureContext() {
    this.unlock();
  }

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration, type = "square", gainVal = 0.08, delay = 0, isMusic = false) {
    if (this.muted || !this.ready) return;
    const vol = isMusic ? this.musicVolume : this.sfxVolume;
    const scaled = gainVal * vol;
    if (scaled <= 0.0005) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(scaled, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playWork(kind) {
    if (kind === "spark") {
      this.tone(720, 0.07, "sawtooth", 0.06);
      this.tone(420, 0.06, "square", 0.05, 0.04);
    } else if (kind === "clean") {
      this.tone(520, 0.09, "triangle", 0.07);
    } else {
      this.tone(190, 0.08, "square", 0.08);
    }
  }

  playHit() {
    this.tone(740, 0.07, "triangle", 0.09, 0);
    this.tone(987.77, 0.09, "triangle", 0.08, 0.05);
  }

  playMiss() {
    this.tone(210, 0.14, "sawtooth", 0.09, 0);
    this.tone(165, 0.16, "sawtooth", 0.08, 0.08);
  }

  playTick() {
    this.tone(540, 0.04, "sine", 0.05, 0);
  }

  playJoin() {
    this.tone(587.33, 0.08, "triangle", 0.07, 0);
    this.tone(880, 0.12, "triangle", 0.08, 0.07);
  }

  playEmote() {
    this.tone(783.99, 0.06, "sine", 0.06, 0);
    this.tone(1046.5, 0.08, "sine", 0.06, 0.05);
  }

  playDash() {
    this.tone(320, 0.07, "triangle", 0.07, 0);
    this.tone(540, 0.08, "sine", 0.06, 0.03);
  }

  playPowerup() {
    [587.33, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      this.tone(f, 0.1, "triangle", 0.08, idx * 0.05);
    });
  }

  playCombo(level) {
    const base = 523.25 * (1 + Math.min(4, level) * 0.15);
    this.tone(base, 0.08, "triangle", 0.09, 0);
    this.tone(base * 1.25, 0.11, "triangle", 0.09, 0.05);
  }

  playUrgent() {
    this.tone(880, 0.09, "triangle", 0.1, 0);
    this.tone(1174.66, 0.14, "triangle", 0.11, 0.08);
  }

  playComplete() {
    this.tone(523.25, 0.1, "triangle", 0.1, 0);
    this.tone(659.25, 0.1, "triangle", 0.1, 0.075);
    this.tone(783.99, 0.16, "triangle", 0.11, 0.15);
    this.tone(1046.5, 0.22, "sine", 0.08, 0.21);
  }

  playMate() {
    this.tone(440, 0.09, "sine", 0.1, 0);
    this.tone(587.33, 0.09, "sine", 0.1, 0.07);
    this.tone(880, 0.18, "triangle", 0.1, 0.14);
  }

  playSelect() {
    this.tone(523.25, 0.055, "triangle", 0.07, 0);
    this.tone(659.25, 0.075, "sine", 0.06, 0.04);
  }

  playBell() {
    this.tone(523.25, 0.9, "sine", 0.14, 0);
    this.tone(1046.5, 0.6, "sine", 0.07, 0);
    this.tone(783.99, 0.75, "triangle", 0.06, 0.02);
  }

  playChaos() {
    this.tone(310, 0.14, "sawtooth", 0.1, 0);
    this.tone(245, 0.22, "sawtooth", 0.1, 0.14);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, "triangle", 0.12, idx * 0.12);
    });
  }

  playDefeat() {
    this.tone(392, 0.2, "sawtooth", 0.09, 0);
    this.tone(349.23, 0.2, "sawtooth", 0.09, 0.18);
    this.tone(293.66, 0.4, "sawtooth", 0.09, 0.36);
  }

  playCrit() {
    this.tone(880, 0.08, "triangle", 0.11, 0);
    this.tone(1174.66, 0.1, "triangle", 0.11, 0.06);
    this.tone(1567.98, 0.18, "sine", 0.12, 0.12);
  }

  playRelay(chain = 1) {
    const base = 523.25 + Math.min(4, Math.max(1, chain)) * 65;
    this.tone(base, 0.09, "triangle", 0.1, 0);
    this.tone(base * 1.25, 0.14, "sine", 0.11, 0.07);
  }

  playMissionDone() {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, i) => this.tone(f, 0.14, "triangle", 0.11, i * 0.07));
  }

  playEventAlert(kind = "") {
    if (kind === "lluvia") {
      this.tone(145, 0.28, "sine", 0.1, 0);
      this.tone(660, 0.07, "sine", 0.07, 0.14);
      this.tone(520, 0.09, "sine", 0.07, 0.22);
    } else if (kind === "visita_parroco" || kind === "fieles") {
      this.tone(523.25, 0.15, "triangle", 0.1, 0);
      this.tone(659.25, 0.22, "triangle", 0.11, 0.14);
    } else if (kind === "hora_pico") {
      this.playBell();
      this.tone(783.99, 0.16, "triangle", 0.1, 0.12);
      this.tone(1046.5, 0.22, "triangle", 0.1, 0.22);
    } else {
      this.playChaos();
    }
  }

  startMenuMusic() {
    if (this.musicMode === "menu" && this.musicInterval) return;
    this.stopMusic();
    // Arpegio acústico cálido (C -> Am -> F -> G) estilo cozy indie
    const arp = [
      261.63, 329.63, 392.0, 523.25,
      220.0, 261.63, 329.63, 440.0,
      174.61, 220.0, 261.63, 349.23,
      196.0, 246.94, 293.66, 392.0,
    ];
    const bass = [130.81, 110.0, 87.31, 98.0];
    this.noteIndex = 0;
    this.musicMode = "menu";
    this.musicInterval = setInterval(() => {
      if (!this.muted && this.ready) {
        const idx = this.noteIndex % arp.length;
        this.tone(arp[idx], 0.34, "sine", 0.028, 0, true);
        if (idx % 4 === 0) {
          this.tone(bass[Math.floor(idx / 4) % bass.length], 0.65, "triangle", 0.022, 0, true);
        }
        this.noteIndex++;
      }
    }, 440);
  }

  startMusic() {
    this.stopMusic();
    const melody = [
      261.63, 329.63, 392.0, 329.63,
      293.66, 349.23, 440.0, 349.23,
      261.63, 329.63, 392.0, 523.25,
      493.88, 392.0, 329.63, 293.66,
    ];
    const bass = [130.81, 146.83, 130.81, 98.0];
    this.noteIndex = 0;
    this.musicMode = "game";
    this.musicInterval = setInterval(() => {
      if (!this.muted && this.ready) {
        const idx = this.noteIndex % melody.length;
        this.tone(melody[idx], 0.16, "triangle", 0.034, 0, true);
        if (idx % 4 === 0) {
          this.tone(bass[Math.floor(idx / 4) % bass.length], 0.38, "sine", 0.028, 0, true);
        }
        this.noteIndex++;
      }
    }, 280);
  }

  stopMusic() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    this.musicMode = null;
  }
}

const ACTION_CODES = new Set(["Space", "KeyE", "Enter"]);

export class InputHandler {
  constructor() {
    this.keys = new Set();
    this.justPressed = new Set();
    this.justReleasedAction = false;
    this.touchDirs = new Set();
    this.touchAction = false;
    this.lastInputType =
      window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? "touch" : "keyboard";

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (typing) return;

      if (
        document.body.dataset.screen === "game" &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)
      ) {
        e.preventDefault();
      }
      this.lastInputType = "keyboard";
      if (!e.repeat) this.justPressed.add(e.code);
      this.keys.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (ACTION_CODES.has(e.code)) this.justReleasedAction = true;
    });

    window.addEventListener("blur", () => this.releaseAll());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.releaseAll();
    });
  }

  releaseAll() {
    this.keys.clear();
    this.justPressed.clear();
    this.justReleasedAction = false;
    this.touchDirs.clear();
    this.touchAction = false;
    if (this.dpadButtons) this.dpadButtons.forEach((b) => b.classList.remove("pressed"));
    if (this.actionBtnEl) this.actionBtnEl.classList.remove("pressed");
    if (this.dashBtnEl) this.dashBtnEl.classList.remove("pressed");
    if (this.skillBtnEl) this.skillBtnEl.classList.remove("pressed");
  }

  /**
   * D-Pad de superficie única: permite deslizar el dedo entre direcciones sin levantarlo
   * (incluye diagonales). El botón de acción rastrea su propio pointerId para multitouch.
   */
  bindTouchControls(dpadEl, actionBtnEl, dashBtnEl = null, skillBtnEl = null) {
    if (!dpadEl || !actionBtnEl) return;
    this.actionBtnEl = actionBtnEl;
    this.dpadButtons = Array.from(dpadEl.querySelectorAll(".dpad-btn"));
    const btnByDir = {};
    this.dpadButtons.forEach((b) => {
      btnByDir[b.dataset.dir] = b;
    });

    let dpadPointer = null;

    const applyDirs = (dirs) => {
      for (const d of dirs) {
        if (!this.touchDirs.has(d)) this.justPressed.add(`Touch_${d}`);
      }
      this.touchDirs.clear();
      dirs.forEach((d) => this.touchDirs.add(d));
      Object.entries(btnByDir).forEach(([dir, b]) => b.classList.toggle("pressed", dirs.includes(dir)));
    };

    const dirsFromPoint = (clientX, clientY) => {
      const rect = dpadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dead = rect.width * 0.12;
      if (Math.hypot(dx, dy) < dead) return [];
      const angle = Math.atan2(dy, dx);
      const sector = Math.round(angle / (Math.PI / 4));
      const map = {
        0: ["right"],
        1: ["right", "down"],
        2: ["down"],
        3: ["left", "down"],
        4: ["left"],
        "-4": ["left"],
        "-3": ["left", "up"],
        "-2": ["up"],
        "-1": ["right", "up"],
      };
      return map[String(sector)] || [];
    };

    dpadEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.lastInputType = "touch";
      dpadPointer = e.pointerId;
      try {
        dpadEl.setPointerCapture(e.pointerId);
      } catch {
        /* ignorar */
      }
      applyDirs(dirsFromPoint(e.clientX, e.clientY));
    });
    dpadEl.addEventListener("pointermove", (e) => {
      if (e.pointerId !== dpadPointer) return;
      e.preventDefault();
      applyDirs(dirsFromPoint(e.clientX, e.clientY));
    });
    const endDpad = (e) => {
      if (e.pointerId !== dpadPointer) return;
      dpadPointer = null;
      applyDirs([]);
    };
    dpadEl.addEventListener("pointerup", endDpad);
    dpadEl.addEventListener("pointercancel", endDpad);
    dpadEl.addEventListener("lostpointercapture", endDpad);
    dpadEl.addEventListener("contextmenu", (e) => e.preventDefault());

    let actionPointer = null;
    actionBtnEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.lastInputType = "touch";
      actionPointer = e.pointerId;
      try {
        actionBtnEl.setPointerCapture(e.pointerId);
      } catch {
        /* ignorar */
      }
      if (!this.touchAction) this.justPressed.add("TouchAction");
      this.touchAction = true;
      actionBtnEl.classList.add("pressed");
      if (navigator.vibrate) navigator.vibrate(8);
    });
    const endAction = (e) => {
      if (e.pointerId !== actionPointer) return;
      actionPointer = null;
      if (this.touchAction) this.justReleasedAction = true;
      this.touchAction = false;
      actionBtnEl.classList.remove("pressed");
    };
    actionBtnEl.addEventListener("pointerup", endAction);
    actionBtnEl.addEventListener("pointercancel", endAction);
    actionBtnEl.addEventListener("lostpointercapture", endAction);
    actionBtnEl.addEventListener("contextmenu", (e) => e.preventDefault());

    if (dashBtnEl) {
      this.dashBtnEl = dashBtnEl;
      let dashPointer = null;
      dashBtnEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.lastInputType = "touch";
        dashPointer = e.pointerId;
        this.justPressed.add("TouchDash");
        dashBtnEl.classList.add("pressed");
      });
      const endDash = (e) => {
        if (dashPointer !== null && e.pointerId !== dashPointer) return;
        dashPointer = null;
        dashBtnEl.classList.remove("pressed");
      };
      dashBtnEl.addEventListener("pointerup", endDash);
      dashBtnEl.addEventListener("pointercancel", endDash);
      dashBtnEl.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    if (skillBtnEl) {
      this.skillBtnEl = skillBtnEl;
      let skillPointer = null;
      skillBtnEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.lastInputType = "touch";
        skillPointer = e.pointerId;
        this.justPressed.add("TouchSkill");
        skillBtnEl.classList.add("pressed");
      });
      const endSkill = (e) => {
        if (skillPointer !== null && e.pointerId !== skillPointer) return;
        skillPointer = null;
        skillBtnEl.classList.remove("pressed");
      };
      skillBtnEl.addEventListener("pointerup", endSkill);
      skillBtnEl.addEventListener("pointercancel", endSkill);
      skillBtnEl.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }

  snapshot() {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touchDirs.has("left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touchDirs.has("right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touchDirs.has("up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touchDirs.has("down");
    const action =
      this.keys.has("Space") ||
      this.keys.has("KeyE") ||
      this.keys.has("Enter") ||
      this.touchAction;

    const jp = this.justPressed;
    const snap = {
      dx: (right ? 1 : 0) - (left ? 1 : 0),
      dy: (down ? 1 : 0) - (up ? 1 : 0),
      left,
      right,
      up,
      down,
      action,
      leftP: jp.has("KeyA") || jp.has("ArrowLeft") || jp.has("Touch_left"),
      rightP: jp.has("KeyD") || jp.has("ArrowRight") || jp.has("Touch_right"),
      upP: jp.has("KeyW") || jp.has("ArrowUp") || jp.has("Touch_up"),
      downP: jp.has("KeyS") || jp.has("ArrowDown") || jp.has("Touch_down"),
      actionP: jp.has("Space") || jp.has("KeyE") || jp.has("Enter") || jp.has("TouchAction"),
      actionR: this.justReleasedAction,
      dashP: jp.has("ShiftLeft") || jp.has("ShiftRight") || jp.has("KeyK") || jp.has("TouchDash"),
      skillP: jp.has("KeyQ") || jp.has("KeyF") || jp.has("TouchSkill"),
      escP: jp.has("Escape"),
      pauseP: jp.has("KeyP") || jp.has("Escape"),
      emote1P: jp.has("Digit1") || jp.has("Numpad1"),
      emote2P: jp.has("Digit2") || jp.has("Numpad2"),
      emote3P: jp.has("Digit3") || jp.has("Numpad3"),
      emote4P: jp.has("Digit4") || jp.has("Numpad4"),
    };
    this.justPressed.clear();
    this.justReleasedAction = false;
    return snap;
  }

  getPlayerControls() {
    return this.snapshot();
  }
}

export const EMOTES = {
  1: "🆘 ¡Ayuda acá!",
  2: "⚡ ¡Yo me encargo!",
  3: "🧉 ¡Hora del mate!",
  4: "🙌 ¡Vamos equipo!",
};

export class GameEngine {
  constructor({ canvas, sheet, config, input, soundFX, minigames, ui }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.sheet = sheet;
    this.config = config;
    this.input = input;
    this.soundFX = soundFX;
    this.minigames = minigames || null;
    this.ui = ui;

    // Canvas auxiliar reutilizable para el efecto de apagón (creado UNA sola vez)
    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = canvas.width;
    this.maskCanvas.height = canvas.height;
    this.maskCtx = this.maskCanvas.getContext("2d");

    // "Linterna" pre-renderizada
    this.lightRadius = 140;
    this.lightSprite = document.createElement("canvas");
    this.lightSprite.width = this.lightRadius * 2;
    this.lightSprite.height = this.lightRadius * 2;
    {
      const lctx = this.lightSprite.getContext("2d");
      const r = this.lightRadius;
      const grad = lctx.createRadialGradient(r, r, 20, r, r, r);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.55, "rgba(0,0,0,0.75)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      lctx.fillStyle = grad;
      lctx.fillRect(0, 0, r * 2, r * 2);
    }

    // Mapa estático pre-renderizado al iniciar cada nivel + cache visual arquitectónica
    this.mapCanvas = document.createElement("canvas");
    this.mapCanvas.width = canvas.width;
    this.mapCanvas.height = canvas.height;
    this.mapCtx = this.mapCanvas.getContext("2d");
    this.windowTiles = [];
    this.altarTiles = [];
    this.ambientMotes = Array.from({ length: 18 }, (_, i) => ({
      x: ((i * 197 + 73) % Math.max(200, canvas.width - 128)) + 64,
      y: ((i * 131 + 59) % Math.max(200, canvas.height - 128)) + 64,
      r: 1.4 + (i % 3) * 0.7,
      speed: 8 + (i % 4) * 4,
      phase: i * 0.7,
    }));

    this.running = false;
    this.paused = false;
    this.lastTime = 0;
    this.rafId = null;
    this.time = 0;

    this.level = null;
    this.difficulty = "normal";
    this.screenShakeEnabled = true;
    this.timeLimit = 150;
    this.timeRemaining = 0;
    this.players = [];
    this.playersById = new Map();
    this.localPlayer = null;
    this.selfId = "local";
    this.session = null;
    this.isHost = true;

    this.objects = [];
    this.powerups = [];
    this.nextPowerupTimer = 15;
    this.nextPowerupId = 1;
    this.particles = [];
    this.floatingTexts = [];
    this.triggeredEvents = new Set();
    this.bannerTimer = 0;
    this.isBlackout = false;
    this.blackoutAlpha = 0;
    this.blackoutFlicker = 0;

    // Arcade: puntaje, combo de equipo, pedidos urgentes y pings tácticos
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.COMBO_WINDOW = 13;
    this.lastFixById = null;
    this.relayTimer = 0;
    this.relayChain = 0;
    this.RELAY_WINDOW = 4.5;
    this.nextUrgentTimer = 16;
    this.pings = [];
    this.botMateCooldown = 0;
    this.phases = [];
    this.phaseIdx = 0;
    this.currentPhase = null;
    this.completedPriorTasks = 0;
    this.totalChurchTasks = 0;
    this.doorTiles = [];
    this.lanternTiles = [];
    this.phaseIntroTimer = 0;

    // Estado de minijuegos y red
    this.activeObjectIdx = null;
    this.pendingClaimIdx = null;
    this.pendingClaimTimer = 0;
    this.pendingFix = new Map();
    this.posSendTimer = 0;
    this.stateSendTimer = 0;
    this.stateDirty = false;
    this.lastSentBusy = false;
    this.lastSentAnim = "";
    this.lastSentDash = false;
    this.missions = null;
    this.eventDirector = null;
    this.confetti = new ConfettiSystem();
    this.celebrateRafId = null;

    // Game feel
    this.shakeTime = 0;
    this.shakeDuration = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.lastActionHint = "";
    this._vignetteGrad = null;
    this._vignetteW = 0;
    this._vignetteH = 0;
    this.MAX_PARTICLES = 64;
    this.MAX_FLOATING_TEXTS = 24;
    this.MAX_PINGS = 12;

    this.context = this.buildUpdateContext();
  }

  addPing(ping) {
    if (this.pings.length >= this.MAX_PINGS) this.pings.shift();
    this.pings.push(ping);
  }

  buildUpdateContext() {
    return {
      map: null,
      tileSize: this.config.tileSize,
      objects: null,
      players: null,
      powerups: null,
      comboLevel: 1,
      humanTarget: null,
      soundFX: this.soundFX,
      spawnFX: (fxType, x, y) => {
        if (this.config.fx && this.config.fx[fxType]) {
          if (this.particles.length >= this.MAX_PARTICLES) this.particles.shift();
          this.particles.push(new ParticleFX(fxType, x, y, this.config.fx));
        }
      },
      addFloatingText: (text, x, y, color) => {
        if (this.floatingTexts.length >= this.MAX_FLOATING_TEXTS) this.floatingTexts.shift();
        this.floatingTexts.push(new FloatingText(text, x, y, color));
      },
      onBotFix: (idx, bot) => {
        const obj = this.objects[idx];
        const isSpec = !!(obj && bot && bot.specialty === obj.type);
        this.hostApplyFix(idx, bot.id, isSpec);
      },
      onBotMate: (bot) => this.hostApplyBotMate(bot),
    };
  }

  startLevel({ level, roster, selfId = "local", session = null, difficulty = "normal" }) {
    this.stop();
    this.level = level;
    this.session = session;
    this.selfId = selfId;
    this.isHost = !session || session.isHost;
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : "normal";
    this.paused = false;
    this.missions = new MissionTracker(level.id);
    this.eventDirector = new EventDirector();
    this.confetti.clear();
    if (this.celebrateRafId) {
      cancelAnimationFrame(this.celebrateRafId);
      this.celebrateRafId = null;
    }

    this.phases =
      Array.isArray(level.phases) && level.phases.length > 0
        ? level.phases
        : [
            {
              name: level.name || "Nave Principal",
              theme: "interior",
              map: level.map,
              spawns: level.spawns,
              objects: level.objects,
              chaosEvents: level.chaosEvents || [],
            },
          ];
    this.phaseIdx = 0;
    this.currentPhase = this.phases[0];
    this.completedPriorTasks = 0;
    this.totalChurchTasks = this.phases.reduce(
      (sum, ph) => sum + (ph.objects || []).filter((o) => o.type !== "mesa_mate").length,
      0
    );

    this.timeLimit = getTimeLimit(level, roster.length, this.difficulty);
    this.timeRemaining = this.timeLimit;
    this.nextPowerupId = 1;
    this.botMateCooldown = 0;
    this.bannerTimer = 0;
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.lastFixById = null;
    this.relayTimer = 0;
    this.relayChain = 0;
    this.shakeTime = 0;
    this.flashAlpha = 0;
    this.time = 0;
    this.posSendTimer = 0;
    this.stateSendTimer = 0;
    this.stateDirty = false;
    this.lastSentBusy = false;
    this.lastSentAnim = "";
    this.lastSentDash = false;

    this.ui.hideEventBanner();
    this.ui.hideResultModal();

    const tileSize = this.config.tileSize;
    const initSpawns = this.currentPhase.spawns || level.spawns || [];
    this.playersById.clear();
    this.localPlayer = null;
    this.players = roster.map((entry, idx) => {
      const spawn = initSpawns[idx] || initSpawns[idx % Math.max(1, initSpawns.length)] || { col: 7, row: 9 };
      const charConf = this.config.characters[entry.charId] || Object.values(this.config.characters)[0];
      const p = new Player({
        id: entry.id,
        isLocal: entry.id === selfId,
        isBot: !!entry.isBot,
        playerIndex: idx + 1,
        name: entry.name,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
        charId: entry.charId,
        charConfig: charConf,
        aura: entry.aura || "none",
        x: spawn.col * tileSize,
        y: spawn.row * tileSize,
        animator: new SpriteAnimator(charConf.animations, "idle"),
      });
      this.playersById.set(p.id, p);
      if (p.isLocal) this.localPlayer = p;
      return p;
    });

    this.loadPhase(0, true);
    this.soundFX.playBell();
    this.soundFX.startMusic();

    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  loadPhase(idx, isInitial = false) {
    const ph = this.phases[idx] || this.phases[0];
    if (!ph) return;
    this.phaseIdx = idx;
    this.currentPhase = ph;
    this.phaseIntroTimer = 2.8;
    this.triggeredEvents.clear();
    this.powerups = [];
    this.nextPowerupTimer = isInitial ? 14 : 10;
    this.nextUrgentTimer = isInitial ? 16 : 12;
    this.pings = [];
    this.particles = [];
    this.floatingTexts = [];
    this.isBlackout = false;
    this.blackoutAlpha = 0;
    this.blackoutFlicker = 0;
    this.activeObjectIdx = null;
    this.pendingClaimIdx = null;
    this.pendingClaimTimer = 0;
    this.pendingFix.clear();
    this.lastActionHint = "";
    if (this.minigames) this.minigames.close(true);
    if (this.ui.setActionHint) this.ui.setActionHint({ ready: false, verb: "" });

    const tileSize = this.config.tileSize;
    this.objects = (ph.objects || []).map(
      (o) => new ChurchObject(o.type, o.col, o.row, o.state, tileSize, this.config.objects[o.type])
    );
    this.context.map = ph.map;
    this.context.objects = this.objects;

    const spawns = ph.spawns || this.level.spawns || [];
    this.players.forEach((p, idxP) => {
      const sp = spawns[idxP] || spawns[idxP % Math.max(1, spawns.length)] || { col: 2, row: 9 };
      p.busy = false;
      p.workProgress = 0;
      p.nearbyTarget = null;
      p.botTargetIdx = null;
      p.commandTargetIdx = null;
      p.wantMate = false;
      p.dashTimer = 0;
      p.slipTimer = 0;
      p.slipVelX = 0;
      p.slipVelY = 0;
      if (!isInitial) {
        p.x = sp.col * tileSize;
        p.y = sp.row * tileSize;
        p.targetX = p.x;
        p.targetY = p.y;
        p.currentAnim = "idle";
      }
    });

    if (this.eventDirector) this.eventDirector.resetForPhase(idx);
    this.prerenderMap();
    if (!isInitial) {
      this.flashAlpha = 0.45;
      this.shakeTime = 0.25;
      this.soundFX.playBell();
      this.ui.showEventBanner(`🚪 FASE ${idx + 1}/${this.phases.length}: ${ph.name} (+15s · +300 pts)`);
      this.stateDirty = true;
    }
    this.updateHUD();
    this.updateActionHint();
  }

  advancePhase(nextIdx, fromHostBroadcast = false, hostTr = null, hostSc = null, hostPrior = null) {
    if (!this.running || !this.phases[nextIdx]) return;
    if (fromHostBroadcast) {
      if (Number.isFinite(hostTr)) this.timeRemaining = hostTr;
      if (Number.isFinite(hostSc)) this.score = hostSc;
      if (Number.isFinite(hostPrior)) {
        this.completedPriorTasks = hostPrior;
      } else {
        const prevTasks = this.objects.filter((o) => o.type !== "mesa_mate").length;
        this.completedPriorTasks += prevTasks;
      }
    } else {
      const prevTasks = this.objects.filter((o) => o.type !== "mesa_mate").length;
      this.completedPriorTasks += prevTasks;
      this.timeRemaining = Math.min(this.timeLimit + 35, this.timeRemaining + 15);
      this.score += 300;
      if (this.isHost && this.session && this.session.online) {
        this.session.sendGame(
          {
            k: "phase",
            idx: nextIdx,
            tr: Math.round(this.timeRemaining * 10) / 10,
            sc: this.score,
            cp: this.completedPriorTasks,
          },
          "all"
        );
      }
    }
    this.loadPhase(nextIdx, false);
  }

  prerenderMap() {
    const mctx = this.mapCtx;
    const tileSize = this.config.tileSize;
    if (this.mapCanvas.width !== this.canvas.width || this.mapCanvas.height !== this.canvas.height) {
      this.mapCanvas.width = this.canvas.width;
      this.mapCanvas.height = this.canvas.height;
      this.maskCanvas.width = this.canvas.width;
      this.maskCanvas.height = this.canvas.height;
    }
    mctx.imageSmoothingEnabled = false;
    mctx.clearRect(0, 0, this.mapCanvas.width, this.mapCanvas.height);

    this.windowTiles = [];
    this.altarTiles = [];
    this.doorTiles = [];
    this.lanternTiles = [];
    const map = (this.currentPhase && this.currentPhase.map) || this.level.map;

    for (let r = 0; r < map.length; r++) {
      const rowStr = map[r];
      for (let c = 0; c < rowStr.length; c++) {
        const ch = rowStr[c];
        const x = c * tileSize;
        const y = r * tileSize;
        if (ch === "V") this.windowTiles.push({ col: c, row: r, x, y });
        if (ch === "A") this.altarTiles.push({ col: c, row: r, x, y });
        if (ch === "D") this.doorTiles.push({ col: c, row: r, x, y });

        if (ch === "G" || ch === "H") {
          // Pasto artesanal en paleta oliva / salvia (Stardew / A Short Hike feel)
          mctx.fillStyle = (r + c) % 2 === 0 ? "#6C7357" : "#73795C";
          mctx.fillRect(x, y, tileSize, tileSize);
          const seed = (r * 19 + c * 31) & 15;
          mctx.fillStyle = "#555943";
          mctx.fillRect(x + 8 + (seed % 9), y + 12 + (seed % 7), 4, 6);
          mctx.fillRect(x + 42 - (seed % 8), y + 40 + (seed % 6), 4, 6);
          mctx.fillStyle = "#A9B49A";
          mctx.fillRect(x + 12 + (seed % 7), y + 10 + (seed % 7), 4, 4);
          mctx.fillRect(x + 36 + (seed % 6), y + 26 + (seed % 9), 4, 6);
          if (ch === "G" && (r * 7 + c * 13) % 5 === 0) {
            mctx.fillStyle = (r + c) % 2 === 0 ? "#C9AE67" : "#FAF8F1";
            mctx.fillRect(x + 20 + (seed % 14), y + 22 + (seed % 16), 4, 4);
            mctx.fillStyle = "#B87559";
            mctx.fillRect(x + 22 + (seed % 14), y + 20 + (seed % 16), 2, 2);
          }
          if (ch === "H") {
            mctx.fillStyle = "rgba(41, 43, 38, 0.36)";
            mctx.fillRect(x + 6, y + 46, 52, 14);
            mctx.fillStyle = "#3B3F2E";
            mctx.fillRect(x + 4, y + 8, 56, 46);
            mctx.fillRect(x + 10, y + 4, 44, 52);
            mctx.fillStyle = "#555943";
            mctx.fillRect(x + 8, y + 10, 48, 38);
            mctx.fillRect(x + 14, y + 6, 36, 44);
            mctx.fillStyle = "#73795C";
            mctx.fillRect(x + 12, y + 10, 40, 26);
            mctx.fillRect(x + 18, y + 6, 28, 12);
            mctx.fillStyle = "#A9B49A";
            mctx.fillRect(x + 16, y + 10, 14, 8);
            mctx.fillRect(x + 34, y + 14, 12, 6);
            if ((r + c) % 2 === 0) {
              mctx.fillStyle = "#B87559";
              mctx.fillRect(x + 20, y + 24, 4, 4);
              mctx.fillStyle = "#FAF8F1";
              mctx.fillRect(x + 40, y + 20, 4, 4);
            }
          }
        } else if (ch === "P" || ch === "F") {
          // Adoquines de piedra artesanal en crema / arena / madera
          mctx.fillStyle = "#8C6656";
          mctx.fillRect(x, y, tileSize, tileSize);
          const ox = r % 2 === 0 ? 0 : 16;
          const stones = [
            [2, 2, 28, 28, "#D8CBB5"],
            [32, 2, 30, 28, "#CFC0A6"],
            [2, 32, 30, 30, "#D3C5AC"],
            [34, 32, 28, 30, "#DFD5C3"],
          ];
          for (const [sx, sy, sw, sh, col] of stones) {
            const dx = (sx + ox) % 60;
            const w1 = Math.min(sw, tileSize - 2 - dx);
            if (w1 > 4) {
              mctx.fillStyle = col;
              mctx.fillRect(x + dx, y + sy, w1, sh);
              mctx.fillStyle = "#EDE9DC";
              mctx.fillRect(x + dx, y + sy, w1, 2);
            }
          }
          if (ch === "P" && (r * 11 + c * 5) % 4 === 0) {
            mctx.fillStyle = "#73795C";
            mctx.fillRect(x + 28, y + 28, 6, 4);
          }
          if (ch === "F") {
            mctx.fillStyle = "#6E5043";
            mctx.fillRect(x, y + 40, tileSize, 20);
            mctx.fillStyle = "#8C6656";
            mctx.fillRect(x + 2, y + 42, tileSize - 4, 14);
            mctx.fillStyle = "#D8CBB5";
            mctx.fillRect(x, y + 38, tileSize, 4);
            mctx.fillStyle = "#292B26";
            mctx.fillRect(x, y + 16, tileSize, 4);
            mctx.fillRect(x, y + 32, tileSize, 4);
            for (const bx of [6, 22, 38, 54]) {
              mctx.fillStyle = "#292B26";
              mctx.fillRect(x + bx, y + 8, 5, 32);
              mctx.fillStyle = "#555943";
              mctx.fillRect(x + bx + 1, y + 10, 2, 26);
              mctx.fillStyle = "#C9AE67";
              mctx.fillRect(x + bx, y + 4, 5, 5);
              mctx.fillStyle = "#FAF8F1";
              mctx.fillRect(x + bx + 1, y + 2, 3, 3);
            }
          }
        } else {
          const tileKey = TILE_CODES[ch] || "floor_wood";
          const tSpec = this.config.tiles[tileKey] || this.config.tiles.floor_wood;
          if (!tSpec) {
            mctx.fillStyle = "#8C6656";
            mctx.fillRect(x, y, tileSize, tileSize);
          } else {
            mctx.drawImage(
              this.sheet,
              tSpec.x,
              tSpec.y,
              tSpec.w,
              tSpec.h,
              x,
              y,
              tileSize,
              tileSize
            );
          }
        }

        // Detalles arquitectónicos por tipo de suelo
        if (ch === "R") {
          const leftR = c > 0 && rowStr[c - 1] === "R";
          const rightR = c < rowStr.length - 1 && rowStr[c + 1] === "R";
          if (!leftR) {
            mctx.fillStyle = "#8C6656";
            mctx.fillRect(x, y, 6, tileSize);
            mctx.fillStyle = "#C9AE67";
            mctx.fillRect(x + 2, y, 2, tileSize);
          }
          if (!rightR) {
            mctx.fillStyle = "#8C6656";
            mctx.fillRect(x + tileSize - 6, y, 6, tileSize);
            mctx.fillStyle = "#C9AE67";
            mctx.fillRect(x + tileSize - 4, y, 2, tileSize);
          }
          mctx.fillStyle = "rgba(201, 174, 103, 0.28)";
          mctx.fillRect(x + tileSize / 2 - 2, y + tileSize / 2 - 2, 4, 4);
        } else if (ch === "T") {
          mctx.fillStyle = "rgba(250, 248, 241, 0.08)";
          mctx.fillRect(x, y, tileSize, 2);
          mctx.fillStyle = "rgba(41, 43, 38, 0.14)";
          mctx.fillRect(x, y + tileSize - 2, tileSize, 2);
        } else if (ch === ".") {
          mctx.fillStyle = "rgba(41, 43, 38, 0.1)";
          mctx.fillRect(x, y + Math.floor(tileSize / 2), tileSize, 1);
          mctx.fillRect(x + ((r % 2 === 0 ? 18 : 44) % tileSize), y, 1, tileSize);
        }

        // Sombras cálidas proyectadas por paredes y altar (Ambient Occlusion)
        if (!SOLID_TILES.has(ch)) {
          const up = r > 0 ? map[r - 1][c] : "W";
          const left = c > 0 ? rowStr[c - 1] : "W";
          if (SOLID_TILES.has(up)) {
            mctx.fillStyle = "rgba(41, 43, 38, 0.34)";
            mctx.fillRect(x, y, tileSize, 4);
            if (typeof mctx.createLinearGradient === "function") {
              const g = mctx.createLinearGradient(x, y, x, y + 18);
              g.addColorStop(0, "rgba(41, 43, 38, 0.24)");
              g.addColorStop(1, "rgba(41, 43, 38, 0)");
              mctx.fillStyle = g;
              mctx.fillRect(x, y, tileSize, 18);
            }
          }
          if (SOLID_TILES.has(left)) {
            if (typeof mctx.createLinearGradient === "function") {
              const gl = mctx.createLinearGradient(x, y, x + 10, y);
              gl.addColorStop(0, "rgba(41, 43, 38, 0.18)");
              gl.addColorStop(1, "rgba(41, 43, 38, 0)");
              mctx.fillStyle = gl;
              mctx.fillRect(x, y, 10, tileSize);
            }
          }
        }
      }
    }

    // Macetas artesanales de terracota flanqueando puertas (ambiente habitado)
    for (const d of this.doorTiles) {
      for (const side of [-1, 1]) {
        const px = d.x + (side < 0 ? 4 : tileSize - 16);
        const py = d.y + tileSize - 18;
        mctx.fillStyle = "#B87559";
        mctx.fillRect(px, py + 6, 12, 10);
        mctx.fillStyle = "#8C6656";
        mctx.fillRect(px - 1, py + 4, 14, 3);
        mctx.fillStyle = "#555943";
        mctx.fillRect(px + 2, py - 2, 8, 7);
        mctx.fillStyle = "#A9B49A";
        mctx.fillRect(px + 4, py - 4, 4, 4);
      }
    }

    if (this.currentPhase && this.currentPhase.theme === "exterior") {
      if (map[4] && map[4][8] === "P" && map[4][9] === "P") {
        const mx = 8 * tileSize;
        const my = 4 * tileSize;
        mctx.fillStyle = "#8C6656";
        mctx.fillRect(mx + 14, my + 8, tileSize * 2 - 28, tileSize - 16);
        mctx.fillStyle = "#EDE9DC";
        mctx.fillRect(mx + 18, my + 12, tileSize * 2 - 36, tileSize - 24);
        mctx.fillStyle = "#D8CBB5";
        mctx.fillRect(mx + 26, my + 18, tileSize * 2 - 52, tileSize - 36);
        mctx.fillStyle = "#C9AE67";
        mctx.fillRect(mx + tileSize - 2, my + 16, 4, tileSize - 32);
        mctx.fillRect(mx + tileSize - 14, my + tileSize / 2 - 2, 28, 4);
      }
      for (const lr of [1, 11]) {
        for (const lc of [7, 10]) {
          if (lr >= map.length || lc >= map[lr].length) continue;
          const x = lc * tileSize;
          const y = lr * tileSize;
          if (lr === 1) {
            const pxPost = lc === 7 ? x + 6 : x + 48;
            this.lanternTiles.push({ x: pxPost + 5, y: y + 11 });
            mctx.fillStyle = "#292B26";
            mctx.fillRect(pxPost + 3, y + 6, 4, 24);
            mctx.fillRect(pxPost + 1, y + 4, 8, 3);
            mctx.fillStyle = "#C9AE67";
            mctx.fillRect(pxPost + 1, y + 7, 8, 8);
            mctx.fillStyle = "#FAF8F1";
            mctx.fillRect(pxPost + 3, y + 9, 4, 4);
          } else {
            const pxPost = x + 27;
            this.lanternTiles.push({ x: pxPost + 5, y: y + 14 });
            mctx.fillStyle = "#292B26";
            mctx.fillRect(pxPost + 3, y + 12, 4, 26);
            mctx.fillRect(pxPost + 1, y + 6, 8, 3);
            mctx.fillStyle = "#C9AE67";
            mctx.fillRect(pxPost + 1, y + 9, 8, 8);
            mctx.fillStyle = "#FAF8F1";
            mctx.fillRect(pxPost + 3, y + 11, 4, 4);
          }
        }
      }
    }

    // Velo cálido artesanal sutil sobre el mapa pre-renderizado (0 costo por frame)
    mctx.save();
    mctx.fillStyle =
      this.currentPhase && this.currentPhase.theme === "exterior"
        ? "rgba(237, 233, 220, 0.06)"
        : "rgba(201, 174, 103, 0.05)";
    mctx.fillRect(0, 0, this.mapCanvas.width, this.mapCanvas.height);
    mctx.restore();
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.celebrateRafId) {
      cancelAnimationFrame(this.celebrateRafId);
      this.celebrateRafId = null;
    }
    if (this.minigames) this.minigames.close(true);
    this.activeObjectIdx = null;
    this.pendingClaimIdx = null;
    this.pendingClaimTimer = 0;
    this.soundFX.stopMusic();
    if (this.ui.setActionHint) this.ui.setActionHint({ ready: false, verb: "" });
    if (this.ui.onPauseChange) this.ui.onPauseChange(false);
    this.lastActionHint = "";
  }

  setSettings({ screenShake } = {}) {
    if (typeof screenShake === "boolean") this.screenShakeEnabled = screenShake;
  }

  setPaused(val) {
    if (!this.running) return;
    this.paused = !!val;
    this.input.releaseAll();
    if (this.ui.onPauseChange) this.ui.onPauseChange(this.paused);
  }

  togglePause() {
    this.setPaused(!this.paused);
  }

  sendEmote(code) {
    if (!this.running || !this.localPlayer) return;
    const num = Number(code);
    const text = EMOTES[num];
    if (!text) return;
    this.localPlayer.triggerEmote(text);
    this.soundFX.playEmote();
    this.applyTacticalEmote(num, this.localPlayer);
    if (this.session && this.session.online) {
      this.session.sendGame({ k: "emote", c: num }, "all");
    }
  }

  hostApplyBotMate(bot) {
    if (!this.running) return;
    for (const pl of this.players) {
      pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 10);
    }
    if (bot) {
      bot.matesCount += 1;
      this.context.spawnFX("star", bot.x + 32, bot.y + 24);
      this.context.addFloatingText("🧉 ¡Ronda de Mate! +50% Vel.", bot.x + 32, bot.y - 10, "#4ade80");
    }
    this.soundFX.playMate();
    this.flashAlpha = 0.08;
    this.recordMissionEvent("mate", 1);
  }

  applyTacticalEmote(code, sender) {
    if (!sender) return;
    this.addPing({
      x: sender.x + 32,
      y: sender.y + 48,
      color: sender.color || "#fde047",
      elapsed: 0,
      duration: 1.0,
    });

    if (!this.isHost) return;
    const c = Number(code);

    if (c === 1) {
      // 🆘 ¡Ayuda acá!: asignar la tarea libre más cercana al emisor a un Compa Bot libre
      const sc = sender.getCenter();
      let taskIdx = -1;
      let bestTaskDist = Infinity;
      for (let i = 0; i < this.objects.length; i++) {
        const o = this.objects[i];
        if (o.type === "mesa_mate" || o.state !== "broken" || o.claimedBy) continue;
        const d = Math.hypot(sc.x - o.centerX, sc.y - o.centerY);
        if (d < bestTaskDist) {
          bestTaskDist = d;
          taskIdx = i;
        }
      }
      if (taskIdx >= 0) {
        let freeBot = null;
        let bestBotDist = Infinity;
        for (const p of this.players) {
          if (!p.isBot || p.busy) continue;
          const d = Math.hypot(p.x - sender.x, p.y - sender.y);
          if (d < bestBotDist) {
            bestBotDist = d;
            freeBot = p;
          }
        }
        if (freeBot) {
          freeBot.commandTargetIdx = taskIdx;
          freeBot.wantMate = false;
          freeBot.triggerEmote("🫡 ¡En camino!", 1.8);
        }
      }
    } else if (c === 2) {
      // ⚡ ¡Yo me encargo!: pedir al bot que ceda la tarea cercana al jugador
      const idx = sender.nearbyTarget ? this.objects.indexOf(sender.nearbyTarget) : -1;
      if (idx >= 0) {
        for (const p of this.players) {
          if (!p.isBot) continue;
          if (p.botTargetIdx === idx || p.commandTargetIdx === idx) {
            if (p.busy && p.botTargetIdx === idx) {
              p.busy = false;
              p.workProgress = 0;
              if (this.objects[idx]?.claimedBy === p.id) this.objects[idx].claimedBy = null;
            }
            p.botTargetIdx = null;
            p.commandTargetIdx = null;
            p.triggerEmote("👍 ¡Todo tuyo!", 1.8);
          }
        }
      }
    } else if (c === 3) {
      // 🧉 ¡Hora del mate!: mandar un Compa Bot a cebar mate para el equipo
      if (this.botMateCooldown <= 0) {
        const bot = this.players.find((p) => p.isBot && !p.busy) || this.players.find((p) => p.isBot);
        if (bot) {
          bot.wantMate = true;
          bot.commandTargetIdx = null;
          if (bot.busy && bot.botTargetIdx != null && this.objects[bot.botTargetIdx]?.claimedBy === bot.id) {
            this.objects[bot.botTargetIdx].claimedBy = null;
          }
          bot.busy = false;
          bot.workProgress = 0;
          this.botMateCooldown = 16;
          bot.triggerEmote("🧉 ¡Voy a cebar!", 1.8);
        }
      }
    } else if (c === 4) {
      // 🙌 ¡Vamos equipo!: pequeño empujón de ánimo a compañeros cercanos
      for (const pl of this.players) {
        if (pl === sender) continue;
        if (Math.hypot(pl.x - sender.x, pl.y - sender.y) <= 160) {
          pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 3.5);
          this.context.spawnFX("star", pl.x + 32, pl.y + 32);
          if (pl.isBot) pl.triggerEmote("🙌 ¡Vamos!", 1.6);
        }
      }
    }
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.update(dt);
    this.render();

    if (this.running) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  /** Sacudida de cámara corta. Respeta configuración y prefers-reduced-motion. */
  shake(intensity = 8, duration = 0.35) {
    if (!this.screenShakeEnabled) return;
    const k = PREFERS_REDUCED_MOTION ? 0.25 : 1;
    if (intensity * k >= this.shakeIntensity * (this.shakeTime / (this.shakeDuration || 1))) {
      this.shakeIntensity = intensity * k;
      this.shakeDuration = duration;
      this.shakeTime = duration;
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0) return { ox: 0, oy: 0 };
    const decay = this.shakeTime / this.shakeDuration;
    const mag = this.shakeIntensity * decay * decay;
    return {
      ox: Math.round((Math.random() * 2 - 1) * mag),
      oy: Math.round((Math.random() * 2 - 1) * mag),
    };
  }

  setHost(isHost) {
    const becameHost = !this.isHost && !!isHost;
    this.isHost = !!isHost;
    if (becameHost) {
      this.stateDirty = true;
      // Si estaba esperando confirmación del host anterior, desbloquear
      if (this.pendingClaimIdx != null) {
        const idx = this.pendingClaimIdx;
        this.pendingClaimIdx = null;
        this.pendingClaimTimer = 0;
        const obj = this.objects[idx];
        if (obj && obj.state === "broken" && (!obj.claimedBy || obj.claimedBy === this.selfId)) {
          obj.claimedBy = this.selfId;
          this.openMinigame(idx, obj);
        }
      }
    }
  }

  removePlayer(id) {
    const p = this.playersById.get(id);
    if (!p) return;
    this.playersById.delete(id);
    this.players = this.players.filter((pl) => pl.id !== id);
    for (const obj of this.objects) {
      if (obj.claimedBy === id) {
        obj.claimedBy = null;
        this.stateDirty = true;
      }
    }
  }

  syncRoster(roomPlayers) {
    if (!this.running || !Array.isArray(roomPlayers)) return;
    const tileSize = this.config.tileSize || 64;
    const spawns = (this.currentPhase && this.currentPhase.spawns) || this.level?.spawns || [];
    let added = false;
    for (let i = 0; i < roomPlayers.length; i++) {
      const entry = roomPlayers[i];
      if (!entry || !entry.id || this.playersById.has(entry.id)) continue;
      const botToReplace =
        this.players.find((pl) => pl.isBot && pl.charId === entry.charId) ||
        (this.players.length >= 7 ? this.players.find((pl) => pl.isBot) : null);
      if (botToReplace) this.removePlayer(botToReplace.id);

      const idx = this.players.length;
      const spawn = spawns[idx % Math.max(1, spawns.length)] || { col: 7, row: 9 };
      const charConf = this.config.characters[entry.charId] || Object.values(this.config.characters)[0];
      const p = new Player({
        id: entry.id,
        isLocal: entry.id === this.selfId,
        isBot: false,
        playerIndex: idx + 1,
        name: entry.name,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
        charId: entry.charId,
        charConfig: charConf,
        x: spawn.col * tileSize,
        y: spawn.row * tileSize,
        animator: new SpriteAnimator(charConf.animations, "idle"),
      });
      this.players.push(p);
      this.playersById.set(p.id, p);
      added = true;
    }
    if (added) {
      this.stateDirty = true;
      this.updateHUD();
    }
  }

  // ===================== INTERACCIÓN Y MINIJUEGOS =====================
  requestInteract(obj) {
    const idx = this.objects.indexOf(obj);
    if (idx < 0) return;

    if (obj.type === "mesa_mate") {
      this.openMinigame(idx, obj);
      return;
    }
    if (obj.state !== "broken") return;

    if (obj.claimedBy && obj.claimedBy !== this.selfId) {
      this.soundFX.playMiss();
      this.context.addFloatingText("🔒 Otro servidor está ahí", obj.centerX, obj.y - 8, "#fca5a5");
      return;
    }

    if (this.isHost || !this.session || !this.session.online) {
      obj.claimedBy = this.selfId;
      this.stateDirty = true;
      this.openMinigame(idx, obj);
    } else {
      if (this.pendingClaimIdx != null) return;
      this.pendingClaimIdx = idx;
      this.pendingClaimTimer = 1.2;
      this.session.sendGame({ k: "claim", i: idx }, "host");
    }
  }

  openMinigame(idx, obj) {
    if (!this.minigames || !this.localPlayer) return;
    this.activeObjectIdx = idx;
    this.localPlayer.busy = true;
    this.localPlayer.workProgress = 0;

    const specialist = this.localPlayer.specialty === obj.type;
    const mate = this.localPlayer.mateBuffTimer > 0;
    const assisted = this.players.some(
      (pl) => pl !== this.localPlayer && Math.hypot(pl.x - this.localPlayer.x, pl.y - this.localPlayer.y) <= 145
    );
    const touch = this.input.lastInputType === "touch";
    const speedMult = DIFFICULTIES[this.difficulty]?.speedMult || 1;

    this.minigames.open({
      type: obj.type,
      specialist,
      mate,
      assisted,
      touch,
      speedMult,
      soundFX: this.soundFX,
      onCrit: () => this.onMinigameCrit(idx),
      onProgress: (p) => {
        if (this.localPlayer) this.localPlayer.workProgress = p;
      },
      onSuccess: () => this.onMinigameSuccess(idx),
      onCancel: () => this.onMinigameCancel(idx),
    });
  }

  celebrateMissions(doneList) {
    if (!Array.isArray(doneList) || !doneList.length) return;
    const anchor = this.localPlayer || this.players[0];
    const ax = anchor ? anchor.x + 32 : 576;
    const ay = anchor ? anchor.y - 18 : 220;
    for (const m of doneList) {
      if (this.isHost) this.score += m.reward || 200;
      this.context.spawnFX("star", ax, ay + 24);
      this.context.addFloatingText(`🏆 ¡Misión: ${m.label}! +${m.reward}`, ax, ay, "#fde047");
    }
    this.soundFX.playPowerup();
    this.flashAlpha = 0.14;
    this.stateDirty = true;
  }

  recordMissionEvent(type, value = 1) {
    if (!this.running || !this.missions) return;
    if (!this.isHost && this.session && this.session.online) {
      if (type === "crit" || type === "mate") {
        this.session.sendGame({ k: "mev", t: type, v: value }, "host");
      }
      return;
    }
    const completedNow = this.missions.record(type, value);
    if (completedNow.length) {
      this.soundFX.playMissionDone();
      this.celebrateMissions(completedNow);
    } else if (this.isHost) {
      this.stateDirty = true;
    }
  }

  onMinigameCrit(idx) {
    if (!this.running || !this.localPlayer) return;
    const obj = idx != null ? this.objects[idx] : null;
    this.score += 100;
    this.soundFX.playCrit();
    this.flashAlpha = 0.16;
    const tx = obj ? obj.centerX : this.localPlayer.x + 32;
    const ty = obj ? obj.y - 8 : this.localPlayer.y - 10;
    this.context.spawnFX("star", tx, ty + 20);
    this.context.addFloatingText("⚡ ¡PERFECTO! +100 pts", tx, ty, "#38bdf8");
    this.recordMissionEvent("crit", 1);
    this.updateHUD();
  }

  usePlayerSkill() {
    if (!this.running || this.paused || !this.localPlayer) return false;
    const lp = this.localPlayer;
    if (lp.busy || lp.skillCooldown > 0) return false;
    if (this.minigames && this.minigames.isOpen) return false;

    const meta = lp.skillMeta || SKILL_META[lp.specialty] || SKILL_META.banco;
    lp.skillCooldown = lp.mateBuffTimer > 0 ? lp.skillMaxCooldown * 0.75 : lp.skillMaxCooldown;
    lp.triggerEmote(pickBark(lp.charId, "skill") || `${meta.icon} ¡${meta.name}!`, 2.2);
    this.addPing({
      x: lp.x + 32,
      y: lp.y + 44,
      color: meta.color || "#c084fc",
      elapsed: 0,
      duration: 0.9,
    });
    this.soundFX.playPowerup();
    this.shake(4, 0.18);

    if (this.isHost || !this.session || !this.session.online) {
      this.hostApplySkill(lp);
    }
    if (this.session && this.session.online) {
      this.session.sendGame({ k: "skill" }, "all");
    }
    this.updateHUD();
    return true;
  }

  hostApplySkill(player) {
    if (!this.running || !player) return;
    this.recordMissionEvent("skill", 1);
    const lc = player.getCenter();
    const findClosestBroken = (pred, maxRange = Infinity) => {
      let bestIdx = -1;
      let bestDist = maxRange;
      for (let i = 0; i < this.objects.length; i++) {
        const o = this.objects[i];
        if (!pred(o)) continue;
        const d = Math.hypot(o.centerX - lc.x, o.centerY - lc.y);
        if (d <= bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    let fixedAny = false;
    if (player.specialty === "mancha") {
      // Iri: Barrido Turbo limpia hasta 2 manchas al instante + impulso
      for (let count = 0; count < 2; count++) {
        let idx = findClosestBroken(
          (o) => o.type === "mancha" && o.state === "broken" && (!o.claimedBy || o.claimedBy === player.id),
          260
        );
        if (idx < 0) {
          idx = findClosestBroken((o) => o.type === "mancha" && o.state === "broken" && !o.claimedBy);
        }
        if (idx >= 0) {
          this.hostApplyFix(idx, player.id, true);
          fixedAny = true;
        }
      }
      player.mateBuffTimer = Math.max(player.mateBuffTimer, 5);
    } else if (player.specialty === "mesa_mate") {
      // Gero Baroni: Ronda Dorada da velocidad de Mate (+9s) a todo el equipo + repara tarea cercana
      for (const pl of this.players) {
        pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 9);
      }
      player.matesCount += 1;
      this.score += 150;
      this.soundFX.playMate();
      this.context.spawnFX("star", lc.x, player.y + 20);
      this.context.addFloatingText("🧉 ¡Ronda Dorada! +150", lc.x, player.y - 10, "#4ade80");
      this.recordMissionEvent("mate", 1);
      const nearTask = findClosestBroken(
        (o) => o.type !== "mesa_mate" && o.state === "broken" && (!o.claimedBy || o.claimedBy === player.id),
        200
      );
      if (nearTask >= 0) {
        this.hostApplyFix(nearTask, player.id, false);
      }
      fixedAny = true;
    } else if (player.specialty !== "mesa_mate") {
      let idx = findClosestBroken(
        (o) => o.type === player.specialty && o.state === "broken" && (!o.claimedBy || o.claimedBy === player.id),
        280
      );
      if (idx < 0) {
        idx = findClosestBroken((o) => o.type === player.specialty && o.state === "broken" && !o.claimedBy);
      }
      if (idx >= 0) {
        this.hostApplyFix(idx, player.id, true);
        fixedAny = true;
      }
    }

    if (!fixedAny) {
      const nearAny = findClosestBroken(
        (o) => o.type !== "mesa_mate" && o.state === "broken" && (!o.claimedBy || o.claimedBy === player.id),
        180
      );
      if (nearAny >= 0) {
        this.hostApplyFix(nearAny, player.id, false);
      } else {
        for (const pl of this.players) {
          pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 6);
        }
        this.score += 100;
        const meta = player.skillMeta || SKILL_META[player.specialty] || SKILL_META.banco;
        this.context.addFloatingText(`${meta.icon} ¡Impulso de Brigada! +100`, lc.x, player.y - 10, meta.color || "#4ade80");
      }
    }
    this.stateDirty = true;
  }

  onMinigameSuccess(idx) {
    const obj = this.objects[idx];
    if (this.localPlayer) {
      this.localPlayer.busy = false;
      this.localPlayer.workProgress = 0;
    }
    this.activeObjectIdx = null;
    if (!obj) return;

    if (obj.type === "mesa_mate") {
      obj.triggerFixPulse();
      if (this.localPlayer) {
        const isMateSpec = this.localPlayer.specialty === "mesa_mate";
        this.localPlayer.mateBuffTimer = isMateSpec ? 18 : 15;
        this.localPlayer.matesCount += 1;
        if (isMateSpec) {
          for (const pl of this.players) {
            if (pl !== this.localPlayer) {
              pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 10);
            }
          }
        }
        this.context.spawnFX("star", this.localPlayer.x + 32, this.localPlayer.y + 20);
        this.context.addFloatingText(
          isMateSpec ? "🧉 ¡Ronda Dorada! +18s Equipo" : "🧉 ¡Mate cargado! +50% Vel.",
          this.localPlayer.x + 32,
          this.localPlayer.y - 8,
          "#4ade80"
        );
      }
      this.soundFX.playMate();
      this.flashAlpha = 0.08;
      this.recordMissionEvent("mate", 1);
      if (this.ui.onTaskDone) this.ui.onTaskDone({ type: "mesa_mate", isSpec: false, restoredLight: false });
      return;
    }

    const isSpec = !!(this.localPlayer && this.localPlayer.specialty === obj.type);
    if (this.isHost || !this.session || !this.session.online) {
      this.hostApplyFix(idx, this.selfId, isSpec);
    } else {
      // Optimista: marcamos localmente y enviamos al host
      obj.state = "fixed";
      obj.claimedBy = null;
      this.pendingFix.set(idx, performance.now() + 3000);
      this.playFixEffects(obj, isSpec, this.localPlayer);
      this.session.sendGame({ k: "fix", i: idx, s: isSpec ? 1 : 0 }, "host");
    }
  }

  onMinigameCancel(idx) {
    if (this.localPlayer) {
      this.localPlayer.busy = false;
      this.localPlayer.workProgress = 0;
    }
    this.activeObjectIdx = null;
    const obj = idx != null ? this.objects[idx] : null;
    if (!obj || obj.type === "mesa_mate") return;

    if (this.isHost || !this.session || !this.session.online) {
      if (obj.claimedBy === this.selfId) {
        obj.claimedBy = null;
        this.stateDirty = true;
      }
    } else {
      if (obj.claimedBy === this.selfId) obj.claimedBy = null;
      this.session.sendGame({ k: "release", i: idx }, "host");
    }
  }

  hostApplyFix(idx, byId, isSpec) {
    const obj = this.objects[idx];
    if (!obj) return;
    obj.claimedBy = null;
    if (obj.state !== "fixed") {
      obj.state = "fixed";
      obj.repairProgress = 0;
      const who = this.playersById.get(byId) || null;
      this.playFixEffects(obj, isSpec, who);
      this.recordMissionEvent("fix", 1);
      if (isSpec) this.recordMissionEvent("spec_fix", 1);
      this.recordMissionEvent("combo", this.combo);
      if (this.session && this.session.online) {
        this.session.sendGame({ k: "fixed", i: idx, by: byId, s: isSpec ? 1 : 0 }, "all");
      }
    }
    this.stateDirty = true;
  }

  onFixedBroadcast(idx, byId, isSpec) {
    this.pendingFix.delete(idx);
    const obj = this.objects[idx];
    if (!obj) return;
    obj.claimedBy = null;
    if (obj.state !== "fixed") {
      obj.state = "fixed";
      obj.repairProgress = 0;
      const who = this.playersById.get(byId) || null;
      this.playFixEffects(obj, isSpec, who);
    }
    if (this.activeObjectIdx === idx && this.minigames && this.minigames.isOpen) {
      this.minigames.close(true);
      if (this.localPlayer) {
        this.localPlayer.busy = false;
        this.localPlayer.workProgress = 0;
      }
      this.activeObjectIdx = null;
    }
  }

  applyDynamicEvent(ev, isHostApply = true) {
    if (!ev || !ev.meta) return;
    this.ui.showEventBanner(ev.meta.banner);
    this.bannerTimer = 4.5;
    this.soundFX.playEventAlert(ev.id);
    if (ev.id === "hora_pico") {
      this.flashAlpha = 0.22;
      this.shake(5, 0.25);
    } else {
      this.shake(5, 0.25);
    }

    if (!isHostApply) return;

    if (ev.id === "lluvia") {
      const brokenStains = this.objects.filter((o) => o.type === "mancha" && o.state === "broken").length;
      if (brokenStains < 3) {
        const map = (this.currentPhase && this.currentPhase.map) || this.level.map;
        const tileSize = this.config.tileSize;
        const free = [];
        for (let r = 2; r < map.length - 1; r++) {
          for (let c = 1; c < map[r].length - 1; c++) {
            if (SOLID_TILES.has(map[r][c])) continue;
            if (!this.objects.some((o) => o.col === c && o.row === r)) {
              free.push({ col: c, row: r });
            }
          }
        }
        if (free.length) {
          const cell = free[Math.floor(Math.random() * free.length)];
          const puddle = new ChurchObject("mancha", cell.col, cell.row, "broken", tileSize, this.config.objects.mancha);
          this.objects.push(puddle);
          this.totalChurchTasks += 1;
          this.context.spawnFX("dust", puddle.centerX, puddle.centerY);
        }
      }
    } else if (ev.id === "visita_parroco") {
      const candidates = this.objects.filter(
        (o) => o.type !== "mesa_mate" && o.state === "broken" && !o.claimedBy && o.urgentTimer <= 0
      );
      for (let i = 0; i < Math.min(2, candidates.length); i++) {
        const pick = candidates[i];
        pick.urgentTimer = 18;
        this.context.spawnFX("spark", pick.centerX, pick.centerY);
      }
    }
    this.stateDirty = true;
  }

  playFixEffects(obj, isSpec, who) {
    if (who) who.fixesCount += 1;
    const wasUrgent = obj.urgentTimer > 0;
    obj.urgentTimer = 0;

    // Combo de equipo y puntaje
    if (this.comboTimer > 0) {
      this.combo = Math.min(4, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.comboTimer = this.COMBO_WINDOW;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    let pts = (100 + (isSpec ? 50 : 0)) * this.combo;
    if (wasUrgent) {
      this.timeRemaining = Math.min(this.timeLimit + 15, this.timeRemaining + 5);
      pts += 250;
    }
    if (this.eventDirector) {
      pts += this.eventDirector.getRainBonus(obj.type);
      pts *= this.eventDirector.getScoreMultiplier();
    }

    // Cadena de Brigada (relevo cooperativo entre jugadores distintos en <= 4.5s)
    let relayBonus = 0;
    if (who && who.id) {
      if (this.lastFixById && this.lastFixById !== who.id && this.relayTimer > 0) {
        this.relayChain = Math.min(4, (this.relayChain || 0) + 1);
        relayBonus = 75 * this.relayChain;
        pts += relayBonus;
      } else if (this.lastFixById === who.id) {
        this.relayChain = 0;
      }
      this.lastFixById = who.id;
      this.relayTimer = this.RELAY_WINDOW;
    }

    this.score += pts;
    if (who && isSpec) {
      who.triggerBark(pickBark(who.charId, "spec"), 2.0);
    }

    obj.triggerFixPulse();
    this.soundFX.playComplete();
    if (this.combo >= 2) this.soundFX.playCombo(this.combo);
    this.context.spawnFX("star", obj.centerX, obj.y + 24);
    if (relayBonus > 0) {
      this.soundFX.playRelay(this.relayChain);
      this.context.addFloatingText(
        `🤝 ¡Relevo x${this.relayChain + 1}! +${relayBonus}`,
        obj.centerX,
        obj.y - 26,
        "#38bdf8"
      );
    }

    const comboTag = this.combo >= 2 ? ` (x${this.combo})` : "";
    const urgentTag = wasUrgent ? " ⚡+5s" : "";
    const msg = isSpec
      ? `⚡ ¡Especialidad! +${pts}${comboTag}${urgentTag}`
      : who && !who.isLocal
        ? `✅ ¡${who.customName}! +${pts}${comboTag}${urgentTag}`
        : `✅ +${pts}${comboTag}${urgentTag}`;
    this.context.addFloatingText(
      msg,
      obj.centerX,
      obj.y - 6,
      wasUrgent ? "#fb923c" : this.combo >= 3 ? "#f9a8d4" : "#fde047"
    );

    this.flashAlpha = 0.14;
    this.shake(2.5, 0.12);
    if (this.ui.pulseProgress) this.ui.pulseProgress();
    if (who && who.isLocal && navigator.vibrate) navigator.vibrate(18);

    let restoredLight = false;
    if (obj.type === "panel_electrico") {
      const anyBrokenPanel = this.objects.some(
        (o) => o.type === "panel_electrico" && o.state === "broken"
      );
      if (!anyBrokenPanel && this.isBlackout) {
        this.isBlackout = false;
        restoredLight = true;
        this.context.addFloatingText("💡 ¡Volvió la luz!", obj.centerX, obj.y - 20, "#fef08a");
      }
    }

    if (who && who.isLocal && this.ui.onTaskDone) {
      this.ui.onTaskDone({ type: obj.type, isSpec: !!isSpec, restoredLight });
    }
  }

  spawnUrgentTask() {
    if (!this.running || this.objects.some((o) => o.isUrgent)) return;
    const candidates = this.objects.filter(
      (o) => o.type !== "mesa_mate" && o.state === "broken" && !o.claimedBy
    );
    if (candidates.length === 0) return;
    const obj = candidates[Math.floor(Math.random() * candidates.length)];
    obj.urgentTimer = 14;
    this.soundFX.playUrgent();
    this.context.addFloatingText("⚡ ¡PEDIDO URGENTE! +5s", obj.centerX, obj.y - 12, "#fb923c");
    this.stateDirty = true;
  }

  // ===================== BONUS / POWER-UPS EN EL MAPA =====================
  spawnRandomPowerup() {
    const map = (this.currentPhase && this.currentPhase.map) || (this.level && this.level.map);
    if (!map || this.powerups.length >= 2) return;
    const tileSize = this.config.tileSize;
    const freeCells = [];
    for (let r = 1; r < map.length - 1; r++) {
      const rowStr = map[r];
      for (let c = 1; c < rowStr.length - 1; c++) {
        if (SOLID_TILES.has(rowStr[c])) continue;
        const hasObj = this.objects.some((o) => o.col === c && o.row === r);
        const hasPu = this.powerups.some((u) => u.col === c && u.row === r);
        if (!hasObj && !hasPu) freeCells.push({ col: c, row: r });
      }
    }
    if (!freeCells.length) return;
    const cell = freeCells[Math.floor(Math.random() * freeCells.length)];
    const kinds = ["bizcochos", "termo", "caja", "campana"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const pu = new PowerUp({
      id: this.nextPowerupId++,
      kind,
      col: cell.col,
      row: cell.row,
      tileSize,
    });
    this.powerups.push(pu);
    this.stateDirty = true;
    this.context.spawnFX("spark", pu.x, pu.y);
  }

  hostCollectPowerup(pu, who) {
    if (!pu || pu.done) return;
    pu.done = true;
    this.powerups = this.powerups.filter((u) => u !== pu);

    if (pu.kind === "bizcochos") {
      this.timeRemaining = Math.min(this.timeLimit + 15, this.timeRemaining + 10);
    } else if (pu.kind === "termo") {
      for (const pl of this.players) {
        pl.mateBuffTimer = Math.max(pl.mateBuffTimer, 12);
      }
    } else if (pu.kind === "caja") {
      const idx = this.objects.findIndex((o) => o.type !== "mesa_mate" && o.state === "broken" && !o.claimedBy);
      const fallbackIdx = idx >= 0 ? idx : this.objects.findIndex((o) => o.type !== "mesa_mate" && o.state === "broken");
      if (fallbackIdx >= 0) {
        this.hostApplyFix(fallbackIdx, who ? who.id : this.selfId, false);
      }
    } else if (pu.kind === "campana") {
      this.timeRemaining = Math.min(this.timeLimit + 20, this.timeRemaining + 5);
      this.combo = 4;
      this.maxCombo = Math.max(this.maxCombo, 4);
      this.comboTimer = this.COMBO_WINDOW;
    }

    this.playPowerupEffects(pu.kind, pu.x, pu.y, who);
    if (this.session && this.session.online) {
      this.session.sendGame(
        { k: "pwOk", id: pu.id, kind: pu.kind, by: who ? who.id : this.selfId, x: pu.x, y: pu.y },
        "all"
      );
    }
    this.stateDirty = true;
  }

  playPowerupEffects(kind, x, y, who) {
    this.soundFX.playPowerup();
    this.context.spawnFX("star", x, y);
    this.flashAlpha = 0.1;
    if (kind === "bizcochos") {
      this.score += 150;
      this.context.addFloatingText("🍪 ¡Bizcochitos! +10s", x, y - 10, "#fbbf24");
    } else if (kind === "termo") {
      this.score += 150;
      if (this.localPlayer) this.localPlayer.mateBuffTimer = Math.max(this.localPlayer.mateBuffTimer, 12);
      this.context.addFloatingText("🧉 ¡Mate para todo el equipo!", x, y - 10, "#4ade80");
    } else if (kind === "campana") {
      this.soundFX.playBell();
      this.combo = 4;
      this.maxCombo = Math.max(this.maxCombo, 4);
      this.comboTimer = this.COMBO_WINDOW;
      this.score += 200;
      this.context.addFloatingText("🔔 ¡Campana Dorada! Combo x4 +5s", x, y - 10, "#c084fc");
    } else {
      this.score += 200;
      this.context.addFloatingText(
        `🧰 ¡Caja Express! ${who ? who.customName : ""}`.trim(),
        x,
        y - 10,
        "#38bdf8"
      );
    }
  }

  // ===================== MENSAJES DE RED =====================
  onNetMessage(from, d) {
    if (!this.running || !d || typeof d.k !== "string") return;

    switch (d.k) {
      case "p": {
        const p = this.playersById.get(from);
        if (p && !p.isLocal) p.applyRemote(d);
        break;
      }
      case "emote": {
        const p = this.playersById.get(from);
        const txt = EMOTES[Number(d.c)];
        if (p && txt) {
          p.triggerEmote(txt);
          this.soundFX.playEmote();
          this.applyTacticalEmote(Number(d.c), p);
        }
        break;
      }
      case "skill": {
        const p = this.playersById.get(from);
        if (p && !p.isLocal) {
          const meta = p.skillMeta || SKILL_META[p.specialty] || SKILL_META.banco;
          p.triggerEmote(`${meta.icon} ¡${meta.name}!`, 2.0);
          this.addPing({
            x: p.x + 32,
            y: p.y + 44,
            color: meta.color || "#c084fc",
            elapsed: 0,
            duration: 0.9,
          });
          this.soundFX.playPowerup();
        }
        if (this.isHost && p) {
          this.hostApplySkill(p);
        }
        break;
      }
      case "pw": {
        if (!this.isHost) return;
        const pu = this.powerups.find((u) => u.id === Number(d.id) && !u.done);
        if (pu) this.hostCollectPowerup(pu, this.playersById.get(from) || null);
        break;
      }
      case "pwOk": {
        this.powerups = this.powerups.filter((u) => u.id !== Number(d.id));
        const who = this.playersById.get(d.by) || null;
        if (!who || !who.isLocal) {
          this.playPowerupEffects(d.kind, Number(d.x) || 480, Number(d.y) || 350, who);
        } else if (d.kind === "termo" && this.localPlayer) {
          this.localPlayer.mateBuffTimer = Math.max(this.localPlayer.mateBuffTimer, 12);
        }
        break;
      }
      case "claim": {
        if (!this.isHost) return;
        const idx = Number(d.i);
        const obj = this.objects[idx];
        const ok = !!obj && obj.state === "broken" && (!obj.claimedBy || obj.claimedBy === from);
        if (ok) {
          obj.claimedBy = from;
          this.stateDirty = true;
        }
        this.session.sendGame(
          { k: "claimR", i: idx, ok: ok ? 1 : 0, by: obj ? obj.claimedBy : null },
          from
        );
        break;
      }
      case "claimR": {
        const idx = Number(d.i);
        if (this.pendingClaimIdx === idx) {
          this.pendingClaimIdx = null;
          this.pendingClaimTimer = 0;
        }
        const obj = this.objects[idx];
        if (!obj) return;
        if (d.ok) {
          obj.claimedBy = this.selfId;
          this.openMinigame(idx, obj);
        } else {
          obj.claimedBy = d.by || null;
          this.soundFX.playMiss();
          this.context.addFloatingText("🔒 Ocupado", obj.centerX, obj.y - 8, "#fca5a5");
        }
        break;
      }
      case "release": {
        if (!this.isHost) return;
        const obj = this.objects[Number(d.i)];
        if (obj && obj.claimedBy === from) {
          obj.claimedBy = null;
          this.stateDirty = true;
        }
        break;
      }
      case "fix": {
        if (!this.isHost) return;
        this.hostApplyFix(Number(d.i), from, !!d.s);
        break;
      }
      case "fixed": {
        this.onFixedBroadcast(Number(d.i), d.by, !!d.s);
        break;
      }
      case "st": {
        if (!this.isHost) this.applySnapshot(d);
        break;
      }
      case "phase": {
        if (!this.isHost) this.advancePhase(d.idx, true, d.tr, d.sc, d.cp);
        break;
      }
      case "mev": {
        if (!this.isHost) return;
        if (d.t === "crit" || d.t === "mate") {
          this.recordMissionEvent(d.t, Number(d.v) || 1);
        }
        break;
      }
      case "end": {
        if (!this.isHost) this.finishLevel(!!d.won, d.tr, d.sc, d.mc);
        break;
      }
      default:
        break;
    }
  }

  broadcastState() {
    if (!this.session || !this.session.online || !this.isHost) return;
    this.session.sendGame(
      {
        k: "st",
        t: Math.round(this.timeRemaining * 10) / 10,
        sc: this.score,
        cb: this.combo,
        o: this.objects.map((o) => [
          o.type,
          o.col,
          o.row,
          o.state === "fixed" ? 1 : 0,
          o.claimedBy || null,
          Math.round(o.urgentTimer),
        ]),
        pu: this.powerups.map((u) => [u.id, u.kind, u.col, u.row, Math.round(u.ttl * 10) / 10]),
        bp: this.players.filter((p) => p.isBot).map((p) => [p.id, p.netState()]),
        ph: this.phaseIdx,
        cp: this.completedPriorTasks,
        ms: this.missions ? this.missions.serialize() : [],
        ev: this.eventDirector ? this.eventDirector.serialize() : null,
        e: [...this.triggeredEvents],
        b: this.isBlackout ? 1 : 0,
      },
      "all"
    );
    this.stateDirty = false;
  }

  applySnapshot(st) {
    if (Number.isFinite(st.ph) && st.ph !== this.phaseIdx && this.phases[st.ph]) {
      this.advancePhase(st.ph, true, st.t, st.sc, st.cp);
    }
    if (Number.isFinite(st.cp)) this.completedPriorTasks = st.cp;
    if (Number.isFinite(st.t)) this.timeRemaining = st.t;
    if (Number.isFinite(st.sc)) this.score = Math.max(this.score, st.sc);
    if (Number.isFinite(st.cb)) {
      this.combo = st.cb;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
    }
    if (Array.isArray(st.ms) && this.missions) {
      const doneNow = this.missions.applyRemote(st.ms);
      if (doneNow.length) this.celebrateMissions(doneNow);
    }
    if (st.ev && this.eventDirector) {
      const fired = this.eventDirector.applyRemote(st.ev);
      for (const ev of fired) this.applyDynamicEvent(ev, false);
    }
    const now = performance.now();
    const tileSize = this.config.tileSize;

    if (Array.isArray(st.o)) {
      for (let i = 0; i < st.o.length; i++) {
        const [type, col, row, fixedFlag, claimedBy, urgentSec] = st.o[i];
        const nextState = fixedFlag ? "fixed" : "broken";
        let obj = this.objects[i];
        if (!obj) {
          obj = new ChurchObject(type, col, row, nextState, tileSize, this.config.objects[type]);
          this.objects.push(obj);
        } else {
          const lockUntil = this.pendingFix.get(i);
          if (lockUntil && now < lockUntil && !fixedFlag) {
            continue;
          }
          if (fixedFlag) this.pendingFix.delete(i);
          obj.state = nextState;
        }
        obj.claimedBy = nextState === "fixed" ? null : claimedBy || null;
        obj.urgentTimer = nextState === "fixed" ? 0 : Math.max(0, Number(urgentSec) || 0);
      }
    }

    if (Array.isArray(st.pu)) {
      const byId = new Map(this.powerups.map((u) => [u.id, u]));
      const nextList = [];
      for (const [id, kind, col, row, ttl] of st.pu) {
        let u = byId.get(id);
        if (!u) u = new PowerUp({ id, kind, col, row, tileSize });
        u.ttl = ttl;
        nextList.push(u);
      }
      this.powerups = nextList;
    }

    if (Array.isArray(st.bp) && !this.isHost) {
      for (const [bid, bst] of st.bp) {
        const bp = this.playersById.get(bid);
        if (bp && bp.isBot) bp.applyRemote(bst);
      }
    }

    this.isBlackout = !!st.b;

    if (Array.isArray(st.e)) {
      const chaosEvents = (this.currentPhase && this.currentPhase.chaosEvents) || this.level.chaosEvents || [];
      for (const idx of st.e) {
        if (!this.triggeredEvents.has(idx)) {
          this.triggeredEvents.add(idx);
          const ev = chaosEvents[idx];
          if (ev) this.chaosFeedback(ev);
        }
      }
    }
  }

  // ===================== BUCLE PRINCIPAL =====================
  update(dt) {
    const practicing = !!(this.ui.isPracticeOpen && this.ui.isPracticeOpen());
    const blocking = !!(this.ui.isModalBlocking && this.ui.isModalBlocking());

    // En modo offline, si está pausado y hay práctica o modal encima, no consumir input
    if (this.paused && (!this.session || !this.session.online) && (practicing || blocking)) {
      return;
    }

    const snap = practicing
      ? { dx: 0, dy: 0, left: false, right: false, up: false, down: false, action: false, leftP: false, rightP: false, upP: false, downP: false, actionP: false, actionR: false, dashP: false, escP: false, pauseP: false }
      : this.input.snapshot();

    if (snap.pauseP && !blocking && !(this.minigames && this.minigames.isOpen)) {
      this.togglePause();
      return;
    }

    // En modo offline, la pausa congela el juego hasta reanudar
    if (this.paused && (!this.session || !this.session.online)) {
      return;
    }

    if (!this.paused) {
      if (snap.emote1P) this.sendEmote(1);
      else if (snap.emote2P) this.sendEmote(2);
      else if (snap.emote3P) this.sendEmote(3);
      else if (snap.emote4P) this.sendEmote(4);
    }

    this.time += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.combo = 1;
    }
    if (this.botMateCooldown > 0) {
      this.botMateCooldown = Math.max(0, this.botMateCooldown - dt);
    }
    for (const pg of this.pings) pg.elapsed += dt;
    this.pings = this.pings.filter((pg) => pg.elapsed < pg.duration);

    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.6);
    if (this.blackoutFlicker > 0) this.blackoutFlicker = Math.max(0, this.blackoutFlicker - dt);
    if (this.phaseIntroTimer > 0) this.phaseIntroTimer = Math.max(0, this.phaseIntroTimer - dt);
    if (this.relayTimer > 0) {
      this.relayTimer = Math.max(0, this.relayTimer - dt);
      if (this.relayTimer <= 0) {
        this.relayChain = 0;
        this.lastFixById = null;
      }
    }

    if (this.pendingClaimTimer > 0) {
      this.pendingClaimTimer -= dt;
      if (this.pendingClaimTimer <= 0) this.pendingClaimIdx = null;
    }

    const targetAlpha = this.isBlackout ? 0.86 : 0;
    this.blackoutAlpha += (targetAlpha - this.blackoutAlpha) * Math.min(1, dt * (this.isBlackout ? 8 : 3));
    if (Math.abs(this.blackoutAlpha - targetAlpha) < 0.005) this.blackoutAlpha = targetAlpha;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.ui.hideEventBanner();
    }

    if (this.isHost) {
      const chaosEvents = (this.currentPhase && this.currentPhase.chaosEvents) || this.level.chaosEvents || [];
      for (let i = 0; i < chaosEvents.length; i++) {
        const ev = chaosEvents[i];
        if (!this.triggeredEvents.has(i) && this.timeRemaining <= ev.triggerAtRemaining) {
          this.triggeredEvents.add(i);
          this.triggerChaosEvent(ev);
          this.stateDirty = true;
        }
      }

      this.nextPowerupTimer -= dt;
      if (this.nextPowerupTimer <= 0) {
        this.nextPowerupTimer = 22;
        this.spawnRandomPowerup();
      }

      this.nextUrgentTimer -= dt;
      if (this.nextUrgentTimer <= 0) {
        this.nextUrgentTimer = 22;
        this.spawnUrgentTask();
      }

      if (this.eventDirector) {
        const brokenCount = this.objects.filter((o) => o.type !== "mesa_mate" && o.state === "broken").length;
        const fired = this.eventDirector.updateHost(dt, {
          timeRemaining: this.timeRemaining,
          timeLimit: this.timeLimit,
          phaseIdx: this.phaseIdx,
          phaseTheme: this.currentPhase ? this.currentPhase.theme : "interior",
          brokenCount,
        });
        for (const ev of fired) {
          this.applyDynamicEvent(ev, true);
        }
      }
    } else if (this.eventDirector) {
      this.eventDirector.updateClient(dt);
    }

    for (const obj of this.objects) obj.update(dt);

    const activeControls = this.paused
      ? { dx: 0, dy: 0, left: false, right: false, up: false, down: false, action: false, leftP: false, rightP: false, upP: false, downP: false, actionP: false, actionR: false, dashP: false, escP: false }
      : snap;

    this.context.players = this.players;
    this.context.powerups = this.powerups;
    this.context.comboLevel = this.combo;
    this.context.humanTarget = this.localPlayer ? this.localPlayer.nearbyTarget : null;

    if (this.localPlayer) {
      this.localPlayer.updateLocal(dt, activeControls, this.context);
    }
    for (const p of this.players) {
      if (p.isBot) {
        if (this.isHost) p.updateBot(dt, this.context);
        else p.updateRemote(dt);
      } else if (!p.isLocal) {
        p.updateRemote(dt);
      }
    }

    // Power-ups en el mapa
    for (const pu of this.powerups) {
      pu.update(dt);
      if (pu.done) continue;
      for (const pl of this.players) {
        if (!pl.isLocal && !(pl.isBot && this.isHost)) continue;
        const c = pl.getCenter();
        if (Math.hypot(c.x - pu.x, c.y - pu.y) <= 40) {
          if (this.isHost || !this.session || !this.session.online) {
            this.hostCollectPowerup(pu, pl);
          } else if (pl.isLocal) {
            pu.done = true;
            this.playPowerupEffects(pu.kind, pu.x, pu.y, pl);
            this.session.sendGame({ k: "pw", id: pu.id }, "host");
          }
          break;
        }
      }
    }
    this.powerups = this.powerups.filter((pu) => !pu.done);

    // Minijuego activo o apertura con Acción
    if (this.minigames && this.minigames.isOpen) {
      const activeObj = this.activeObjectIdx != null ? this.objects[this.activeObjectIdx] : null;
      const valid =
        activeObj &&
        (activeObj.type === "mesa_mate" ||
          (activeObj.state === "broken" && (!activeObj.claimedBy || activeObj.claimedBy === this.selfId)));
      if (!valid) {
        this.minigames.close(true);
        if (this.localPlayer) {
          this.localPlayer.busy = false;
          this.localPlayer.workProgress = 0;
        }
        this.activeObjectIdx = null;
      } else {
        this.minigames.update(dt, activeControls);
      }
    } else {
      if (activeControls.actionP && this.localPlayer && this.localPlayer.nearbyTarget) {
        this.requestInteract(this.localPlayer.nearbyTarget);
      } else if (activeControls.skillP && this.localPlayer) {
        this.usePlayerSkill();
      }
    }

    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => !p.done);

    for (const ft of this.floatingTexts) ft.update(dt);
    this.floatingTexts = this.floatingTexts.filter((ft) => !ft.done);

    // Envío de estado por red (18 Hz + cambios instantáneos de acción/dash)
    if (this.session && this.session.online && this.localPlayer) {
      this.posSendTimer += dt;
      const dashNow = this.localPlayer.dashTimer > 0;
      const changedState =
        this.localPlayer.busy !== this.lastSentBusy ||
        this.localPlayer.currentAnim !== this.lastSentAnim ||
        dashNow !== this.lastSentDash;
      if (this.posSendTimer >= 1 / 18 || changedState) {
        this.posSendTimer = 0;
        this.lastSentBusy = this.localPlayer.busy;
        this.lastSentAnim = this.localPlayer.currentAnim;
        this.lastSentDash = dashNow;
        this.session.sendGame(this.localPlayer.netState(), "all");
      }

      if (this.isHost) {
        this.stateSendTimer += dt;
        const syncRate = this.players.some((p) => p.isBot) ? 0.1 : 0.2;
        if (this.stateDirty || this.stateSendTimer >= syncRate) {
          this.stateSendTimer = 0;
          this.broadcastState();
        }
      }
    }

    this.updateHUD();
    this.updateActionHint();

    if (this.isHost) {
      const tasks = this.objects.filter((o) => o.type !== "mesa_mate");
      const completed = tasks.filter((o) => o.state === "fixed").length;
      if (completed === tasks.length) {
        if (this.phaseIdx < this.phases.length - 1) {
          this.advancePhase(this.phaseIdx + 1);
        } else {
          this.finishLevel(true);
        }
        return;
      }
      if (this.timeRemaining <= 0) {
        this.finishLevel(false);
      }
    }
  }

  triggerChaosEvent(ev) {
    const tileSize = this.config.tileSize;

    if (ev.type === "gotera") {
      const exists = this.objects.some(
        (o) => o.type === "mancha" && o.col === ev.col && o.row === ev.row && o.state === "broken"
      );
      if (!exists) {
        const puddle = new ChurchObject("mancha", ev.col, ev.row, "broken", tileSize, this.config.objects.mancha);
        this.objects.push(puddle);
      }
    } else if (ev.type === "corte_luz") {
      const panels = this.objects.filter((o) => o.type === "panel_electrico");
      if (panels.length === 0) return;
      const panel = panels.find((o) => o.state === "fixed") || panels[0];
      panel.state = "broken";
      panel.repairProgress = 0;
      panel.claimedBy = null;
      this.isBlackout = true;
    } else if (ev.type === "acople_sonido") {
      const sounds = this.objects.filter((o) => o.type === "sonido");
      if (sounds.length === 0) return;
      const snd = sounds.find((o) => o.state === "fixed") || sounds[0];
      snd.state = "broken";
      snd.repairProgress = 0;
      snd.claimedBy = null;
    }

    this.chaosFeedback(ev);
  }

  chaosFeedback(ev) {
    const tileSize = this.config.tileSize;
    if (ev.type === "gotera") {
      this.context.spawnFX("dust", ev.col * tileSize + 32, ev.row * tileSize + 32);
      this.shake(6, 0.3);
    } else if (ev.type === "corte_luz") {
      this.blackoutFlicker = 0.6;
      const panel = this.objects.find((o) => o.type === "panel_electrico" && o.state === "broken");
      if (panel) this.context.spawnFX("spark", panel.centerX, panel.centerY);
      this.shake(9, 0.4);
    } else if (ev.type === "acople_sonido") {
      const snd = this.objects.find((o) => o.type === "sonido" && o.state === "broken") || this.objects.find((o) => o.type === "sonido");
      if (snd) this.context.spawnFX("spark", snd.centerX, snd.centerY);
      this.shake(7, 0.35);
    }

    this.soundFX.playChaos();
    this.ui.showEventBanner(ev.message);
    this.bannerTimer = 4.5;
    if (navigator.vibrate) navigator.vibrate([40, 50, 40]);
  }

  updateHUD() {
    const tasks = this.objects.filter((o) => o.type !== "mesa_mate");
    const completed = tasks.filter((o) => o.state === "fixed").length;
    const hasBuff = !!(this.localPlayer && this.localPlayer.mateBuffTimer > 0);
    const dashReady = !!(this.localPlayer && this.localPlayer.dashCooldown <= 0 && !this.localPlayer.busy);
    const maxDashCd = this.localPlayer && this.localPlayer.mateBuffTimer > 0 ? 1.5 : 2.8;
    const dashCooldownRatio = this.localPlayer
      ? Math.max(0, Math.min(1, 1 - this.localPlayer.dashCooldown / maxDashCd))
      : 1;

    const skillMeta =
      (this.localPlayer && (this.localPlayer.skillMeta || SKILL_META[this.localPlayer.specialty])) || SKILL_META.banco;
    const skillMaxCd = (this.localPlayer && this.localPlayer.skillMaxCooldown) || skillMeta.cooldown || 14;
    const skillReady = !!(
      this.localPlayer &&
      this.localPlayer.skillCooldown <= 0 &&
      !this.localPlayer.busy &&
      !(this.minigames && this.minigames.isOpen)
    );
    const skillCooldownRatio = this.localPlayer
      ? Math.max(0, Math.min(1, 1 - this.localPlayer.skillCooldown / skillMaxCd))
      : 1;

    const byType = new Map();
    for (const o of tasks) {
      if (!byType.has(o.type)) {
        byType.set(o.type, {
          type: o.type,
          icon: o.meta.icon || "🛠️",
          name: o.meta.name,
          remaining: 0,
          total: 0,
        });
      }
      const entry = byType.get(o.type);
      entry.total += 1;
      if (o.state !== "fixed") entry.remaining += 1;
    }

    this.ui.updateHUD({
      timeRemaining: this.timeRemaining,
      completed: this.completedPriorTasks + completed,
      total: this.totalChurchTasks || tasks.length,
      phaseIdx: this.phaseIdx + 1,
      phaseTotal: Math.max(1, this.phases.length),
      phaseName: this.currentPhase ? this.currentPhase.name : this.level ? this.level.name : "",
      phaseTheme: this.currentPhase ? this.currentPhase.theme : "interior",
      phasesList: this.phases.map((p, i) => ({
        idx: i + 1,
        name: p.name,
        theme: p.theme,
        state: i < this.phaseIdx ? "done" : i === this.phaseIdx ? "active" : "pending",
      })),
      squadStatus: this.players.map((p) => ({
        id: p.id,
        name: String(p.customName || p.name || "").replace(/^🤖\s*/, ""),
        color: p.color,
        specIcon: OBJECT_LABELS[p.specialty]?.icon || "🛠️",
        state: p.busy ? "work" : p.mateBuffTimer > 0 ? "mate" : p.dashTimer > 0 ? "dash" : "ready",
        isLocal: p.isLocal,
      })),
      hasMateBuff: hasBuff,
      dashReady,
      dashCooldownRatio,
      skillReady,
      skillCooldownRatio,
      skillIcon: skillMeta.icon || "⚡",
      skillName: skillMeta.name || "Poder",
      skillColor: skillMeta.color || "#c084fc",
      score: this.score,
      combo: this.combo,
      comboRatio: this.comboTimer / this.COMBO_WINDOW,
      taskBreakdown: [...byType.values()],
      missions: this.missions ? this.missions.getList() : [],
      activeEvent: this.eventDirector ? this.eventDirector.getHudBadge() : null,
    });
  }

  updateActionHint() {
    if (!this.ui.setActionHint) return;
    const p = this.localPlayer;
    const busy = !!(p && p.busy);
    const target = p && !busy ? p.nearbyTarget : null;
    const blocked = !!(target && target.claimedBy && target.claimedBy !== this.selfId);
    const ready = !!target && !blocked;
    const verb = ready ? target.meta.verb : "";
    const key = `${ready ? 1 : 0}|${verb}`;
    if (key !== this.lastActionHint) {
      this.lastActionHint = key;
      this.ui.setActionHint({ ready, verb });
    }
  }

  getKeyLabel() {
    return this.input.lastInputType === "touch" ? "🛠️" : "[ESPACIO]";
  }

  finishLevel(won, hostTimeRemaining = null, hostScore = null, hostMaxCombo = null) {
    if (!this.running) return;
    const tr = hostTimeRemaining != null ? hostTimeRemaining : this.timeRemaining;
    if (won && hostScore == null) {
      this.score += Math.ceil(tr) * 15;
    }
    const finalScore = hostScore != null ? hostScore : this.score;
    const finalMaxCombo = hostMaxCombo != null ? hostMaxCombo : this.maxCombo;
    const missionsSummary = this.missions ? this.missions.getList() : [];

    const rosterStats = this.players.map((p) => ({
      id: p.id,
      name: p.customName,
      color: p.color,
      charId: p.charId,
      fixes: p.fixesCount,
      mates: p.matesCount,
      isLocal: p.isLocal,
    }));

    if (this.isHost && this.session && this.session.online) {
      this.session.sendGame({ k: "end", won: !!won, tr, sc: finalScore, mc: finalMaxCombo }, "all");
      this.session.endGame();
    }
    this.stop();

    if (won) {
      this.soundFX.playVictory();
      this.confetti.burst(this.canvas.width || 1152, this.canvas.height || 768, 85);
      this.players.forEach((pl, idx) => {
        pl.celebrating = true;
        pl.celebratePhase = idx * 0.9;
        pl.triggerEmote(pickBark(pl.charId, "win"), 4.2);
      });
      if (typeof requestAnimationFrame === "function") {
        let lastT = performance.now();
        const celebrateTick = (now) => {
          const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
          lastT = now;
          this.confetti.update(dt);
          this.render();
          if (this.confetti.active && !this.running) {
            this.celebrateRafId = requestAnimationFrame(celebrateTick);
          } else {
            this.celebrateRafId = null;
          }
        };
        this.celebrateRafId = requestAnimationFrame(celebrateTick);
      }
      const stars = getStarRating(this.level, tr, this.timeLimit);
      this.ui.showResultModal({
        won: true,
        stars,
        timeRemaining: Math.ceil(tr),
        timeUsed: Math.max(0, this.timeLimit - tr),
        score: finalScore,
        maxCombo: finalMaxCombo,
        rosterStats,
        missions: missionsSummary,
      });
    } else {
      this.soundFX.playBell();
      this.soundFX.playDefeat();
      this.ui.showResultModal({
        won: false,
        stars: 0,
        timeRemaining: 0,
        timeUsed: this.timeLimit,
        score: finalScore,
        maxCombo: finalMaxCombo,
        rosterStats,
        missions: missionsSummary,
      });
    }
  }

  render() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, 0, W, H);

    const { ox, oy } = this.getShakeOffset();

    // ---- CAPA MUNDO (afectada por la sacudida) ----
    ctx.save();
    ctx.translate(ox, oy);

    // 1. Mapa pre-renderizado
    ctx.drawImage(this.mapCanvas, 0, 0);

    // 1a. Resplandor cálido y llamas animadas de velas en el altar (gradiente cacheado)
    if (this.altarTiles.length && typeof ctx.createRadialGradient === "function") {
      const flicker = 0.88 + 0.12 * Math.sin(this.time * 7.5);
      for (const a of this.altarTiles) {
        const ax = a.x + 32;
        const ay = a.y + 38;
        if (!a._glowGrad) {
          const g = ctx.createRadialGradient(ax, ay, 6, ax, ay, 88);
          g.addColorStop(0, "rgba(253, 224, 71, 0.22)");
          g.addColorStop(0.5, "rgba(251, 146, 60, 0.10)");
          g.addColorStop(1, "rgba(251, 146, 60, 0)");
          a._glowGrad = g;
        }
        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = a._glowGrad;
        ctx.fillRect(ax - 88, ay - 88, 176, 176);
        ctx.restore();

        for (const [ci, cxOff] of [14, 48].entries()) {
          const sway = Math.round(Math.sin(this.time * 13 + a.col + ci * 2.1));
          const tall = Math.sin(this.time * 17 + ci) > 0 ? 1 : 0;
          const fx = a.x + cxOff + sway;
          const fy = a.y + 2 - tall;
          ctx.fillStyle = "#fb923c";
          ctx.fillRect(fx - 2, fy, 5, 5 + tall);
          ctx.fillStyle = "#fef08a";
          ctx.fillRect(fx - 1, fy + 1, 3, 3);
        }
      }
    }

    // 1a-ext. Halo cálido en faroles coloniales de atrio/portón (gradiente cacheado)
    if (this.lanternTiles.length && typeof ctx.createRadialGradient === "function") {
      for (let i = 0; i < this.lanternTiles.length; i++) {
        const ln = this.lanternTiles[i];
        if (!ln._glowGrad) {
          const lg = ctx.createRadialGradient(ln.x, ln.y, 4, ln.x, ln.y, 58);
          lg.addColorStop(0, "rgba(254, 240, 138, 0.24)");
          lg.addColorStop(0.55, "rgba(251, 191, 36, 0.108)");
          lg.addColorStop(1, "rgba(251, 191, 36, 0)");
          ln._glowGrad = lg;
        }
        const pulse = (0.2 + 0.04 * Math.sin(this.time * 4.2 + i * 1.4)) / 0.24;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = ln._glowGrad;
        ctx.fillRect(ln.x - 58, ln.y - 58, 116, 116);
        ctx.restore();
      }
    }

    // 1b. Haces de luz multicolor desde vitrales
    if (this.blackoutAlpha < 0.75 && this.windowTiles.length && typeof ctx.createLinearGradient === "function") {
      const vis = 1 - this.blackoutAlpha / 0.75;
      const tints = [
        [253, 224, 71],
        [56, 189, 248],
        [244, 114, 182],
        [74, 222, 128],
      ];
      for (let i = 0; i < this.windowTiles.length; i++) {
        const w = this.windowTiles[i];
        if (this.currentPhase && this.currentPhase.theme === "exterior" && w.row > 0) continue;
        const [cr, cg, cb] = tints[i % tints.length];
        const pulse = (0.11 + 0.03 * Math.sin(this.time * 1.4 + i)) * vis;
        ctx.save();
        let x1 = w.x + 12;
        let y1 = w.y + 52;
        let dx = 42;
        let dy = 86;
        if (w.col === 0) {
          x1 = w.x + 56;
          y1 = w.y + 12;
          dx = 96;
          dy = 48;
        } else if (w.col >= 16) {
          x1 = w.x + 8;
          y1 = w.y + 12;
          dx = -96;
          dy = 48;
        }
        const grad = ctx.createLinearGradient(x1, y1, x1 + dx, y1 + dy);
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${pulse.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (w.col === 0 || w.col >= 16) {
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1, y1 + 40);
          ctx.lineTo(x1 + dx, y1 + dy + 54);
          ctx.lineTo(x1 + dx, y1 + dy - 10);
        } else {
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1 + 40, y1);
          ctx.lineTo(x1 + 40 + dx, y1 + dy);
          ctx.lineTo(x1 + dx - 8, y1 + dy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 1c. Pings tácticos en el suelo
    for (const pg of this.pings) {
      const pr = Math.min(1, pg.elapsed / pg.duration);
      ctx.save();
      ctx.globalAlpha = (1 - pr) * 0.85;
      ctx.strokeStyle = pg.color;
      ctx.lineWidth = 3 * (1 - pr) + 1;
      ctx.beginPath();
      ctx.ellipse(pg.x, pg.y, 16 + pr * 48, 8 + pr * 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Manchas en el piso (debajo de jugadores)
    for (const obj of this.objects) {
      if (obj.type === "mancha") {
        const cColor = obj.claimedBy ? this.playersById.get(obj.claimedBy)?.color : null;
        obj.draw(ctx, this.sheet, cColor);
      }
    }

    // 2b. Power-ups recolectables en el piso
    for (const pu of this.powerups) {
      pu.draw(ctx);
    }

    // 2c. Vínculo de sinergia cooperativa cuando trabajan cerca (<= 140 px)
    for (const p of this.players) {
      if (!p.busy) continue;
      let nearestAlly = null;
      let bestDist = 140;
      for (const other of this.players) {
        if (other === p) continue;
        const d = Math.hypot(other.x - p.x, other.y - p.y);
        if (d <= bestDist) {
          bestDist = d;
          nearestAlly = other;
        }
      }
      if (nearestAlly) {
        ctx.save();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
        ctx.lineWidth = 2;
        if (typeof ctx.setLineDash === "function") ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(p.x + 32, p.y + 52);
        ctx.lineTo(nearestAlly.x + 32, nearestAlly.y + 52);
        ctx.stroke();
        if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);
        ctx.font = "900 10px Nunito, sans-serif";
        ctx.textAlign = "center";
        const tag = p.isLocal ? "🤝 ASISTIDO" : "🤝 +25%";
        const tw = p.isLocal ? 66 : 40;
        ctx.fillStyle = "rgba(20, 17, 31, 0.85)";
        ctx.fillRect(p.x + 32 - tw / 2, p.y - 16, tw, 14);
        ctx.fillStyle = p.isLocal ? "#7dd3fc" : "#fde047";
        ctx.fillText(tag, p.x + 32, p.y - 6);
        ctx.restore();
      }
    }

    // 3. Objetos sólidos y jugadores ordenados por eje Y
    const renderables = [];
    for (const obj of this.objects) {
      if (obj.type !== "mancha") {
        const cColor = obj.claimedBy ? this.playersById.get(obj.claimedBy)?.color : null;
        renderables.push({ sortY: obj.y + 44, draw: () => obj.draw(ctx, this.sheet, cColor) });
      }
    }
    for (const p of this.players) {
      renderables.push({ sortY: p.y + 56, draw: () => p.draw(ctx, this.sheet) });
    }
    renderables.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderables) item.draw();
    ctx.restore();

    // ---- 4. APAGÓN (canvas auxiliar reutilizado, sin allocations por frame) ----
    if (this.blackoutAlpha > 0.01) {
      let alpha = this.blackoutAlpha;
      if (this.blackoutFlicker > 0 && Math.random() < 0.45) alpha *= 0.25;

      const mctx = this.maskCtx;
      mctx.globalCompositeOperation = "source-over";
      mctx.clearRect(0, 0, W, H);
      mctx.fillStyle = `rgba(10, 12, 28, ${alpha.toFixed(3)})`;
      mctx.fillRect(0, 0, W, H);

      mctx.globalCompositeOperation = "destination-out";
      const r = this.lightRadius;
      for (const p of this.players) {
        mctx.drawImage(this.lightSprite, Math.round(p.x + 32 - r + ox), Math.round(p.y + 32 - r + oy));
      }
      mctx.globalCompositeOperation = "source-over";
      ctx.drawImage(this.maskCanvas, 0, 0);
    }

    // ---- CAPA UI DEL MUNDO (visible incluso en apagón) ----
    ctx.save();
    ctx.translate(ox, oy);

    // 5. Resaltado + tooltip del objeto interactuable más cercano para el jugador local
    const lp = this.localPlayer;
    if (lp && !lp.busy && lp.nearbyTarget && lp.nearbyTarget.isInteractable) {
      const target = lp.nearbyTarget;
      if (target.claimedBy && target.claimedBy !== this.selfId) {
        const claimer = this.playersById.get(target.claimedBy);
        const cColor = claimer ? claimer.color : "#38bdf8";
        target.drawHighlight(ctx, this.time, cColor);
        target.drawTooltip(
          ctx,
          "🔒",
          W,
          cColor,
          claimer ? ` ${claimer.customName} trabajando` : " Ocupado"
        );
      } else {
        target.drawHighlight(ctx, this.time, "#facc15");
        target.drawTooltip(ctx, this.getKeyLabel(), W, lp.color || "#facc15");
      }
    }

    // 5b. Brújula direccional (urgentes, apagón o últimas tareas) y barra de combo
    if (lp) {
      const lc = lp.getCenter();
      const brokenTasks = this.objects.filter((o) => o.type !== "mesa_mate" && o.state === "broken");
      const showAllRemaining = brokenTasks.length > 0 && brokenTasks.length <= 2;
      for (const o of brokenTasks) {
        let indColor = null;
        if (o.isUrgent) indColor = "#f97316";
        else if (this.isBlackout && o.type === "panel_electrico") indColor = "#38bdf8";
        else if (showAllRemaining) indColor = "#facc15";
        if (!indColor) continue;

        const dx = o.centerX - lc.x;
        const dy = o.centerY - lc.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 140) continue;

        const ang = Math.atan2(dy, dx);
        const ix = lc.x + Math.cos(ang) * 42;
        const iy = lc.y + Math.sin(ang) * 42;
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(ang);
        ctx.fillStyle = indColor;
        ctx.strokeStyle = "#14111f";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (this.combo > 1 && this.comboTimer > 0) {
        const ratio = Math.min(1, Math.max(0, this.comboTimer / this.COMBO_WINDOW));
        const bw = 36;
        const bx = lp.x + 32 - bw / 2;
        const by = lp.y - 1;
        ctx.save();
        ctx.fillStyle = "rgba(20, 17, 31, 0.85)";
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = this.combo >= 3 ? "#f97316" : "#facc15";
        ctx.fillRect(bx, by, bw * ratio, 4);
        ctx.restore();
      }
    }

    // 5c. Aviso en el portón exterior cuando falta solo 1 tarea para entrar
    if (this.currentPhase && this.currentPhase.theme === "exterior" && this.doorTiles.length > 0) {
      const rem = this.objects.filter((o) => o.type !== "mesa_mate" && o.state === "broken").length;
      if (rem === 1) {
        const doorX = this.doorTiles.reduce((s, d) => s + d.x + 32, 0) / this.doorTiles.length;
        const doorY = this.doorTiles[0].y + 56 + Math.sin(this.time * 5.2) * 3;
        const label = "🚪 ¡Última tarea antes de entrar!";
        ctx.save();
        ctx.font = "900 12px Nunito, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = (typeof ctx.measureText === "function" ? ctx.measureText(label).width : 190) + 18;
        ctx.fillStyle = "#facc15";
        ctx.fillRect(doorX - tw / 2 - 2, doorY - 2, tw + 4, 28);
        ctx.fillStyle = "rgba(20, 17, 31, 0.92)";
        ctx.fillRect(doorX - tw / 2, doorY, tw, 24);
        ctx.fillStyle = "#fef08a";
        ctx.fillText(label, doorX, doorY + 12);
        ctx.restore();
      }
    }

    // 6. Motas de luz flotantes, partículas y textos flotantes
    if (this.blackoutAlpha < 0.7) {
      const mAlphaBase = 0.22 * (1 - this.blackoutAlpha / 0.7);
      for (const m of this.ambientMotes) {
        const my = ((m.y - this.time * m.speed) % (H - 96) + (H - 96)) % (H - 96) + 48;
        const mx = m.x + Math.sin(this.time * 1.3 + m.phase) * 14;
        ctx.save();
        ctx.globalAlpha = mAlphaBase * (0.6 + 0.4 * Math.sin(this.time * 2 + m.phase));
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    for (const fx of this.particles) fx.draw(ctx, this.sheet);
    for (const ft of this.floatingTexts) ft.draw(ctx);
    ctx.restore();

    // 6a. Efectos visuales de eventos dinámicos (lluvia exterior y borde Hora Pico)
    if (this.eventDirector) {
      this.eventDirector.drawOverlay(ctx, W, H, this.time);
    }

    // 6b. Viñeta cálida sutil en los bordes del mapa (gradiente cacheado por tamaño)
    if (typeof ctx.createRadialGradient === "function") {
      if (!this._vignetteGrad || this._vignetteW !== W || this._vignetteH !== H) {
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.38, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, "rgba(41, 43, 38, 0)");
        vg.addColorStop(1, "rgba(41, 43, 38, 0.22)");
        this._vignetteGrad = vg;
        this._vignetteW = W;
        this._vignetteH = H;
      }
      ctx.save();
      ctx.fillStyle = this._vignetteGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 7. Destello suave al completar una reparación
    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = "#FAF8F1";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 7b. Confeti de celebración de victoria (Fase 6)
    if (this.confetti && this.confetti.active) {
      this.confetti.draw(ctx);
    }

    // 8. Cartel cinemático al iniciar cada fase o sector
    if (this.phaseIntroTimer > 0 && this.currentPhase) {
      const alpha = Math.min(1, this.phaseIntroTimer / 0.6);
      const slide = (1 - Math.min(1, (2.8 - this.phaseIntroTimer) * 4)) * -12;
      const title = `FASE ${this.phaseIdx + 1}/${Math.max(1, this.phases.length)} · ${this.currentPhase.name}`;
      const sub = "¡A restaurar este sector en equipo!";
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "900 17px Nunito, sans-serif";
      const tw = typeof ctx.measureText === "function" ? ctx.measureText(title).width : 280;
      const pw = Math.max(290, tw + 46);
      const px0 = Math.round(W / 2 - pw / 2);
      const py0 = Math.round(28 + slide);
      ctx.fillStyle = "#C9AE67";
      ctx.fillRect(px0 - 2, py0 - 2, pw + 4, 48);
      ctx.fillStyle = "rgba(41, 43, 38, 0.94)";
      ctx.fillRect(px0, py0, pw, 44);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FAF8F1";
      ctx.fillText(title, W / 2, py0 + 16);
      ctx.font = "800 12px Nunito, sans-serif";
      ctx.fillStyle = "#D8CBB5";
      ctx.fillText(sub, W / 2, py0 + 34);
      ctx.restore();
    }
  }
}