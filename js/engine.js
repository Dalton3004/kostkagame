import { TILE_CODES, getStarRating } from "./levels.js";
import { ChurchObject, ParticleFX, FloatingText, Player } from "./entities.js";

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

  // Compatibilidad con la Etapa 1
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

  tone(freq, duration, type = "square", gainVal = 0.08, delay = 0) {
    if (this.muted || !this.ready) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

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

  playComplete() {
    this.tone(523.25, 0.1, "triangle", 0.1, 0);
    this.tone(659.25, 0.1, "triangle", 0.1, 0.08);
    this.tone(783.99, 0.18, "triangle", 0.12, 0.16);
  }

  playMate() {
    this.tone(440, 0.09, "sine", 0.1, 0);
    this.tone(587.33, 0.09, "sine", 0.1, 0.07);
    this.tone(880, 0.18, "triangle", 0.1, 0.14);
  }

  playSelect() {
    this.tone(660, 0.06, "square", 0.05, 0);
    this.tone(990, 0.08, "square", 0.04, 0.05);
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

  startMusic() {
    this.stopMusic();
    const melody = [
      261.63, 329.63, 392.0, 329.63,
      293.66, 349.23, 440.0, 349.23,
      261.63, 329.63, 392.0, 523.25,
      493.88, 392.0, 329.63, 293.66,
    ];
    this.noteIndex = 0;
    this.musicInterval = setInterval(() => {
      if (!this.muted && this.ready) {
        const freq = melody[this.noteIndex % melody.length];
        this.tone(freq, 0.16, "triangle", 0.025);
        this.noteIndex++;
      }
    }, 280);
  }

  stopMusic() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }
}

export class InputHandler {
  constructor() {
    this.keys = new Set();
    this.touchDirs = new Set();
    this.touchAction = false;
    this.lastInputType =
      window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? "touch" : "keyboard";

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && !typing) {
        e.preventDefault();
      }
      if (!typing) this.lastInputType = "keyboard";
      this.keys.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener("blur", () => this.releaseAll());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.releaseAll();
    });
  }

  releaseAll() {
    this.keys.clear();
    this.touchDirs.clear();
    this.touchAction = false;
    if (this.dpadButtons) this.dpadButtons.forEach((b) => b.classList.remove("pressed"));
    if (this.actionBtnEl) this.actionBtnEl.classList.remove("pressed");
  }

  /**
   * D-Pad de superficie única: se puede deslizar el dedo entre direcciones sin levantarlo
   * (incluye diagonales). El botón de acción rastrea su propio pointerId para multitouch.
   */
  bindTouchControls(dpadEl, actionBtnEl) {
    if (!dpadEl || !actionBtnEl) return;
    this.actionBtnEl = actionBtnEl;
    this.dpadButtons = Array.from(dpadEl.querySelectorAll(".dpad-btn"));
    const btnByDir = {};
    this.dpadButtons.forEach((b) => {
      btnByDir[b.dataset.dir] = b;
    });

    let dpadPointer = null;

    const applyDirs = (dirs) => {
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
      const angle = Math.atan2(dy, dx); // -PI..PI, 0 = derecha
      const sector = Math.round(angle / (Math.PI / 4)); // 8 sectores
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
        /* algunos navegadores viejos */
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
      this.touchAction = true;
      actionBtnEl.classList.add("pressed");
      if (navigator.vibrate) navigator.vibrate(8);
    });
    const endAction = (e) => {
      if (e.pointerId !== actionPointer) return;
      actionPointer = null;
      this.touchAction = false;
      actionBtnEl.classList.remove("pressed");
    };
    actionBtnEl.addEventListener("pointerup", endAction);
    actionBtnEl.addEventListener("pointercancel", endAction);
    actionBtnEl.addEventListener("lostpointercapture", endAction);
    actionBtnEl.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  getPlayerControls(playerIndex, isTwoPlayer) {
    let dx = 0;
    let dy = 0;
    let action = false;

    if (!isTwoPlayer) {
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touchDirs.has("left")) dx -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touchDirs.has("right")) dx += 1;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touchDirs.has("up")) dy -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touchDirs.has("down")) dy += 1;
      action =
        this.keys.has("Space") ||
        this.keys.has("KeyE") ||
        this.keys.has("Enter") ||
        this.touchAction;
    } else if (playerIndex === 1) {
      if (this.keys.has("KeyA") || this.touchDirs.has("left")) dx -= 1;
      if (this.keys.has("KeyD") || this.touchDirs.has("right")) dx += 1;
      if (this.keys.has("KeyW") || this.touchDirs.has("up")) dy -= 1;
      if (this.keys.has("KeyS") || this.touchDirs.has("down")) dy += 1;
      action = this.keys.has("Space") || this.keys.has("KeyE") || this.touchAction;
    } else {
      if (this.keys.has("ArrowLeft")) dx -= 1;
      if (this.keys.has("ArrowRight")) dx += 1;
      if (this.keys.has("ArrowUp")) dy -= 1;
      if (this.keys.has("ArrowDown")) dy += 1;
      action = this.keys.has("Enter") || this.keys.has("ShiftRight") || this.keys.has("Numpad0");
    }

    return { dx, dy, action };
  }
}

