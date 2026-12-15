import data from "../content/races.json";
import { RACE_MS, RACE_WOBBLE } from "./config";

export interface RaceDog {
  trap: number;
  name: string;
  note: string;
}

/**
 * One row of the result table in src/content/races.json. "order" is the finishing order by
 * trap ("mine" stands for Ek's dog), "gaps" how far behind the winner each place finishes as
 * a fraction of the lap, and "pace" bends a dog's run: above 1 starts slow and closes late,
 * below 1 leads early and fades. Swap this table for a drawn result to randomise a race.
 */
interface RaceDef {
  mine: number | "backed";
  order: (number | "mine")[];
  gaps: number[];
  pace: Record<string, number>;
}

export interface Race {
  id: string;
  /** Trap of the dog Ek has money on. */
  mine: number;
  /** Finishing order, by trap. */
  order: number[];
  gaps: number[];
  pace: Record<string, number>;
  phase: "card" | "running" | "finish";
  /** Milliseconds since the traps opened. */
  t: number;
}

const races = data.races as Record<string, RaceDef>;

export function raceDogs(): RaceDog[] {
  return data.dogs;
}

/** Sets up a race from its result table; "backed" is the dog a script chose for Ek. */
export function createRace(id: string, backed: number | null): Race | null {
  const def = races[id];
  if (!def) return null;
  const mine = def.mine === "backed" ? backed ?? data.dogs[0]?.trap ?? 1 : def.mine;
  const order: number[] = [];
  for (const entry of def.order) {
    const trap = entry === "mine" ? mine : entry;
    if (!order.includes(trap)) order.push(trap);
  }
  return { id, mine, order, gaps: def.gaps, pace: def.pace, phase: "card", t: 0 };
}

/** How far round the lap a dog is, 0 at the traps and 1 at the line for the winner. */
export function raceProgress(race: Race, trap: number): number {
  const t = Math.min(1, race.t / RACE_MS);
  const place = race.order.indexOf(trap);
  const finish = 1 - (race.gaps[place] ?? race.gaps[race.gaps.length - 1] ?? 0);
  const pace = race.pace[String(trap)] ?? 1;
  const wobble = RACE_WOBBLE * Math.sin(t * 11 + trap * 2.1) * Math.sin(Math.PI * t);
  return Math.max(0, finish * Math.pow(t, pace) + wobble);
}
