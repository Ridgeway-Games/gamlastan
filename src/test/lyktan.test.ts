import { beforeEach, describe, expect, it } from "vitest";
import { SAVE_KEY } from "@/game/config";
import { Engine } from "@/game/engine";
import { load } from "@/game/state";
import type { Direction } from "@/game/types";

beforeEach(() => localStorage.clear());

const tick = (e: Engine, ms: number) => {
  for (let i = 0; i < ms / 50; i++) e.update(50);
};
const press = (e: Engine, action: "confirm" | "cancel" | "down" | "up") => {
  e.input.press(action);
  e.update(50);
  if (action === "down" || action === "up") e.input.release(action);
};
const talk = (e: Engine) => {
  for (let i = 0; i < 200 && (e.mode === "dialogue" || e.mode === "splash"); i++) press(e, "confirm");
};
const face = (e: Engine, x: number, y: number, facing: Direction) => {
  e.state.player = { x, y, facing };
  press(e, "confirm");
  talk(e);
};
const start = () => {
  const e = new Engine();
  e.restore();
  press(e, "confirm");
  talk(e);
  return e;
};
/** Highlights a clue in the pick list and chooses it. */
const choose = (e: Engine, id: string) => {
  const target = e.state.clues.indexOf(id);
  expect(target).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < 20 && e.snapshot().pick?.cursor !== target; i++) press(e, "down");
  press(e, "confirm");
};

/** Plays the alley: Berg, the body and, optionally, the matchbook in the drain. */
const alley = (branch: "kept" | "bribe", matchbook = true) => {
  const e = start();
  face(e, 3, 23, "down");
  face(e, 4, 23, "down");
  if (matchbook) face(e, 5, 16, "right");
  face(e, 5, 29, "down");
  if (branch === "bribe") press(e, "down");
  press(e, "confirm");
  talk(e);
  tick(e, 1500);
  press(e, "confirm");
  talk(e);
  expect(e.state.mapId).toBe("flat");
  return e;
};
const toLyktan = (branch: "kept" | "bribe", matchbook = true) => {
  const e = alley(branch, matchbook);
  face(e, 4, 4, "up");
  if (branch === "kept") face(e, 6, 1, "up");
  else face(e, 8, 2, "up");
  face(e, 4, 4, "up");
  face(e, 8, 1, "up");
  press(e, "confirm");
  tick(e, 1500);
  press(e, "confirm");
  talk(e);
  expect(e.state.mapId).toBe("lyktan");
  expect(e.mode).toBe("playing");
  return e;
};

describe("finds in dark corners", () => {
  it("asks before pocketing found cash, and pocketing costs a little integrity once", () => {
    const e = start();
    face(e, 1, 11, "down");
    expect(e.mode).toBe("choice");
    press(e, "down");
    press(e, "confirm");
    talk(e);
    expect(e.state.wallet).toBe(340);
    expect(e.debugInfo().integrity).toBe(0);

    face(e, 1, 11, "down");
    expect(e.mode).toBe("choice");
    press(e, "confirm");
    talk(e);
    expect(e.state.wallet).toBe(355);
    expect(e.debugInfo().integrity).toBe(-1);
    expect(load()?.wallet).toBe(355);

    face(e, 1, 11, "down");
    expect(e.mode).toBe("playing");
    expect(e.state.wallet).toBe(355);
  });

  it("writes clues into the notebook without showing hidden values", () => {
    const e = start();
    face(e, 5, 16, "right");
    expect(e.state.clues).toEqual(["matchbook"]);
    const snap = e.snapshot();
    expect(snap.clues.map((c) => c.name)).toEqual(["Matchbook"]);
    expect(JSON.stringify(snap)).not.toMatch(/integrity|leverage|flags/);
    face(e, 5, 16, "right");
    expect(e.state.clues).toEqual(["matchbook"]);
  });

  it("loads a save from before clues existed", () => {
    const e = start();
    const { clues: _clues, ...old } = e.state;
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    expect(load()?.clues).toEqual([]);
  });
});

