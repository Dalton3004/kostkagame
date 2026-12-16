import { SOLID_TILES } from "./levels.js";

export const PLAYER_COLORS = [
  "#7dd3fc",
  "#fde047",
  "#f9a8d4",
  "#86efac",
  "#fdba74",
  "#c4b5fd",
  "#5eead4",
];

// name: etiqueta corta | verb: acción mostrada en el tooltip
export const OBJECT_LABELS = {
  banco: { icon: "🪑", name: "Banco", verb: "Clavar", repairTime: 2.6, fx: "dust", sound: "hammer" },
  panel_electrico: { icon: "⚡", name: "Tablero", verb: "Conectar", repairTime: 3.0, fx: "spark", sound: "spark" },
  mancha: { icon: "💧", name: "Mancha", verb: "Fregar", repairTime: 2.2, fx: "dust", sound: "clean" },
  pared_rota: { icon: "🎨", name: "Pared", verb: "Pintar", repairTime: 2.8, fx: "dust", sound: "hammer" },
  sonido: { icon: "🔊", name: "Sonido", verb: "Calibrar", repairTime: 2.8, fx: "spark", sound: "spark" },
  mesa_mate: { icon: "🧉", name: "Mate", verb: "Cebar", repairTime: 0.85, fx: "star", sound: "mate" },
};

