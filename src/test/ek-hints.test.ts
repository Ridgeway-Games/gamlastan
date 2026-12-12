import { beforeEach, describe, expect, it } from "vitest";
import { SAVE_KEY } from "@/game/config";
import { Engine } from "@/game/engine";
import { load } from "@/game/state";
import type { Direction } from "@/game/types";

beforeEach(() => localStorage.clear());

const press = (e: Engine, action: "confirm" | "down") => {
  e.input.press(action);
  e.update(50);
  if (action === "down") e.input.release(action);
};
const talk = (e: Engine) => {
  for (let i = 0; i < 200 && e.mode === "dialogue"; i++) press(e, "confirm");
};
const tick = (e: Engine, ms: number) => {
  for (let i = 0; i < ms / 50; i++) e.update(50);
};
const face = (e: Engine, x: number, y: number, facing: Direction) => {
  e.state.player = { x, y, facing };
  press(e, "confirm");
};
const start = () => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  talk(e);
  return e;
};
const seen = (e: Engine) => e.debugInfo().counts["ekHintsSeen"];

describe("quiet moments about Ek", () => {
  it("walking past the lit shop window prompts Ek once", () => {
    const e = start();
    expect(seen(e)).toBe(0);
    e.state.player = { x: 4, y: 9, facing: "down" };
    press(e, "down");
    expect(e.snapshot().speaker).toBe("EK");
    talk(e);
    expect(seen(e)).toBe(1);
    expect(e.state.player).toMatchObject({ x: 4, y: 9 });
    tick(e, 100);
    press(e, "down");
    expect(e.mode).toBe("playing");
    expect(e.state.player.y).toBe(10);
    expect(seen(e)).toBe(1);
  });

  it("the barkeep greets Ek from his doorway once, unasked", () => {
    const e = start();
    e.state.player = { x: 4, y: 17, facing: "down" };
    press(e, "down");
    expect(e.snapshot().speaker).toBe("BARKEEP");
    talk(e);
    expect(seen(e)).toBe(1);
    face(e, 3, 17, "left");
    expect(e.snapshot().speaker).toBe("BARKEEP");
    talk(e);
    expect(seen(e)).toBe(1);
  });

  it("the constable's line counts the first time only", () => {
    const e = start();
    face(e, 5, 2, "right");
    expect(e.snapshot().speaker).toBe("CONSTABLE");
    talk(e);
    face(e, 5, 2, "right");
    talk(e);
    expect(seen(e)).toBe(1);
  });

  it("Ek's coat holds the landlord's note, then the slip", () => {
    const e = start();
    e.jumpToScene("flat");
    talk(e);
    face(e, 7, 3, "right");
    press(e, "confirm");
    press(e, "confirm");
    expect(e.snapshot().speaker).toBe("NOTE");
    talk(e);
    expect(seen(e)).toBe(2);
    expect(e.state.seen).toEqual(expect.arrayContaining(["coat_pockets", "betting_slip"]));
    face(e, 7, 3, "right");
    talk(e);
    expect(seen(e)).toBe(2);
  });

  it("keeps the count hidden, saved, and safe for older saves", () => {
    const e = start();
    face(e, 5, 2, "right");
    talk(e);
    expect(JSON.stringify(e.snapshot())).not.toMatch(/ekHintsSeen|counts/);
    expect(load()?.counts["ekHintsSeen"]).toBe(1);
    const { counts: _counts, ...old } = e.state;
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    expect(load()?.counts).toEqual({});
  });
});
