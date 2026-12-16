// ============================================================================
// RED: sesiones de juego (Local, WebSocket dedicado o Cloud Serverless MQTT/WSS)
// Cero dependencias externas.
// ============================================================================

export const MAX_PLAYERS = 7;

const CLOUD_BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
];
const TOPIC_PREFIX = "brigada_kostka_v1";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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

function cleanPlayerName(name) {
  const s = String(name || "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, 14);
  return s || "Servidor";
}

function cleanBotCount(n) {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.max(0, Math.min(6, v)) : 0;
}

function isStaticHosting() {
  if (typeof window === "undefined" || !window.location) return false;
  const h = window.location.hostname || "";
  return h.endsWith("github.io") || window.location.protocol === "file:";
}

function getOverrideServerParam() {
  if (typeof window === "undefined" || !window.location) return null;
  const override = new URLSearchParams(window.location.search).get("server");
  return override && /^wss?:\/\//i.test(override) ? override : null;
}

/** URL del servidor WebSocket. Se puede forzar con ?server=wss://mi-servidor/ws */
export function getServerUrl() {
  const override = getOverrideServerParam();
  if (override) return override;
  if (typeof window === "undefined" || !window.location) return "ws://localhost:8000/ws";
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

// ============================================================================
// Cliente ligero MQTT v3.1.1 sobre WebSocket nativo (para salas serverless)
// ============================================================================
const textEnc = new TextEncoder();
const textDec = new TextDecoder();

function mqttStr(s) {
  const b = textEnc.encode(String(s));
  return [b.length >> 8, b.length & 0xff, ...b];
}

function mqttRemLen(n) {
  const out = [];
  do {
    let d = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) d |= 0x80;
    out.push(d);
  } while (n > 0);
  return out;
}

export class MqttWsBus extends Emitter {
  constructor(brokers = CLOUD_BROKERS) {
    super();
    this.brokers = brokers;
    this.ws = null;
    this.packetId = 1;
    this.rxBuf = new Uint8Array(0);
    this.pingTimer = null;
    this.closed = false;
    this.subResolvers = new Map();
  }

  async connect(timeoutPerBrokerMs = 3500) {
    let lastErr = null;
    for (const url of this.brokers) {
      if (this.closed) throw new Error("closed");
      try {
        await this._connectSingle(url, timeoutPerBrokerMs);
        return url;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("cloud_connect_failed");
  }

  _connectSingle(url, timeoutMs) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(url, "mqtt");
        ws.binaryType = "arraybuffer";
      } catch (err) {
        reject(err);
        return;
      }
      this.ws = ws;
      this.rxBuf = new Uint8Array(0);

      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          ws.close();
        } catch {
          /* ignorar */
        }
        if (this.ws === ws) this.ws = null;
        reject(err);
      };

      const timer = setTimeout(() => fail(new Error("mqtt_timeout")), timeoutMs);

      ws.addEventListener("open", () => {
        const cid = "br_" + Math.random().toString(36).slice(2, 10);
        const body = [...mqttStr("MQTT"), 4, 0x02, 0, 30, ...mqttStr(cid)];
        ws.send(new Uint8Array([0x10, ...mqttRemLen(body.length), ...body]));
      });

      ws.addEventListener("message", (e) => {
        const chunk = e.data instanceof ArrayBuffer ? new Uint8Array(e.data) : new Uint8Array(e.data);
        const merged = new Uint8Array(this.rxBuf.length + chunk.length);
        merged.set(this.rxBuf, 0);
        merged.set(chunk, this.rxBuf.length);
        this.rxBuf = merged;

        while (this.rxBuf.length >= 2) {
          let mult = 1;
          let remLen = 0;
          let hdrBytes = 1;
          let valid = false;
          for (let i = 1; i < Math.min(5, this.rxBuf.length); i++) {
            const b = this.rxBuf[i];
            remLen += (b & 0x7f) * mult;
            hdrBytes++;
            if ((b & 0x80) === 0) {
              valid = true;
              break;
            }
            mult *= 128;
          }
          if (!valid || this.rxBuf.length < hdrBytes + remLen) break;

          const pkt = this.rxBuf.subarray(0, hdrBytes + remLen);
          this.rxBuf = this.rxBuf.subarray(hdrBytes + remLen);
          const type = pkt[0] >> 4;
          const body = pkt.subarray(hdrBytes);

          if (type === 2 && !settled) {
            if (body[1] === 0) {
              settled = true;
              clearTimeout(timer);
              this.pingTimer = setInterval(() => {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                  this.ws.send(new Uint8Array([0xc0, 0x00]));
                }
              }, 20000);
              resolve();
            } else {
              fail(new Error("connack_" + body[1]));
            }
          } else if (type === 9) {
            const pid = (body[0] << 8) | body[1];
            const resFn = this.subResolvers.get(pid);
            if (resFn) {
              this.subResolvers.delete(pid);
              resFn();
            }
          } else if (type === 3) {
            const qos = (pkt[0] >> 1) & 0x03;
            const tLen = (body[0] << 8) | body[1];
            const topic = textDec.decode(body.subarray(2, 2 + tLen));
            const payloadStart = 2 + tLen + (qos > 0 ? 2 : 0);
            const payload = textDec.decode(body.subarray(payloadStart));
            this.emit("message", topic, payload);
          }
        }
      });

      ws.addEventListener("error", () => fail(new Error("mqtt_error")));
      ws.addEventListener("close", () => {
        if (!settled) {
          fail(new Error("mqtt_closed"));
          return;
        }
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!this.closed) this.emit("close");
      });
    });
  }

  subscribe(topic, timeoutMs = 2500) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return Promise.resolve();
    const pid = this.packetId++ & 0xffff || 1;
    const body = [pid >> 8, pid & 0xff, ...mqttStr(topic), 0];
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        this.subResolvers.delete(pid);
        resolve();
      }, timeoutMs);
      this.subResolvers.set(pid, () => {
        clearTimeout(t);
        resolve();
      });
      this.ws.send(new Uint8Array([0x82, ...mqttRemLen(body.length), ...body]));
    });
  }

  publish(topic, payload, retain = false) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const bytes = typeof payload === "string" ? textEnc.encode(payload) : textEnc.encode(JSON.stringify(payload));
    const body = [...mqttStr(topic), ...bytes];
    const header = retain ? 0x31 : 0x30;
    this.ws.send(new Uint8Array([header, ...mqttRemLen(body.length), ...body]));
  }

  close() {
    this.closed = true;
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.subResolvers.clear();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00]));
        }
        this.ws.close(1000);
      } catch {
        /* ignorar */
      }
      this.ws = null;
    }
    this.handlers.clear();
  }
}

