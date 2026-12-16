import { beforeEach, describe, expect, it } from "vitest";
import { RACE_MS } from "@/game/config";
import { Engine } from "@/game/engine";
import { createRace, raceProgress } from "@/game/race";

beforeEach(() => localStorage.clear());

const press = (e: Engine, action: "confirm" | "down") => {
  e.input.press(action);
  e.update(50);
  if (action === "down") e.input.release(action);
};
/** Text of every dialogue page shown until the next choice, race or the end. */
const listen = (e: Engine): string => {
  const heard: string[] = [];
  for (let i = 0; i < 600 && e.mode === "dialogue"; i++) {
    const snap = e.snapshot();
    if (snap.textDone && heard[heard.length - 1] !== snap.text) heard.push(snap.text);
    press(e, "confirm");
  }
  return heard.join(" ").replace(/\s+/g, " ");
};
const pick = (e: Engine, label: string) => {
  const at = e.snapshot().choices.indexOf(label);
  expect(at).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < at; i++) press(e, "down");
  press(e, "confirm");
};
/** Watches a race through; returns the first two home. */
const watch = (e: Engine): string[] => {
  expect(e.mode).toBe("race");
  expect(e.snapshot().race?.phase).toBe("card");
  press(e, "confirm");
  for (let i = 0; i < RACE_MS / 50 + 2; i++) e.update(50);
  const placed = e.snapshot().race?.placed ?? [];
  expect(e.snapshot().race?.phase).toBe("finish");
  press(e, "confirm");
  return placed;
};
const arrive = (scene: "track" | "lane", flags: string[], wallet = 340) => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  if (e.mode === "splash") press(e, "confirm");
  listen(e);
  for (const f of flags) e.state.flags[f] = true;
  e.state.wallet = wallet;
  e.jumpToScene(scene);
  if (e.mode === "splash") press(e, "confirm");
  listen(e);
  expect(e.mode).toBe("playing");
  return e;
};
/** Walks up to the one character in the scene and starts talking. */
const approach = (e: Engine) => {
  e.state.player = scene(e) === "track" ? { x: 5, y: 3, facing: "up" } : { x: 5, y: 5, facing: "up" };
  press(e, "confirm");
};
const scene = (e: Engine) => e.state.mapId;
const card = (e: Engine, id: string) => {
  for (let i = 0; i < 40; i++) e.update(50);
  expect(e.mode).toBe("card");
  expect(e.state.card).toBe(id);
};

