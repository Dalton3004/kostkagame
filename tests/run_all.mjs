// ============================================================================
// BRIGADA DE SERVICIO — Suite Integral de Pruebas (v3.1.0, 0 dependencias)
// Ejecutar con: npm test
// ============================================================================

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// -------------------- Entorno DOM / Storage mínimo para Node --------------------
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = { addEventListener() {}, removeEventListener() {} };

function makeEl(tag = "div") {
  const classes = new Set();
  return {
    tag,
    style: {},
    dataset: {},
    textContent: "",
    innerHTML: "",
    className: "",
    children: [],
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (x, f) =>
        f === undefined
          ? classes.has(x)
            ? classes.delete(x)
            : classes.add(x)
          : f
            ? classes.add(x)
            : classes.delete(x),
      contains: (x) => classes.has(x),
    },
    append(...els) {
      this.children.push(...els);
    },
    appendChild(el) {
      this.children.push(el);
      return el;
    },
    addEventListener() {},
    setAttribute() {},
    querySelector: () => makeEl(),
    getContext: () =>
      new Proxy(
        {
          createRadialGradient: () => ({ addColorStop() {} }),
          measureText: () => ({ width: 40 }),
        },
        {
          get: (t, p) => (p in t ? t[p] : () => {}),
          set: () => true,
        }
      ),
  };
}

const byId = new Map();
for (const id of [
  "minigame-overlay",
  "mg-panel",
  "mg-title",
  "mg-badge",
  "mg-stage",
  "mg-progress-fill",
  "mg-hint",
  "mg-cancel",
]) {
  byId.set(id, makeEl(id));
}

globalThis.document = {
  addEventListener() {},
  getElementById: (id) => byId.get(id) || makeEl(id),
  createElement: (tag) => makeEl(tag),
};

const results = [];
async function test(name, fn) {
  await fn();
  results.push(name);
  console.log(`  ✅ ${name}`);
}

console.log("\n⛪ BRIGADA DE SERVICIO v3.1.0 — Suite Integral\n");

// 1. Sintaxis de todos los módulos JS y servidor
await test("Sintaxis JS (server/server.js + js/*.js)", () => {
  const jsDir = path.join(ROOT, "js");
  const files = [
    path.join(ROOT, "server", "server.js"),
    ...fs
      .readdirSync(jsDir)
      .filter((f) => f.endsWith(".js"))
      .map((f) => path.join(jsDir, f)),
  ];
  for (const f of files) {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  }
});

// 2. Manifiesto de sprites (7 personajes + 6 objetos + FX)
await test("Manifiesto assets/sprites_config.json (7 personajes)", () => {
  const cfg = JSON.parse(
    fs.readFileSync(path.join(ROOT, "assets", "sprites_config.json"), "utf8")
  );
  assert.equal(Object.keys(cfg.characters).length, 7, "Debe haber 7 personajes");
  for (let i = 1; i <= 7; i++) {
    assert.ok(cfg.characters[`char_${i}`], `Falta char_${i}`);
  }
  assert.ok(cfg.objects.mesa_mate, "Falta objeto mesa_mate");
});

// 3. Niveles, fases y curva de balance (6 iglesias)
const { LEVELS, DIFFICULTIES, getTimeLimit } = await import("../js/levels.js");
await test("6 iglesias multifase y curva de balance", () => {
  assert.equal(LEVELS.length, 6);
  let prevRatio = Infinity;
  for (const lvl of LEVELS) {
    assert.ok(Array.isArray(lvl.phases) && lvl.phases.length >= 2, `${lvl.name} tiene >=2 fases`);
    const tasks = lvl.phases.reduce(
      (s, ph) => s + (ph.objects || []).filter((o) => o.type !== "mesa_mate").length,
      0
    );
    const ratio = lvl.timeLimit / tasks;
    assert.ok(ratio >= 12 && ratio <= 25, `${lvl.name} ratio ${ratio.toFixed(1)}s/tarea`);
    assert.ok(ratio <= prevRatio + 0.01, "Curva de dificultad monotónica");
    prevRatio = ratio;
    assert.ok(getTimeLimit(lvl, 1, "tranqui") > getTimeLimit(lvl, 1, "caos"));
  }
  assert.ok(DIFFICULTIES.tranqui && DIFFICULTIES.normal && DIFFICULTIES.caos);
});

// 4. Fase 1: Misiones secundarias
const { MissionTracker } = await import("../js/missions.js");
await test("Fase 1: Misiones secundarias (seguimiento + sync)", () => {
  const mt = new MissionTracker(1);
  assert.equal(mt.getList().length, 2);
  const net = mt.serialize();
  const mt2 = new MissionTracker(1);
  mt2.applyRemote(net);
  assert.equal(mt2.getList().length, 2);
});