describe("deductions over coffee", () => {
  it("joins two clues that fit into a new one", () => {
    const e = alley("kept");
    face(e, 4, 1, "up");
    expect(e.mode).toBe("pick");
    expect(e.snapshot().pick?.need).toBe(2);
    choose(e, "wallet_gone");
    choose(e, "matchbook");
    talk(e);
    expect(e.state.clues).not.toContain("wahl_lyktan");

    face(e, 4, 1, "up");
    choose(e, "ledger");
    choose(e, "matchbook");
    talk(e);
    expect(e.state.clues).toContain("wahl_lyktan");
    expect(e.mode).toBe("playing");
  });

  it("lets B walk away from the question", () => {
    const e = alley("kept");
    face(e, 4, 1, "up");
    choose(e, "ledger");
    press(e, "cancel");
    expect(e.mode).toBe("pick");
    press(e, "cancel");
    expect(e.mode).toBe("playing");
  });
});

describe("Scene 3: Lyktan", () => {
  it("keeps the door shut until Astrid has been spoken to, then ends the scene", () => {
    const e = toLyktan("kept");
    expect(e.paletteName).toBe("interior");
    face(e, 4, 7, "down");
    expect(e.state.card).toBeNull();
    expect(e.state.mapId).toBe("lyktan");

    e.state.player = { x: 2, y: 3, facing: "up" };
    press(e, "confirm");
    expect(e.snapshot().speaker).toBe("ASTRID");
    talk(e);
    expect(e.mode).toBe("choice");
    press(e, "down");
    press(e, "confirm");
    talk(e);
    expect(e.state.flags["promisedAstrid"]).toBe(true);
    expect(e.debugInfo().integrity).toBe(2);

    // She has not given him one true thing yet: the way on stays shut.
    face(e, 4, 7, "down");
    expect(e.snapshot().choices).toEqual(["Move on.", "Back to the flat.", "Back to the alley.", "Stay."]);
    press(e, "confirm");
    talk(e);
    expect(e.state.card).toBeNull();
    expect(e.state.mapId).toBe("lyktan");

    face(e, 2, 3, "up");
    choose(e, "matchbook");
    talk(e);
    face(e, 4, 7, "down");
    press(e, "confirm");
    talk(e);
    tick(e, 1500);
    expect(e.state.card).toBe("lyktan_end");
  });

  it("makes Astrid admit she knew Wahl when shown the matchbook", () => {
    const e = toLyktan("kept");
    face(e, 2, 3, "up");
    press(e, "confirm");
    talk(e);
    expect(e.state.flags["astridRefused"]).toBe(true);

    face(e, 2, 3, "up");
    expect(e.mode).toBe("pick");
    choose(e, "matchbook");
    talk(e);
    expect(e.state.flags["astridAdmitted"]).toBe(true);
    expect(e.state.clues).toContain("wahl_fridays");
    e.state.player = { x: 2, y: 3, facing: "up" };
    press(e, "confirm");
    tick(e, 2000);
    expect(e.snapshot().text).toBe("I’ve said what I can.");
  });

  it("closes her up for good when shown the wrong thing", () => {
    const e = toLyktan("kept");
    face(e, 2, 3, "up");
    press(e, "confirm");
    talk(e);
    face(e, 2, 3, "up");
    choose(e, "ledger");
    talk(e);
    expect(e.state.flags["astridShut"]).toBe(true);
    expect(e.state.clues).not.toContain("wahl_fridays");
    face(e, 2, 3, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["astridAdmitted"]).toBe(false);
  });

  it("puts the Coat at the back table on the bribe route and pays 500 kr for the threat", () => {
    const e = toLyktan("bribe");
    expect(e.state.wallet).toBe(2340);
    face(e, 2, 3, "up");
    expect(e.state.flags["astridTalked"]).toBe(true);
    e.state.player = { x: 8, y: 3, facing: "up" };
    press(e, "confirm");
    talk(e);
    expect(e.mode).toBe("choice");
    press(e, "confirm");
    talk(e);
    expect(e.state.wallet).toBe(2840);
    expect(e.debugInfo().integrity).toBe(-3);
    expect(e.debugInfo().leverage).toBe(3);
    expect(e.state.flags["threatenedAstrid"]).toBe(true);
    const again = start();
    expect(again.state.wallet).toBe(2840);
  });

  it("holds the Coat's full exchange until Astrid has been spoken to, including after reload", () => {
    const e = toLyktan("bribe");
    const before = { wallet: e.state.wallet, integrity: e.state.integrity, leverage: e.state.leverage };
    for (let i = 0; i < 2; i++) {
      e.state.player = { x: 8, y: 3, facing: "up" };
      press(e, "confirm");
      tick(e, 2000);
      expect(e.snapshot().speaker).toBe("COAT");
      talk(e);
      expect(e.mode).toBe("playing");
      expect(e.state.flags["astridTalked"]).toBe(false);
      expect(e.state.seen).not.toContain("lyktan_bribe");
      expect({ wallet: e.state.wallet, integrity: e.state.integrity, leverage: e.state.leverage }).toEqual(before);
    }
    const restored = start();
    face(restored, 8, 3, "up");
    expect(restored.mode).toBe("playing");
    face(restored, 2, 3, "up");
    expect(restored.state.flags["astridTalked"]).toBe(true);
    expect(restored.mode).toBe("playing");
    face(restored, 8, 3, "up");
    expect(restored.mode).toBe("choice");
    press(restored, "down");
    press(restored, "confirm");
    talk(restored);
    expect(restored.state.flags["coatWatching"]).toBe(true);
    expect(restored.state.wallet).toBe(before.wallet);
  });

  it("has no Coat in the bar on the kept route", () => {
    const e = toLyktan("kept");
    face(e, 8, 3, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["astridTalked"]).toBe(false);
  });

  it("charges 2 kr for coffee and 5 kr for aquavit, and nothing when Ek cannot pay", () => {
    const e = toLyktan("kept", false);
    face(e, 4, 3, "up");
    expect(e.mode).toBe("playing");
    face(e, 2, 3, "up");
    press(e, "confirm");
    talk(e);

    face(e, 4, 3, "up");
    expect(e.snapshot().choices).toEqual(["Coffee. 2 kr", "Aquavit. 5 kr", "Nothing."]);
    press(e, "confirm");
    talk(e);
    if (e.mode === "pick") press(e, "cancel");
    expect(e.state.wallet).toBe(338);

    face(e, 4, 3, "up");
    press(e, "down");
    press(e, "confirm");
    talk(e);
    expect(e.state.wallet).toBe(333);

    e.state.wallet = 1;
    face(e, 4, 3, "up");
    press(e, "confirm");
    talk(e);
    expect(e.state.wallet).toBe(1);
  });
});