describe("Betongvallen", () => {
  it("leaves Ek free to look around before he speaks to Roos", () => {
    const e = arrive("track", ["keptLedger"]);
    expect(e.state.flags["reachedTrack"]).toBe(true);
    e.state.player = { x: 2, y: 1, facing: "up" };
    press(e, "confirm");
    expect(listen(e)).toContain("Stakes by initial");
    expect(e.state.clues).toContain("tote_initials");
    e.state.player = { x: 4, y: 4, facing: "down" };
    press(e, "confirm");
    expect(listen(e)).toContain("Steel traps");
  });

  it("sells Ek a 2 kr coffee at the stall, where the page and the tote board fit together", () => {
    const e = arrive("track", ["keptLedger"]);
    e.state.clues = ["ledger", "wallet_gone"];
    e.state.player = { x: 2, y: 1, facing: "up" };
    press(e, "confirm");
    listen(e);
    e.state.player = { x: 8, y: 2, facing: "up" };
    press(e, "confirm");
    listen(e);
    pick(e, "Coffee. 2 kr");
    listen(e);
    expect(e.state.wallet).toBe(338);
    expect(e.mode).toBe("pick");
    for (const id of ["ledger", "tote_initials"]) {
      const target = e.state.clues.indexOf(id);
      for (let i = 0; i < 20 && e.snapshot().pick?.cursor !== target; i++) press(e, "down");
      press(e, "confirm");
    }
    const thought = listen(e);
    expect(thought).toContain("He was keeping a book.");
    expect(thought).not.toContain("I walked that alley too fast");
    expect(e.state.clues).toContain("track_book");
    expect(e.state.flags["lookCloser"]).not.toBe(true);
    expect(e.mode).toBe("playing");
  });

  it("gives no coffee to a man with 1 kr", () => {
    const e = arrive("track", ["keptLedger"], 1);
    e.state.player = { x: 8, y: 2, facing: "up" };
    press(e, "confirm");
    listen(e);
    pick(e, "Coffee. 2 kr");
    expect(listen(e)).toContain("Not on what’s in my pocket.");
    expect(e.state.wallet).toBe(1);
    expect(e.mode).toBe("playing");
  });

  it("a 20 kr bet loses by a nose to Cold Comfort, then 50 kr of his own on Midnight Sun wins 75 clear", () => {
    const e = arrive("track", ["keptLedger"]);
    approach(e);
    listen(e);
    pick(e, "Look at the board.");
    const book = listen(e);
    expect(book).toContain("Does this mean anything to you?");
    expect(book).not.toContain("I had a page.");
    expect(e.state.clues).toEqual(expect.arrayContaining(["tote_initials", "friday_round"]));
    expect(e.snapshot().choices).toHaveLength(4);
    pick(e, "Last Krona. Long odds.");
    listen(e);
    expect(e.state.wallet).toBe(320);
    expect(watch(e)).toEqual(["Cold Comfort", "Last Krona"]);
    listen(e);
    expect(e.state.flags["lostRace1"]).toBe(true);
    pick(e, "Fifty, my own.");
    listen(e);
    expect(e.state.wallet).toBe(270);
    expect(watch(e)[0]).toBe("Midnight Sun");
    const after = listen(e);
    expect(after).toContain("Seventy-five up.");
    expect(after).not.toContain("You took my credit");
    expect(e.state.wallet).toBe(395);
    expect(e.state.leverage).toBe(0);
    card(e, "track_end");
    press(e, "confirm");
    expect(e.state.mapId).toBe("lane");
  });

  it("betting on the book costs nothing, pays 75 and raises leverage once", () => {
    const e = arrive("track", ["tookBribe", "handedLedger"]);
    approach(e);
    listen(e);
    pick(e, "Ask about the page.");
    expect(listen(e)).toContain("I had a page.");
    pick(e, "Tin Soldier. The favourite.");
    listen(e);
    expect(watch(e)).toEqual(["Cold Comfort", "Tin Soldier"]);
    listen(e);
    pick(e, "Fifty, on the book.");
    listen(e);
    expect(e.state.wallet).toBe(320);
    watch(e);
    expect(listen(e)).toContain("You took my credit");
    expect(e.state.wallet).toBe(395);
    expect(e.state.leverage).toBe(1);
    card(e, "track_end");
  });

  it("hides stakes Ek cannot cover", () => {
    const broke = arrive("track", ["keptLedger"], 19);
    approach(broke);
    listen(broke);
    pick(broke, "Ask about the page.");
    listen(broke);
    expect(broke.snapshot().choices).toEqual(["Not today."]);
    press(broke, "confirm");
    listen(broke);
    expect(broke.state.wallet).toBe(19);
    card(broke, "track_end");

    localStorage.clear();
    const thin = arrive("track", ["keptLedger"], 60);
    approach(thin);
    listen(thin);
    pick(thin, "Ask about the page.");
    listen(thin);
    pick(thin, "Grey Alibi. Even money.");
    listen(thin);
    watch(thin);
    listen(thin);
    expect(thin.snapshot().choices).toEqual(["Fifty, on the book.", "I’m done."]);
  });

  it("a reload mid-conversation carries on from the same line and takes the stake only once", () => {
    const e = arrive("track", ["keptLedger"]);
    approach(e);
    listen(e);
    pick(e, "Ask about the page.");
    listen(e);
    pick(e, "Last Krona. Long odds.");
    listen(e);
    expect(e.mode).toBe("race");
    e.persist();
    const again = new Engine();
    again.restore();
    press(again, "confirm");
    expect(again.mode).toBe("race");
    expect(again.state.wallet).toBe(320);
    expect(watch(again)).toEqual(["Cold Comfort", "Last Krona"]);
    expect(listen(again)).toContain("It’s always a nose.");
    expect(again.state.wallet).toBe(320);
  });

  it("runs the fixed results: a nose behind Cold Comfort, and Midnight Sun from last to a clear win", () => {
    for (const mine of [1, 2, 3]) {
      const race = createRace("taster1", mine);
      if (!race) throw new Error("no race");
      race.t = RACE_MS * 0.8;
      expect(Math.abs(raceProgress(race, 6) - raceProgress(race, mine))).toBeLessThan(0.03);
      race.t = RACE_MS;
      expect(race.order.slice(0, 2)).toEqual([6, mine]);
      const gap = raceProgress(race, 6) - raceProgress(race, mine);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(0.01);
    }
    const race = createRace("taster2", null);
    if (!race) throw new Error("no race");
    race.t = RACE_MS * 0.6;
    const rest = [1, 2, 3, 4, 6];
    for (const trap of rest) expect(raceProgress(race, 5)).toBeLessThan(raceProgress(race, trap));
    race.t = RACE_MS;
    for (const trap of rest) expect(raceProgress(race, 5) - raceProgress(race, trap)).toBeGreaterThan(0.05);
  });
});