export class GameEngine {
  constructor({ canvas, sheet, config, input, soundFX, ui }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.sheet = sheet;
    this.config = config;
    this.input = input;
    this.soundFX = soundFX;
    this.ui = ui;

    // Canvas auxiliar reutilizable para el efecto de apagón (creado UNA sola vez)
    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = canvas.width;
    this.maskCanvas.height = canvas.height;
    this.maskCtx = this.maskCanvas.getContext("2d");

    // "Linterna" pre-renderizada: evita crear un radialGradient por jugador en cada frame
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

    // Mapa estático pre-renderizado al iniciar cada nivel
    this.mapCanvas = document.createElement("canvas");
    this.mapCanvas.width = canvas.width;
    this.mapCanvas.height = canvas.height;
    this.mapCtx = this.mapCanvas.getContext("2d");

    this.running = false;
    this.lastTime = 0;
    this.rafId = null;
    this.time = 0;

    this.level = null;
    this.players = [];
    this.objects = [];
    this.particles = [];
    this.floatingTexts = [];
    this.timeRemaining = 0;
    this.triggeredEvents = new Set();
    this.bannerTimer = 0;
    this.isBlackout = false;
    this.blackoutAlpha = 0;
    this.blackoutFlicker = 0;
    this.isTwoPlayer = false;

    // Game feel
    this.shakeTime = 0;
    this.shakeDuration = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.lastActionHint = "";

    this.context = this.buildUpdateContext();
  }

  buildUpdateContext() {
    return {
      map: null,
      tileSize: this.config.tileSize,
      objects: null,
      soundFX: this.soundFX,
      spawnFX: (fxType, x, y) => {
        if (this.config.fx && this.config.fx[fxType]) {
          this.particles.push(new ParticleFX(fxType, x, y, this.config.fx));
        }
      },
      addFloatingText: (text, x, y, color) => {
        this.floatingTexts.push(new FloatingText(text, x, y, color));
      },
      onObjectFixed: (obj) => {
        this.flashAlpha = 0.14;
        this.shake(2.5, 0.12);
        if (this.ui.pulseProgress) this.ui.pulseProgress();
        if (navigator.vibrate) navigator.vibrate(18);
        if (obj.type === "panel_electrico") {
          const anyBrokenPanel = this.objects.some(
            (o) => o.type === "panel_electrico" && o.state === "broken"
          );
          if (!anyBrokenPanel && this.isBlackout) {
            this.isBlackout = false;
            this.context.addFloatingText("💡 ¡Volvió la luz!", obj.centerX, obj.y - 20, "#fef08a");
          }
        }
      },
      onMateTaken: () => {
        this.flashAlpha = 0.08;
      },
    };
  }

