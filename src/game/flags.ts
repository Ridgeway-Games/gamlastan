import type { GameState } from "./types";

export type Flags = Record<string, boolean>;

export function getFlag(flags: Flags, name: string): boolean {
  return flags[name] === true;
}

export function setFlag(flags: Flags, name: string, value = true): void {
  flags[name] = value;
}

export type ConditionState = Pick<GameState, "flags" | "wallet" | "integrity" | "leverage" | "clues">;

const COMPARE = /^(wallet|integrity|leverage|clues)(>=|<=)(-?\d+)$/;
const CLUE = "clue:";

/**
 * True when every requirement holds. "name" needs the flag set, "!name" needs it unset,
 * "clue:name" needs that clue in the notebook, and "integrity>=1" style comparisons read
 * the hidden values, the wallet and the number of clues.
 */
export function meets(state: ConditionState, requires: string[] = []): boolean {
  return requires.every((r) => {
    const cmp = COMPARE.exec(r);
    if (cmp) {
      const key = cmp[1] as "wallet" | "integrity" | "leverage" | "clues";
      const value = key === "clues" ? state.clues.length : state[key];
      const target = Number(cmp[3]);
      return cmp[2] === ">=" ? value >= target : value <= target;
    }
    const negated = r.startsWith("!");
    const name = negated ? r.slice(1) : r;
    const holds = name.startsWith(CLUE) ? state.clues.includes(name.slice(CLUE.length)) : getFlag(state.flags, name);
    return negated ? !holds : holds;
  });
}
