import type { PaletteName } from "./palette";

export type Direction = "up" | "down" | "left" | "right";
export type Action = Direction | "confirm" | "cancel" | "select";

export type GameMode = "title" | "playing" | "dialogue" | "choice" | "cutscene" | "fade" | "card" | "menu";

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

/** A light source, in tile units. */
export interface LightDef {
  x: number;
  y: number;
  radius: number;
  flicker?: boolean;
  /** Cool daylight or warm lamplight. */
  tone?: "warm" | "cool";
}

export interface MapDef {
  id: string;
  name: string;
  palette?: PaletteName;
  rain?: boolean;
  width: number;
  height: number;
  spawn: { x: number; y: number; facing: Direction };
  ground: number[][];
  objects: number[][];
  collision: number[][];
  actors: ActorDef[];
  props: PropDef[];
  lights: LightDef[];
  triggers?: TriggerDef[];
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
  objective?: string;
  note?: string;
}

export type Step =
  | { say: string; who?: string }
  | { do: Effects }
  | { choice: { label: string; run: string }[] }
  | { run: string }
  | { walk: { actor: string; x: number; y: number } }
  | { face: { actor: string; dir: Direction } }
  | { wait: number }
  | { scene: string }
  | { card: string };

export interface ScriptDef {
  /** Runs a single time per save. */
  once?: boolean;
  /** Flags ("x", "!x") and comparisons ("integrity>=1"). */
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
  /** Ids of once-only scripts that have finished. */
  seen: string[];
  /** Id of the card being shown, if the scene ended on one. */
  card: string | null;
}
