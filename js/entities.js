import { SOLID_TILES } from "./levels.js";

// name: etiqueta corta | verb: acción mostrada en el tooltip
export const OBJECT_LABELS = {
  banco: { name: "Banco", verb: "Arreglar", repairTime: 2.6, fx: "dust", sound: "hammer" },
  panel_electrico: { name: "Tablero", verb: "Reparar", repairTime: 3.0, fx: "spark", sound: "spark" },
  mancha: { name: "Mancha", verb: "Limpiar", repairTime: 2.2, fx: "dust", sound: "clean" },
  pared_rota: { name: "Pared", verb: "Pintar", repairTime: 2.8, fx: "dust", sound: "hammer" },
  sonido: { name: "Sonido", verb: "Conectar", repairTime: 2.8, fx: "spark", sound: "spark" },
  mesa_mate: { name: "Mate", verb: "Tomar", repairTime: 0.85, fx: "star", sound: "mate" },
};

const DEFAULT_META = { name: "Objeto", verb: "Arreglar", repairTime: 2.5, fx: "dust", sound: "hammer" };

export const INTERACT_RANGE = 78;
const FIX_PULSE_DURATION = 0.55;

function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class ChurchObject {
  constructor(type, col, row, state, tileSize, config) {
    this.type = type;
    this.col = col;
    this.row = row;
    this.x = col * tileSize;
    this.y = row * tileSize;
    this.tileSize = tileSize;
    this.state = state; // "broken" | "fixed"
    this.meta = { ...DEFAULT_META, name: type, ...(OBJECT_LABELS[type] || {}) };
    this.repairTime = this.meta.repairTime;
    this.repairProgress = 0;
    this.animTimer = Math.random() * 2;
    this.config = config || null; // puede faltar si el manifiesto no trae este objeto
    this.fixPulse = 0; // segundos restantes del pulso visual al completar
  }

  get isSolid() {
    return this.type !== "mancha";
  }

  get isInteractable() {
    return this.state === "broken" || this.type === "mesa_mate";
  }

  get centerX() {
    return this.x + this.tileSize / 2;
  }

  get centerY() {
    return this.y + this.tileSize / 2;
  }

  getHitbox() {
    return {
      x: this.x + 10,
      y: this.y + 14,
      w: this.tileSize - 20,
      h: this.tileSize - 22,
    };
  }

  triggerFixPulse() {
    this.fixPulse = FIX_PULSE_DURATION;
  }

  update(dt) {
    this.animTimer += dt;
    if (this.fixPulse > 0) this.fixPulse = Math.max(0, this.fixPulse - dt);
  }

  draw(ctx, sheet) {
    const ts = this.tileSize;
    const stateSpec = this.config ? this.config[this.state] || this.config.broken || this.config.fixed : null;

    // Rebote suave (escala) mientras dura el pulso de reparación
    let scale = 1;
    if (this.fixPulse > 0) {
      const p = 1 - this.fixPulse / FIX_PULSE_DURATION;
      scale = 1 + Math.sin(p * Math.PI) * 0.16;
    }

    ctx.save();
    if (scale !== 1) {
      const cx = this.centerX;
      const by = this.y + ts;
      ctx.translate(cx, by);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -by);
    }

    if (stateSpec) {
      const frames = Math.max(1, stateSpec.frames || 1);
      const fps = stateSpec.fps || 1;
      const frame = Math.floor(this.animTimer * fps) % frames;
      ctx.drawImage(
        sheet,
        stateSpec.x + frame * stateSpec.w,
        stateSpec.y,
        stateSpec.w,
        stateSpec.h,
        this.x,
        this.y,
        ts,
        ts
      );
    } else {
      // Fallback visible si falta el sprite en sprites_config.json
      ctx.fillStyle = this.state === "broken" ? "#7f1d1d" : "#14532d";
      ctx.fillRect(this.x + 8, this.y + 8, ts - 16, ts - 16);
    }

    // Brillo dorado sobre el sprite durante el pulso
    if (this.fixPulse > 0) {
      const p = this.fixPulse / FIX_PULSE_DURATION;
      ctx.globalAlpha = p * 0.35;
      ctx.fillStyle = "#fde047";
      roundRectPath(ctx, this.x + 6, this.y + 6, ts - 12, ts - 12, 10);
      ctx.fill();
    }
    ctx.restore();

    // Anillo expansivo de "¡Listo!"
    if (this.fixPulse > 0) {
      const p = 1 - this.fixPulse / FIX_PULSE_DURATION;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.strokeStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, 18 + p * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.isInteractable) {
      const floatY = Math.sin(this.animTimer * 5) * 3;
      const badgeX = this.centerX;
      const badgeY = this.y - 4 + floatY;

      ctx.save();
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 11, 0, Math.PI * 2);
      ctx.fillStyle = this.type === "mesa_mate" ? "#16a34a" : "#ef4444";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px Nunito, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.type === "mesa_mate" ? "🧉" : "!", badgeX, badgeY + 0.5);
      ctx.restore();
    }
  }

  /** Contorno dorado pulsante cuando un jugador está en rango. */
  drawHighlight(ctx, time, color = "#facc15") {
    const ts = this.tileSize;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7);
    const pad = 2 - pulse * 2;

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 8 + pulse * 10;
    ctx.globalAlpha = 0.6 + pulse * 0.4;
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    roundRectPath(ctx, this.x + pad, this.y + pad, ts - pad * 2, ts - pad * 2, 12);
    ctx.stroke();

    // Esquinas tipo "mira" para reforzar la lectura en pantallas chicas
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    const c = 10;
    const x0 = this.x - 3 + pad;
    const y0 = this.y - 3 + pad;
    const x1 = this.x + ts + 3 - pad;
    const y1 = this.y + ts + 3 - pad;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + c); ctx.lineTo(x0, y0); ctx.lineTo(x0 + c, y0);
    ctx.moveTo(x1 - c, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + c);
    ctx.moveTo(x1, y1 - c); ctx.lineTo(x1, y1); ctx.lineTo(x1 - c, y1);
    ctx.moveTo(x0 + c, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - c);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Tooltip compacto sobre el objeto. keyLabel ej: "[ESPACIO]" o "🛠️".
   */
  drawTooltip(ctx, keyLabel, canvasWidth, keyColor = "#facc15") {
    const actionText = ` ${this.meta.verb} ${this.meta.name}`;
    ctx.save();
    ctx.font = "900 12px Nunito, sans-serif";
    ctx.textBaseline = "middle";
    const keyW = ctx.measureText(keyLabel).width;
    const actW = ctx.measureText(actionText).width;
    const padX = 8;
    const w = keyW + actW + padX * 2;
    const h = 22;

    let cx = this.centerX;
    cx = Math.max(w / 2 + 4, Math.min(canvasWidth - w / 2 - 4, cx));
    // Debajo del objeto si está pegado al borde superior del mapa
    const above = this.y - 34 >= 2;
    const cy = above ? this.y - 32 : this.y + this.tileSize + 14;

    const x = cx - w / 2;
    const y = cy - h / 2;

    ctx.fillStyle = "rgba(20, 17, 31, 0.92)";
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = keyColor;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = keyColor;
    ctx.fillText(keyLabel, x + padX, cy + 0.5);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(actionText, x + padX + keyW, cy + 0.5);
    ctx.restore();
  }
}

