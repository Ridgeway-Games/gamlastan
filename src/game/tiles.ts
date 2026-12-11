/** Ground tile ids used in map "ground" layers. */
export const GROUND = {
  COBBLE: 0,
  PUDDLE: 1,
  STEPS: 2,
  GUTTER: 3,
  DRAIN: 4,
  VOID: 5,
} as const;

/** Object tile ids used in map "objects" layers (0 = empty). */
export const OBJECT = {
  ROOF: 1,
  WALL: 2,
  DOOR: 3,
  WINDOW: 4,
  LAMP: 5,
} as const;