let cloudScanInFlight = null;

async function fetchCloudOpenRooms() {
  if (cloudScanInFlight) return cloudScanInFlight;
  cloudScanInFlight = (async () => {
    const bus = new MqttWsBus();
    const found = new Map();
    try {
      await bus.connect(2600);
      await new Promise((resolve) => {
        let idleTimer = setTimeout(resolve, 900);
        const maxTimer = setTimeout(resolve, 1400);
        bus.on("message", (topic, payload) => {
          if (!topic.startsWith(`${TOPIC_PREFIX}/dir/`)) return;
          const code = topic.slice(`${TOPIC_PREFIX}/dir/`.length);
          if (!payload) {
            found.delete(code);
            return;
          }
          try {
            const info = JSON.parse(payload);
            if (
              info &&
              info.code &&
              info.status === "lobby" &&
              info.playerCount < MAX_PLAYERS &&
              Date.now() - (info.ts || 0) < 95000
            ) {
              found.set(info.code, info);
              clearTimeout(idleTimer);
              idleTimer = setTimeout(() => {
                clearTimeout(maxTimer);
                resolve();
              }, 320);
            }
          } catch {
            /* ignorar payload corrupto */
          }
        });
        bus.subscribe(`${TOPIC_PREFIX}/dir/+`, 1000);
      });
    } catch {
      return [];
    } finally {
      bus.close();
      cloudScanInFlight = null;
    }
    return [...found.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  })();
  return cloudScanInFlight;
}

/** Consulta las salas abiertas disponibles (servidor dedicado o relay cloud). */
export async function fetchOpenRooms() {
  const override = getOverrideServerParam();
  if (override || !isStaticHosting()) {
    try {
      let endpoint = "./api/rooms";
      if (override) {
        const u = new URL(override);
        u.protocol = u.protocol === "wss:" ? "https:" : "http:";
        u.pathname = "/api/rooms";
        u.search = "";
        u.hash = "";
        endpoint = u.toString();
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 1800) : null;
      const res = await fetch(endpoint, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (t) clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.rooms) ? data.rooms : [];
      }
    } catch {
      if (override) return [];
    }
  }
  return fetchCloudOpenRooms();
}

