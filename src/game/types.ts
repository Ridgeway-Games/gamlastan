import type { PaletteName } from "./palette";

export type Direction = "up" | "down" | "left" | "right";
export type Action = Direction | "confirm" | "cancel" | "select";

export type GameMode = "title" | "playing" | "dialogue" | "choice" | "cutscene" | "pick" | "race" | "fade" | "card" | "splash" | "menu";

/** A character standing in a scene. */
export interface ActorDef {
  id: string;
  x: number;
  y: number;
  facing: Direction;
  sprite: string;
  /** Script ids tried in order when the player talks to them. */
  scripts: string[];
  /** Conditions for being in the scene at all. */
  requires?: string[];
  /** Hidden actors wait off-stage until a script walks them in. */
  hidden?: boolean;
}

/** A solid thing drawn on the ground that can be examined. */
export interface PropDef {
  id: string;
  x: number;
  y: number;
  /** Width in tiles (default 1). */
  w?: number;
  sprite: string;
  scripts: string[];
  /** Conditions for the prop to be present, solid and examinable. */
  requires?: string[];
  /** While these conditions hold the prop shows a clue glint. */
  clue?: string[];
}

/** Tiles that prompt a conversation when the player tries to step onto them. */
export interface TriggerDef {
  x: number;
  y: number;
  /** Width in tiles (default 1). */
  w?: number;
  /** Actor id whose scripts are tried, as if the player had talked to them. */
  talkTo?: string;
  /** Script ids tried in order when no actor is named. */
  scripts?: string[];
}

/** An unmarked place to examine: a hiding spot, or a counter to talk across. */
export interface SpotDef {
  x: number;
  y: number;
  /** Width in tiles (default 1). */
  w?: number;
  /** Script ids tried in order; when none applies the tile's own line is used. */
  scripts?: string[];
  /** Actor id addressed from here, as if the player faced them. */
  talkTo?: string;
  /** While these hold the spot glints, on maps that still give hints. */
  hint?: string[];
  /** While these hold the spot glints on every map: it carries the story. */
  clue?: string[];
}

/** A light source, in tile units. */
export interface LightDef {
  x: number;
  y: number;
  radius: number;
  flicker?: boolean;
  /** Cool daylight or warm lamplight. */
  tone?: "warm" | "cool";
}

export type ChapterWeather = "light_rain" | "heavy_rain" | "thunderstorms" | "fog";
export type ChapterSfx = "step" | "interact_object" | "interact_person" | "clue_found";

export interface MapDef {
  id: string;
  name: string;
  palette?: PaletteName;
  rain?: boolean;
  /** Weather sound layer for the scene; none when left out. */
  weather?: ChapterWeather;
  /** Name of the establishing still shown on arrival, once one is supplied. */
  splash?: string;
  width: number;
  height: number;
  spawn: { x: number; y: number; facing: Direction };
  /** A revised layout restores an old blocked position at its entrance, retaining progress. */
  saveSpawnOnBlocked?: boolean;
  ground: number[][];
  objects: number[][];
  collision: number[][];
  /** Non-solid architectural details drawn in front of the people beneath them. */
  overheads?: { x: number; y: number; w: number; kind: "arch" | "washing" }[];
  actors: ActorDef[];
  props: PropDef[];
  lights: LightDef[];
  triggers?: TriggerDef[];
  spots?: SpotDef[];
  /** Early scenes glint on optional finds too; later scenes only on vital ones. */
  hints?: boolean;
  /** Script run when the faced tile has this object or ground id. */
  examine: { objects: Record<string, string>; ground: Record<string, string> };
  /** Script ids tried in order when the scene starts or is restored. */
  onEnter: string[];
}

/** Changes applied the moment a script reaches them. */
export interface Effects {
  wallet?: number;
  integrity?: number;
  leverage?: number;
  flag?: string;
  flags?: string[];
  /** Name of a hidden counter from chapter.json to raise by one. */
  count?: string;
  /** Id of a notebook clue from src/content/clues.json. */
  clue?: string;
  objective?: string;
  note?: string;
  /** Trap number of the dog Ek has backed in the next race. */
  back?: number;
}

/** One script id, or several tried in order. */
export type RunRef = string | string[];

/** The player picks clues from the notebook; a matching set runs its script. */
export interface PickDef {
  prompt: string;
  /** How many clues to pick (default 1). */
  count?: number;
  answers: { clues: string[]; run: RunRef }[];
  /** Script for any other pick. */
  wrong: string;
}

export type Step =
  | { say: string; who?: string }
  | { do: Effects }
  | { choice: ChoiceOption[] }
  | { run: RunRef }
  /** Runs every listed script that applies, one after another. */
  | { runAll: string[] }
  /** Plays a race from src/content/races.json, then carries on. */
  | { race: string }
  | { pick: PickDef }
  | { walk: { actor: string; x: number; y: number } }
  | { face: { actor: string; dir: Direction } }
  | { wait: number }
  | { scene: string }
  | { card: string };

/** Options whose conditions fail are not offered. */
export interface ChoiceOption {
  label: string;
  run: RunRef;
  requires?: string[];
}

export interface ScriptDef {
  /** Runs a single time per save. */
  once?: boolean;
  /** Flags ("x", "!x"), clues ("clue:x", "!clue:x") and comparisons ("integrity>=1", "clues>=2"). */
  requires?: string[];
  steps: Step[];
}

/** The whole persistent game state. Must stay JSON-serialisable. */
export interface GameState {
  mapId: string;
  player: { x: number; y: number; facing: Direction };
  wallet: number;
  integrity: number;
  leverage: number;
  objective: string;
  notes: string[];
  flags: Record<string, boolean>;
  /** Hidden counters, never shown during play. */
  counts: Record<string, number>;
  /** Ids of notebook clues, in the order found. */
  clues: string[];
  /** Ids of once-only scripts that have finished. */
  seen: string[];
  /** Id of the card being shown, if the scene ended on one. */
  card: string | null;
  /** Trap number of the dog backed for the next race, if any. */
  backed: number | null;
  /** An arrival still awaiting A; reloads must not start its opening script. */
  splash: boolean;
  /** The script step being shown, so a reload carries on from the same line. */
  at: { id: string; i: number; queue: string[] } | null;
}