describe("the chapter's cards", () => {
  it("lead from Lyktan to the square, the track and the lane", () => {
    const e = new Engine();
    e.restore();
    press(e, "confirm");
    listen(e);
    for (const [cardId, next] of [["lyktan_end", "square"], ["square_end", "track"], ["track_end", "lane"]] as const) {
      e.state.card = cardId;
      e.persist();
      const again = new Engine();
      again.restore();
      press(again, "confirm");
      expect(again.mode).toBe("card");
      press(again, "confirm");
      expect(again.state.mapId).toBe(next);
    }
  });
});

describe("Trångsund", () => {
  it("a kept promise is rewarded once, and the gentle question brings the policeman", () => {
    const e = arrive("lane", ["keptLedger", "promisedAstrid"]);
    expect(e.state.flags["reachedLane"]).toBe(true);
    e.state.player = { x: 4, y: 3, facing: "left" };
    press(e, "confirm");
    expect(listen(e)).toContain("three cobbles");
    approach(e);
    const opening = listen(e);
    expect(opening).toContain("You came.");
    expect(opening).not.toContain("frightened me");
    expect(opening).toContain("the only thing I could take back");
    expect(e.state.integrity).toBe(1);
    pick(e, "You’re not in trouble. Not with me.");
    const end = listen(e);
    expect(end).toContain("The copy is in my coat.");
    expect(end).not.toContain("I gave the copy away");
    expect(end).toContain("The Stray Dog.");
    expect(end).not.toContain("The Company Man.");
    expect(end).not.toContain("The Pragmatist.");
    expect(end).toContain("They all think they know who I’m working for.");
    expect(end).toContain("Nobody counted that one.");
    expect(e.state.flags["policemanAsked"]).toBe(true);
    expect(e.state.clues).toContain("second_book");
    expect(e.snapshot().objective).toBe("Find Wahl’s real book");
    card(e, "chapter1_end");
  });

  it("without a promise she is cold; sparing her earns five minutes, and pushing skips the policeman", () => {
    const e = arrive("lane", ["tookBribe", "handedLedger", "coatWatching"]);
    approach(e);
    const opening = listen(e);
    expect(opening).toContain("You shouldn’t be here");
    expect(opening).toContain("Five minutes.");
    expect(opening).toContain("Four hundred for my brother’s debt.");
    expect(e.state.integrity).toBe(0);
    pick(e, "What did he find?");
    const end = listen(e);
    expect(end).toContain("You sound like the coat.");
    expect(end).toContain("I gave the copy away at noon.");
    expect(end).not.toContain("The copy is in my coat.");
    expect(end).toContain("The Pragmatist.");
    expect(end).not.toContain("The Company Man.");
    expect(end).not.toContain("The Stray Dog.");
    expect(end).toContain("They all think they know who I’m working for.");
    expect(e.state.flags["astridOpened"]).toBe(true);
    expect(e.state.flags["policemanAsked"]).toBe(false);
    card(e, "chapter1_end");
  });

  it("cold with no aside goes straight to the round", () => {
    const e = arrive("lane", ["tookBribe", "handedLedger", "threatenedAstrid"]);
    approach(e);
    const opening = listen(e);
    expect(opening).toContain("That’s not a comfort.");
    expect(opening).not.toContain("Five minutes.");
    expect(opening).not.toContain("frightened me");
    expect(opening).toContain("Wahl ran the Friday round");
    pick(e, "What did he find?");
    const end = listen(e);
    expect(end).toContain("The Company Man.");
    expect(end).not.toContain("The Pragmatist.");
    expect(end).not.toContain("The Stray Dog.");
    expect(end).toContain("They all think they know who I’m working for.");
    card(e, "chapter1_end");
  });
});