const DEFAULT_META = { icon: "🛠️", name: "Objeto", verb: "Arreglar", repairTime: 2.5, fx: "dust", sound: "hammer" };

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
    this.claimedBy = null; // ID del jugador que está haciendo el minijuego ahora
    this.animTimer = Math.random() * 2;
    this.config = config || null; // puede faltar si el manifiesto no trae este objeto
    this.fixPulse = 0; // segundos restantes del pulso visual al completar
    this.urgentTimer = 0; // segundos restantes como pedido urgente (+5s)
  }

  get isSolid() {
    return this.type !== "mancha";
  }

  get isInteractable() {
    return this.state === "broken" || this.type === "mesa_mate";
  }

  get isUrgent() {
    return this.state === "broken" && this.urgentTimer > 0;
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
    if (this.state !== "broken") {
      this.urgentTimer = 0;
    } else if (this.urgentTimer > 0) {
      this.urgentTimer = Math.max(0, this.urgentTimer - dt);
    }
  }

  draw(ctx, sheet, claimColor = null) {
    const ts = this.tileSize;
    const stateSpec = this.config ? this.config[this.state] || this.config.broken || this.config.fixed : null;

    // Sombra suave en el suelo bajo objetos sólidos
    if (this.isSolid) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#090710";
      ctx.beginPath();
      ctx.ellipse(this.centerX, this.y + ts - 8, ts * 0.34, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.type === "mancha" && this.state === "broken") {
      // Ondas suaves en el charco
      const r1 = 10 + ((this.animTimer * 10) % 14);
      const a1 = Math.max(0, 1 - (r1 - 10) / 14);
      ctx.save();
      ctx.globalAlpha = a1 * 0.45;
      ctx.strokeStyle = "#bae6fd";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(this.centerX, this.centerY + 4, r1, r1 * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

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

    // Detalles ambientales por tipo de objeto
    if (this.type === "mesa_mate") {
      for (let i = 0; i < 2; i++) {
        const phase = (this.animTimer * 0.9 + i * 0.5) % 1;
        const sx = this.centerX - 5 + i * 9 + Math.sin(this.animTimer * 4 + i) * 2;
        const sy = this.y + 18 - phase * 16;
        ctx.globalAlpha = (1 - phase) * 0.55;
        ctx.fillStyle = "#e2e8f0";
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 + phase * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (this.state === "broken" && (this.type === "panel_electrico" || this.type === "sonido")) {
      const blink = Math.sin(this.animTimer * 10) > 0;
      ctx.fillStyle = blink ? "#f87171" : "#fbbf24";
      ctx.beginPath();
      ctx.arc(this.x + ts - 15, this.y + 18, 2.6, 0, Math.PI * 2);
      ctx.fill();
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

    // Pedido urgente (+5s): contorno naranja pulsante
    if (this.isUrgent) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTimer * 8);
      ctx.save();
      ctx.globalAlpha = 0.6 + pulse * 0.35;
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      roundRectPath(ctx, this.x + 2, this.y + 2, ts - 4, ts - 4, 10);
      ctx.stroke();
      ctx.restore();
    }

    // Si otro jugador lo tiene reclamado, marcarlo suavemente
    if (this.claimedBy && this.state === "broken") {
      ctx.save();
      ctx.strokeStyle = claimColor || "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      roundRectPath(ctx, this.x + 3, this.y + 3, ts - 6, ts - 6, 10);
      ctx.stroke();
      ctx.restore();
    }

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
      const isClaimed = !!this.claimedBy && this.state === "broken";

      ctx.save();
      if (this.isUrgent) {
        const pillW = 46;
        const pillH = 16;
        const px = badgeX - pillW / 2;
        const py = badgeY - 27;
        ctx.fillStyle = "rgba(124, 45, 18, 0.94)";
        roundRectPath(ctx, px, py, pillW, pillH, 7);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#fb923c";
        ctx.stroke();
        ctx.fillStyle = "#fed7aa";
        ctx.font = "900 10px Nunito, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚡ +5s", badgeX, py + pillH / 2 + 0.5);
      }

      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 11, 0, Math.PI * 2);
      ctx.fillStyle =
        this.type === "mesa_mate"
          ? "#16a34a"
          : isClaimed
            ? claimColor || "#0284c7"
            : this.isUrgent
              ? "#f97316"
              : "#ef4444";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px Nunito, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const icon = this.type === "mesa_mate" ? "🧉" : isClaimed ? "🔧" : this.isUrgent ? "⚡" : "!";
      ctx.fillText(icon, badgeX, badgeY + 0.5);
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
  drawTooltip(ctx, keyLabel, canvasWidth, keyColor = "#facc15", customActionText = null) {
    const actionText = customActionText || ` ${this.meta.verb} ${this.meta.name}`;
    ctx.save();
    ctx.font = "900 12px Nunito, sans-serif";
    ctx.textBaseline = "middle";
    const keyW = keyLabel ? ctx.measureText(keyLabel).width : 0;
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
    if (keyLabel) {
      ctx.fillStyle = keyColor;
      ctx.fillText(keyLabel, x + padX, cy + 0.5);
    }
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

export const POWERUP_META = {
  bizcochos: { icon: "🍪", name: "Bizcochitos", label: "+10s", color: "#fbbf24" },
  termo: { icon: "🧉", name: "Termo Dorado", label: "Mate x6", color: "#4ade80" },
  caja: { icon: "🧰", name: "Caja Express", label: "+1 Tarea", color: "#38bdf8" },
  campana: { icon: "🔔", name: "Campana Dorada", label: "Combo x4", color: "#c084fc" },
};

export const SKILL_META = {
  pared_rota: {
    icon: "🎨",
    name: "Trazo Express",
    desc: "Pinta al instante la pared más cercana.",
    cooldown: 14,
    color: "#f472b6",
  },
  sonido: {
    icon: "🔊",
    name: "Onda Acústica",
    desc: "Calibra el sonido más cercano al instante.",
    cooldown: 14,
    color: "#38bdf8",
  },
  panel_electrico: {
    icon: "⚡",
    name: "Choque Maestro",
    desc: "Reconecta un tablero eléctrico al instante.",
    cooldown: 15,
    color: "#facc15",
  },
  banco: {
    icon: "🔨",
    name: "Martillazo Pro",
    desc: "Clava el banco más cercano de un golpe.",
    cooldown: 14,
    color: "#fb923c",
  },
  mancha: {
    icon: "🧹",
    name: "Barrido Turbo",
    desc: "Limpia hasta 2 manchas al instante + impulso.",
    cooldown: 13,
    color: "#2dd4bf",
  },
  mesa_mate: {
    icon: "🧉",
    name: "Ronda Dorada",
    desc: "Activa velocidad de mate para todo el equipo.",
    cooldown: 15,
    color: "#4ade80",
  },
};

export class PowerUp {
  constructor({ id, kind, col, row, tileSize }) {
    this.id = id;
    this.kind = kind;
    this.col = col;
    this.row = row;
    this.tileSize = tileSize;
    this.x = col * tileSize + tileSize / 2;
    this.y = row * tileSize + tileSize / 2;
    this.meta = POWERUP_META[kind] || POWERUP_META.bizcochos;
    this.ttl = 13;
    this.animTimer = Math.random() * 3;
    this.done = false;
  }

  update(dt) {
    this.animTimer += dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.done = true;
  }

  draw(ctx) {
    if (this.done) return;
    if (this.ttl < 3 && Math.floor(this.ttl * 8) % 2 === 0) return;

    const bob = Math.sin(this.animTimer * 5) * 4;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTimer * 6);
    const py = this.y + bob;

    ctx.save();
    // Halo en el suelo
    ctx.globalAlpha = 0.25 + pulse * 0.2;
    ctx.fillStyle = this.meta.color;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 16, 18 + pulse * 3, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Medalla
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(this.x, py, 16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(20, 17, 31, 0.92)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = this.meta.color;
    ctx.stroke();

    ctx.font = "18px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.meta.icon, this.x, py + 1);

    ctx.font = "900 10px Nunito, sans-serif";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#14111f";
    ctx.strokeText(this.meta.label, this.x, py + 23);
    ctx.fillStyle = this.meta.color;
    ctx.fillText(this.meta.label, this.x, py + 23);
    ctx.restore();
  }
}

export function findNextWaypointBFS(map, tileSize, objects, startX, startY, goalX, goalY, targetObj = null) {
  if (!Array.isArray(map) || !map.length) return { x: goalX, y: goalY };
  const rows = map.length;
  const cols = map[0].length;
  const sc = Math.max(0, Math.min(cols - 1, Math.floor(startX / tileSize)));
  const sr = Math.max(0, Math.min(rows - 1, Math.floor(startY / tileSize)));
  const gc = Math.max(0, Math.min(cols - 1, Math.floor(goalX / tileSize)));
  const gr = Math.max(0, Math.min(rows - 1, Math.floor(goalY / tileSize)));
  if (sc === gc && sr === gr) return { x: goalX, y: goalY };

  const blocked = new Set();
  for (const o of objects || []) {
    if (!o.isSolid || o === targetObj) continue;
    blocked.add(o.row * cols + o.col);
  }
  const isPassable = (c, r) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    if (c === gc && r === gr) return true;
    if (SOLID_TILES.has(map[r][c])) return false;
    return !blocked.has(r * cols + c);
  };

  const total = rows * cols;
  const parent = new Int16Array(total).fill(-1);
  const visited = new Uint8Array(total);
  const queue = new Int16Array(total);
  const startIdx = sr * cols + sc;
  const goalIdx = gr * cols + gc;
  let head = 0;
  let tail = 0;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  let found = false;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / cols);
    const cc = cur % cols;
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (!isPassable(nc, nr)) continue;
      const nIdx = nr * cols + nc;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!found) return { x: goalX, y: goalY };
  let step = goalIdx;
  while (parent[step] !== -1 && parent[step] !== startIdx) {
    step = parent[step];
  }
  const stepR = Math.floor(step / cols);
  const stepC = step % cols;
  return {
    x: stepC * tileSize + tileSize * 0.5,
    y: stepR * tileSize + tileSize * 0.5,
  };
}

