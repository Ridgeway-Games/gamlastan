import { meets, type ConditionState } from "./flags";
import type { MapDef, PropDef, SpotDef, TriggerDef } from "./types";

// Every JSON file in src/content/maps is registered by its "id".
const modules = import.meta.glob<MapDef>("../content/maps/*.json", {
  eager: true,
  import: "default",
});

const maps: Record<string, MapDef> = {};
for (const m of Object.values(modules)) maps[m.id] = m;

type PropState = ConditionState;

export function hasMap(id: string): boolean {
  return id in maps;
}

export function mapIds(): string[] {
  return Object.keys(maps);
}

export function getMap(id: string): MapDef {
  const m = maps[id];
  if (!m) throw new Error(`Unknown map: ${id}`);
  return m;
}

export function propAt(map: MapDef, x: number, y: number, state: PropState): PropDef | undefined {
  return map.props.find((p) => meets(state, p.requires) && p.y === y && x >= p.x && x < p.x + (p.w ?? 1));
}

export function triggerAt(map: MapDef, x: number, y: number): TriggerDef | undefined {
  return map.triggers?.find((t) => t.y === y && x >= t.x && x < t.x + (t.w ?? 1));
}

export function spotAt(map: MapDef, x: number, y: number): SpotDef | undefined {
  return map.spots?.find((s) => s.y === y && x >= s.x && x < s.x + (s.w ?? 1));
}

/** Walls, map edges and visible props. Characters are checked by the engine. */
export function isSolid(map: MapDef, x: number, y: number, state: PropState): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  if ((map.collision[y]?.[x] ?? 1) !== 0) return true;
  return propAt(map, x, y, state) !== undefined;
}
