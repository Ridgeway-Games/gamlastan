import type { GameState } from "./types";

export type Flags = Record<string, boolean>;

export function getFlag(flags: Flags, name: string): boolean {
  return flags[name] === true;
}

export function setFlag(flags: Flags, name: string, value = true): void {
  flags[name] = value;
}

const COMPARE = /^(wallet|integrity|leverage)(>=|<=)(-?\d+)$/;

/**
 * True when every requirement holds. "name" needs the flag set, "!name" needs it unset,
 * and "integrity>=1" style comparisons read the hidden values and the wallet.
 */
export function meets(state: Pick<GameState, "flags" | "wallet" | "integrity" | "leverage">, requires: string[] = []): boolean {
  return requires.every((r) => {
    const cmp = COMPARE.exec(r);
    if (cmp) {
      const value = state[cmp[1] as "wallet" | "integrity" | "leverage"];
      const target = Number(cmp[3]);
      return cmp[2] === ">=" ? value >= target : value <= target;
    }
    return r.startsWith("!") ? !getFlag(state.flags, r.slice(1)) : getFlag(state.flags, r);
  });
}
