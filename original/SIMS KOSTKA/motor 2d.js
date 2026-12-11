import { TILE_CODES } from "./levels.js";
import { ChurchObject, ParticleFX, FloatingText, Player } from "./entities.js";

export class SpriteAnimator {
  constructor(animationsConfig, initialAnim = "idle") {
    this.animations = animationsConfig;
    this.current = initialAnim;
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

  draw(ctx, sheet, x, y, flipX = false) {
    const spec = this.animations[this.current] || this.animations.idle;
    const frame = Math.floor(this.elapsed * spec.fps) % spec.frames;
    const sx = spec.x + frame * spec.w;
    const sy = spec.y;

    ctx.save();
    if (flipX) {
      ctx.translate(x + spec.w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, spec.w, spec.h, 0, 0, spec.w, spec.h);
    } else {
      ctx.drawImage(sheet, sx, sy, spec.w, spec.h, x, y, spec.w, spec.h);
    }
    ctx.restore();
  }
}

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicInterval = null;
    this.noteIndex = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration, type = "square", gainVal = 0.08, delay = 0) {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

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
    osc.stop(now + duration);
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

  playBell() {
    // Campana de iglesia armónica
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
      if (!this.muted) {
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

    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        if (document.activeElement?.tagName !== "INPUT") {
          e.preventDefault();
        }
      }
      this.keys.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
      this.touchDirs.clear();
      this.touchAction = false;
    });
  }

  bindTouchControls(dpadEl, actionBtnEl) {
    if (!dpadEl || !actionBtnEl) return;

    const buttons = dpadEl.querySelectorAll(".dpad-btn");
    buttons.forEach((btn) => {
      const dir = btn.dataset.dir;
      const activate = (e) => {
        e.preventDefault();
        this.touchDirs.add(dir);
        btn.classList.add("pressed");
      };
      const deactivate = (e) => {
        e.preventDefault();
        this.touchDirs.delete(dir);
        btn.classList.remove("pressed");
      };
      btn.addEventListener("pointerdown", activate);
      btn.addEventListener("pointerup", deactivate);
      btn.addEventListener("pointerleave", deactivate);
      btn.addEventListener("pointercancel", deactivate);
    });

    const actStart = (e) => {
      e.preventDefault();
      this.touchAction = true;
      actionBtnEl.classList.add("pressed");
    };
    const actEnd = (e) => {
      e.preventDefault();
      this.touchAction = false;
      actionBtnEl.classList.remove("pressed");
    };
    actionBtnEl.addEventListener("pointerdown", actStart);
    actionBtnEl.addEventListener("pointerup", actEnd);
    actionBtnEl.addEventListener("pointerleave", actEnd);
    actionBtnEl.addEventListener("pointercancel", actEnd);
  }

  getPlayerControls(playerIndex, isTwoPlayer) {
    let dx = 0;
    let dy = 0;
    let action = false;

    if (!isTwoPlayer) {
      // Modo 1 Jugador: acepta WASD, Flechas y D-Pad táctil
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
      // Jugador 1: WASD + Espacio/E
      if (this.keys.has("KeyA") || this.touchDirs.has("left")) dx -= 1;
      if (this.keys.has("KeyD") || this.touchDirs.has("right")) dx += 1;
      if (this.keys.has("KeyW") || this.touchDirs.has("up")) dy -= 1;
      if (this.keys.has("KeyS") || this.touchDirs.has("down")) dy += 1;
      action = this.keys.has("Space") || this.keys.has("KeyE") || this.touchAction;
    } else {
      // Jugador 2: Flechas + Enter / ShiftRight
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

    this.running = false;
    this.lastTime = 0;
    this.rafId = null;

    this.level = null;
    this.players = [];
    this.objects = [];
    this.particles = [];
    this.floatingTexts = [];
    this.timeRemaining = 0;
    this.triggeredEvents = new Set();
    this.bannerTimer = 0;
    this.isBlackout = false;
    this.isTwoPlayer = false;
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

    this.updateHUD();
    this.soundFX.playBell();
    this.soundFX.startMusic();

    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.soundFX.stopMusic();
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.update(dt);
    this.render();

    if (this.running) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  update(dt) {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.ui.hideEventBanner();
      }
    }

    // Revisar eventos de caos programados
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

    const context = {
      map: this.level.map,
      tileSize: this.config.tileSize,
      objects: this.objects,
      soundFX: this.soundFX,
      spawnFX: (fxType, x, y) => {
        if (this.config.fx[fxType]) {
          this.particles.push(new ParticleFX(fxType, x, y, this.config.fx));
        }
      },
      addFloatingText: (text, x, y, color) => {
        this.floatingTexts.push(new FloatingText(text, x, y, color));
      },
      onObjectFixed: (obj) => {
        if (obj.type === "panel_electrico") {
          const anyBrokenPanel = this.objects.some(
            (o) => o.type === "panel_electrico" && o.state === "broken"
          );
          if (!anyBrokenPanel) {
            this.isBlackout = false;
          }
        }
      },
    };

    for (const player of this.players) {
      const controls = this.input.getPlayerControls(player.playerIndex, this.isTwoPlayer);
      player.update(dt, controls, context);
    }

    this.particles.forEach((p) => p.update(dt));
    this.particles = this.particles.filter((p) => !p.done);

    this.floatingTexts.forEach((ft) => ft.update(dt));
    this.floatingTexts = this.floatingTexts.filter((ft) => !ft.done);

    this.updateHUD();

    // Condición de victoria
    const tasks = this.objects.filter((o) => o.type !== "mesa_mate");
    const completed = tasks.filter((o) => o.state === "fixed").length;
    if (completed === tasks.length) {
      this.finishLevel(true);
      return;
    }

    // Condición de derrota por tiempo
    if (this.timeRemaining <= 0) {
      this.finishLevel(false);
    }
  }

  triggerChaosEvent(ev) {
    this.soundFX.playChaos();
    this.ui.showEventBanner(ev.message);
    this.bannerTimer = 4.5;

    if (ev.type === "gotera") {
      const tileSize = this.config.tileSize;
      const puddle = new ChurchObject(
        "mancha",
        ev.col,
        ev.row,
        "broken",
        tileSize,
        this.config.objects.mancha
      );
      this.objects.push(puddle);
      this.particles.push(new ParticleFX("dust", ev.col * tileSize + 32, ev.row * tileSize + 32, this.config.fx));
    } else if (ev.type === "corte_luz") {
      this.isBlackout = true;
      const panel = this.objects.find((o) => o.type === "panel_electrico");
      if (panel) {
        panel.state = "broken";
        panel.repairProgress = 0;
      }
    }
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

  finishLevel(won) {
    this.stop();
    if (won) {
      this.soundFX.playVictory();
      const ratio = this.timeRemaining / this.level.timeLimit;
      const stars = ratio >= 0.45 ? 3 : ratio >= 0.2 ? 2 : 1;
      this.ui.showResultModal({
        won: true,
        stars,
        timeRemaining: Math.ceil(this.timeRemaining),
      });
    } else {
      this.soundFX.playBell();
      this.soundFX.playDefeat();
      this.ui.showResultModal({
        won: false,
        stars: 0,
        timeRemaining: 0,
      });
    }
  }

  render() {
    const ctx = this.ctx;
    const tileSize = this.config.tileSize;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1. Dibujar mapa de tiles
    for (let r = 0; r < this.level.map.length; r++) {
      const rowStr = this.level.map[r];
      for (let c = 0; c < rowStr.length; c++) {
        const code = rowStr[c];
        const tileKey = TILE_CODES[code] || "floor_wood";
        const tSpec = this.config.tiles[tileKey];
        ctx.drawImage(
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

    // 2. Manchas en el piso (siempre debajo de los jugadores)
    for (const obj of this.objects) {
      if (obj.type === "mancha") {
        obj.draw(ctx, this.sheet);
      }
    }

    // 3. Ordenar objetos sólidos y jugadores por Y (perspectiva 2.5D top-down)
    const renderables = [];
    for (const obj of this.objects) {
      if (obj.type !== "mancha") {
        renderables.push({ sortY: obj.y + 44, draw: () => obj.draw(ctx, this.sheet) });
      }
    }
    for (const p of this.players) {
      renderables.push({ sortY: p.y + 56, draw: () => p.draw(ctx, this.sheet) });
    }
    renderables.sort((a, b) => a.sortY - b.sortY);
    renderables.forEach((item) => item.draw());

    // 4. Efecto de apagón si hay corte de luz activo
    if (this.isBlackout) {
      ctx.save();
      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = this.canvas.width;
      maskCanvas.height = this.canvas.height;
      const mctx = maskCanvas.getContext("2d");

      mctx.fillStyle = "rgba(10, 12, 28, 0.84)";
      mctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);

      mctx.globalCompositeOperation = "destination-out";
      for (const p of this.players) {
        const grad = mctx.createRadialGradient(
          p.x + 32,
          p.y + 32,
          20,
          p.x + 32,
          p.y + 32,
          140
        );
        grad.addColorStop(0, "rgba(0,0,0,1)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        mctx.fillStyle = grad;
        mctx.beginPath();
        mctx.arc(p.x + 32, p.y + 32, 140, 0, Math.PI * 2);
        mctx.fill();
      }
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();
    }

    // 5. Partículas y textos flotantes
    for (const fx of this.particles) {
      fx.draw(ctx, this.sheet);
    }
    for (const ft of this.floatingTexts) {
      ft.draw(ctx);
    }
  }
}