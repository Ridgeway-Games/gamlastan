import { beforeEach, describe, expect, it } from "vitest";
import { Engine } from "@/game/engine";
import { load } from "@/game/state";
import { getStill } from "@/game/stills";
import type { Direction } from "@/game/types";

beforeEach(() => localStorage.clear());

const tick = (e: Engine, ms: number) => {
  for (let i = 0; i < ms / 50; i++) e.update(50);
};
const press = (e: Engine, action: "confirm" | "cancel" | "down" | "up" | "left" | "right" | "select") => {
  e.input.press(action);
  e.update(50);
  if (action === "down" || action === "up" || action === "left" || action === "right") e.input.release(action);
};
const talk = (e: Engine) => {
  for (let i = 0; i < 200 && e.mode === "dialogue"; i++) press(e, "confirm");
};
const start = () => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  if (e.mode === "splash") press(e, "confirm");
  return e;
};

/** Plays scene 1, chooses a branch and continues from its card into the flat. */
const enterFlat = (branch: "kept" | "bribe") => {
  const e = start();
  talk(e);
  e.state.player = { x: 4, y: 23, facing: "down" };
  press(e, "confirm");
  talk(e);
  press(e, "confirm");
  talk(e);
  e.state.player = { x: 5, y: 29, facing: "down" };
  press(e, "confirm");
  talk(e);
  if (branch === "bribe") press(e, "down");
  press(e, "confirm");
  talk(e);
  tick(e, 1500);
  expect(e.mode).toBe("card");
  press(e, "confirm");
  expect(e.state.mapId).toBe("flat");
  if (e.mode === "splash") press(e, "confirm");
  return e;
};

const face = (e: Engine, x: number, y: number, facing: Direction) => {
  e.state.player = { x, y, facing };
  press(e, "confirm");
};

const readRent = (e: Engine) => {
  face(e, 4, 4, "up");
  talk(e);
  expect(e.state.seen).toContain("flat_rent");
};

describe("Scene 2: Ek’s flat", () => {
  it("continues from the alley card into a grey morning interior without replaying the alley", () => {
    const e = enterFlat("kept");
    expect(e.mode).toBe("playing");
    expect(e.paletteName).toBe("dawn");
    expect(e.state.wallet).toBe(340);
    expect(e.state.seen.filter((id) => id === "alley_intro")).toHaveLength(1);
    expect(e.state.flags["keptLedger"]).toBe(true);
  });

  it("shows the supplied still before the flat and continues on A", () => {
    const e = start();
    e.jumpToScene("flat");
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("flat_motion"));
    expect(e.snapshot().splash?.url).toMatch(/flat_motion\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    press(e, "cancel");
    tick(e, 1000);
    expect(e.mode).toBe("splash");
    expect(JSON.stringify(e.state)).toBe(before);
    press(e, "confirm");
    expect(e.mode).not.toBe("splash");
    expect(e.state.mapId).toBe("flat");
  });

  it("keeps the page locked until Berg’s call, then sets the Lyktan objective", () => {
    const e = enterFlat("kept");
    readRent(e);
    face(e, 4, 4, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["pageRead"]).toBe(false);

    face(e, 6, 1, "up");
    talk(e);
    expect(e.state.flags["phoneAnswered"]).toBe(true);
    expect(e.state.seen).toContain("flat_phone");

    face(e, 4, 4, "up");
    talk(e);
    tick(e, 1500);
    expect(e.state.flags["pageRead"]).toBe(true);
    expect(e.state.objective).toBe("Find A.L. at Lyktan");
    expect(e.state.wallet).toBe(340);
    expect(e.state.card).toBeNull();
    face(e, 8, 1, "up");
    press(e, "confirm");
    tick(e, 1500);
    expect(e.state.card).toBe("flat_end");
  });

  it("pays 2,000 kr on the bribe route and requires the envelope before the page", () => {
    const e = enterFlat("bribe");
    talk(e);
    expect(e.state.wallet).toBe(2340);
    expect(e.state.flags["envelopePaid"]).toBe(true);

    readRent(e);
    face(e, 4, 4, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["pageRead"]).toBe(false);

    face(e, 8, 2, "up");
    talk(e);
    expect(e.state.flags["envelopeRead"]).toBe(true);
    face(e, 4, 4, "up");
    talk(e);
    tick(e, 1500);
    expect(e.state.objective).toBe("Visit Lyktan. Then Köpmantorget at noon");
    expect(e.state.wallet).toBe(2340);
    expect(e.state.card).toBeNull();
    face(e, 8, 1, "up");
    press(e, "confirm");
    tick(e, 1500);
    expect(e.state.card).toBe("flat_end");
  });

  it("lets Ek walk from the spawn to the envelope without crossing furniture", () => {
    const e = enterFlat("bribe");
    talk(e);
    press(e, "right");
    tick(e, 300);
    expect(e.state.player).toMatchObject({ x: 8, y: 2 });
    press(e, "up");
    press(e, "confirm");
    expect(e.mode).toBe("dialogue");
    expect(e.snapshot().speaker).toBe("NOTE");
  });

  it("never pays the envelope twice when reloading during its arrival", () => {
    const e = enterFlat("bribe");
    for (let i = 0; i < 20 && !e.state.flags["envelopePaid"]; i++) press(e, "confirm");
    expect(e.state.wallet).toBe(2340);
    expect(load()?.wallet).toBe(2340);

    const again = start();
    expect(again.state.mapId).toBe("flat");
    expect(again.state.wallet).toBe(2340);
    talk(again);
    expect(again.state.wallet).toBe(2340);
  });

  it("keeps the hallway door waiting on the page", () => {
    const e = enterFlat("kept");
    face(e, 8, 1, "up");
    press(e, "confirm");
    expect(e.mode).toBe("dialogue");
    expect(e.snapshot().speaker).toBe("EK");
    talk(e);
    expect(e.state.flags["pageRead"]).toBe(false);
    expect(e.state.mapId).toBe("flat");
  });

  it("restores the scene 2 card after a reload", () => {
    const e = enterFlat("kept");
    readRent(e);
    face(e, 6, 1, "up");
    talk(e);
    face(e, 4, 4, "up");
    talk(e);
    face(e, 8, 1, "up");
    press(e, "confirm");
    tick(e, 1500);
    const again = start();
    expect(again.mode).toBe("card");
    expect(again.state.card).toBe("flat_end");
    expect(again.state.objective).toBe("Find A.L. at Lyktan");
  });
});