  startLevel(levelData, selectedSquad, isTwoPlayer) {
    this.stop();
    this.level = levelData;
    this.isTwoPlayer = isTwoPlayer;
    this.timeRemaining = levelData.timeLimit;
    this.triggeredEvents.clear();
    this.particles = [];
    this.floatingTexts = [];
    this.bannerTimer = 0;
    this.isBlackout = false;
    this.blackoutAlpha = 0;
    this.blackoutFlicker = 0;
    this.shakeTime = 0;
    this.flashAlpha = 0;
    this.time = 0;
    this.lastActionHint = "";
    this.ui.hideEventBanner();
    this.ui.hideResultModal();

    const tileSize = this.config.tileSize;
    this.objects = levelData.objects.map(
      (o) => new ChurchObject(o.type, o.col, o.row, o.state, tileSize, this.config.objects[o.type])
    );

    this.players = selectedSquad.map((sel, idx) => {
      const spawn = levelData.spawns[idx] || levelData.spawns[0];
      const charConf = this.config.characters[sel.charId];
      return new Player({
        playerIndex: idx + 1,
        charId: sel.charId,
        customName: sel.customName,
        charConfig: charConf,
        x: spawn.col * tileSize,
        y: spawn.row * tileSize,
        animator: new SpriteAnimator(charConf.animations, "idle"),
      });
    });

    this.context.map = levelData.map;
    this.context.objects = this.objects;

    this.prerenderMap();
    this.updateHUD();
    this.updateActionHint();
    this.soundFX.playBell();
    this.soundFX.startMusic();

    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  prerenderMap() {
    const mctx = this.mapCtx;
    const tileSize = this.config.tileSize;
    mctx.imageSmoothingEnabled = false;
    mctx.clearRect(0, 0, this.mapCanvas.width, this.mapCanvas.height);
    for (let r = 0; r < this.level.map.length; r++) {
      const rowStr = this.level.map[r];
      for (let c = 0; c < rowStr.length; c++) {
        const tileKey = TILE_CODES[rowStr[c]] || "floor_wood";
        const tSpec = this.config.tiles[tileKey] || this.config.tiles.floor_wood;
        if (!tSpec) {
          mctx.fillStyle = "#3f3a52";
          mctx.fillRect(c * tileSize, r * tileSize, tileSize, tileSize);
          continue;
        }
        mctx.drawImage(
          this.sheet,
          tSpec.x,
          tSpec.y,
          tSpec.w,
          tSpec.h,
          c * tileSize,
          r * tileSize,
          tileSize,
          tileSize
        );
      }
    }
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.soundFX.stopMusic();
    if (this.ui.setActionHint) this.ui.setActionHint({ ready: false, verb: "" });
    this.lastActionHint = "";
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

  /** Sacudida de cámara corta. Respeta prefers-reduced-motion. */
  shake(intensity = 8, duration = 0.35) {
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

  update(dt) {
    this.time += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.6);
    if (this.blackoutFlicker > 0) this.blackoutFlicker = Math.max(0, this.blackoutFlicker - dt);

    const targetAlpha = this.isBlackout ? 0.86 : 0;
    this.blackoutAlpha += (targetAlpha - this.blackoutAlpha) * Math.min(1, dt * (this.isBlackout ? 8 : 3));
    if (Math.abs(this.blackoutAlpha - targetAlpha) < 0.005) this.blackoutAlpha = targetAlpha;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.ui.hideEventBanner();
      }
    }

    for (let i = 0; i < this.level.chaosEvents.length; i++) {
      const ev = this.level.chaosEvents[i];
      if (!this.triggeredEvents.has(i) && this.timeRemaining <= ev.triggerAtRemaining) {
        this.triggeredEvents.add(i);
        this.triggerChaosEvent(ev);
      }
    }

    for (const obj of this.objects) {
      obj.update(dt);
    }

    for (const player of this.players) {
      const controls = this.input.getPlayerControls(player.playerIndex, this.isTwoPlayer);
      player.update(dt, controls, this.context);
    }

    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => !p.done);

    for (const ft of this.floatingTexts) ft.update(dt);
    this.floatingTexts = this.floatingTexts.filter((ft) => !ft.done);

    this.updateHUD();
    this.updateActionHint();

    const tasks = this.objects.filter((o) => o.type !== "mesa_mate");
    const completed = tasks.filter((o) => o.state === "fixed").length;
    if (completed === tasks.length) {
      this.finishLevel(true);
      return;
    }