export class ParticleFX {
  constructor(fxType, x, y, fxConfig) {
    this.fxType = fxType;
    this.x = x;
    this.y = y;
    this.spec = fxConfig[fxType];
    this.elapsed = 0;
    this.duration = this.spec.frames / this.spec.fps;
    this.done = false;
  }

  update(dt) {
    this.elapsed += dt;
    if (this.elapsed >= this.duration) {
      this.done = true;
    }
  }

  draw(ctx, sheet) {
    if (this.done) return;
    const frame = Math.min(
      this.spec.frames - 1,
      Math.floor(this.elapsed * this.spec.fps)
    );
    ctx.drawImage(
      sheet,
      this.spec.x + frame * this.spec.w,
      this.spec.y,
      this.spec.w,
      this.spec.h,
      Math.round(this.x - this.spec.w / 2),
      Math.round(this.y - this.spec.h / 2),
      this.spec.w,
      this.spec.h
    );
  }
}

export class FloatingText {
  constructor(text, x, y, color = "#fde047") {
    this.text = text;
    this.x = x;
    this.y = y;
    this.color = color;
    this.elapsed = 0;
    this.duration = 1.1;
    this.done = false;
  }

  update(dt) {
    this.elapsed += dt;
    this.y -= 28 * dt;
    if (this.elapsed >= this.duration) {
      this.done = true;
    }
  }

