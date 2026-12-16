#!/usr/bin/env node
/**
 * BRIGADA DE SERVICIO — Servidor de salas (Node >= 18, CERO dependencias).
 *
 *  - Sirve los archivos estáticos del juego desde la raíz del repo.
 *  - Implementa un WebSocket mínimo (RFC 6455) en /ws para salas multijugador.
 *
 * Uso:   node server/server.js        (o: npm start)
 * Env:   PORT (default 8000), HOST (default 0.0.0.0)
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");

const PORT = Number(process.env.PORT) || 8000;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = path.resolve(__dirname, "..");
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_PAYLOAD = 64 * 1024;
const MAX_PLAYERS = 7;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RATE_LIMIT_PER_SEC = 120;
const HEARTBEAT_MS = 25000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

// ============================ ARCHIVOS ESTÁTICOS ============================
function serveStatic(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname === "/api/rooms") {
    const body = JSON.stringify({ rooms: listOpenRooms() });
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }
  if (pathname.endsWith("/")) pathname += "index.html";

  // Bloquear segmentos ocultos (.git, .env, ...) y path traversal
  const segments = pathname.split("/").filter(Boolean);
  if (segments.some((s) => s.startsWith(".") || s.includes("\0"))) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const filePath = path.resolve(ROOT, "." + path.posix.normalize("/" + segments.join("/")));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(serveStatic);

// ============================ WEBSOCKET MÍNIMO ============================
let nextConnId = 1;

class WsConn {
  constructor(socket) {
    this.id = nextConnId++;
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragOpcode = 0;
    this.closed = false;
    this.alive = true;
    this.rateCount = 0;
    this.rateWindow = Date.now();
    this.onmessage = null;
    this.onclose = null;

    socket.setNoDelay(true);
    socket.on("data", (chunk) => this.handleData(chunk));
    socket.on("close", () => this.finish());
    socket.on("end", () => this.finish());
    socket.on("error", () => this.finish());
  }

  handleData(chunk) {
    if (this.closed) return;
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    if (this.buffer.length > MAX_PAYLOAD * 2 + 16) {
      this.close(1009, "too big");
      return;
    }
    while (this.parseFrame()) {
      /* consumir todos los frames completos */
    }
  }

  parseFrame() {
    const buf = this.buffer;
    if (buf.length < 2) return false;
    const b0 = buf[0];
    const b1 = buf[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;

    if (len === 126) {
      if (buf.length < 4) return false;
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buf.length < 10) return false;
      const hi = buf.readUInt32BE(2);
      const lo = buf.readUInt32BE(6);
      if (hi !== 0) {
        this.close(1009, "too big");
        return false;
      }
      len = lo;
      offset = 10;
    }
    if (len > MAX_PAYLOAD) {
      this.close(1009, "too big");
      return false;
    }
    if (!masked) {
      // Los clientes DEBEN enmascarar (RFC 6455 §5.1)
      this.close(1002, "unmasked");
      return false;
    }
    if (buf.length < offset + 4 + len) return false;

    const mask = buf.subarray(offset, offset + 4);
    offset += 4;
    const payload = Buffer.from(buf.subarray(offset, offset + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    this.buffer = buf.subarray(offset + len);

    this.handleFrame(fin, opcode, payload);
    return !this.closed;
  }

  handleFrame(fin, opcode, payload) {
    switch (opcode) {
      case 0x0: // continuación
        if (!this.fragOpcode) {
          this.close(1002, "bad continuation");
          return;
        }
        this.fragments.push(payload);
        if (this.fragments.reduce((a, b) => a + b.length, 0) > MAX_PAYLOAD) {
          this.close(1009, "too big");
          return;
        }
        if (fin) {
          const full = Buffer.concat(this.fragments);
          const op = this.fragOpcode;
          this.fragments = [];
          this.fragOpcode = 0;
          if (op === 0x1) this.deliver(full.toString("utf8"));
        }
        break;
      case 0x1: // texto
      case 0x2: // binario (ignorado)
        if (fin) {
          if (opcode === 0x1) this.deliver(payload.toString("utf8"));
        } else {
          this.fragOpcode = opcode;
          this.fragments = [payload];
        }
        break;
      case 0x8: // close
        this.close(1000, "");
        break;
      case 0x9: // ping
        this.sendFrame(0xa, payload);
        break;
      case 0xa: // pong
        this.alive = true;
        break;
      default:
        this.close(1002, "bad opcode");
    }
  }

  deliver(text) {
    const now = Date.now();
    if (now - this.rateWindow >= 1000) {
      this.rateWindow = now;
      this.rateCount = 0;
    }
    if (++this.rateCount > RATE_LIMIT_PER_SEC) return; // descartar spam silenciosamente
    this.alive = true;
    if (this.onmessage) this.onmessage(text);
  }

  sendFrame(opcode, payload) {
    if (this.closed || this.socket.destroyed) return;
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x80 | opcode, len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len, 6);
    }
    try {
      this.socket.write(Buffer.concat([header, payload]));
    } catch {
      this.finish();
    }
  }

  send(obj) {
    this.sendFrame(0x1, Buffer.from(JSON.stringify(obj), "utf8"));
  }

  ping() {
    this.sendFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000, reason = "") {
    if (this.closed) return;
    const r = Buffer.from(String(reason).slice(0, 100), "utf8");
    const p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0);
    r.copy(p, 2);
    this.sendFrame(0x8, p);
    this.finish();
    try {
      this.socket.end();
    } catch {
      /* ignorar */
    }
  }

  finish() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.destroy();
    } catch {
      /* ignorar */
    }
    if (this.onclose) this.onclose();
  }
}

