// ============================================================================
// RED: sesiones de juego (solo local u online por salas) — sin dependencias.
// ============================================================================

export const MAX_PLAYERS = 6;

export class Emitter {
  constructor() {
    this.handlers = new Map();
  }

  on(ev, fn) {
    if (!this.handlers.has(ev)) this.handlers.set(ev, new Set());
    this.handlers.get(ev).add(fn);
    return () => this.off(ev, fn);
  }

  off(ev, fn) {
    const set = this.handlers.get(ev);
    if (set) set.delete(fn);
  }

  emit(ev, ...args) {
    const set = this.handlers.get(ev);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(...args);
      } catch (err) {
        console.error(`[net] error en handler "${ev}":`, err);
      }
    }
  }
}

/** URL del servidor WebSocket. Se puede forzar con ?server=wss://mi-servidor/ws */
export function getServerUrl() {
  const params = new URLSearchParams(window.location.search);
  const override = params.get("server");
  if (override && /^wss?:\/\//i.test(override)) return override;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

/** Link de invitación a la sala (conserva ?server= si se usó). */
export function buildInviteLink(code) {
  const url = new URL(window.location.href);
  const server = url.searchParams.get("server");
  url.search = "";
  url.hash = "";
  url.searchParams.set("sala", code);
  if (server) url.searchParams.set("server", server);
  return url.toString();
}

/** Código de sala recibido por link (?sala=ABCD), normalizado o null. */
export function readInviteCode() {
  const raw = new URLSearchParams(window.location.search).get("sala");
  if (!raw) return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  return code.length === 4 ? code : null;
}

/** Quita ?sala= de la barra de direcciones (para no re-unirse al recargar). */
export function clearInviteFromUrl() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("sala")) return;
    url.searchParams.delete("sala");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* ignorar */
  }
}

/** Consulta las salas abiertas disponibles en el servidor (o [] si no hay servidor). */
export async function fetchOpenRooms() {
  try {
    let endpoint = "./api/rooms";
    const override = new URLSearchParams(window.location.search).get("server");
    if (override && /^wss?:\/\//i.test(override)) {
      const u = new URL(override);
      u.protocol = u.protocol === "wss:" ? "https:" : "http:";
      u.pathname = "/api/rooms";
      u.search = "";
      u.hash = "";
      endpoint = u.toString();
    }
    const res = await fetch(endpoint, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

// ----------------------------------------------------------------------------
// Sesión local (1 jugador, sin red). Misma interfaz que OnlineSession.
// ----------------------------------------------------------------------------
export class LocalSession extends Emitter {
  constructor(name, levelIdx = 0, difficulty = "normal") {
    super();
    this.online = false;
    this.selfId = "local";
    this.room = {
      code: null,
      hostId: "local",
      levelIdx,
      difficulty,
      status: "lobby",
      players: [{ id: "local", name, charId: null }],
    };
  }

  get isHost() {
    return true;
  }

  get players() {
    return this.room.players;
  }

  emitLobby() {
    queueMicrotask(() => this.emit("lobby", this.room));
  }

  rename(name) {
    this.room.players[0].name = name;
    this.emitLobby();
  }

  pick(charId) {
    this.room.players[0].charId = charId;
    this.emitLobby();
  }

  setLevel(idx) {
    this.room.levelIdx = idx;
    this.emitLobby();
  }

  setDifficulty(value) {
    this.room.difficulty = value || "normal";
    this.emitLobby();
  }

  start(levelIdx = this.room.levelIdx) {
    this.room.levelIdx = levelIdx;
    this.room.status = "playing";
    queueMicrotask(() => this.emit("start", { levelIdx, room: this.room }));
  }

  endGame() {
    this.room.status = "lobby";
  }

  toLobby() {
    this.room.status = "lobby";
    queueMicrotask(() => {
      this.emit("toLobby");
      this.emit("lobby", this.room);
    });
  }

  sendGame() {
    /* sin red: nada que enviar */
  }

  close() {
    this.handlers.clear();
  }
}

// ----------------------------------------------------------------------------
// Sesión online por salas (WebSocket).
// Eventos: lobby(room) · start({levelIdx, room}) · game(from, data) · left({id,name})
//          toLobby() · error({code,msg}) · closed()
// ----------------------------------------------------------------------------
export class OnlineSession extends Emitter {
  constructor(url = getServerUrl()) {
    super();
    this.online = true;
    this.url = url;
    this.ws = null;
    this.selfId = null;
    this.room = null;
    this.closedByUser = false;
  }

  get isHost() {
    return !!this.room && this.room.hostId === this.selfId;
  }

  get players() {
    return this.room ? this.room.players : [];
  }

  connect(timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(this.url);
      } catch (err) {
        reject(err);
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {
          /* ignorar */
        }
        reject(new Error("timeout"));
      }, timeoutMs);

      ws.addEventListener("open", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error("connect_error"));
      });
      ws.addEventListener("close", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error("closed"));
          return;
        }
        if (!this.closedByUser) this.emit("closed");
      });
      ws.addEventListener("message", (e) => this.handleMessage(e.data));
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  handleMessage(raw) {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "joined":
        this.selfId = m.you;
        this.room = m.room;
        this.emit("joined", m);
        this.emit("lobby", this.room);
        break;
      case "lobby":
        this.room = m.room;
        this.emit("lobby", this.room);
        break;
      case "start":
        this.room = m.room;
        this.emit("start", { levelIdx: m.levelIdx, room: m.room });
        break;
      case "toLobby":
        this.emit("toLobby");
        break;
      case "left":
        this.emit("left", { id: m.id, name: m.name });
        break;
      case "msg":
        this.emit("game", m.from, m.d);
        break;
      case "error":
        this.emit("error", { code: m.code, msg: m.msg });
        break;
      default:
        break;
    }
  }

  /** Espera "joined" o "error" después de create/join. */
  awaitJoin(timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      const done = (fn, val) => {
        clearTimeout(timer);
        offJ();
        offE();
        offC();
        fn(val);
      };
      const timer = setTimeout(() => done(reject, Object.assign(new Error("timeout"), { code: "timeout" })), timeoutMs);
      const offJ = this.on("joined", (m) => done(resolve, m));
      const offE = this.on("error", (e) => done(reject, Object.assign(new Error(e.msg || e.code), { code: e.code })));
      const offC = this.on("closed", () => done(reject, Object.assign(new Error("closed"), { code: "closed" })));
    });
  }

  createRoom(name, levelIdx, difficulty = "normal") {
    const p = this.awaitJoin();
    this.send({ t: "create", name, levelIdx, difficulty });
    return p;
  }

  joinRoom(code, name) {
    const p = this.awaitJoin();
    this.send({ t: "join", code, name });
    return p;
  }

  rename(name) {
    this.send({ t: "rename", name });
  }

  pick(charId) {
    this.send({ t: "pick", charId });
  }

  setLevel(idx) {
    this.send({ t: "level", idx });
  }

  setDifficulty(value) {
    this.send({ t: "difficulty", value });
  }

  start(levelIdx) {
    this.send({ t: "start", levelIdx });
  }

  endGame() {
    this.send({ t: "end" });
  }

  toLobby() {
    this.send({ t: "lobby" });
  }

  /** Mensaje de juego: to = "all" | "host" | id de jugador. */
  sendGame(d, to = "all") {
    this.send({ t: "msg", to, d });
  }

  close() {
    this.closedByUser = true;
    this.send({ t: "leave" });
    try {
      if (this.ws) this.ws.close(1000);
    } catch {
      /* ignorar */
    }
    this.ws = null;
    this.handlers.clear();
  }
}
