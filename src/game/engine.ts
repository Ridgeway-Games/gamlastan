import ui from "../content/ui.json";
import { playSfx } from "./audio";
import { ACTOR_MOVE_DURATION_MS, FADE_MS, MOVE_DURATION_MS, TEXT_SPEED_CPS, TILE_SIZE, TOAST_MS } from "./config";
import { meets } from "./flags";
import { Input } from "./input";
import { getMap, hasMap, isSolid, mapIds, propAt, triggerAt } from "./maps";
import { getPalette, PALETTE_NAMES, type PaletteName } from "./palette";
import { renderBlank, renderTitle, renderWorld, type ActorView } from "./render";
import { getScript } from "./scripts";
import { clearSave, createInitialState, load, save } from "./state";
import { paginate } from "./text";
import type { Action, ActorDef, Direction, Effects, GameMode, GameState, ScriptDef, TriggerDef } from "./types";

const DELTA: Record<Direction, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};
const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };
const cards = ui.cards as Record<string, { next?: string }>;

/** What the React UI needs to draw overlays. Hidden values never appear here. */
export interface UiSnapshot {
  mode: GameMode;
  /** The mode underneath an open menu. */
  scene: GameMode;
  paletteName: PaletteName;
  speaker: string;
  text: string;
  textDone: boolean;
  hasMore: boolean;
  choices: string[];
  choiceCursor: number;
  wallet: number;
  objective: string;
  notes: string[];
  toast: string | null;
  card: string | null;
}

/** Only the debug panel reads this. */
export interface DebugInfo {
  mapId: string;
  wallet: number;
  integrity: number;
  leverage: number;
  flags: Record<string, boolean>;
  seen: string[];
  scenes: string[];
}

interface Actor {
  def: ActorDef;
  x: number;
  y: number;
  facing: Direction;
  visible: boolean;
  fromX: number;
  fromY: number;
  /** Progress through the current step, or null when standing. */
  t: number | null;
}

interface ScriptRun {
  id: string;
  def: ScriptDef;
  i: number;
}

export class Engine {
  readonly input = new Input();
  state: GameState = createInitialState();
  mode: GameMode = "title";
  private move: { fromX: number; fromY: number; t: number } | null = null;
  private actors: Actor[] = [];
  private run: ScriptRun | null = null;
  private pages: string[] = [];
  private pageIdx = 0;
  private chars = 0;
  private speaker = "";
  private choice: { options: { label: string; run: string }[]; cursor: number } | null = null;
  private walk: { actor: Actor; x: number; y: number } | null = null;
  private wait = 0;
  private fade = 0;
  private fadeThen: (() => void) | null = null;
  private toast: { text: string; ms: number } | null = null;
  private paletteOverride: PaletteName | null = null;
  private listeners = new Set<(s: UiSnapshot) => void>();
  private lastSnapKey = "";
  private savedKey = "";
  /** A trigger waits for the direction to be let go before prompting again. */
  private triggerLatch = false;
  private resumeMode: GameMode = "playing";
  private menuActionHandler: ((action: Action) => boolean) | null = null;

  constructor() {
    this.input.onDevKey("KeyP", () => this.cyclePalette());
  }

  /** The React menu consumes navigation while the engine remains paused. */
  setMenuActionHandler(handler: ((action: Action) => boolean) | null): void {
    this.menuActionHandler = handler;
  }

  restore(): void {
    const saved = load();
    if (saved) this.state = saved;
    this.emit();
  }

  persist(): void {
    if (this.mode !== "title") save(this.state);
  }

  toggleMenu(): void {
    if (this.mode === "menu") this.mode = this.resumeMode;
    else {
      this.resumeMode = this.mode;
      this.mode = "menu";
    }
    this.emit();
  }

  get map() {
    return getMap(this.state.mapId);
  }

  get paletteName(): PaletteName {
    return this.paletteOverride ?? this.map.palette ?? "day";
  }