export class Player {
  constructor({ id = "local", isLocal = true, isBot = false, playerIndex = 1, name, customName, color, charId, charConfig, aura = "none", x, y, animator }) {
    this.id = id;
    this.isLocal = isLocal;
    this.isBot = !!isBot;
    this.playerIndex = playerIndex;
    this.charId = charId;
    this.aura = aura || "none";
    this.customName = name || customName || charConfig.name;
    this.name = this.customName;
    this.color = color || PLAYER_COLORS[(playerIndex - 1) % PLAYER_COLORS.length];
    this.role = charConfig.role;
    this.specialty = charConfig.specialty;
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.size = 64;
    this.baseSpeed = 195;
    this.animator = animator;
    this.flipX = false;
    this.currentAnim = "idle";
    this.mateBuffTimer = 0;
    this.busy = false; // haciendo un minijuego
    this.workProgress = 0; // 0..1 visible sobre el personaje
    this.nearbyTarget = null;
    this.fixesCount = 0;
    this.matesCount = 0;
    this.emoteText = "";
    this.emoteTimer = 0;
    this.celebrating = false;
    this.celebratePhase = 0;

    // Sprint / Dash y Piso mojado
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDirX = 0;
    this.dashDirY = 1;
    this.lastMoveX = 0;
    this.lastMoveY = 1;
    this.dashFxCooldown = 0;
    this.slipTimer = 0;
    this.slipVelX = 0;
    this.slipVelY = 0;
    this.netVx = 0;
    this.netVy = 0;
    this.remoteVx = 0;
    this.remoteVy = 0;
    this.remoteAge = 0;

    // Habilidad activa única [Q]
    this.skillMeta = SKILL_META[this.specialty] || SKILL_META.banco;
    this.skillMaxCooldown = this.skillMeta.cooldown || 14;
    this.skillCooldown = 0;

    // Estado de IA para Compa Bot
    this.botTargetIdx = null;
    this.botFxCooldown = 0;
    this.botStuckTimer = 0;
    this.botBestDist = Infinity;
    this.commandTargetIdx = null;
    this.wantMate = false;
  }

