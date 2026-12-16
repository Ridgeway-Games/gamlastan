import { beforeEach, describe, expect, it } from "vitest";
import scripts from "@/content/scripts.json";
import { DIALOGUE_COLS, DIALOGUE_ROWS, SAVE_KEY } from "@/game/config";
import { Engine } from "@/game/engine";
import { load } from "@/game/state";
import { paginate } from "@/game/text";
import type { ScriptDef } from "@/game/types";

beforeEach(() => localStorage.clear());

const tick = (e: Engine, ms: number) => {
  for (let i = 0; i < ms / 50; i++) e.update(50);
};
const press = (e: Engine, action: "confirm" | "cancel" | "down" | "up" | "select") => {
  e.input.press(action);
  e.update(50);
  if (action === "down" || action === "up") e.input.release(action);
};
/** Presses A until the conversation stops needing it. */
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
/** Plays up to the Coat's question. */
const toChoice = () => {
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
  return e;
};

describe("Scene 1: the alley", () => {
  it("starts with 340 kr, every flag false and the first objective", () => {
    const e = start();
    expect(e.mode).toBe("dialogue");
    talk(e);
    expect(e.mode).toBe("playing");
    expect(e.state.wallet).toBe(340);
    expect(e.state.objective).toBe("Examine the scene");
    expect(Object.values(e.state.flags)).toEqual(Array(36).fill(false));
    expect(e.snapshot().toast).toBe("Examine the scene");
  });

  it("finding the page sets hasLedger, the objective and a note, then brings the Coat", () => {
    const e = toChoice();
    expect(e.state.flags["hasLedger"]).toBe(true);
    expect(e.state.objective).toBe("Find out what the page means");
    expect(e.state.notes).toEqual(["Found a page in Nils Wahl’s jacket."]);
    expect(e.snapshot().choices).toEqual(["It goes in evidence.", "What’s grateful worth?"]);
  });

  it("keeping the page gives integrity +1 and keptLedger", () => {
    const e = toChoice();
    press(e, "confirm");
    talk(e);
    expect(e.state).toMatchObject({ integrity: 1, leverage: 0, wallet: 340, objective: "Trace the initials on the page" });
    expect(e.state.flags["keptLedger"]).toBe(true);
    expect(e.state.flags["tookBribe"]).toBe(false);
    expect(e.state.notes.at(-1)).toBe("Kept the page. Someone knows I have it.");
  });

  it("asking the price gives integrity -1, leverage +1 and tookBribe, with no money yet", () => {
    const e = toChoice();
    press(e, "down");
    press(e, "confirm");
    talk(e);
    expect(e.state).toMatchObject({ integrity: -1, leverage: 1, wallet: 340, objective: "Go home. Wait for the envelope" });
    expect(e.state.flags["tookBribe"]).toBe(true);
    expect(e.state.flags["keptLedger"]).toBe(false);
  });

  it("ends on the scene card, which survives a reload", () => {
    const e = toChoice();
    press(e, "confirm");
    talk(e);
    tick(e, 1500);
    expect(e.mode).toBe("card");
    const again = start();
    expect(again.mode).toBe("card");
    expect(again.state.integrity).toBe(1);
  });

  it("Berg's first report plays once; afterwards his tone follows integrity", () => {
    const e = start();
    talk(e);
    e.state.player = { x: 3, y: 23, facing: "down" };
    press(e, "confirm");
    expect(e.snapshot().speaker).toBe("BERG");
    talk(e);
    expect(e.state.seen).toContain("berg_first");
    const berg = ["berg_first", "berg_warm", "berg_cold", "berg_neutral"];
    expect(e.pickScript(berg)).toBe("berg_neutral");
    e.state.integrity = 1;
    expect(e.pickScript(berg)).toBe("berg_warm");
    e.state.integrity = -1;
    expect(e.pickScript(berg)).toBe("berg_cold");
  });

  it("the body gives up nothing until Berg has reported; examining it first brings his report", () => {
    const e = start();
    talk(e);
    e.state.player = { x: 4, y: 23, facing: "down" };
    press(e, "confirm");
    expect(e.snapshot().speaker).toBe("BERG");
    talk(e);
    expect(e.state.flags["hasLedger"]).toBe(false);
    expect(e.state.clues).toEqual(["wallet_gone"]);
    expect(e.state.seen).toContain("berg_first");
    press(e, "confirm");
    talk(e);
    expect(e.state.flags["hasLedger"]).toBe(true);
  });

  it("the Coat stays vague until Ek has the page", () => {
    const e = start();
    talk(e);
    e.state.player = { x: 5, y: 29, facing: "down" };
    press(e, "confirm");
    expect(e.snapshot().speaker).toBe("COAT");
    expect(e.snapshot().choices).toEqual([]);
    talk(e);
    expect(e.mode).toBe("playing");
    expect(e.state.flags["metCoat"]).toBe(true);
    expect(e.pickScript(["coat_arrives", "coat_vague", "coat_waits"])).toBe("coat_waits");
    expect(e.state).toMatchObject({ integrity: 0, leverage: 0, wallet: 340, objective: "Examine the scene" });
  });

  it("the Coat stops Ek leaving: vaguely without the page, with the final exchange once he has it", () => {
    const e = start();
    talk(e);
    e.state.player = { x: 4, y: 30, facing: "down" };
    press(e, "down");
    tick(e, 1000);
    talk(e);
    expect(e.state.player).toMatchObject({ x: 4, y: 30, facing: "right" });
    expect(e.state.flags["metCoat"]).toBe(true);
    expect(e.mode).toBe("playing");
    tick(e, 100);

    e.state.player = { x: 4, y: 23, facing: "down" };
    press(e, "confirm");
    talk(e);
    press(e, "confirm");
    talk(e);
    expect(e.mode).toBe("playing");
    e.state.player = { x: 4, y: 30, facing: "down" };
    press(e, "down");
    talk(e);
    expect(e.mode).toBe("choice");
    expect(e.state.player).toMatchObject({ x: 4, y: 30 });
    expect(e.snapshot().choices).toEqual(["It goes in evidence.", "What’s grateful worth?"]);
  });

  it("reloading during the Coat's exchange carries on at the same choice without repeating the find", () => {
    const e = toChoice();
    const again = start();
    expect(again.mode).toBe("choice");
    expect(again.snapshot().choices).toEqual(e.snapshot().choices);
    expect(again.state.notes).toEqual(e.state.notes);
    expect(again.state.seen.filter((id) => id === "body_first")).toHaveLength(1);
  });

  it("never exposes hidden values to the screen", () => {
    const snap = toChoice().snapshot();
    expect(Object.keys(snap)).not.toEqual(expect.arrayContaining(["integrity"]));
    expect(JSON.stringify(snap)).not.toMatch(/integrity|leverage|hasLedger|flags/);
  });

  it("pauses in the notebook and resumes the same moment", () => {
    const e = start();
    talk(e);
    const before = { ...e.state.player };
    press(e, "select");
    press(e, "down");
    tick(e, 1000);
    expect(e.state.player).toEqual(before);
    press(e, "select");
    expect(e.mode).toBe("playing");
  });
});

