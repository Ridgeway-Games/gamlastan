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
  coat: { coat: "chalk", hat: "stone", brim: true, tall: true },
};

export const DEFAULT_SPRITE: SpriteDef = { coat: "stone", hat: "shadow", face: "paper" };