  draw(ctx) {
    if (this.done) return;
    const alpha = Math.max(0, 1 - this.elapsed / this.duration);
    // Pequeño "pop" de escala al aparecer
    const pop = this.elapsed < 0.15 ? 0.7 + (this.elapsed / 0.15) * 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y);
    ctx.scale(pop, pop);
    ctx.font = "900 13px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#14111f";
    ctx.strokeText(this.text, 0, 0);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

export class Player {
  constructor({ playerIndex, charId, customName, charConfig, x, y, animator }) {
    this.playerIndex = playerIndex;
    this.charId = charId;
    this.customName = customName || charConfig.name;
    this.role = charConfig.role;
    this.specialty = charConfig.specialty;
    this.x = x;
    this.y = y;
    this.size = 64;
    this.baseSpeed = 195;
    this.animator = animator;
    this.flipX = false;
    this.currentAnim = "idle";
    this.mateBuffTimer = 0;
    this.fxCooldown = 0;
    this.soundCooldown = 0;
    this.activeTarget = null; // objeto que está reparando ahora mismo
    this.nearbyTarget = null; // objeto interactuable en rango (para resaltar)
  }

  getFeetHitbox(nx = this.x, ny = this.y) {
    return {
      x: nx + 16,
      y: ny + 34,
      w: 32,
      h: 26,
    };
  }

  getCenter() {
    return {
      x: this.x + 32,
      y: this.y + 42,
    };
  }

  collidesAt(nx, ny, map, tileSize, objects) {
    const hb = this.getFeetHitbox(nx, ny);
    const minCol = Math.floor(hb.x / tileSize);
    const maxCol = Math.floor((hb.x + hb.w - 1) / tileSize);
    const minRow = Math.floor(hb.y / tileSize);
    const maxRow = Math.floor((hb.y + hb.h - 1) / tileSize);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (r < 0 || r >= map.length || c < 0 || c >= map[0].length) {
          return true;
        }
        if (SOLID_TILES.has(map[r][c])) {
          return true;
        }
      }
    }

    for (const obj of objects) {
      if (!obj.isSolid) continue;
      if (aabbOverlap(hb, obj.getHitbox())) {
        return true;
      }
    }