const conns = new Set();

server.on("upgrade", (req, socket, head) => {
  let pathname = "/";
  try {
    pathname = new URL(req.url, "http://x").pathname;
  } catch {
    /* ignorar */
  }
  const key = req.headers["sec-websocket-key"];
  const upgrade = String(req.headers.upgrade || "").toLowerCase();
  if (pathname !== "/ws" || upgrade !== "websocket" || !key) {
    socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const conn = new WsConn(socket);
  conns.add(conn);
  const client = new Client(conn);
  conn.onmessage = (text) => client.handle(text);
  conn.onclose = () => {
    conns.delete(conn);
    client.disconnect();
  };
  if (head && head.length) conn.handleData(head);
});

// Heartbeat: cierra conexiones muertas (celulares que se bloquean, Wi-Fi caído)
setInterval(() => {
  for (const c of conns) {
    if (!c.alive) {
      c.close(1001, "timeout");
      continue;
    }
    c.alive = false;
    c.ping();
  }
}, HEARTBEAT_MS).unref();

// ============================ SALAS ============================
const rooms = new Map(); // code -> Room

function makeCode() {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    if (!rooms.has(code)) return code;
  }
  throw new Error("Sin códigos de sala disponibles");
}

function cleanName(name) {
  const s = String(name || "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, 14);
  return s || "Servidor";
}

function cleanLevel(idx) {
  const n = Math.floor(Number(idx));
  return Number.isFinite(n) && n >= 0 && n < 50 ? n : 0;
}

function cleanCharId(id) {
  const s = String(id || "");
  return /^[a-zA-Z0-9_-]{1,32}$/.test(s) ? s : null;
}

function cleanDifficulty(d) {
  return d === "tranqui" || d === "caos" ? d : "normal";
}

function cleanBotCount(n) {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.max(0, Math.min(6, v)) : 0;
}

function listOpenRooms() {
  const out = [];
  for (const r of rooms.values()) {
    if (r.status === "lobby" && r.members.length < MAX_PLAYERS) {
      const host = r.members.find((m) => m.pid === r.hostId) || r.members[0];
      out.push({
        code: r.code,
        hostName: host ? host.name : "Servidor",
        levelIdx: r.levelIdx,
        difficulty: r.difficulty,
        playerCount: r.members.length,
        maxPlayers: MAX_PLAYERS,
      });
    }
  }
  return out;
}

class Room {
  constructor(code, levelIdx, difficulty = "normal", botCount = 0) {
    this.code = code;
    this.levelIdx = levelIdx;
    this.difficulty = cleanDifficulty(difficulty);
    this.botCount = cleanBotCount(botCount);
    this.status = "lobby";
    this.members = []; // Client[] en orden de llegada
    this.hostId = null;
    this.nextPid = 1;
  }

  snapshot() {
    return {
      code: this.code,
      hostId: this.hostId,
      levelIdx: this.levelIdx,
      difficulty: this.difficulty,
      botCount: this.botCount,
      status: this.status,
      players: this.members.map((m) => ({ id: m.pid, name: m.name, charId: m.charId })),
    };
  }

  broadcast(obj, except = null) {
    for (const m of this.members) if (m !== except) m.conn.send(obj);
  }

  broadcastLobby() {
    this.broadcast({ t: "lobby", room: this.snapshot() });
  }

  add(client) {
    client.pid = "p" + this.nextPid++;
    client.room = this;
    this.members.push(client);
    if (!this.hostId) this.hostId = client.pid;
  }

  remove(client) {
    const idx = this.members.indexOf(client);
    if (idx === -1) return;
    this.members.splice(idx, 1);
    client.room = null;
    if (this.members.length === 0) {
      rooms.delete(this.code);
      return;
    }
    if (this.hostId === client.pid) this.hostId = this.members[0].pid;
    this.broadcast({ t: "left", id: client.pid, name: client.name });
    this.broadcastLobby();
  }
}

class Client {
  constructor(conn) {
    this.conn = conn;
    this.pid = null;
    this.name = "Servidor";
    this.charId = null;
    this.room = null;
  }

  error(code, msg) {
    this.conn.send({ t: "error", code, msg });
  }

  get isHost() {
    return !!this.room && this.room.hostId === this.pid;
  }

  handle(text) {
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== "object" || typeof m.t !== "string") return;
    const room = this.room;

    switch (m.t) {
      case "list": {
        this.conn.send({ t: "rooms", list: listOpenRooms() });
        break;
      }
      case "ping": {
        this.conn.send({ t: "pong", ts: m.ts });
        break;
      }
      case "create": {
        if (room) room.remove(this);
        this.name = cleanName(m.name);
        this.charId = null;
        const r = new Room(
          makeCode(),
          cleanLevel(m.levelIdx),
          cleanDifficulty(m.difficulty),
          cleanBotCount(m.botCount)
        );
        rooms.set(r.code, r);
        r.add(this);
        this.conn.send({ t: "joined", you: this.pid, code: r.code, room: r.snapshot() });
        log(`Sala ${r.code} creada por ${this.name}`);
        break;
      }
      case "join": {
        const code = String(m.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
        const r = rooms.get(code);
        if (!r) return this.error("not_found", "No existe una sala con ese código.");
        if (r === room) return;
        if (r.members.length >= MAX_PLAYERS) return this.error("full", `La sala está llena (máx. ${MAX_PLAYERS}).`);
        if (room) room.remove(this);
        this.name = cleanName(m.name);
        const isPlaying = r.status === "playing";
        let autoCharId = null;
        if (isPlaying) {
          const usedChars = new Set(r.members.map((o) => o.charId).filter(Boolean));
          const pool = ["char_1", "char_2", "char_3", "char_4", "char_5", "char_6", "char_7"];
          autoCharId = pool.find((cid) => !usedChars.has(cid)) || "char_1";
        }
        this.charId = autoCharId;
        r.add(this);
        this.conn.send({ t: "joined", you: this.pid, code: r.code, room: r.snapshot() });
        r.broadcastLobby();
        if (isPlaying) {
          this.conn.send({ t: "start", levelIdx: r.levelIdx, room: r.snapshot(), lateJoin: true });
        }
        log(`${this.name} entró a ${r.code} (${r.members.length})${isPlaying ? " [late-join]" : ""}`);
        break;
      }
      case "pick": {
        if (!room || room.status !== "lobby") return;
        const cid = m.charId == null ? null : cleanCharId(m.charId);
        if (cid && room.members.some((o) => o !== this && o.charId === cid)) {
          this.error("taken", "Ese personaje ya lo eligió otro jugador.");
          room.broadcastLobby();
          return;
        }
        this.charId = cid;
        room.broadcastLobby();
        break;
      }
      case "rename": {
        this.name = cleanName(m.name);
        if (room) room.broadcastLobby();
        break;
      }
      case "level": {
        if (!room || !this.isHost || room.status !== "lobby") return;
        room.levelIdx = cleanLevel(m.idx);
        room.broadcastLobby();
        break;
      }
      case "difficulty": {
        if (!room || !this.isHost || room.status !== "lobby") return;
        room.difficulty = cleanDifficulty(m.value);
        room.broadcastLobby();
        break;
      }
      case "bots": {
        if (!room || !this.isHost || room.status !== "lobby") return;
        room.botCount = cleanBotCount(m.count);
        room.broadcastLobby();
        break;
      }
      case "start": {
        if (!room || !this.isHost) return;
        const missing = room.members.filter((o) => !o.charId).map((o) => o.name);
        if (missing.length) return this.error("not_ready", `Falta elegir personaje: ${missing.join(", ")}`);
        if (m.levelIdx != null) room.levelIdx = cleanLevel(m.levelIdx);
        room.status = "playing";
        room.broadcast({ t: "start", levelIdx: room.levelIdx, room: room.snapshot() });
        break;
      }
      case "end": {
        if (!room || !this.isHost) return;
        room.status = "lobby";
        room.broadcastLobby();
        break;
      }
      case "lobby": {
        if (!room || !this.isHost) return;
        room.status = "lobby";
        room.broadcast({ t: "toLobby" });
        room.broadcastLobby();
        break;
      }
      case "leave": {
        if (room) {
          room.remove(this);
          log(`${this.name} salió de ${room.code}`);
        }
        break;
      }
      case "msg": {
        if (!room) return;
        const out = { t: "msg", from: this.pid, d: m.d };
        if (m.to === "host") {
          const h = room.members.find((o) => o.pid === room.hostId);
          if (h && h !== this) h.conn.send(out);
        } else if (typeof m.to === "string" && m.to !== "all") {
          const target = room.members.find((o) => o.pid === m.to);
          if (target) target.conn.send(out);
        } else {
          room.broadcast(out, this);
        }
        break;
      }
      default:
        break;
    }
  }

  disconnect() {
    if (this.room) {
      const code = this.room.code;
      this.room.remove(this);
      log(`${this.name} se desconectó de ${code}`);
    }
  }
}

function log(msg) {
  const t = new Date().toISOString().slice(11, 19);
  console.log(`[${t}] ${msg}`);
}

server.listen(PORT, HOST, () => {
  console.log("\n  ⛪ BRIGADA DE SERVICIO — servidor de salas listo\n");
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === "IPv4" && !n.internal) console.log(`  Red:     http://${n.address}:${PORT}   (compartí esta URL en la misma Wi-Fi)`);
    }
  }
  console.log("");
});