describe("going back for what was missed", () => {
  it("offers no way out of the alley before the scene has been played", () => {
    const e = start();
    e.state.player = { x: 4, y: 0, facing: "down" };
    press(e, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.mapId).toBe("alley");
  });

  it("nudges Ek over coffee when the matchbook is still in the drain", () => {
    const e = alley("kept", false);
    expect(e.state.flags["lookCloser"]).toBe(false);
    face(e, 4, 1, "up");
    choose(e, "ledger");
    choose(e, "wallet_gone");
    talk(e);
    expect(e.state.clues).toContain("staged");
    expect(e.state.flags["lookCloser"]).toBe(true);
    expect(e.mode).toBe("playing");
  });

  it("sends Ek back to the alley when he has nothing to show Astrid, then lets him continue", () => {
    const e = toLyktan("kept", false);
    face(e, 2, 3, "up");
    press(e, "confirm");
    talk(e);

    // Nothing to put in front of her: no question, only the nudge.
    face(e, 2, 3, "up");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["lookCloser"]).toBe(true);
    expect(e.state.flags["astridShut"]).toBe(false);
    expect(e.state.objective).toBe("Go back to the alley. Look closer");

    face(e, 4, 7, "down");
    press(e, "confirm");
    talk(e);
    expect(e.state.mapId).toBe("lyktan");
    expect(e.state.card).toBeNull();

    face(e, 4, 7, "down");
    press(e, "down");
    press(e, "down");
    press(e, "confirm");
    tick(e, 1500);
    talk(e);
    expect(e.state.mapId).toBe("alley");
    expect(e.mode).toBe("playing");
    // The Coat, Berg and the body are gone: nothing to talk to, nothing in the way.
    face(e, 5, 29, "down");
    expect(e.mode).toBe("playing");
    e.state.player = { x: 4, y: 23, facing: "down" };
    press(e, "down");
    tick(e, 300);
    expect(e.state.player).toMatchObject({ x: 4, y: 24 });

    face(e, 5, 16, "right");
    expect(e.state.clues).toContain("matchbook");
    expect(e.state.objective).toBe("Show Astrid what you found");
    expect(load()?.mapId).toBe("alley");

    e.state.player = { x: 4, y: 0, facing: "down" };
    press(e, "up");
    expect(e.snapshot().choices).toEqual(["The flat.", "Lyktan.", "Stay."]);
    press(e, "down");
    press(e, "confirm");
    tick(e, 1500);
    talk(e);
    expect(e.state.mapId).toBe("lyktan");

    face(e, 2, 3, "up");
    expect(e.mode).toBe("pick");
    choose(e, "matchbook");
    talk(e);
    expect(e.state.flags["astridAdmitted"]).toBe(true);
    face(e, 4, 7, "down");
    press(e, "confirm");
    talk(e);
    tick(e, 1500);
    expect(e.state.card).toBe("lyktan_end");
  });

  it("lets Ek go back from the flat and return without paying or replaying anything twice", () => {
    const e = toLyktan("bribe");
    const wallet = e.state.wallet;
    face(e, 2, 3, "up");
    face(e, 4, 7, "down");
    press(e, "down");
    press(e, "confirm");
    tick(e, 1500);
    talk(e);
    expect(e.state.mapId).toBe("flat");
    expect(e.state.wallet).toBe(wallet);
    face(e, 8, 1, "up");
    expect(e.snapshot().choices).toEqual(["Lyktan.", "Back to the alley.", "Stay."]);
    press(e, "confirm");
    tick(e, 1500);
    talk(e);
    expect(e.state.mapId).toBe("lyktan");
    expect(e.state.card).toBeNull();
    expect(e.state.wallet).toBe(wallet);
  });
});


