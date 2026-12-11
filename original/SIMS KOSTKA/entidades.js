import { SOLID_TILES } from "./levels.js";

export const OBJECT_LABELS = {
  banco: { name: "Banco", repairTime: 2.6, fx: "dust", sound: "hammer" },
  panel_electrico: { name: "Tablero", repairTime: 3.0, fx: "spark", sound: "spark" },
  mancha: { name: "Mancha", repairTime: 2.2, fx: "dust", sound: "clean" },
  pared_rota: { name: "Pared", repairTime: 2.8, fx: "dust", sound: "hammer" },
  sonido: { name: "Sonido", repairTime: 2.8, fx: "spark", sound: "spark" },
  mesa_mate: { name: "Mate", repairTime: 0.85, fx: "star", sound: "mate" },
};

function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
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
    this.meta = OBJECT_LABELS[type] || { name: type, repairTime: 2.5, fx: "dust", sound: "hammer" };
    this.repairTime = this.meta.repairTime;
    this.repairProgress = 0;
    this.animTimer = Math.random() * 2;
    this.config = config;
  }

  get isSolid() {
    // Las manchas en el piso se pueden pisar para limpiarlas
    return this.type !== "mancha";
  }

  getHitbox() {
    return {
      x: this.x + 10,
      y: this.y + 14,
      w: this.tileSize - 20,
      h: this.tileSize - 22,
    };
  }

  update(dt) {
    this.animTimer += dt;
  }

  draw(ctx, sheet) {
    const stateSpec = this.config[this.state] || this.config.broken;
    const frame = Math.floor(this.animTimer * stateSpec.fps) % stateSpec.frames;
    const sx = stateSpec.x + frame * stateSpec.w;
    const sy = stateSpec.y;

    ctx.drawImage(
      sheet,
      sx,
      sy,
      stateSpec.w,
      stateSpec.h,
      this.x,
      this.y,
      this.tileSize,
      this.tileSize
    );

    // Indicador flotante sobre objetos pendientes o mesa de mate
    if (this.state === "broken" || this.type === "mesa_mate") {
      const floatY = Math.sin(this.animTimer * 5) * 3;
      const badgeX = this.x + this.tileSize / 2;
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
      this.x - 32,
      this.y - 32,
      64,
      64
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
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "900 13px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#14111f";
    ctx.strokeText(this.text, this.x, this.y);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}

export class Player {
  constructor({ playerIndex, charId, customName, charConfig, x, y, animator }) {
    this.playerIndex = playerIndex; // 1 o 2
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
    this.activeTarget = null;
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
    let bestDist = 78;

    for (const obj of objects) {
      if (obj.state !== "broken" && obj.type !== "mesa_mate") continue;
      const ox = obj.x + 32;
      const oy = obj.y + 32;
      const dist = Math.hypot(center.x - ox, center.y - oy);
      if (dist <= bestDist) {
        bestDist = dist;
        best = obj;
      }
    }
    return best;
  }

  update(dt, controls, context) {
    const { map, tileSize, objects, soundFX, spawnFX, addFloatingText, onObjectFixed } = context;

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
    this.activeTarget = null;

    if (controls.action && target) {
      this.activeTarget = target;
      this.currentAnim = "action";

      // Velocidad de trabajo: +40% si coincide con la especialidad, +20% con mate activo
      const isSpecialist = this.specialty === target.type;
      const specMult = isSpecialist ? 1.4 : 1.0;
      const mateWorkMult = this.mateBuffTimer > 0 ? 1.2 : 1.0;

      target.repairProgress += dt * specMult * mateWorkMult;

      if (this.fxCooldown <= 0) {
        spawnFX(target.meta.fx, target.x + 32, target.y + 28);
        this.fxCooldown = 0.32;
      }

      if (this.soundCooldown <= 0) {
        soundFX.playWork(target.meta.sound);
        this.soundCooldown = 0.28;
      }

      if (target.repairProgress >= target.repairTime) {
        target.repairProgress = 0;

        if (target.type === "mesa_mate") {
          this.mateBuffTimer = 15;
          soundFX.playMate();
          spawnFX("star", this.x + 32, this.y + 20);
          addFloatingText("🧉 ¡Mate cargado! +50% Vel.", this.x + 32, this.y - 8, "#4ade80");
        } else {
          target.state = "fixed";
          soundFX.playComplete();
          spawnFX("star", target.x + 32, target.y + 24);
          const msg = isSpecialist ? "⚡ ¡Especialidad +40%!" : "✅ ¡Impecable!";
          addFloatingText(msg, target.x + 32, target.y - 6, "#fde047");
          onObjectFixed(target);
        }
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
    // Aura verde si tiene el buff de mate activo
    if (this.mateBuffTimer > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 56, 20, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    this.animator.draw(ctx, sheet, this.x, this.y, this.flipX);

    // Nombre flotante sobre el personaje
    ctx.save();
    ctx.font = "800 12px Nunito, sans-serif";
    ctx.textAlign = "center";
    const labelColor = this.playerIndex === 1 ? "#7dd3fc" : "#fde047";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#14111f";
    ctx.strokeText(this.customName, this.x + 32, this.y - 4);
    ctx.fillStyle = labelColor;
    ctx.fillText(this.customName, this.x + 32, this.y - 4);

    // Barra circular de progreso cuando está reparando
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