  triggerEmote(text, duration = 2.4) {
    this.emoteText = text;
    this.emoteTimer = duration;
  }

  triggerBark(text, duration = 2.0) {
    if (!text) return;
    if (this.emoteTimer > 0.4) return;
    this.emoteText = text;
    this.emoteTimer = duration;
  }

  tryDash(spawnFX, soundFX, inputDx = 0, inputDy = 0) {
    if (this.busy || this.dashCooldown > 0 || this.dashTimer > 0) return false;
    let dx = inputDx !== 0 || inputDy !== 0 ? inputDx : this.lastMoveX;
    let dy = inputDx !== 0 || inputDy !== 0 ? inputDy : this.lastMoveY;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    } else {
      dx = 0;
      dy = 1;
    }
    this.dashDirX = dx;
    this.dashDirY = dy;
    this.dashTimer = 0.25;
    this.dashCooldown = this.mateBuffTimer > 0 ? 1.5 : 2.8;
    this.dashFxCooldown = 0;
    if (spawnFX) spawnFX("dust", this.x + 32, this.y + 52);
    if (soundFX && soundFX.playDash) soundFX.playDash();
    return true;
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

  updateLocal(dt, controls, context) {
    const { map, tileSize, objects, comboLevel = 1, spawnFX, soundFX, addFloatingText } = context;
    const prevX = this.x;
    const prevY = this.y;

    if (this.mateBuffTimer > 0) this.mateBuffTimer = Math.max(0, this.mateBuffTimer - dt);
    if (this.emoteTimer > 0) this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.slipTimer > 0) this.slipTimer = Math.max(0, this.slipTimer - dt);

    if (this.busy) {
      this.dashTimer = 0;
      this.netVx = 0;
      this.netVy = 0;
      this.currentAnim = "action";
      this.nearbyTarget = this.findNearestInteractable(objects);
      this.animator.setAnimation("action");
      this.animator.update(dt);
      return;
    }