// ----------------------------------------------------------------------------
// Sesión local (1 jugador, sin red). Misma interfaz que OnlineSession.
// ----------------------------------------------------------------------------
export class LocalSession extends Emitter {
  constructor(name, levelIdx = 0, difficulty = "normal") {
    super();
    this.online = false;
    this.mode = "local";
    this.rttMs = 0;
    this.selfId = "local";
    this.room = {
      code: null,
      hostId: "local",
      levelIdx,
      difficulty,
      botCount: 1,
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

  setBotCount(count) {
    this.room.botCount = cleanBotCount(count);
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

  sendChat(text) {
    const clean = String(text || "").trim().slice(0, 32);
    if (!clean) return;
    this.emit("chat", {
      from: this.selfId,
      name: this.room.players[0]?.name || "Servidor",
      text: clean,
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
// Sesión online por salas (WebSocket dedicado o Cloud Serverless MQTT/WSS).
// Eventos: lobby(room) · start({levelIdx, room}) · game(from, data) · left({id,name})
//          toLobby() · ping(rttMs) · chat({from,text}) · reconnecting({code})
//          error({code,msg}) · closed()
// ----------------------------------------------------------------------------
export class OnlineSession extends Emitter {
  constructor(url = getServerUrl(), options = {}) {
    super();
    this.online = true;
    this.url = url;
    this.forceCloud = !!options.forceCloud;
    this.busFactory = options.busFactory || (() => new MqttWsBus());
    this.mode = null; // "ws" | "cloud"
    this.ws = null;
    this.bus = null;
    this.selfId = null;
    this.selfName = "Servidor";
    this.room = null;
    this.rttMs = null;
    this.hbTimer = null;
    this.hbInitTimer = null;
    this.peerLastSeen = new Map();
    this._reconnecting = false;
    this.dirTimer = null;
    this.closedByUser = false;
    this._cloudJoinedResolve = null;
    this._cloudJoinedReject = null;
    this._cloudJoinedDone = false;
  }

  get isHost() {
    return !!this.room && this.room.hostId === this.selfId;
  }

  get players() {
    return this.room ? this.room.players : [];
  }

  _recordPing(ts) {
    const t = Number(ts);
    if (!Number.isFinite(t) || t <= 0) return;
    const sample = Math.max(1, Math.min(9999, Date.now() - t));
    this.rttMs = this.rttMs == null ? sample : Math.round(this.rttMs * 0.6 + sample * 0.4);
    this.emit("ping", this.rttMs);
  }

  _sendHeartbeatOnce() {
    if (this.closedByUser || !this.room) return;
    if (this.mode === "ws") {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendWs({ t: "ping", ts: Date.now() });
      }
    } else if (this.mode === "cloud" && this.bus) {
      this._publishRoom("hb", { from: this.selfId, ts: Date.now() });
      this._checkStaleCloudPeers();
    }
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.hbInitTimer = setTimeout(() => {
      this.hbInitTimer = null;
      this._sendHeartbeatOnce();
    }, 180);
    this.hbTimer = setInterval(() => this._sendHeartbeatOnce(), 3500);
  }

  _stopHeartbeat() {
    if (this.hbInitTimer) {
      clearTimeout(this.hbInitTimer);
      this.hbInitTimer = null;
    }
    if (this.hbTimer) {
      clearInterval(this.hbTimer);
      this.hbTimer = null;
    }
  }

  _checkStaleCloudPeers() {
    if (this.mode !== "cloud" || !this.room || !Array.isArray(this.room.players)) return;
    const now = Date.now();
    for (const p of [...this.room.players]) {
      if (p.id === this.selfId) continue;
      if (!this.peerLastSeen.has(p.id)) {
        this.peerLastSeen.set(p.id, now);
        continue;
      }
      const last = this.peerLastSeen.get(p.id);
      if (now - last <= 15000) continue;
      if (p.id === this.room.hostId) {
        const nextHost = this.room.players.find((x) => x.id !== p.id);
        if (nextHost && nextHost.id === this.selfId) {
          this.room.players = this.room.players.filter((x) => x.id !== p.id);
          this.room.hostId = this.selfId;
          this.peerLastSeen.delete(p.id);
          this._startDirHeartbeat();
          this._publishRoom("room_sync", { room: this.room });
          this.emit("left", { id: p.id, name: p.name });
          this.emit("lobby", this.room);
        }
      } else if (this.isHost) {
        this.room.players = this.room.players.filter((x) => x.id !== p.id);
        this.peerLastSeen.delete(p.id);
        this._publishDir(false);
        this._publishRoom("room_sync", { room: this.room });
        this.emit("left", { id: p.id, name: p.name });
        this.emit("lobby", this.room);
      }
    }
  }

  async _handleUnexpectedDisconnect() {
    if (this.closedByUser || this._reconnecting) return;
    const targetCode = this.room && this.room.code ? this.room.code : null;
    this._stopHeartbeat();
    this._stopDirHeartbeat();
    if (!targetCode) {
      this.emit("closed");
      return;
    }
    this._reconnecting = true;
    const wasName = this.selfName;
    const prevRoom = this.room;
    this.emit("reconnecting", { code: targetCode });
    try {
      if (this.bus) {
        try {
          this.bus.close();
        } catch {
          /* ignorar */
        }
        this.bus = null;
      }
      this.ws = null;
      await this.connect(4000);
      if (this.closedByUser) return;
      await this.joinRoom(targetCode, wasName);
    } catch {
      this.room = prevRoom;
      if (!this.closedByUser) this.emit("closed");
    } finally {
      this._reconnecting = false;
    }
  }

  async connect(timeoutMs = 6000) {
    const override = getOverrideServerParam();
    if (!this.forceCloud && (override || !isStaticHosting())) {
      try {
        await this._connectDedicatedWs(override ? timeoutMs : Math.min(timeoutMs, 1800));
        this.mode = "ws";
        return;
      } catch (err) {
        if (override) throw err;
      }
    }
    await this._connectCloud(Math.min(timeoutMs, 3500));
    this.mode = "cloud";
  }

  _connectDedicatedWs(timeoutMs) {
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
        if (this.ws !== ws) return;
        if (!this.closedByUser) this._handleUnexpectedDisconnect();
      });
      ws.addEventListener("message", (e) => {
        if (this.ws === ws) this.handleWsMessage(e.data);
      });
    });
  }

  async _connectCloud(timeoutMs) {
    const bus = this.busFactory();
    this.bus = bus;
    this.selfId = "p_" + Math.random().toString(36).slice(2, 9);
    bus.on("message", (topic, payload) => {
      if (this.bus === bus) this.handleCloudMessage(topic, payload);
    });
    bus.on("close", () => {
      if (this.bus !== bus) return;
      if (!this.closedByUser) this._handleUnexpectedDisconnect();
    });
    await bus.connect(timeoutMs);
  }

  // -------------------- TRANSPORTE WS DEDICADO --------------------
  sendWs(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  handleWsMessage(raw) {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    switch (m.t) {
      case "pong":
        this._recordPing(m.ts);
        break;
      case "joined":
        this.selfId = m.you;
        this.room = m.room;
        this._startHeartbeat();
        this.emit("joined", m);
        this.emit("lobby", this.room);
        break;
      case "lobby":
        this.room = m.room;
        this.emit("lobby", this.room);
        break;
      case "start":
        this.room = m.room;
        this.emit("start", { levelIdx: m.levelIdx, room: m.room, lateJoin: !!m.lateJoin });
        break;
      case "toLobby":
        this.emit("toLobby");
        break;
      case "left":
        this.emit("left", { id: m.id, name: m.name });
        break;
      case "msg":
        if (m.d && m.d.k === "lchat") {
          this.emit("chat", { from: m.from, text: String(m.d.txt || "").slice(0, 32) });
        } else {
          this.emit("game", m.from, m.d);
        }
        break;
      case "error":
        this.emit("error", { code: m.code, msg: m.msg });
        break;
      default:
        break;
    }
  }

  awaitWsJoin(timeoutMs = 6000) {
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

  // -------------------- TRANSPORTE CLOUD SERVERLESS --------------------
  _roomTopic(code = this.room?.code) {
    return `${TOPIC_PREFIX}/room/${code}`;
  }

  _dirTopic(code = this.room?.code) {
    return `${TOPIC_PREFIX}/dir/${code}`;
  }

  _publishDir(clear = false) {
    if (!this.bus || !this.room || !this.room.code || !this.isHost) return;
    if (clear || this.room.status !== "lobby" || this.room.players.length >= MAX_PLAYERS) {
      this.bus.publish(this._dirTopic(), "", true);
      return;
    }
    const host = this.room.players.find((p) => p.id === this.room.hostId) || this.room.players[0];
    this.bus.publish(
      this._dirTopic(),
      {
        code: this.room.code,
        hostName: host ? host.name : "Servidor",
        levelIdx: this.room.levelIdx,
        difficulty: this.room.difficulty,
        playerCount: this.room.players.length,
        maxPlayers: MAX_PLAYERS,
        ts: Date.now(),
      },
      true
    );
  }

  _startDirHeartbeat() {
    this._stopDirHeartbeat();
    this._publishDir(false);
    this.dirTimer = setInterval(() => this._publishDir(false), 20000);
  }

  _stopDirHeartbeat() {
    if (this.dirTimer) {
      clearInterval(this.dirTimer);
      this.dirTimer = null;
    }
  }

  _publishRoom(k, extra = {}) {
    if (!this.bus || !this.room) return;
    this.bus.publish(this._roomTopic(), { k, ...extra }, false);
  }

  handleCloudMessage(topic, rawPayload) {
    if (!this.room || topic !== this._roomTopic() || !rawPayload) return;
    let m;
    try {
      m = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
    } catch {
      return;
    }
    if (!m || typeof m.k !== "string") return;
    if (m.from) this.peerLastSeen.set(m.from, Date.now());

    switch (m.k) {
      case "hb": {
        if (m.from === this.selfId && m.ts) {
          this._recordPing(m.ts);
        }
        break;
      }
      case "req_join": {
        if (!this.isHost) return;
        const existing = this.room.players.find((p) => p.id === m.from);
        if (!existing && this.room.players.length >= MAX_PLAYERS) {
          this._publishRoom("join_err", {
            to: m.from,
            code: "full",
            msg: `La sala está llena (máx. ${MAX_PLAYERS}).`,
          });
          return;
        }
        const isPlaying = this.room.status === "playing";
        const name = cleanPlayerName(m.name);
        if (existing) {
          existing.name = name;
        } else {
          let autoCharId = null;
          if (isPlaying) {
            const used = new Set(this.room.players.map((o) => o.charId).filter(Boolean));
            const pool = ["char_1", "char_2", "char_3", "char_4", "char_5", "char_6", "char_7"];
            autoCharId = pool.find((cid) => !used.has(cid)) || "char_1";
          }
          this.room.players.push({ id: m.from, name, charId: isPlaying ? autoCharId : null });
        }
        this._publishDir(false);
        this._publishRoom("room_sync", { room: this.room });
        this.emit("lobby", this.room);
        if (isPlaying) {
          this._publishRoom("room_start", {
            from: this.selfId,
            to: m.from,
            levelIdx: this.room.levelIdx,
            room: this.room,
            lateJoin: true,
          });
        }
        break;
      }
      case "join_err": {
        if (m.to !== this.selfId) return;
        if (this._cloudJoinedReject) {
          const rej = this._cloudJoinedReject;
          this._cloudJoinedResolve = null;
          this._cloudJoinedReject = null;
          rej(Object.assign(new Error(m.msg || m.code), { code: m.code }));
        }
        break;
      }
      case "room_sync": {
        if (!m.room) return;
        const amIn = m.room.players.some((p) => p.id === this.selfId);
        if (!amIn) return;
        this.room = m.room;
        if (!this._cloudJoinedDone && this._cloudJoinedResolve) {
          this._cloudJoinedDone = true;
          this._startHeartbeat();
          const res = this._cloudJoinedResolve;
          this._cloudJoinedResolve = null;
          this._cloudJoinedReject = null;
          res({ you: this.selfId, code: this.room.code, room: this.room });
          this.emit("joined", { you: this.selfId, code: this.room.code, room: this.room });
        }
        this.emit("lobby", this.room);
        break;
      }
      case "lobby_act": {
        if (!this.isHost || this.room.status !== "lobby") return;
        const target = this.room.players.find((p) => p.id === m.from);
        if (!target) return;
        if (m.act === "pick") {
          const cid = m.val == null ? null : String(m.val);
          if (cid && this.room.players.some((o) => o.id !== m.from && o.charId === cid)) {
            this._publishRoom("act_err", {
              to: m.from,
              code: "taken",
              msg: "Ese personaje ya lo eligió otro jugador.",
            });
            this._publishRoom("room_sync", { room: this.room });
            return;
          }
          target.charId = cid;
          this._publishRoom("room_sync", { room: this.room });
          this.emit("lobby", this.room);
        } else if (m.act === "rename") {
          target.name = cleanPlayerName(m.val);
          this._publishDir(false);
          this._publishRoom("room_sync", { room: this.room });
          this.emit("lobby", this.room);
        }
        break;
      }
      case "act_err": {
        if (m.to === this.selfId) {
          this.emit("error", { code: m.code, msg: m.msg });
        }
        break;
      }
      case "room_start": {
        if (!m.room || m.from === this.selfId) return;
        if (m.to && m.to !== this.selfId) return;
        this.room = m.room;
        if (!this._cloudJoinedDone && this._cloudJoinedResolve) {
          this._cloudJoinedDone = true;
          this._startHeartbeat();
          const res = this._cloudJoinedResolve;
          this._cloudJoinedResolve = null;
          this._cloudJoinedReject = null;
          res({ you: this.selfId, code: this.room.code, room: this.room });
          this.emit("joined", { you: this.selfId, code: this.room.code, room: this.room });
          this.emit("lobby", this.room);
        }
        this.emit("start", { levelIdx: m.levelIdx, room: this.room, lateJoin: !!m.lateJoin });
        break;
      }
      case "room_toLobby": {
        if (!m.room || m.from === this.selfId) return;
        this.room = m.room;
        this.emit("toLobby");
        this.emit("lobby", this.room);
        break;
      }
      case "leave": {
        if (!m.from || m.from === this.selfId) return;
        this.peerLastSeen.delete(m.from);
        const idx = this.room.players.findIndex((p) => p.id === m.from);
        if (idx === -1) return;
        const [removed] = this.room.players.splice(idx, 1);
        if (this.room.hostId === m.from && this.room.players.length > 0) {
          this.room.hostId = this.room.players[0].id;
          if (this.isHost) this._startDirHeartbeat();
        }
        this.emit("left", { id: removed.id, name: removed.name });
        this.emit("lobby", this.room);
        break;
      }
      case "g": {
        if (!m.from || m.from === this.selfId) return;
        if (!m.to || m.to === "all" || (m.to === "host" && this.isHost) || m.to === this.selfId) {
          if (m.d && m.d.k === "lchat") {
            this.emit("chat", { from: m.from, text: String(m.d.txt || "").slice(0, 32) });
          } else {
            this.emit("game", m.from, m.d);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // -------------------- API UNIFICADA DE SESIÓN --------------------
  async createRoom(name, levelIdx = 0, difficulty = "normal", botCount = 0) {
    this.selfName = cleanPlayerName(name);
    if (this.mode === "ws") {
      const p = this.awaitWsJoin();
      this.sendWs({ t: "create", name: this.selfName, levelIdx, difficulty, botCount });
      return p;
    }

    let code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    this.room = {
      code,
      hostId: this.selfId,
      levelIdx: Number.isFinite(Number(levelIdx)) ? Number(levelIdx) : 0,
      difficulty: difficulty === "tranqui" || difficulty === "caos" ? difficulty : "normal",
      botCount: cleanBotCount(botCount),
      status: "lobby",
      players: [{ id: this.selfId, name: this.selfName, charId: null }],
    };
    this._cloudJoinedDone = true;
    await this.bus.subscribe(this._roomTopic(code));
    this._startDirHeartbeat();
    this._startHeartbeat();
    const res = { you: this.selfId, code, room: this.room };
    this.emit("joined", res);
    this.emit("lobby", this.room);
    return res;
  }

  async joinRoom(rawCode, name) {
    this.selfName = cleanPlayerName(name);
    const code = String(rawCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (this.mode === "ws") {
      const p = this.awaitWsJoin();
      this.sendWs({ t: "join", code, name: this.selfName });
      return p;
    }

    this.room = {
      code,
      hostId: null,
      levelIdx: 0,
      difficulty: "normal",
      botCount: 0,
      status: "lobby",
      players: [],
    };
    this._cloudJoinedDone = false;
    await this.bus.subscribe(this._roomTopic(code));

    return new Promise((resolve, reject) => {
      let retry1 = null;
      let retry2 = null;
      const cleanup = () => {
        clearTimeout(timer);
        if (retry1) clearTimeout(retry1);
        if (retry2) clearTimeout(retry2);
        this._cloudJoinedResolve = null;
        this._cloudJoinedReject = null;
      };
      this._cloudJoinedResolve = (val) => {
        cleanup();
        resolve(val);
      };
      this._cloudJoinedReject = (err) => {
        cleanup();
        reject(err);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(Object.assign(new Error(`No se encontró la sala ${code}.`), { code: "not_found" }));
      }, 4500);

      const sendReq = () => this._publishRoom("req_join", { from: this.selfId, name: this.selfName });
      sendReq();
      retry1 = setTimeout(sendReq, 800);
      retry2 = setTimeout(sendReq, 1800);
    });
  }

  rename(name) {
    this.selfName = cleanPlayerName(name);
    if (this.mode === "ws") {
      this.sendWs({ t: "rename", name: this.selfName });
      return;
    }
    if (!this.room) return;
    if (this.isHost) {
      const me = this.room.players.find((p) => p.id === this.selfId);
      if (me) me.name = this.selfName;
      this._publishDir(false);
      this._publishRoom("room_sync", { room: this.room });
      this.emit("lobby", this.room);
    } else {
      this._publishRoom("lobby_act", { from: this.selfId, act: "rename", val: this.selfName });
    }
  }

  pick(charId) {
    if (this.mode === "ws") {
      this.sendWs({ t: "pick", charId });
      return;
    }
    if (!this.room || this.room.status !== "lobby") return;
    if (this.isHost) {
      if (charId && this.room.players.some((o) => o.id !== this.selfId && o.charId === charId)) {
        this.emit("error", { code: "taken", msg: "Ese personaje ya lo eligió otro jugador." });
        return;
      }
      const me = this.room.players.find((p) => p.id === this.selfId);
      if (me) me.charId = charId;
      this._publishRoom("room_sync", { room: this.room });
      this.emit("lobby", this.room);
    } else {
      this._publishRoom("lobby_act", { from: this.selfId, act: "pick", val: charId });
    }
  }

  setLevel(idx) {
    if (this.mode === "ws") {
      this.sendWs({ t: "level", idx });
      return;
    }
    if (!this.room || !this.isHost || this.room.status !== "lobby") return;
    this.room.levelIdx = Number.isFinite(Number(idx)) ? Number(idx) : 0;
    this._publishDir(false);
    this._publishRoom("room_sync", { room: this.room });
    this.emit("lobby", this.room);
  }

  setDifficulty(value) {
    if (this.mode === "ws") {
      this.sendWs({ t: "difficulty", value });
      return;
    }
    if (!this.room || !this.isHost || this.room.status !== "lobby") return;
    this.room.difficulty = value === "tranqui" || value === "caos" ? value : "normal";
    this._publishDir(false);
    this._publishRoom("room_sync", { room: this.room });
    this.emit("lobby", this.room);
  }

  setBotCount(count) {
    const clean = cleanBotCount(count);
    if (this.mode === "ws") {
      this.sendWs({ t: "bots", count: clean });
      return;
    }
    if (!this.room || !this.isHost || this.room.status !== "lobby") return;
    this.room.botCount = clean;
    this._publishRoom("room_sync", { room: this.room });
    this.emit("lobby", this.room);
  }

  start(levelIdx) {
    if (this.mode === "ws") {
      this.sendWs({ t: "start", levelIdx });
      return;
    }
    if (!this.room || !this.isHost) return;
    const missing = this.room.players.filter((o) => !o.charId).map((o) => o.name);
    if (missing.length) {
      this.emit("error", { code: "not_ready", msg: `Falta elegir personaje: ${missing.join(", ")}` });
      return;
    }
    if (levelIdx != null) this.room.levelIdx = Number(levelIdx);
    this.room.status = "playing";
    this._publishDir(true);
    this._publishRoom("room_start", { from: this.selfId, levelIdx: this.room.levelIdx, room: this.room });
    this.emit("start", { levelIdx: this.room.levelIdx, room: this.room });
  }

  endGame() {
    if (this.mode === "ws") {
      this.sendWs({ t: "end" });
      return;
    }
    if (!this.room || !this.isHost) return;
    this.room.status = "lobby";
    this._publishDir(false);
    this._publishRoom("room_sync", { room: this.room });
    this.emit("lobby", this.room);
  }

  toLobby() {
    if (this.mode === "ws") {
      this.sendWs({ t: "lobby" });
      return;
    }
    if (!this.room || !this.isHost) return;
    this.room.status = "lobby";
    this._publishDir(false);
    this._publishRoom("room_toLobby", { from: this.selfId, room: this.room });
    this.emit("toLobby");
    this.emit("lobby", this.room);
  }

  sendChat(text) {
    const clean = String(text || "").trim().slice(0, 32);
    if (!clean) return;
    const me = this.room?.players?.find((p) => p.id === this.selfId);
    this.emit("chat", { from: this.selfId, name: me ? me.name : this.selfName, text: clean });
    if (this.room) {
      this.sendGame({ k: "lchat", txt: clean }, "all");
    }
  }

  /** Mensaje de juego: to = "all" | "host" | id de jugador. */
  sendGame(d, to = "all") {
    if (this.mode === "ws") {
      this.sendWs({ t: "msg", to, d });
      return;
    }
    if (!this.room) return;
    this._publishRoom("g", { from: this.selfId, to, d });
  }

  close() {
    this.closedByUser = true;
    this._stopHeartbeat();
    this._stopDirHeartbeat();
    this.peerLastSeen.clear();
    if (this.mode === "ws") {
      this.sendWs({ t: "leave" });
      try {
        if (this.ws) this.ws.close(1000);
      } catch {
        /* ignorar */
      }
      this.ws = null;
    } else if (this.bus) {
      if (this.room && this.room.code) {
        this._publishRoom("leave", { from: this.selfId, name: this.selfName });
        if (this.isHost) this._publishDir(true);
      }
      this.bus.close();
      this.bus = null;
    }
    this.handlers.clear();
  }
}
