import { beforeEach, describe, expect, it } from "vitest";
import { Engine } from "@/game/engine";

beforeEach(() => localStorage.clear());

const press = (e: Engine, action: "confirm" | "down") => {
  e.input.press(action);
  e.update(50);
  if (action === "down") e.input.release(action);
};
const talk = (e: Engine) => {
  for (let i = 0; i < 200 && (e.mode === "dialogue" || e.mode === "splash"); i++) press(e, "confirm");
};
/** Text of every dialogue page shown until the next choice or the end. */
const listen = (e: Engine): string => {
  const heard: string[] = [];
  for (let i = 0; i < 400 && e.mode === "dialogue"; i++) {
    const snap = e.snapshot();
    if (snap.textDone && heard[heard.length - 1] !== snap.text) heard.push(snap.text);
    press(e, "confirm");
  }
  return heard.join(" ").replace(/\s+/g, " ");
};
const arrive = (flags: string[]) => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  talk(e);
  for (const f of flags) e.state.flags[f] = true;
  e.state.clues.push("ledger");
  e.jumpToScene("square");
  while (e.mode === "splash") press(e, "confirm");
  return e;
};
const ends = (e: Engine) => {
  for (let i = 0; i < 40; i++) e.update(50);
  expect(e.mode).toBe("card");
  expect(e.state.card).toBe("square_end");
  expect(e.state.flags["toldToTrack"]).toBe(true);
  expect(e.snapshot().objective).toBe("Go to Betongvallen. Ask for Roos");
};

describe("Köpmantorget", () => {
  it("paid and handled Astrid: page handed over, the service aside, then the track", () => {
    const e = arrive(["tookBribe", "threatenedAstrid"]);
    listen(e);
    expect(e.snapshot().choices).toEqual(["Hand it over.", "Who is C.D.?"]);
    press(e, "confirm");
    const heard = listen(e);
    expect(heard).toContain("It was a service.");
    expect(heard).not.toContain("gentle");
    expect(heard).toContain("Say I sent you.");
    expect(e.state.flags["handedLedger"]).toBe(true);
    expect(e.state.flags["askedCD"]).toBe(false);
    expect(e.state.flags["hasLedger"]).toBe(false);
    expect(e.state.clues).toContain("ledger");
    ends(e);
  });

  it("paid and spared Astrid: asking about C.D. still ends in the hand-over and the gentle aside", () => {
    const e = arrive(["tookBribe", "coatWatching"]);
    listen(e);
    press(e, "down");
    press(e, "confirm");
    const heard = listen(e);
    expect(heard).toContain("I notice most things.");
    expect(heard).not.toContain("service");
    expect(e.state.flags["askedCD"]).toBe(true);
    expect(e.state.flags["handedLedger"]).toBe(true);
    ends(e);
  });

  it("paid with neither aside goes straight to the track", () => {
    const e = arrive(["tookBribe"]);
    listen(e);
    press(e, "confirm");
    const heard = listen(e);
    expect(heard).not.toContain("Miss Lind");
    expect(heard).toContain("Ask for Roos.");
    ends(e);
  });

  it("kept the page: the Coat counts, takes nothing, and both answers reach the track", () => {
    for (const second of [false, true]) {
      localStorage.clear();
      const e = arrive(["keptLedger"]);
      listen(e);
      expect(e.snapshot().choices).toEqual(["Count what?", "Then go."]);
      if (second) press(e, "down");
      press(e, "confirm");
      const heard = listen(e);
      expect(heard).toContain(second ? "until the dogs start" : "are trouble");
      expect(heard).toContain("Say nothing about me.");
      expect(e.state.flags["handedLedger"]).toBe(false);
      ends(e);
    }
  });
});