// 5. Fase 2: Eventos dinámicos de iglesia
const { EventDirector, DYNAMIC_EVENTS } = await import("../js/events.js");
await test("Fase 2: Eventos dinámicos (Chaparrón, Primeros Fieles, Hora Pico)", () => {
  assert.ok(DYNAMIC_EVENTS.lluvia && DYNAMIC_EVENTS.visita_parroco && DYNAMIC_EVENTS.hora_pico);
  const dir = new EventDirector();
  const ev = dir.trigger("hora_pico");
  assert.equal(ev.id, "hora_pico");
  assert.equal(dir.getScoreMultiplier(), 2);
  const dir2 = new EventDirector();
  dir2.applyRemote(dir.serialize());
  assert.equal(dir2.getScoreMultiplier(), 2);
});

// 6. Fase 3 + Fase 5: Minijuegos + Asistencia Co-op + Mesa de Mate 2 pasos
const { MinigameManager } = await import("../js/minigames.js");
await test("Fase 3 & 5: Minijuego Mesa de Mate (2 pasos + crítico especialista 1 tiro) y asistencia", () => {
  const mgr = new MinigameManager({
    overlay: byId.get("minigame-overlay"),
    panel: byId.get("mg-panel"),
    title: byId.get("mg-title"),
    badge: byId.get("mg-badge"),
    stage: byId.get("mg-stage"),
    progressFill: byId.get("mg-progress-fill"),
    hint: byId.get("mg-hint"),
    cancelBtn: byId.get("mg-cancel"),
  });
  const sfx = { playHit() {}, playMiss() {}, playSelect() {} };
  let specWon = false;
  let specCrits = 0;
  mgr.open({
    type: "mesa_mate",
    specialist: true,
    assisted: true,
    soundFX: sfx,
    onCrit: () => specCrits++,
    onSuccess: () => {
      specWon = true;
    },
  });
  mgr.update(0.537, { action: false, actionP: false, actionR: false, left: false, right: false });
  mgr.update(0.001, { action: true, actionP: true, actionR: false, left: false, right: false });
  assert.equal(specCrits, 1);
  assert.equal(specWon, true);
  for (const t of ["banco", "panel_electrico", "mancha", "pared_rota", "sonido"]) {
    mgr.open({ type: t, assisted: true, soundFX: sfx, onSuccess: () => {} });
    mgr.update(0.016, { action: false, actionP: false, actionR: false, left: false, right: false });
    mgr.close(false);
  }
});

// 7. Fase 4: Progresión, Auras y Desafío del Día
const {
  AURA_CATALOG,
  getUnlockedAuras,
  getSelectedAura,
  saveSelectedAura,
  getDailyChallenge,
  markDailyCompleted,
  isDailyCompleted,
} = await import("../js/progression.js");
await test("Fase 4: Progresión, 5 Auras y Desafío del Día determinista", () => {
  store.clear();
  assert.equal(AURA_CATALOG.length, 5);
  assert.equal(getUnlockedAuras(0).filter((a) => a.unlocked).length, 1);
  assert.equal(getUnlockedAuras(12).filter((a) => a.unlocked).length, 5);
  saveSelectedAura("dorado");
  assert.equal(getSelectedAura(0), "none");
  assert.equal(getSelectedAura(3), "dorado");
  const d = new Date(2026, 11, 16);
  const c1 = getDailyChallenge(d);
  const c2 = getDailyChallenge(d);
  assert.deepEqual(c1, c2);
  assert.equal(markDailyCompleted(c1.dateKey, 1500), true);
  assert.equal(isDailyCompleted(c1.dateKey), true);
});

// 8. Fase 6: Personalidad (7 personajes) y Confeti Canvas
const { CHARACTER_BARKS, pickBark, ConfettiSystem } = await import("../js/personality.js");
const { Player } = await import("../js/entities.js");
await test("Fase 6: Frases de los 7 personajes, Player.triggerBark y ConfettiSystem", () => {
  for (let i = 1; i <= 7; i++) {
    assert.ok(CHARACTER_BARKS[`char_${i}`]);
    assert.ok(pickBark(`char_${i}`, "spec", 0).length > 0);
    assert.ok(pickBark(`char_${i}`, "skill", 0).length > 0);
    assert.ok(pickBark(`char_${i}`, "win", 0).length > 0);
  }
  const confetti = new ConfettiSystem();
  confetti.burst(1152, 768, 50);
  assert.equal(confetti.active, true);
  confetti.update(0.05);
  confetti.clear();
  assert.equal(confetti.active, false);

  const p = new Player({
    id: "p1",
    name: "Pato",
    charId: "char_7",
    charConfig: { name: "Pato", frames: [[0, 0, 16, 16]] },
    animator: { draw() {} },
    x: 100,
    y: 100,
    aura: "dorado",
  });
  assert.equal(p.netState().au, "dorado");
  p.triggerEmote("👋", 2.4);
  p.triggerBark("No pisar", 2.0);
  assert.equal(p.emoteText, "👋");
});