    if (this.timeRemaining <= 0) {
      this.finishLevel(false);
    }
  }

  triggerChaosEvent(ev) {
    const tileSize = this.config.tileSize;

    if (ev.type === "gotera") {
      // Evitar apilar dos charcos en la misma baldosa
      const exists = this.objects.some(
        (o) => o.type === "mancha" && o.col === ev.col && o.row === ev.row && o.state === "broken"
      );
      if (!exists) {
        const puddle = new ChurchObject("mancha", ev.col, ev.row, "broken", tileSize, this.config.objects.mancha);
        this.objects.push(puddle);
      }
      this.context.spawnFX("dust", ev.col * tileSize + 32, ev.row * tileSize + 32);
      this.shake(6, 0.3);
    } else if (ev.type === "corte_luz") {
      const panels = this.objects.filter((o) => o.type === "panel_electrico");
      if (panels.length === 0) return; // sin tablero no hay forma de restaurar la luz
      const panel = panels.find((o) => o.state === "fixed") || panels[0];
      panel.state = "broken";
      panel.repairProgress = 0;
      this.isBlackout = true;
      this.blackoutFlicker = 0.6;
      this.context.spawnFX("spark", panel.centerX, panel.centerY);
      this.shake(9, 0.4);
    }

    this.soundFX.playChaos();
    this.ui.showEventBanner(ev.message);
    this.bannerTimer = 4.5;
    if (navigator.vibrate) navigator.vibrate([40, 50, 40]);
  }

  updateHUD() {
    const tasks = this.objects.filter((o) => o.type !== "mesa_mate");
    const completed = tasks.filter((o) => o.state === "fixed").length;
    const anyBuff = this.players.some((p) => p.mateBuffTimer > 0);
    this.ui.updateHUD({
      timeRemaining: this.timeRemaining,
      completed,
      total: tasks.length,
      hasMateBuff: anyBuff,
    });
  }

  /** Activa el botón táctil cuando J1 tiene algo en rango (solo toca el DOM si cambia). */
  updateActionHint() {
    if (!this.ui.setActionHint) return;
    const p1 = this.players[0];
    const target = p1 ? p1.nearbyTarget : null;
    const verb = target ? target.meta.verb : "";
    const key = target ? `1|${verb}` : "0|";
    if (key !== this.lastActionHint) {
      this.lastActionHint = key;
      this.ui.setActionHint({ ready: !!target, verb });
    }
  }

  getKeyLabel(player) {
    if (player.playerIndex === 1 && this.input.lastInputType === "touch") return "🛠️";
    if (!this.isTwoPlayer) return "[ESPACIO]";
    return player.playerIndex === 1 ? "[ESPACIO]" : "[ENTER]";
  }

  finishLevel(won) {
    this.stop();
    if (won) {
      this.soundFX.playVictory();
      const stars = getStarRating(this.level, this.timeRemaining);
      this.ui.showResultModal({
        won: true,
        stars,
        timeRemaining: Math.ceil(this.timeRemaining),
        timeUsed: this.level.timeLimit - this.timeRemaining,
      });
    } else {
      this.soundFX.playBell();
      this.soundFX.playDefeat();
      this.ui.showResultModal({
        won: false,
        stars: 0,
        timeRemaining: 0,
        timeUsed: this.level.timeLimit,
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

    // 2. Manchas en el piso (debajo de jugadores)
    for (const obj of this.objects) {
      if (obj.type === "mancha") obj.draw(ctx, this.sheet);
    }

    // 3. Objetos sólidos y jugadores ordenados por eje Y
    const renderables = [];
    for (const obj of this.objects) {
      if (obj.type !== "mancha") renderables.push({ sortY: obj.y + 44, ent: obj });
    }
    for (const p of this.players) {
      renderables.push({ sortY: p.y + 56, ent: p });
    }
    renderables.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderables) item.ent.draw(ctx, this.sheet);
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

    // 5. Resaltado + tooltip del objeto interactuable más cercano
    const highlighted = new Map();
    for (const p of this.players) {
      const t = p.nearbyTarget;
      if (!t || !t.isInteractable) continue;
      if (!highlighted.has(t)) highlighted.set(t, []);
      highlighted.get(t).push(p);
    }
    for (const [obj, ps] of highlighted) {
      const color = ps.length === 1 && ps[0].playerIndex === 2 ? "#fde047" : "#facc15";
      obj.drawHighlight(ctx, this.time, color);
    }
    for (const [obj, ps] of highlighted) {
      // No tapar la barra de progreso mientras alguien ya está trabajando en el objeto
      const idle = ps.filter((p) => p.activeTarget !== obj);
      if (idle.length === 0) continue;
      const label = [...new Set(idle.map((p) => this.getKeyLabel(p)))].join("/");
      const keyColor = idle.length === 1 && idle[0].playerIndex === 2 ? "#fde047" : "#7dd3fc";
      obj.drawTooltip(ctx, label, W, this.isTwoPlayer ? keyColor : "#facc15");
    }

    // 6. Partículas y textos flotantes
    for (const fx of this.particles) fx.draw(ctx, this.sheet);
    for (const ft of this.floatingTexts) ft.draw(ctx);
    ctx.restore();

    // 7. Destello suave al completar una reparación
    if (this.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = "#fff7cc";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
}