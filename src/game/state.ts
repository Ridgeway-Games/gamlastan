import { z } from "zod";
import chapter from "../content/chapter.json";
import ui from "../content/ui.json";
import { SAVE_KEY, START_MAP_ID } from "./config";
import { getMap, hasMap, isSolid } from "./maps";
import { getScript } from "./scripts";
import type { GameState } from "./types";

export function createInitialState(): GameState {
  const map = getMap(START_MAP_ID);
  return {
    mapId: map.id,
    player: { ...map.spawn },
    wallet: chapter.wallet,
    integrity: 0,
    leverage: 0,
    objective: "",
    notes: [],
    flags: Object.fromEntries(chapter.flags.map((f) => [f, false])),
    counts: Object.fromEntries(chapter.counts.map((c) => [c, 0])),
    clues: [],
    seen: [],
    card: null,
    backed: null,
    splash: false,
    at: null,
  };
}

/** Saves only in this browser; unavailable storage never interrupts play. */
export function save(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* storage unavailable */
  }
}

const savedState = z.object({
  mapId: z.string(),
  player: z.object({ x: z.number().int(), y: z.number().int(), facing: z.enum(["up", "down", "left", "right"]) }),
  wallet: z.number().int(),
  integrity: z.number().int(),
  leverage: z.number().int(),
  objective: z.string(),
  notes: z.array(z.string()),
  flags: z.record(z.string(), z.boolean()),
  counts: z.record(z.string(), z.number().int()).default({}),
  clues: z.array(z.string()).default([]),
  seen: z.array(z.string()),
  card: z.string().nullable(),
  backed: z.number().int().nullable().default(null),
  splash: z.boolean().default(false),
  at: z.object({ id: z.string(), i: z.number().int().min(0), queue: z.array(z.string()) }).nullable().default(null),
});

/** Invalid or outdated saves safely fall back to a fresh game. */
export function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = savedState.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const state = parsed.data;
    if (!hasMap(state.mapId)) return null;
    const map = getMap(state.mapId);
    if (isSolid(map, state.player.x, state.player.y, state)) {
      if (!map.saveSpawnOnBlocked || state.player.x < 0 || state.player.y < 0 || state.player.x >= map.width || state.player.y >= map.height) return null;
      state.player = { ...map.spawn };
    }
    if (state.card !== null && !(state.card in ui.cards)) return null;
    if (state.at && state.at.i >= (getScript(state.at.id)?.steps.length ?? 0)) state.at = null;
    return state;
  } catch {
    return null;
  }
}