  subscribe(fn: (s: UiSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  /** Dev: cycle palettes to preview them. */
  cyclePalette(): void {
    const i = PALETTE_NAMES.indexOf(this.paletteName);
    this.paletteOverride = PALETTE_NAMES[(i + 1) % PALETTE_NAMES.length] ?? "day";
  }

  // ---- Scenes ----

  /** Leaves the title screen, continuing from the save if there is one. */
  private begin(): void {
    if (this.state.card) this.mode = "card";
    else this.enterScene();
  }

  /** Places the cast and runs the scene's opening script, if one applies. */
  private enterScene(): void {
    this.run = null;
    this.pages = [];
    this.choice = null;
    this.walk = null;
    this.wait = 0;
    this.move = null;
    this.actors = this.map.actors
      .filter((def) => meets(this.state, def.requires))
      .map((def) => ({ def, x: def.x, y: def.y, facing: def.facing, visible: !def.hidden, fromX: def.x, fromY: def.y, t: null }));
    this.mode = "playing";
    const id = this.pickScript(this.map.onEnter);
    if (id) this.startScript(id);
  }

  private gotoScene(id: string): void {
    if (!hasMap(id)) return;
    const map = getMap(id);
    this.state.mapId = map.id;
    this.state.player = { ...map.spawn };
    this.state.card = null;
    this.paletteOverride = null;
    this.enterScene();
  }

  /** Debug: jump straight to a scene. */
  jumpToScene(id: string): void {
    this.fade = 0;
    this.fadeThen = null;
    this.gotoScene(id);
    this.emit();
  }

  /** Wipes the save and returns to the title screen. */
  restart(): void {
    clearSave();
    this.state = createInitialState();
    this.savedKey = "";
    this.actors = [];
    this.run = null;
    this.pages = [];
    this.choice = null;
    this.walk = null;
    this.toast = null;
    this.fade = 0;
    this.fadeThen = null;
    this.paletteOverride = null;
    this.mode = "title";
    this.emit();
  }

  debugInfo(): DebugInfo {
    const s = this.state;
    return {
      mapId: s.mapId, wallet: s.wallet, integrity: s.integrity, leverage: s.leverage,
      flags: { ...s.flags }, seen: [...s.seen], scenes: mapIds(),
    };
  }

  // ---- Scripts ----

  /** First script in the list that exists, has not been used up and whose conditions hold. */
  pickScript(ids: string[]): string | undefined {
    return ids.find((id) => {
      const def = getScript(id);
      if (!def) return false;
      if (def.once && this.state.seen.includes(id)) return false;
      return meets(this.state, def.requires);
    });
  }

  private startScript(id: string): void {
    const def = getScript(id);
    if (!def) {
      this.run = null;
      this.mode = "playing";
      return;
    }
    this.run = { id, def, i: 0 };
    this.step();
  }

  /** Once-only scripts are used up when they finish or hand over to another script. */
  private markSeen(): void {
    const run = this.run;
    if (run?.def.once && !this.state.seen.includes(run.id)) this.state.seen.push(run.id);
  }

  /** Runs steps until one needs the player or time to pass. */
  private step(): void {
    while (this.run) {
      const s = this.run.def.steps[this.run.i];
      if (!s) {
        this.markSeen();
        this.run = null;
        this.mode = "playing";
        return;
      }
      this.run.i++;
      if ("say" in s) {
        this.pages = paginate(s.say);
        this.pageIdx = 0;
        this.chars = 0;
        this.speaker = s.who ?? "";
        this.mode = "dialogue";
        return;
      }
      if ("do" in s) this.applyEffects(s.do);
      else if ("choice" in s) {
        this.choice = { options: s.choice, cursor: 0 };
        this.mode = "choice";
        return;
      } else if ("run" in s) {
        this.markSeen();
        this.startScript(s.run);
        return;
      } else if ("face" in s) {
        if (s.face.actor === "player") this.state.player.facing = s.face.dir;
        else {
          const a = this.actors.find((x) => x.def.id === s.face.actor);
          if (a) a.facing = s.face.dir;
        }
      } else if ("walk" in s) {
        const a = this.actors.find((x) => x.def.id === s.walk.actor);
        if (!a) continue;
        a.visible = true;
        this.walk = { actor: a, x: s.walk.x, y: s.walk.y };
        this.mode = "cutscene";
        return;
      } else if ("wait" in s) {
        this.wait = s.wait;
        this.mode = "cutscene";
        return;
      } else if ("card" in s) {
        const card = s.card;
        this.markSeen();
        this.run = null;
        this.fadeOut(() => {
          this.state.card = card;
          this.mode = "card";
        });
        return;
      } else if ("scene" in s) {
        const scene = s.scene;
        this.markSeen();
        this.run = null;
        this.fadeOut(() => this.gotoScene(scene));
        return;
      }
    }
  }

  private fadeOut(then: () => void): void {
    this.fade = 0;
    this.fadeThen = then;
    this.mode = "fade";
  }

  private applyEffects(e: Effects): void {
    const s = this.state;
    if (e.wallet) s.wallet += e.wallet;
    if (e.integrity) s.integrity += e.integrity;
    if (e.leverage) s.leverage += e.leverage;
    if (e.flag) s.flags[e.flag] = true;
    if (e.note && !s.notes.includes(e.note)) s.notes.push(e.note);
    if (e.objective && e.objective !== s.objective) {
      s.objective = e.objective;
      this.toast = { text: e.objective, ms: TOAST_MS };
    }
  }

  // ---- Update ----

  update(dt: number): void {
    const actions = this.input.consume();
    if (actions.includes("select") && this.mode !== "fade") {
      this.toggleMenu();
      return;
    }
    if (this.mode === "menu") {
      let cancelHandled = false;
      for (const action of actions) {
        const handled = this.menuActionHandler?.(action) ?? false;
        if (action === "cancel" && handled) cancelHandled = true;
      }
      if (actions.includes("cancel") && !cancelHandled) this.toggleMenu();
      return;
    }
    const confirm = actions.includes("confirm");
    if (this.toast && this.mode !== "title") {
      this.toast.ms -= dt;
      if (this.toast.ms <= 0) this.toast = null;
    }
    if (this.mode !== "fade" && this.fade > 0) this.fade = Math.max(0, this.fade - dt / FADE_MS);

    if (this.mode === "title") {
      if (confirm) this.begin();
    } else if (this.mode === "playing") this.updatePlaying(dt, actions);
    else if (this.mode === "dialogue") this.updateDialogue(dt, confirm, actions.includes("cancel"));
    else if (this.mode === "choice") this.updateChoice(actions);
    else if (this.mode === "cutscene") this.updateCutscene(dt);
    else if (this.mode === "fade") {
      this.fade += dt / FADE_MS;
      if (this.fade >= 1) {
        this.fade = 1;
        const then = this.fadeThen;
        this.fadeThen = null;
        then?.();
      }
    } else if (this.mode === "card" && confirm) {
      const next = cards[this.state.card ?? ""]?.next;
      if (next === "restart") this.restart();
      else if (next) this.gotoScene(next);
    }
    this.emit();
  }

  private blocked(x: number, y: number): boolean {
    return isSolid(this.map, x, y, this.state) || this.actors.some((a) => a.visible && a.x === x && a.y === y);
  }

  private updatePlaying(dt: number, actions: Action[]): void {
    const p = this.state.player;
    if (this.move) {
      this.move.t += dt / MOVE_DURATION_MS;
      if (this.move.t >= 1) this.move = null;
      else return;
    }
    if (actions.includes("confirm")) {
      this.interact();
      return;
    }
    const tapped = actions.filter((a): a is Direction => a in DELTA).pop();
    const dir = this.input.heldDirection() ?? tapped;
    if (!dir) {
      this.triggerLatch = false;
      return;
    }
    p.facing = dir;
    const [dx, dy] = DELTA[dir];
    const trigger = triggerAt(this.map, p.x + dx, p.y + dy);
    if (trigger && !this.triggerLatch && this.fireTrigger(trigger)) return;
    if (!this.blocked(p.x + dx, p.y + dy)) {
      this.move = { fromX: p.x, fromY: p.y, t: 0 };
      p.x += dx;
      p.y += dy;
    }
  }

  /** Stepping towards a trigger prompts its conversation; the player stays put when one starts. */
  private fireTrigger(trigger: TriggerDef): boolean {
    const actor = trigger.talkTo ? this.actors.find((a) => a.visible && a.def.id === trigger.talkTo) : undefined;
    const id = this.pickScript(actor?.def.scripts ?? trigger.scripts ?? []);
    if (!id) return false;
    if (actor) {
      const p = this.state.player;
      const dx = actor.x - p.x, dy = actor.y - p.y;
      p.facing = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
      actor.facing = OPPOSITE[p.facing];
    }
    this.triggerLatch = true;
    playSfx("talk");
    this.startScript(id);
    return true;
  }

  /** Talk to or examine whatever the player is facing. */
  private interact(): void {
    const p = this.state.player;
    const map = this.map;
    const [dx, dy] = DELTA[p.facing];
    const tx = p.x + dx, ty = p.y + dy;
    const actor = this.actors.find((a) => a.visible && a.x === tx && a.y === ty);
    let ids: string[] = [];
    if (actor) ids = actor.def.scripts;
    else {
      const prop = propAt(map, tx, ty, this.state);
      if (prop) ids = prop.scripts;
      else {
        const object = map.objects[ty]?.[tx] ?? 0;
        const ground = map.ground[ty]?.[tx] ?? -1;
        const id = (object ? map.examine.objects[String(object)] : undefined) ?? map.examine.ground[String(ground)];
        if (id) ids = [id];
      }
    }
    const id = this.pickScript(ids);
    if (!id) return;
    if (actor) actor.facing = OPPOSITE[p.facing];
    playSfx("talk");
    this.startScript(id);
  }

  private updateDialogue(dt: number, confirm: boolean, cancel: boolean): void {
    const page = this.pages[this.pageIdx] ?? "";
    this.chars = Math.min(page.length, this.chars + (dt / 1000) * TEXT_SPEED_CPS);
    if (this.chars < page.length) {
      // A or B fast-forwards the typewriter.
      if (confirm || cancel) this.chars = page.length;
      return;
    }
    if (!confirm) return;
    if (this.pageIdx < this.pages.length - 1) {
      this.pageIdx++;
      this.chars = 0;
      return;
    }
    this.pages = [];
    this.step();
  }

  private updateChoice(actions: Action[]): void {
    const c = this.choice;
    if (!c) {
      this.step();
      return;
    }
    const n = c.options.length;
    for (const a of actions) {
      if (a === "up" || a === "left") c.cursor = (c.cursor + n - 1) % n;
      else if (a === "down" || a === "right") c.cursor = (c.cursor + 1) % n;
    }
    if (!actions.includes("confirm")) return;
    const picked = c.options[c.cursor];
    this.choice = null;
    this.markSeen();
    if (picked) this.startScript(picked.run);
    else this.step();
  }

  private updateCutscene(dt: number): void {
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.step();
      return;
    }
    const w = this.walk;
    if (!w) {
      this.step();
      return;
    }
    const a = w.actor;
    if (a.t !== null) {
      a.t += dt / ACTOR_MOVE_DURATION_MS;
      if (a.t < 1) return;
      a.t = null;
    }
    const p = this.state.player;
    const dir: Direction | null = a.y !== w.y ? (w.y < a.y ? "up" : "down") : a.x !== w.x ? (w.x < a.x ? "left" : "right") : null;
    if (dir) {
      a.facing = dir;
      const [dx, dy] = DELTA[dir];
      const nx = a.x + dx, ny = a.y + dy;
      if (!this.blocked(nx, ny) && !(p.x === nx && p.y === ny)) {
        a.fromX = a.x;
        a.fromY = a.y;
        a.x = nx;
        a.y = ny;
        a.t = 0;
        return;
      }
    }
    this.walk = null;
    this.step();
  }

  // ---- Output ----

  snapshot(): UiSnapshot {
    const page = this.pages[this.pageIdx] ?? "";
    const chars = Math.floor(this.chars);
    const next = this.run?.def.steps[this.run.i];
    const s = this.state;
    return {
      mode: this.mode,
      scene: this.mode === "menu" ? this.resumeMode : this.mode,
      paletteName: this.paletteName,
      speaker: this.speaker,
      text: page.slice(0, chars),
      textDone: chars >= page.length,
      hasMore: this.pageIdx < this.pages.length - 1 || (next !== undefined && ("say" in next || "choice" in next)),
      choices: this.choice?.options.map((o) => o.label) ?? [],
      choiceCursor: this.choice?.cursor ?? 0,
      wallet: s.wallet,
      objective: s.objective,
      notes: [...s.notes],
      toast: this.toast?.text ?? null,
      card: s.card,
    };
  }

  private emit(): void {
    const stateKey = JSON.stringify(this.state);
    if (stateKey !== this.savedKey && this.mode !== "title") {
      this.savedKey = stateKey;
      this.persist();
    }
    const s = this.snapshot();
    const key = JSON.stringify(s);
    if (key === this.lastSnapKey) return;
    this.lastSnapKey = key;
    for (const l of this.listeners) l(s);
  }

  render(ctx: CanvasRenderingContext2D, time: number): void {
    const pal = getPalette(this.paletteName);
    const shown = this.mode === "menu" ? this.resumeMode : this.mode;
    if (shown === "title") return renderTitle(ctx, pal, time);
    if (shown === "card") return renderBlank(ctx, pal);
    const p = this.state.player;
    let px = p.x * TILE_SIZE, py = p.y * TILE_SIZE;
    if (this.move) {
      const t = this.move.t;
      px = (this.move.fromX + (p.x - this.move.fromX) * t) * TILE_SIZE;
      py = (this.move.fromY + (p.y - this.move.fromY) * t) * TILE_SIZE;
    }
    const actors: ActorView[] = this.actors.filter((a) => a.visible).map((a) => {
      const t = a.t ?? 1;
      return {
        sprite: a.def.sprite,
        px: (a.fromX + (a.x - a.fromX) * t) * TILE_SIZE,
        py: (a.fromY + (a.y - a.fromY) * t) * TILE_SIZE,
        facing: a.facing,
        stepping: a.t !== null && Math.floor(a.t * 4) % 2 === 1,
      };
    });
    actors.push({
      sprite: "ek", px, py, facing: p.facing,
      stepping: this.move !== null && Math.floor(this.move.t * 4) % 2 === 1,
    });
    const visibleProps = this.map.props.filter((prop) => meets(this.state, prop.requires)).map((prop) => prop.id);
    const clues = this.map.props.filter((prop) => visibleProps.includes(prop.id) && prop.clue && meets(this.state, prop.clue)).map((prop) => prop.id);
    renderWorld(ctx, { map: this.map, pal, camPx: px, camPy: py, actors, visibleProps, clues, time, fade: this.fade });
  }

  /** Starts the animation loop; returns a stop function. */
  start(ctx: CanvasRenderingContext2D): () => void {
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      this.update(dt);
      this.render(ctx, now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }
}
