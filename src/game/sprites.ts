import type { ColorRole } from "./palette";

/** Placeholder character sprites: a coat, a head and a hat in palette roles. */
export interface SpriteDef {
  coat: ColorRole;
  hat: ColorRole;
  /** No face colour means no face detail. */
  face?: ColorRole;
  /** Brimmed hat rather than a cap. */
  brim?: boolean;
  tall?: boolean;
  /** Buttons or other small detail. */
  trim?: ColorRole;
}

export const SPRITES: Record<string, SpriteDef> = {
  ek: { coat: "water_dark", hat: "shadow", face: "paper", brim: true },
  berg: { coat: "water", hat: "water_dark", face: "paper", trim: "field" },
  roos: { coat: "field", hat: "earth_dark", face: "paper", brim: true, trim: "clay" },
  astrid: { coat: "clay", hat: "earth_dark", face: "paper", trim: "chalk" },
  barkeep: { coat: "stone", hat: "earth_dark", face: "paper", trim: "paper" },
  drinker: { coat: "grass_dark", hat: "stone", face: "chalk" },
  coat: { coat: "chalk", hat: "stone", brim: true, tall: true },
  /** The Coat sitting: same figure, ordinary height, placed beside a table tile. */
  coat_seated: { coat: "chalk", hat: "stone", brim: true },
};

export const DEFAULT_SPRITE: SpriteDef = { coat: "stone", hat: "shadow", face: "paper" };
