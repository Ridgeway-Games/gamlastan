import { describe, expect, it } from "vitest";
import { getMap, isSolid } from "@/game/maps";
import { createInitialState, load } from "@/game/state";
import { SAVE_KEY } from "@/game/config";

describe("three-quarter alley trial", () => {
  const map = getMap("alley");
  const state = createInitialState();
  const reached = new Set<string>();
  const queue = [{ x: map.spawn.x, y: map.spawn.y }];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    const key = `${p.x},${p.y}`;
    if (reached.has(key)) continue;
    reached.add(key);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = p.x + dx!, y = p.y + dy!;
      if (!isSolid(map, x, y, state) && !reached.has(`${x},${y}`)) queue.push({ x, y });
    }
  }
  const accessible = (x: number, y: number) =>
    [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reached.has(`${x + dx!},${y + dy!}`));

  it("keeps every discovery and person reachable from the entrance", () => {
    for (const p of [...map.spots!, ...map.actors, ...map.props])
      expect(accessible(p.x, p.y), `access to ${JSON.stringify(p)}`).toBe(true);
    expect(reached.has("10,6")).toBe(true);
    expect(reached.has("10,8")).toBe(true);
  });

  it("keeps the Coat and the south exit at the end of the alley", () => {
    expect(map.actors.find(a => a.id === "coat")).toMatchObject({ x: 5, y: 30 });
    expect(map.triggers!.find(t => t.talkTo === "coat")).toMatchObject({ x: 4, y: 31, w: 2 });
    expect(reached.has("4,30")).toBe(true);
  });

  it("keeps overhead architecture walkable and layer sizes consistent", () => {
    for (const layer of [map.ground, map.objects, map.collision]) {
      expect(layer).toHaveLength(map.height);
      for (const row of layer) expect(row).toHaveLength(map.width);
    }
    for (const o of map.overheads!)
      expect(Array.from({ length: o.w }, (_, i) => reached.has(`${o.x + i},${o.y}`)).some(Boolean)).toBe(true);
  });

  it("preserves an older save if a new roof projection occupies Ek's old position", () => {
    const old = { ...createInitialState(), player: { x: 4, y: 7, facing: "down" }, wallet: 355, clues: ["matchbook"], seen: ["berg_first"] };
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    expect(load()).toMatchObject({ player: map.spawn, wallet: 355, clues: ["matchbook"], seen: ["berg_first"] });
    localStorage.clear();
  });
});