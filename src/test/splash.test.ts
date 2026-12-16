import { beforeEach, describe, expect, it } from "vitest";
import { Engine } from "@/game/engine";
import { load } from "@/game/state";
import { getStill } from "@/game/stills";
import type { Action } from "@/game/types";

beforeEach(() => localStorage.clear());

const press = (e: Engine, action: Action) => {
  e.input.press(action);
  e.update(50);
  e.input.release(action);
};
const start = () => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  return e;
};

describe("alley establishing still", () => {
  it("shows the supplied image and pauses movement and opening effects until A", () => {
    const e = start();
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("alley_motion"));
    expect(e.snapshot().splash?.url).toMatch(/alley\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    press(e, "cancel");
    for (let i = 0; i < 200; i++) e.update(50);
    expect(e.mode).toBe("splash");
    expect(JSON.stringify(e.state)).toBe(before);
    expect(e.state.at).toBeNull();
    press(e, "confirm");
    expect(e.mode).toBe("dialogue");
    expect(e.state.at?.id).toBe("alley_intro");
    expect(e.snapshot().splash).toBeNull();
  });

  it("restores an undismissed splash without starting the intro", () => {
    const e = start();
    expect(load()?.splash).toBe(true);
    const again = start();
    expect(again.mode).toBe("splash");
    expect(again.state).toEqual(e.state);
    press(again, "confirm");
    expect(again.mode).toBe("dialogue");
    expect(load()?.splash).toBe(false);
  });

  it("shows the image again on returning to the alley, without repeating the first intro", () => {
    const e = start();
    press(e, "confirm");
    for (let i = 0; i < 200 && e.mode === "dialogue"; i++) press(e, "confirm");
    const seen = [...e.state.seen];
    e.jumpToScene("flat");
    expect(e.mode).toBe("splash");
    press(e, "confirm");
    e.jumpToScene("alley");
    expect(e.mode).toBe("splash");
    expect(e.state.seen).toEqual(seen);
    press(e, "confirm");
    expect(e.state.at?.id).not.toBe("alley_intro");
    expect(e.state.seen.filter(id => id === "alley_intro")).toHaveLength(1);
  });

  it("resumes saved dialogue without inserting a new splash", () => {
    const e = start();
    press(e, "confirm");
    const at = e.state.at;
    const again = start();
    expect(again.mode).toBe("dialogue");
    expect(again.state.at).toEqual(at);
  });

  it("keeps the splash underneath a paused notebook and resumes it on close", () => {
    const e = start();
    press(e, "select");
    expect(e.mode).toBe("menu");
    expect(e.snapshot().scene).toBe("splash");
    press(e, "confirm");
    expect(e.state.at).toBeNull();
    press(e, "select");
    expect(e.mode).toBe("splash");
    press(e, "confirm");
    expect(e.mode).toBe("dialogue");
  });
});
describe("bar establishing still", () => {
  it("shows the supplied GIF before Källaren Lyktan and dismisses on A", () => {
    const e = start();
    e.jumpToScene("lyktan");
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("lyktan_motion"));
    expect(e.snapshot().splash?.url).toMatch(/lyktan_motion\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    expect(e.mode).toBe("splash");
    expect(JSON.stringify(e.state)).toBe(before);
    press(e, "confirm");
    expect(e.snapshot().splash).toBeNull();
    expect(e.mode).not.toBe("splash");
  });
});

describe("track establishing still", () => {
  it("shows the supplied GIF before Betongvallen, saves it and dismisses on A", () => {
    const e = start();
    e.jumpToScene("track");
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("track_motion"));
    expect(e.snapshot().splash?.url).toMatch(/track_motion\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    expect(JSON.stringify(e.state)).toBe(before);
    const again = start();
    expect(again.mode).toBe("splash");
    expect(again.snapshot().splash?.url).toBe(getStill("track_motion"));
    press(again, "confirm");
    expect(again.snapshot().splash).toBeNull();
    expect(again.state.at?.id).toBe("track_intro");
    again.jumpToScene("square");
    again.jumpToScene("track");
    expect(again.mode).toBe("splash");
    expect(again.snapshot().splash?.url).toBe(getStill("track_motion"));
  });
});

describe("square establishing still", () => {
  it("shows the supplied GIF before Köpmantorget and dismisses on A", () => {
    const e = start();
    e.jumpToScene("square");
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("square_motion"));
    expect(e.snapshot().splash?.url).toMatch(/square_motion\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    expect(e.mode).toBe("splash");
    expect(JSON.stringify(e.state)).toBe(before);
    press(e, "confirm");
    expect(e.snapshot().splash).toBeNull();
    expect(e.mode).not.toBe("splash");
  });
});

describe("Trångsund establishing still", () => {
  it("pauses for the low-resolution GIF, restores it and shows it on revisits", () => {
    const e = start();
    e.jumpToScene("lane");
    expect(e.mode).toBe("splash");
    expect(e.snapshot().splash?.url).toBe(getStill("lane_motion"));
    expect(e.snapshot().splash?.url).toMatch(/lane_motion\.gif$/);
    const before = JSON.stringify(e.state);
    press(e, "down");
    expect(JSON.stringify(e.state)).toBe(before);
    const again = start();
    expect(again.mode).toBe("splash");
    expect(again.snapshot().splash?.url).toBe(getStill("lane_motion"));
    press(again, "confirm");
    expect(again.snapshot().splash).toBeNull();
    expect(again.state.at?.id).toBe("lane_intro");
    again.jumpToScene("track");
    again.jumpToScene("lane");
    expect(again.mode).toBe("splash");
    expect(again.snapshot().splash?.url).toBe(getStill("lane_motion"));
  });
});