describe("dialogue box", () => {
  it("fits every written line into pages of two lines", () => {
    for (const def of Object.values(scripts as Record<string, ScriptDef>))
      for (const step of def.steps) {
        if (!("say" in step)) continue;
        const pages = paginate(step.say);
        expect(pages.join(" ").replace(/\s+/g, " ")).toBe(step.say);
        for (const page of pages) {
          const lines = page.split("\n");
          expect(lines.length).toBeLessThanOrEqual(DIALOGUE_ROWS);
          for (const line of lines) expect(line.length).toBeLessThanOrEqual(DIALOGUE_COLS);
        }
      }
  });
  it("breaks pages between sentences", () => {
    expect(paginate("Rain on the cobbles. Two in the morning. Gamla Stan sleeps badly.")).toEqual([
      "Rain on the cobbles. Two\nin the morning.",
      "Gamla Stan sleeps badly.",
    ]);
  });
});

describe("local save", () => {
  it("ignores invalid saves and wipes on reset", () => {
    localStorage.setItem(SAVE_KEY, '{"player":null}');
    expect(load()).toBeNull();
    const e = toChoice();
    expect(load()?.flags["hasLedger"]).toBe(true);
    e.restart();
    expect(load()).toBeNull();
    expect(e.mode).toBe("title");
  });
});