// 9. Fase 7 + Fase 8: SoundFX diferenciado + Cacheo de gradientes + Topes FIFO
const { GameEngine, SoundFX } = await import("../js/engine.js");
await test("Fase 7 & 8: SoundFX procedural, 0 gradientes/frame y topes FIFO", () => {
  const sfx = new SoundFX();
  let calls = 0;
  sfx.tone = () => calls++;
  sfx.playCrit();
  sfx.playRelay(3);
  sfx.playMissionDone();
  sfx.playEventAlert("lluvia");
  assert.ok(calls >= 10);

  let gradCalls = 0;
  const ctxStub = new Proxy(
    {
      createRadialGradient() {
        gradCalls++;
        return { addColorStop() {} };
      },
      measureText: () => ({ width: 40 }),
    },
    {
      get: (t, p) => (p in t ? t[p] : () => {}),
      set: () => true,
    }
  );
  const engine = new GameEngine({
    canvas: { width: 1152, height: 768, getContext: () => ctxStub },
    sheet: { complete: false },
    config: { tileSize: 64, fx: { star: [[0, 0, 16, 16]] }, characters: {}, objects: {} },
    input: { releaseAll() {} },
    soundFX: sfx,
    minigames: { close() {}, active: false },
    ui: {},
  });
  for (let i = 0; i < 120; i++) {
    engine.context.spawnFX("star", i, i);
    engine.context.addFloatingText(`t${i}`, i, i, "#fff");
    engine.addPing({ x: i, y: i, color: "#fff", life: 1, maxLife: 1 });
  }
  assert.equal(engine.particles.length, engine.MAX_PARTICLES);
  assert.equal(engine.floatingTexts.length, engine.MAX_FLOATING_TEXTS);
  assert.equal(engine.pings.length, engine.MAX_PINGS);

  engine.altarTiles = [{ x: 128, y: 128, col: 2 }];
  engine.lanternTiles = [{ x: 64, y: 64 }];
  engine.level = LEVELS[0];
  engine.currentPhase = LEVELS[0].phases[0];
  engine.objects = [];
  engine.players = [];
  engine.powerups = [];
  engine.render();
  gradCalls = 0;
  for (let f = 0; f < 5; f++) engine.render();
  assert.equal(gradCalls, 0, "0 asignaciones de gradiente en frames posteriores");
});

// 10. Cinemáticas de introducción y lore por iglesia
const { CHURCH_STORIES, SPEAKER_META, StoryPlayer } = await import("../js/story.js");
await test("Cinemáticas de lore (6 iglesias + StoryPlayer avanzar/saltar)", () => {
  for (let id = 1; id <= 6; id++) {
    const s = CHURCH_STORIES[id];
    assert.ok(s && s.title && s.lines.length >= 3, `Iglesia ${id} tiene >=3 líneas de lore`);
    for (const line of s.lines) {
      assert.ok(SPEAKER_META[line.charId], `Hablante válido ${line.charId}`);
      assert.ok(line.text.length > 20, "Texto de diálogo con contenido");
    }
  }
  const overlay = makeEl("story-overlay");
  const textEl = makeEl("story-text");
  const dotsEl = makeEl("story-dots");
  let finished = 0;
  const sp = new StoryPlayer({
    overlay,
    badgeEl: makeEl(),
    titleEl: makeEl(),
    subtitleEl: makeEl(),
    speakerEl: makeEl(),
    roleEl: makeEl(),
    textEl,
    dotsEl,
    portraitCanvas: makeEl("canvas"),
    nextBtn: makeEl("button"),
    skipBtn: makeEl("button"),
    sheet: { complete: false },
    config: { characters: {} },
    soundFX: { muted: true, playSelect() {}, tone() {} },
  });
  sp.play({ id: 1, name: "Parroquia San José" }, () => finished++);
  assert.equal(sp.active, true);
  assert.equal(overlay.classList.contains("hidden"), false);
  // 1er advance completa el tipeo de línea 1; 2do advance pasa a línea 2
  sp.advance();
  assert.equal(textEl.textContent, CHURCH_STORIES[1].lines[0].text);
  sp.advance();
  assert.equal(dotsEl.textContent, `2 / ${CHURCH_STORIES[1].lines.length}`);
  // Saltar dispara onFinish y oculta overlay
  sp.finish();
  assert.equal(finished, 1);
  assert.equal(sp.active, false);
  assert.equal(overlay.classList.contains("hidden"), true);
});

console.log(`\n🎉 ${results.length}/${results.length} pruebas integrales aprobadas!\n`);