    return false;
  }

  findNearestInteractable(objects) {
    const center = this.getCenter();
    let best = null;
    let bestDist = INTERACT_RANGE;

    for (const obj of objects) {
      if (!obj.isInteractable) continue;
      const dist = Math.hypot(center.x - obj.centerX, center.y - obj.centerY);
      if (dist <= bestDist) {
        bestDist = dist;
        best = obj;
      }
    }
    return best;
  }

  update(dt, controls, context) {
    const { map, tileSize, objects, soundFX, spawnFX, addFloatingText, onObjectFixed, onMateTaken } = context;

    if (this.mateBuffTimer > 0) {
      this.mateBuffTimer = Math.max(0, this.mateBuffTimer - dt);
    }
    if (this.fxCooldown > 0) this.fxCooldown -= dt;
    if (this.soundCooldown > 0) this.soundCooldown -= dt;

    const speedMult = this.mateBuffTimer > 0 ? 1.5 : 1.0;
    const speed = this.baseSpeed * speedMult;

    let dx = controls.dx;
    let dy = controls.dy;
    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }

    const isMoving = dx !== 0 || dy !== 0;

    if (isMoving) {
      const tryX = this.x + dx * speed * dt;
      if (!this.collidesAt(tryX, this.y, map, tileSize, objects)) {
        this.x = tryX;
      }
      const tryY = this.y + dy * speed * dt;
      if (!this.collidesAt(this.x, tryY, map, tileSize, objects)) {
        this.y = tryY;
      }
    }

    const target = this.findNearestInteractable(objects);
    this.nearbyTarget = target;
    this.activeTarget = null;

    if (controls.action && target) {
      this.activeTarget = target;
      this.currentAnim = "action";

      const isSpecialist = this.specialty === target.type;
      const specMult = isSpecialist ? 1.4 : 1.0;
      const mateWorkMult = this.mateBuffTimer > 0 ? 1.2 : 1.0;

      target.repairProgress += dt * specMult * mateWorkMult;

      if (this.fxCooldown <= 0) {
        spawnFX(target.meta.fx, target.centerX, target.y + 28);
        this.fxCooldown = 0.32;
      }

      if (this.soundCooldown <= 0) {
        soundFX.playWork(target.meta.sound);
        this.soundCooldown = 0.28;
      }

      if (target.repairProgress >= target.repairTime) {
        target.repairProgress = 0;
        target.triggerFixPulse();

        if (target.type === "mesa_mate") {
          this.mateBuffTimer = 15;
          soundFX.playMate();
          spawnFX("star", this.x + 32, this.y + 20);
          addFloatingText("🧉 ¡Mate cargado! +50% Vel.", this.x + 32, this.y - 8, "#4ade80");
          if (onMateTaken) onMateTaken(this, target);
        } else {
          target.state = "fixed";
          soundFX.playComplete();
          spawnFX("star", target.centerX, target.y + 24);
          const msg = isSpecialist ? "⚡ ¡Especialidad +40%!" : "✅ ¡Impecable!";
          addFloatingText(msg, target.centerX, target.y - 6, "#fde047");
          onObjectFixed(target, this);
        }
        // Tras completar, el objetivo ya no está activo en este frame
        this.activeTarget = null;
        this.nearbyTarget = target.isInteractable ? target : null;
      }
    } else if (isMoving) {
      if (Math.abs(dx) > Math.abs(dy)) {
        this.currentAnim = "walk_side";
        this.flipX = dx < 0;
      } else if (dy < 0) {
        this.currentAnim = "walk_up";
        this.flipX = false;
      } else {
        this.currentAnim = "walk_down";
        this.flipX = false;
      }
    } else {
      this.currentAnim = "idle";
    }

    this.animator.setAnimation(this.currentAnim);
    this.animator.update(dt);
  }

  draw(ctx, sheet) {
    if (this.mateBuffTimer > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 56, 20, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    this.animator.draw(ctx, sheet, Math.round(this.x), Math.round(this.y), this.flipX);

    ctx.save();
    ctx.font = "800 12px Nunito, sans-serif";
    ctx.textAlign = "center";
    const labelColor = this.playerIndex === 1 ? "#7dd3fc" : "#fde047";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#14111f";
    ctx.strokeText(this.customName, this.x + 32, this.y - 4);
    ctx.fillStyle = labelColor;
    ctx.fillText(this.customName, this.x + 32, this.y - 4);

    if (this.activeTarget) {
      const ratio = Math.min(1, this.activeTarget.repairProgress / this.activeTarget.repairTime);
      const cx = this.x + 32;
      const cy = this.y - 24;
      const radius = 12;

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(20, 17, 31, 0.85)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#475569";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = this.specialty === this.activeTarget.type ? "#38bdf8" : "#22c55e";
      ctx.stroke();
    }
    ctx.restore();
  }
}