    let dx = controls.dx;
    let dy = controls.dy;
    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }

    if (dx !== 0 || dy !== 0) {
      this.lastMoveX = dx;
      this.lastMoveY = dy;
    }

    if (controls.dashP) {
      this.tryDash(spawnFX, soundFX, dx, dy);
    }

    const comboBoost = 1 + Math.max(0, comboLevel - 1) * 0.06;
    const speed =
      this.baseSpeed *
      (this.mateBuffTimer > 0 ? 1.5 : 1.0) *
      (this.dashTimer > 0 ? 2.2 : 1.0) *
      comboBoost;

    let moveX = this.dashTimer > 0 ? this.dashDirX : dx;
    let moveY = this.dashTimer > 0 ? this.dashDirY : dy;

    // Detectar si pisa una mancha de agua sin limpiar (sin mate)
    const center = this.getCenter();
    let onPuddle = false;
    for (const obj of objects) {
      if (obj.type === "mancha" && obj.state === "broken") {
        if (Math.hypot(center.x - obj.centerX, center.y - obj.centerY) < 28) {
          onPuddle = true;
          break;
        }
      }
    }

    if (onPuddle && this.mateBuffTimer <= 0 && this.dashTimer <= 0) {
      if (this.slipTimer <= 0 && (moveX !== 0 || moveY !== 0)) {
        this.slipTimer = 3.5;
        if (addFloatingText) addFloatingText("💦 ¡Piso mojado!", this.x + 32, this.y - 6, "#7dd3fc");
        if (soundFX && soundFX.playTick) soundFX.playTick();
      }
      if (moveX !== 0 || moveY !== 0) {
        this.slipVelX = moveX * speed * 0.65;
        this.slipVelY = moveY * speed * 0.65;
      }
    } else {
      this.slipVelX *= Math.max(0, 1 - dt * 8);
      this.slipVelY *= Math.max(0, 1 - dt * 8);
    }

    const vx = moveX * speed + this.slipVelX * 0.35;
    const vy = moveY * speed + this.slipVelY * 0.35;
    const isMoving = Math.abs(vx) > 4 || Math.abs(vy) > 4;

    if (this.dashTimer > 0) {
      this.dashFxCooldown -= dt;
      if (this.dashFxCooldown <= 0 && spawnFX) {
        this.dashFxCooldown = 0.09;
        spawnFX("dust", this.x + 32, this.y + 52);
      }
    }

    if (isMoving) {
      const tryX = this.x + vx * dt;
      if (!this.collidesAt(tryX, this.y, map, tileSize, objects)) {
        this.x = tryX;
      }
      const tryY = this.y + vy * dt;
      if (!this.collidesAt(this.x, tryY, map, tileSize, objects)) {
        this.y = tryY;
      }
    }

    const invDt = dt > 0.001 ? 1 / dt : 0;
    this.netVx = Math.round((this.x - prevX) * invDt);
    this.netVy = Math.round((this.y - prevY) * invDt);

    this.nearbyTarget = this.findNearestInteractable(objects);

    if (moveX !== 0 || moveY !== 0) {
      if (Math.abs(moveX) > Math.abs(moveY)) {
        this.currentAnim = "walk_side";
        this.flipX = moveX < 0;
      } else if (moveY < 0) {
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

  /** IA aliada para acompañar al jugador en Modo Solitario. */
  updateBot(dt, context) {
    const { map, tileSize, objects, players, powerups, spawnFX, humanTarget, onBotFix, onBotMate } = context;

    if (this.mateBuffTimer > 0) this.mateBuffTimer = Math.max(0, this.mateBuffTimer - dt);
    if (this.emoteTimer > 0) this.emoteTimer = Math.max(0, this.emoteTimer - dt);

    if (this.busy) {
      const obj = this.botTargetIdx != null ? objects[this.botTargetIdx] : null;
      const validMate = this.wantMate && obj && obj.type === "mesa_mate";
      const validBroken = obj && obj.state === "broken" && (!obj.claimedBy || obj.claimedBy === this.id);
      if (!validMate && !validBroken) {
        this.busy = false;
        this.workProgress = 0;
        this.botTargetIdx = null;
        this.currentAnim = "idle";
      } else {
        this.currentAnim = "action";
        const isSpec = this.specialty === obj.type;
        const nearbyAlly =
          Array.isArray(players) &&
          players.some((p) => p !== this && Math.hypot(p.x - this.x, p.y - this.y) <= 140);
        const baseDur = validMate ? 1.1 : isSpec ? 2.8 : 4.2;
        const duration = !validMate && nearbyAlly ? baseDur * 0.8 : baseDur;
        this.workProgress = Math.min(1, this.workProgress + dt / duration);
        this.botFxCooldown -= dt;
        if (this.botFxCooldown <= 0 && spawnFX) {
          this.botFxCooldown = 0.5;
          spawnFX(obj.meta.fx, obj.centerX, obj.y + 28);
        }
        if (this.workProgress >= 1) {
          const doneIdx = this.botTargetIdx;
          this.busy = false;
          this.workProgress = 0;
          this.botTargetIdx = null;
          if (validMate) {
            this.wantMate = false;
            if (onBotMate) onBotMate(this);
          } else {
            if (this.commandTargetIdx === doneIdx) this.commandTargetIdx = null;
            if (onBotFix) onBotFix(doneIdx, this);
          }
        }
      }
      this.animator.setAnimation(this.busy ? "action" : this.currentAnim);
      this.animator.update(dt);
      return;
    }

    const center = this.getCenter();
    let bestIdx = -1;

    // 1. Orden explícita de cebar mate
    if (this.wantMate) {
      let bestMateDist = Infinity;
      for (let i = 0; i < objects.length; i++) {
        const obj = objects[i];
        if (obj.type !== "mesa_mate") continue;
        const d = Math.hypot(center.x - obj.centerX, center.y - obj.centerY);
        if (d < bestMateDist) {
          bestMateDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) this.wantMate = false;
    }

    // 2. Orden táctica puntual ("¡Ayuda acá!")
    if (bestIdx < 0 && this.commandTargetIdx != null) {
      const cmdObj = objects[this.commandTargetIdx];
      if (cmdObj && cmdObj.state === "broken" && (!cmdObj.claimedBy || cmdObj.claimedBy === this.id)) {
        bestIdx = this.commandTargetIdx;
      } else {
        this.commandTargetIdx = null;
      }
    }

    // 2b. Recoger power-up cercano en el camino (<= 150 px)
    if (bestIdx < 0 && !this.wantMate && this.commandTargetIdx == null && Array.isArray(powerups)) {
      let nearPu = null;
      let nearPuDist = 150;
      for (const pu of powerups) {
        if (!pu || pu.done) continue;
        const d = Math.hypot(center.x - pu.x, center.y - pu.y);
        if (d <= nearPuDist) {
          nearPuDist = d;
          nearPu = pu;
        }
      }
      if (nearPu) {
        const wp = findNextWaypointBFS(map, tileSize, objects, center.x, center.y, nearPu.x, nearPu.y, null);
        const wpDist = Math.max(1, Math.hypot(wp.x - center.x, wp.y - center.y));
        const vx = (wp.x - center.x) / wpDist;
        const vy = (wp.y - center.y) / wpDist;
        const speed = this.baseSpeed * 0.92 * (this.mateBuffTimer > 0 ? 1.4 : 1.0);
        const tryX = this.x + vx * speed * dt;
        if (!this.collidesAt(tryX, this.y, map, tileSize, objects)) this.x = tryX;
        const tryY = this.y + vy * speed * dt;
        if (!this.collidesAt(this.x, tryY, map, tileSize, objects)) this.y = tryY;
        if (Math.abs(vx) > Math.abs(vy)) {
          this.currentAnim = "walk_side";
          this.flipX = vx < 0;
        } else if (vy < 0) {
          this.currentAnim = "walk_up";
          this.flipX = false;
        } else {
          this.currentAnim = "walk_down";
          this.flipX = false;
        }
        this.animator.setAnimation(this.currentAnim);
        this.animator.update(dt);
        return;
      }
    }

    // 3. Búsqueda autónoma (priorizando especialidad, urgentes y evitando amontonarse)
    if (bestIdx < 0) {
      let bestScore = Infinity;
      for (let i = 0; i < objects.length; i++) {
        const obj = objects[i];
        if (obj.type === "mesa_mate" || obj.state !== "broken" || obj.claimedBy) continue;
        if (humanTarget === obj && objects.some((o) => o.type !== "mesa_mate" && o.state === "broken" && !o.claimedBy && o !== humanTarget)) {
          continue;
        }
        const targetedByOtherBot =
          Array.isArray(players) && players.some((p) => p !== this && p.isBot && p.botTargetIdx === i);
        const d = Math.hypot(center.x - obj.centerX, center.y - obj.centerY);
        let score = obj.type === this.specialty ? d * 0.55 : d;
        if (obj.isUrgent) score *= 0.45;
        if (targetedByOtherBot) score += 900;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
    }

    if (bestIdx < 0) {
      this.currentAnim = "idle";
      this.animator.setAnimation("idle");
      this.animator.update(dt);
      return;
    }

    if (this.botTargetIdx !== bestIdx) {
      this.botTargetIdx = bestIdx;
      this.botStuckTimer = 0;
      this.botBestDist = Infinity;
    }

    const target = objects[bestIdx];
    const dist = Math.hypot(center.x - target.centerX, center.y - target.centerY);

    if (dist <= INTERACT_RANGE - 6 || (this.botStuckTimer > 2.4 && dist <= 136)) {
      if (target.type !== "mesa_mate") target.claimedBy = this.id;
      this.busy = true;
      this.workProgress = 0;
      this.botStuckTimer = 0;
      if (target.type === "mesa_mate") {
        this.triggerEmote("🧉 ¡Cebando mate!", 1.5);
      } else if (target.type === this.specialty || Math.random() < 0.25) {
        this.triggerEmote(target.type === this.specialty ? "⚡ ¡Mi área!" : "🛠️ ¡Voy con esto!", 1.8);
      }
      this.animator.setAnimation("action");
      this.animator.update(dt);
      return;
    }

    if (dist < this.botBestDist - 6) {
      this.botBestDist = dist;
      this.botStuckTimer = 0;
    } else {
      this.botStuckTimer += dt;
    }

    const wp = findNextWaypointBFS(map, tileSize, objects, center.x, center.y, target.centerX, target.centerY, target);
    const wpDist = Math.max(1, Math.hypot(wp.x - center.x, wp.y - center.y));
    const vx = (wp.x - center.x) / wpDist;
    const vy = (wp.y - center.y) / wpDist;
    const speed = this.baseSpeed * 0.88 * (this.mateBuffTimer > 0 ? 1.4 : 1.0);

    let moved = false;
    const tryX = this.x + vx * speed * dt;
    if (!this.collidesAt(tryX, this.y, map, tileSize, objects)) {
      this.x = tryX;
      moved = true;
    }
    const tryY = this.y + vy * speed * dt;
    if (!this.collidesAt(this.x, tryY, map, tileSize, objects)) {
      this.y = tryY;
      moved = true;
    }

    // Desatasco lateral si chocó contra un banco o pared
    if (!moved || this.botStuckTimer > 0.7) {
      const side = Math.floor(this.botStuckTimer * 1.2) % 2 === 0 ? 1 : -1;
      const px = -vy * side;
      const py = vx * side;
      const tx = this.x + px * speed * dt;
      if (!this.collidesAt(tx, this.y, map, tileSize, objects)) this.x = tx;
      const ty = this.y + py * speed * dt;
      if (!this.collidesAt(this.x, ty, map, tileSize, objects)) this.y = ty;
    }

    if (Math.abs(vx) > Math.abs(vy)) {
      this.currentAnim = "walk_side";
      this.flipX = vx < 0;
    } else if (vy < 0) {
      this.currentAnim = "walk_up";
      this.flipX = false;
    } else {
      this.currentAnim = "walk_down";
      this.flipX = false;
    }

    this.animator.setAnimation(this.currentAnim);
    this.animator.update(dt);
  }

  applyRemote(st) {
    if (!st) return;
    if (Number.isFinite(st.x)) this.targetX = st.x;
    if (Number.isFinite(st.y)) this.targetY = st.y;
    if (Math.hypot(this.targetX - this.x, this.targetY - this.y) > 192) {
      this.x = this.targetX;
      this.y = this.targetY;
    }
    this.remoteVx = Number(st.vx) || 0;
    this.remoteVy = Number(st.vy) || 0;
    this.remoteAge = 0;
    this.currentAnim = st.a || "idle";
    this.flipX = !!st.f;
    this.busy = !!st.b;
    if (st.d) this.dashTimer = Math.max(this.dashTimer, 0.16);
    if (typeof st.au === "string") this.aura = st.au;
    this.workProgress = Number(st.w) || 0;
    this.mateBuffTimer = Number(st.m) || 0;
  }

  updateRemote(dt) {
    this.remoteAge = (this.remoteAge || 0) + dt;
    if (!this.busy && this.remoteAge < 0.14) {
      this.targetX += (this.remoteVx || 0) * dt;
      this.targetY += (this.remoteVy || 0) * dt;
    }
    const k = Math.min(1, dt * 16);
    this.x += (this.targetX - this.x) * k;
    this.y += (this.targetY - this.y) * k;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
    }
    if (this.mateBuffTimer > 0) {
      this.mateBuffTimer = Math.max(0, this.mateBuffTimer - dt);
    }
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    }
    this.animator.setAnimation(this.busy ? "action" : this.currentAnim);
    this.animator.update(dt);
  }

  netState() {
    return {
      k: "p",
      x: Math.round(this.x),
      y: Math.round(this.y),
      vx: this.netVx || 0,
      vy: this.netVy || 0,
      a: this.currentAnim,
      f: this.flipX ? 1 : 0,
      b: this.busy ? 1 : 0,
      d: this.dashTimer > 0 ? 1 : 0,
      au: this.aura || "none",
      w: Math.round(this.workProgress * 100) / 100,
      m: Math.round(this.mateBuffTimer * 10) / 10,
    };
  }

  draw(ctx, sheet) {
    // Sombra suave bajo los pies
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = "#090710";
    ctx.beginPath();
    ctx.ellipse(this.x + 32, this.y + 58, 15, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Aura cosmética desbloqueable bajo los pies (Fase 4)
    if (this.aura && this.aura !== "none") {
      const nowSec = typeof performance !== "undefined" ? performance.now() / 1000 : 0;
      const pulse = 1 + 0.08 * Math.sin(nowSec * 5);
      const auraColor =
        this.aura === "dorado"
          ? "#facc15"
          : this.aura === "mate"
            ? "#4ade80"
            : this.aura === "celeste"
              ? "#38bdf8"
              : `hsl(${Math.round((nowSec * 120) % 360)}, 90%, 66%)`;
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 57, 21 * pulse, 8.5 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = auraColor;
      ctx.fill();
      ctx.restore();
    }

    // Aro sutil bajo los pies para ubicar rápido a tu propio personaje
    if (this.isLocal) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 57, 18, 7, 0, 0, Math.PI * 2);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    if (this.dashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 52, 24, 11, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    if (this.mateBuffTimer > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(this.x + 32, this.y + 56, 20, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    const bounceY = this.celebrating
      ? -Math.round(Math.abs(Math.sin(performance.now() * 0.011 + this.celebratePhase)) * 10)
      : 0;
    this.animator.draw(ctx, sheet, Math.round(this.x), Math.round(this.y) + bounceY, this.flipX);

    ctx.save();
    const specIcon = OBJECT_LABELS[this.specialty]?.icon || "";
    const labelTxt = specIcon ? `${specIcon} ${this.customName}` : this.customName;
    ctx.font = "800 11px Nunito, sans-serif";
    const nameW = ctx.measureText(labelTxt).width;
    const nw = nameW + 12;
    const nh = 16;
    const nx = this.x + 32 - nw / 2;
    const ny = this.y - 17;
    ctx.fillStyle = "rgba(15, 12, 26, 0.78)";
    roundRectPath(ctx, nx, ny, nw, nh, 6);
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = this.isLocal ? this.color : "rgba(255, 255, 255, 0.22)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = this.color;
    ctx.fillText(labelTxt, this.x + 32, ny + nh / 2 + 0.5);

    if (this.busy) {
      const ratio = Math.min(1, Math.max(0, this.workProgress));
      const cx = this.x + 32;
      const cy = this.y - 31;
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
      ctx.strokeStyle = this.color;
      ctx.stroke();
    }

    if (this.emoteTimer > 0 && this.emoteText) {
      const alpha = Math.min(1, this.emoteTimer * 2);
      const bob = Math.sin(this.emoteTimer * 8) * 2;
      const canvasW = (ctx.canvas && ctx.canvas.width) || 1152;
      ctx.globalAlpha = alpha;
      ctx.font = "800 11px Nunito, sans-serif";
      const tw = ctx.measureText(this.emoteText).width;
      const bw = tw + 16;
      const bh = 22;
      const bx = Math.max(4, Math.min(canvasW - bw - 4, this.x + 32 - bw / 2));
      const by = Math.max(4, this.y - (this.busy ? 68 : 44) + bob);
      ctx.fillStyle = "rgba(20, 17, 31, 0.94)";
      roundRectPath(ctx, bx, by, bw, bh, 9);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = this.color;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(this.emoteText, bx + bw / 2, by + bh / 2 + 0.5);
    }
    ctx.restore();
  }
}