describe("the whole chapter", () => {
  /** Confirms through dialogue, taking the first choice and watching any race, until the mode settles. */
  const through = (e: Engine) => {
    for (let i = 0; i < 4000; i++) {
      if (e.mode === "dialogue" || e.mode === "choice" || e.mode === "splash") press(e, "confirm");
      else if (e.mode === "race") {
        press(e, "confirm");
        tick(e, 9000);
        press(e, "confirm");
      } else if (e.mode === "fade") tick(e, 100);
      else return;
    }
  };
  const nextScene = (e: Engine, card: string, scene: string) => {
    through(e);
    expect(e.state.card).toBe(card);
    expect(e.mode).toBe("card");
    press(e, "confirm");
    through(e);
    expect(e.state.mapId).toBe(scene);
  };

  it("plays from Lyktan to the end of the chapter with the page kept", () => {
    const e = toLyktan("kept");
    e.state.player = { x: 2, y: 3, facing: "up" };
    press(e, "confirm");
    talk(e);
    press(e, "down");
    press(e, "confirm");
    talk(e);
    face(e, 2, 3, "up");
    choose(e, "matchbook");
    talk(e);
    e.state.player = { x: 4, y: 7, facing: "down" };
    press(e, "confirm");
    // The square runs itself to its card.
    nextScene(e, "lyktan_end", "square");
    nextScene(e, "square_end", "track");
    expect(e.mode).toBe("playing");
    e.state.player = { x: 5, y: 3, facing: "up" };
    press(e, "confirm");
    nextScene(e, "track_end", "lane");
    expect(e.state.wallet).toBeGreaterThan(0);
    e.state.player = { x: 5, y: 5, facing: "up" };
    press(e, "confirm");
    through(e);
    expect(e.state.card).toBe("chapter1_end");
    expect(e.state.flags["keptPromise"]).toBe(true);
    expect(e.state.clues).toEqual(expect.arrayContaining(["friday_round", "second_book"]));
    press(e, "confirm");
    expect(e.mode).toBe("title");
  });

  it("plays from Lyktan to the end of the chapter with the envelope taken", () => {
    const e = toLyktan("bribe");
    face(e, 2, 3, "up");
    e.state.player = { x: 8, y: 3, facing: "up" };
    press(e, "confirm");
    through(e);
    expect(e.state.flags["threatenedAstrid"]).toBe(true);
    e.state.player = { x: 4, y: 7, facing: "down" };
    press(e, "confirm");
    nextScene(e, "lyktan_end", "square");
    nextScene(e, "square_end", "track");
    expect(e.mode).toBe("playing");
    expect(e.state.flags["handedLedger"]).toBe(true);
    e.state.player = { x: 5, y: 3, facing: "up" };
    press(e, "confirm");
    nextScene(e, "track_end", "lane");
    e.state.player = { x: 5, y: 5, facing: "up" };
    press(e, "confirm");
    through(e);
    expect(e.state.card).toBe("chapter1_end");
    expect(e.state.flags["keptPromise"]).toBe(false);
  });
});
