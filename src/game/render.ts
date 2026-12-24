import {
  FLICKER_MS, FLICKER_PERIOD_MS, GLOW_COVERAGE, RACE_TRACK, RAIN_DROPS, RAIN_SPEED,
  SCREEN_HEIGHT as H, SCREEN_WIDTH as W, TILE_SIZE as T,
} from "./config";
import signs from "../content/signs.json";
import type { ColorRole, Palette } from "./palette";
import { DEFAULT_SPRITE, SPRITES } from "./sprites";
import { GROUND, OBJECT } from "./tiles";
import type { Direction, LightDef, MapDef } from "./types";

type Ctx = CanvasRenderingContext2D;

function rect(ctx: Ctx, pal: Palette, role: ColorRole, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = pal[role];
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Deterministic 0..1 noise from integers. */
function hash(a: number, b: number, c = 0): number {
  let n = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n ^= n >>> 16;
  return ((n >>> 0) % 1000) / 1000;
}

/** 4x4 ordered dither thresholds, 0..1. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
function dither(x: number, y: number): number {
  return BAYER[(y & 3) * 4 + (x & 3)] ?? 0.5;
}

// ---- Tiles ----

function drawCobbles(ctx: Ctx, pal: Palette, px: number, py: number, tx: number, ty: number, t: number) {
  rect(ctx, pal, "grass_dark", px, py, T, T);
  for (let r = 0; r < 4; r++) {
    const off = (r + ty * 4) % 2 ? 2 : 0;
    for (let c = -1; c < 4; c++) {
      const x0 = Math.max(0, c * 4 + off);
      const x1 = Math.min(T, c * 4 + off + 3);
      if (x1 <= x0) continue;
      rect(ctx, pal, "grass_mid", px + x0, py + r * 4, x1 - x0, 3);
      if (hash(tx * 4 + c, ty * 4 + r) < 0.16) rect(ctx, pal, "grass_light", px + x0, py + r * 4, 1, 1);
    }
  }
  // Raindrops landing.
  const beat = Math.floor(t / 140);
  if (hash(tx, ty, beat) < 0.07) {
    const sx = Math.floor(hash(tx, beat, ty) * 14), sy = Math.floor(hash(beat, ty, tx) * 14);
    rect(ctx, pal, "stone", px + sx, py + sy, 2, 1);
  }
}

function drawGround(ctx: Ctx, pal: Palette, id: number, px: number, py: number, tx: number, ty: number, t: number) {
  if (id === GROUND.VOID) return rect(ctx, pal, "ink", px, py, T, T);
  if (id === GROUND.SAND) {
    rect(ctx, pal, "chalk", px, py, T, T);
    for (let i = 0; i < 6; i++) rect(ctx, pal, "stone", px + Math.floor(hash(tx, ty, i) * 15), py + Math.floor(hash(ty, i, tx) * 15), 1, 1);
    return;
  }
  if (id === GROUND.FLOOR || id === GROUND.RUG) {
    rect(ctx, pal, "earth_mid", px, py, T, T);
    for (let x = 0; x < T; x += 4) {
      rect(ctx, pal, "earth_dark", px + x, py, 1, T);
      rect(ctx, pal, "clay", px + x + 2, py + ((ty + x) % 3) * 4, 1, 5);
    }
    if (id === GROUND.RUG) {
      rect(ctx, pal, "water_dark", px, py + 1, T, T - 2);
      rect(ctx, pal, "stone", px, py + 2, T, 1);
      rect(ctx, pal, "stone", px, py + T - 3, T, 1);
      if ((tx + ty) % 2 === 0) rect(ctx, pal, "water", px + 6, py + 6, 4, 4);
    }
    return;
  }
  if (id === GROUND.STEPS) {
    rect(ctx, pal, "grass_mid", px, py, T, T);
    for (const y of [0, 8]) {
      rect(ctx, pal, "grass_light", px, py + y, T, 1);
      rect(ctx, pal, "grass_dark", px, py + y + 5, T, 3);
    }
    return;
  }
  drawCobbles(ctx, pal, px, py, tx, ty, t);
  if (id === GROUND.PUDDLE) {
    rect(ctx, pal, "shadow", px + 3, py + 6, 10, 5);
    rect(ctx, pal, "shadow", px + 5, py + 5, 6, 7);
    const o = Math.floor(t / 500 + tx + ty) % 3;
    rect(ctx, pal, "water_dark", px + 5 + o, py + 7, 4, 1);
    rect(ctx, pal, "water_dark", px + 7 - o, py + 9, 3, 1);
  } else if (id === GROUND.GUTTER || id === GROUND.DRAIN) {
    rect(ctx, pal, "ink", px + 11, py, 3, T);
    const o = Math.floor(t / 70 + ty * 5) % T;
    rect(ctx, pal, "water_dark", px + 12, py + o, 1, Math.min(3, T - o));
    if (id === GROUND.DRAIN) {
      rect(ctx, pal, "ink", px + 8, py + 4, 8, 9);
      for (let i = 5; i < 12; i += 2) rect(ctx, pal, "stone", px + 9, py + i, 6, 1);
    }
  }
}

function drawBricks(ctx: Ctx, pal: Palette, px: number, py: number, ty: number) {
  rect(ctx, pal, "earth_dark", px, py, T, T);
  for (let r = 0; r < 4; r++) {
    const off = (r + ty * 4) % 2 ? 4 : 0;
    for (let c = -1; c < 2; c++) {
      const x0 = Math.max(0, c * 8 + off);
      const x1 = Math.min(T, c * 8 + off + 7);
      if (x1 > x0) rect(ctx, pal, "earth_mid", px + x0, py + r * 4, x1 - x0, 3);
    }
  }
}

function drawPlaster(ctx: Ctx, pal: Palette, px: number, py: number) {
  rect(ctx, pal, "shadow", px, py, T, T);
  rect(ctx, pal, "stone", px, py + 12, T, 1);
  rect(ctx, pal, "earth_dark", px, py + 14, T, 2);
}

/** Lettering on a wall sign: pixel rows from src/content/signs.json. */
function drawSign(ctx: Ctx, pal: Palette, px: number, py: number, id: string) {
  const sign = (signs as Record<string, { role: string; x: number; y: number; rows: string[] }>)[id];
  if (!sign) return;
  sign.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++)
      if (row[c] === "#") rect(ctx, pal, sign.role as ColorRole, px + sign.x + c, py + sign.y + r, 1, 1);
  });
}

function drawObject(ctx: Ctx, pal: Palette, id: number, px: number, py: number, tx: number, ty: number) {
  if (id === OBJECT.ROOF_CAP) {
    rect(ctx, pal, "ink", px, py, T, T);
    // Sloping tiles above a projecting cornice, not a flat wall strip.
    for (let y = 2; y < 12; y += 3) {
      rect(ctx, pal, "shadow", px, py + y, T, 1);
      for (let x = (y % 2) * 4; x < T; x += 8)
        rect(ctx, pal, "grass_mid", px + x, py + y, 1, 3);
    }
    rect(ctx, pal, "stone", px, py + 12, T, 1);
    rect(ctx, pal, "shadow", px, py + 13, T, 2);
    return;
  }
  if (id === OBJECT.UPPER_WALL || id === OBJECT.UPPER_WINDOW) {
    rect(ctx, pal, "shadow", px, py, T, T);
    rect(ctx, pal, "grass_mid", px + 1, py + 1, T - 2, T - 3);
    rect(ctx, pal, "stone", px, py + 14, T, 1);
    rect(ctx, pal, "ink", px, py + 15, T, 1);
    if (id === OBJECT.UPPER_WINDOW) {
      rect(ctx, pal, "ink", px + 4, py + 2, 8, 11);
      rect(ctx, pal, "water_dark", px + 5, py + 3, 6, 8);
      rect(ctx, pal, "stone", px + 5, py + 3, 1, 8);
      rect(ctx, pal, "shadow", px + 7, py + 3, 1, 8);
      rect(ctx, pal, "shadow", px + 5, py + 7, 6, 1);
      rect(ctx, pal, "chalk", px + 3, py + 12, 10, 1);
    } else {
      rect(ctx, pal, "shadow", px + 3 + tx % 4, py + 5, 1, 4);
      rect(ctx, pal, "shadow", px + 4 + tx % 4, py + 8, 3, 1);
    }
    return;
  }
  if (id === OBJECT.PLASTER) {
    drawPlaster(ctx, pal, px, py);
    return;
  }
  if (id === OBJECT.FLAT_WINDOW) {
    drawPlaster(ctx, pal, px, py);
    rect(ctx, pal, "ink", px + 1, py + 1, 14, 12);
    rect(ctx, pal, "sky", px + 3, py + 2, 10, 9);
    rect(ctx, pal, "water_dark", px + 3, py + 7, 10, 4);
    rect(ctx, pal, "shadow", px + 4 + (tx % 2) * 3, py + 5, 4, 6);
    rect(ctx, pal, "chalk", px + 7, py + 2, 1, 9);
    rect(ctx, pal, "water", px + 4, py + 3, 1, 3);
    rect(ctx, pal, "water", px + 11, py + 2, 1, 4);
    rect(ctx, pal, "ink", px, py + 12, T, 2);
    return;
  }
  if (id === OBJECT.BED || id === OBJECT.BED_FOOT) {
    rect(ctx, pal, "ink", px + 2, py, 12, T);
    rect(ctx, pal, "stone", px + 3, py, 10, T);
    if (id === OBJECT.BED) {
      rect(ctx, pal, "chalk", px + 4, py + 1, 8, 4);
      rect(ctx, pal, "water_dark", px + 4, py + 6, 8, 10);
      rect(ctx, pal, "water", px + 4, py + 7, 8, 1);
    } else {
      rect(ctx, pal, "water_dark", px + 4, py, 8, 13);
      rect(ctx, pal, "water", px + 5, py + 5, 6, 1);
      rect(ctx, pal, "ink", px + 2, py + 13, 12, 3);
    }
    rect(ctx, pal, "ink", px + 1, py, 1, T);
    rect(ctx, pal, "ink", px + 14, py, 1, T);
    return;
  }
  if (id === OBJECT.WARDROBE) {
    rect(ctx, pal, "ink", px + 1, py, 14, T);
    rect(ctx, pal, "earth_dark", px + 2, py, 12, T);
    rect(ctx, pal, "earth_mid", px + 3, py + 1, 4, 13);
    rect(ctx, pal, "earth_mid", px + 9, py + 1, 4, 13);
    rect(ctx, pal, "accent", px + 7, py + 7, 1, 1);
    rect(ctx, pal, "accent", px + 9, py + 7, 1, 1);
    return;
  }
  if (id === OBJECT.RADIO) {
    rect(ctx, pal, "earth_dark", px + 1, py + 10, 14, 6);
    rect(ctx, pal, "ink", px + 2, py + 2, 12, 9);
    rect(ctx, pal, "earth_mid", px + 3, py + 3, 10, 7);
    rect(ctx, pal, "ink", px + 4, py + 4, 5, 5);
    rect(ctx, pal, "stone", px + 5, py + 5, 3, 3);
    rect(ctx, pal, "chalk", px + 11, py + 4, 1, 1);
    rect(ctx, pal, "chalk", px + 11, py + 7, 1, 1);
    rect(ctx, pal, "ink", px + 4, py + 2, 7, 1);
    return;
  }
  if (id === OBJECT.STOVE) {
    drawPlaster(ctx, pal, px, py);
    rect(ctx, pal, "ink", px + 1, py + 6, 14, 10);
    rect(ctx, pal, "stone", px + 2, py + 7, 12, 8);
    rect(ctx, pal, "ink", px + 5, py + 10, 6, 4);
    rect(ctx, pal, "clay", px + 6, py + 11, 4, 2);
    // The coffee pot.
    rect(ctx, pal, "ink", px + 5, py + 1, 7, 6);
    rect(ctx, pal, "water", px + 6, py + 2, 5, 4);
    rect(ctx, pal, "ink", px + 12, py + 3, 2, 1);
    rect(ctx, pal, "chalk", px + 7, py + 3, 1, 2);
    return;
  }
  if (id === OBJECT.SHELF) {
    drawPlaster(ctx, pal, px, py);
    for (const [y, roles] of [[2, ["water_dark", "grass_mid", "clay", "water"]], [9, ["clay", "water_dark", "chalk", "grass_mid"]]] as const) {
      roles.forEach((role, i) => {
        rect(ctx, pal, role, px + 1 + i * 4, py + y + 1, 2, 4);
        rect(ctx, pal, role, px + 1 + i * 4, py + y, 1, 1);
      });
      rect(ctx, pal, "ink", px, py + y + 5, T, 1);
    }
    return;
  }
  if (id === OBJECT.LANTERN) {
    drawPlaster(ctx, pal, px, py);
    rect(ctx, pal, "ink", px + 7, py, 2, 3);
    rect(ctx, pal, "ink", px + 4, py + 3, 8, 10);
    rect(ctx, pal, "field", px + 5, py + 4, 6, 8);
    rect(ctx, pal, "paper", px + 7, py + 6, 2, 4);
    rect(ctx, pal, "ink", px + 5, py + 8, 6, 1);
    return;
  }
  if (id === OBJECT.COUNTER || id === OBJECT.URN) {
    rect(ctx, pal, "earth_dark", px, py + 2, T, 14);
    rect(ctx, pal, "earth_mid", px, py + 2, T, 5);
    rect(ctx, pal, "clay", px, py + 3, T, 1);
    rect(ctx, pal, "ink", px, py + 7, T, 1);
    rect(ctx, pal, "ink", px, py + 15, T, 1);
    rect(ctx, pal, "ink", px + 7, py + 8, 1, 7);
    if (id === OBJECT.URN) {
      rect(ctx, pal, "ink", px + 3, py - 3, 8, 9);
      rect(ctx, pal, "stone", px + 4, py - 2, 6, 7);
      rect(ctx, pal, "chalk", px + 5, py - 1, 1, 5);
      rect(ctx, pal, "ink", px + 11, py + 2, 1, 1);
      rect(ctx, pal, "paper", px + 12, py + 3, 3, 3);
      rect(ctx, pal, "ink", px + 13, py + 3, 1, 1);
    }
    return;
  }
  if (id === OBJECT.CAFE_TABLE || id === OBJECT.TABLE) {
    rect(ctx, pal, "ink", px + 1, py + 8, 14, 6);
    rect(ctx, pal, "earth_mid", px + 2, py + 7, 12, 5);
    rect(ctx, pal, "clay", px + 3, py + 8, 10, 1);
    rect(ctx, pal, "earth_dark", px + 3, py + 13, 2, 3);
    rect(ctx, pal, "earth_dark", px + 11, py + 13, 2, 3);
    if (id === OBJECT.CAFE_TABLE) {
      // A chair, upside down on the table.
      rect(ctx, pal, "earth_dark", px + 4, py + 5, 8, 2);
      rect(ctx, pal, "earth_dark", px + 4, py + 1, 1, 4);
      rect(ctx, pal, "earth_dark", px + 11, py + 1, 1, 4);
      rect(ctx, pal, "ink", px + 4, py, 8, 1);
    } else {
      rect(ctx, pal, "grass_dark", px + 5, py + 2, 2, 6);
      rect(ctx, pal, "grass_dark", px + 5, py + 1, 1, 1);
      rect(ctx, pal, "chalk", px + 9, py + 5, 2, 3);
    }
    return;
  }
  if (id === OBJECT.FLAT_DOOR) {
    drawPlaster(ctx, pal, px, py);
    rect(ctx, pal, "ink", px + 1, py, 14, T);
    rect(ctx, pal, "earth_dark", px + 3, py, 10, T);
    rect(ctx, pal, "earth_mid", px + 4, py + 2, 8, 5);
    rect(ctx, pal, "accent", px + 10, py + 9, 2, 1);
    return;
  }
  if (id === OBJECT.ROOF) {
    rect(ctx, pal, "ink", px, py, T, T);
    for (let i = 3; i < T; i += 4) rect(ctx, pal, "shadow", px, py + i, T, 1);
    if (hash(tx, ty) < 0.12) {
      rect(ctx, pal, "shadow", px + 5, py + 5, 6, 6);
      rect(ctx, pal, "ink", px + 7, py + 7, 2, 2);
    }
    return;
  }
  if (id === OBJECT.CRATES) {
    rect(ctx, pal, "ink", px + 1, py + 13, 14, 3);
    rect(ctx, pal, "earth_dark", px + 2, py + 5, 12, 10);
    rect(ctx, pal, "earth_mid", px + 3, py + 6, 10, 2);
    rect(ctx, pal, "earth_mid", px + 3, py + 9, 10, 2);
    rect(ctx, pal, "earth_mid", px + 3, py + 12, 10, 2);
    rect(ctx, pal, "earth_dark", px + 4 + (tx % 2) * 2, py, 8, 5);
    rect(ctx, pal, "earth_mid", px + 5 + (tx % 2) * 2, py + 1, 6, 2);
    return;
  }
  if (id === OBJECT.BARREL) {
    rect(ctx, pal, "ink", px + 2, py + 13, 12, 3);
    rect(ctx, pal, "ink", px + 3, py + 1, 10, 14);
    rect(ctx, pal, "earth_mid", px + 4, py + 3, 8, 11);
    rect(ctx, pal, "earth_dark", px + 6, py + 3, 1, 11);
    rect(ctx, pal, "earth_dark", px + 9, py + 3, 1, 11);
    rect(ctx, pal, "earth_dark", px + 4, py + 2, 8, 2);
    rect(ctx, pal, "stone", px + 3, py + 5, 10, 1);
    rect(ctx, pal, "stone", px + 3, py + 11, 10, 1);
    return;
  }
  if (id === OBJECT.STAND || id === OBJECT.TOTE) {
    // Concrete tiers under a tin roof.
    rect(ctx, pal, "shadow", px, py, T, T);
    rect(ctx, pal, "ink", px, py, T, 3);
    for (let y = 6; y < T; y += 4) rect(ctx, pal, "stone", px, py + y, T, 1);
    if (id === OBJECT.TOTE) {
      rect(ctx, pal, "ink", px + 1, py + 3, 14, 11);
      for (let r = 0; r < 3; r++) {
        rect(ctx, pal, "chalk", px + 3, py + 5 + r * 3, 2, 1);
        rect(ctx, pal, "stone", px + 7, py + 5 + r * 3, 3 + (r % 2) * 2, 1);
      }
    }
    return;
  }
  if (id === OBJECT.COFFEE_STALL) {
    // A handcart under a striped awning, with a tin urn and a paper cup.
    rect(ctx, pal, "ink", px, py, T, 4);
    for (let x = 1; x < T - 1; x += 4) rect(ctx, pal, "paper", px + x, py + 1, 2, 2);
    rect(ctx, pal, "ink", px + 1, py + 4, 1, 5);
    rect(ctx, pal, "ink", px + 14, py + 4, 1, 5);
    rect(ctx, pal, "ink", px + 5, py + 4, 6, 6);
    rect(ctx, pal, "stone", px + 6, py + 5, 4, 5);
    rect(ctx, pal, "chalk", px + 7, py + 5, 1, 4);
    rect(ctx, pal, "paper", px + 11, py + 7, 2, 2);
    rect(ctx, pal, "ink", px, py + 9, T, 5);
    rect(ctx, pal, "earth_mid", px + 1, py + 10, 14, 3);
    rect(ctx, pal, "clay", px + 1, py + 10, 14, 1);
    rect(ctx, pal, "ink", px + 2, py + 13, 3, 3);
    rect(ctx, pal, "ink", px + 11, py + 13, 3, 3);
    return;
  }
  if (id === OBJECT.RAIL) {
    rect(ctx, pal, "ink", px + 3, py + 8, 1, 6);
    rect(ctx, pal, "ink", px + 12, py + 8, 1, 6);
    rect(ctx, pal, "paper", px, py + 6, T, 2);
    rect(ctx, pal, "stone", px, py + 8, T, 1);
    return;
  }
  if (id === OBJECT.TRAP) {
    rect(ctx, pal, "ink", px + 1, py + 1, 14, 14);
    rect(ctx, pal, "grass_mid", px + 2, py + 2, 12, 12);
    rect(ctx, pal, "shadow", px + 4, py + 5, 8, 9);
    for (let x = 5; x < 12; x += 2) rect(ctx, pal, "stone", px + x, py + 5, 1, 9);
    rect(ctx, pal, "chalk", px + 7, py + 2, 2, 2);
    return;
  }
  if (id === OBJECT.STATUE) {
    // Plinth, with a rider and lance above it.
    rect(ctx, pal, "ink", px + 1, py + 14, 14, 2);
    rect(ctx, pal, "shadow", px + 2, py + 9, 12, 6);
    rect(ctx, pal, "stone", px + 3, py + 10, 10, 4);
    rect(ctx, pal, "chalk", px + 3, py + 10, 10, 1);
    rect(ctx, pal, "ink", px + 4, py + 5, 8, 4);
    rect(ctx, pal, "ink", px + 4, py + 8, 1, 2);
    rect(ctx, pal, "ink", px + 11, py + 8, 1, 2);
    rect(ctx, pal, "ink", px + 11, py + 3, 2, 3);
    rect(ctx, pal, "ink", px + 6, py + 1, 3, 5);
    rect(ctx, pal, "stone", px + 7, py + 2, 1, 1);
    for (let i = 0; i < 6; i++) rect(ctx, pal, "ink", px + 9 - i, py + i, 1, 1);
    return;
  }
  drawBricks(ctx, pal, px, py, ty);
  switch (id) {
    case OBJECT.SHUTTERS:
      rect(ctx, pal, "ink", px + 2, py + 2, 12, 12);
      rect(ctx, pal, "shadow", px + 3, py + 3, 10, 10);
      for (let i = 4; i < 13; i += 2) rect(ctx, pal, "ink", px + 3, py + i, 10, 1);
      rect(ctx, pal, "ink", px + 7, py + 3, 2, 10);
      break;
    case OBJECT.POSTER:
      rect(ctx, pal, "ink", px + 3, py + 2, 10, 12);
      rect(ctx, pal, "chalk", px + 4, py + 3, 8, 10);
      rect(ctx, pal, "stone", px + 5, py + 4, 6, 2);
      for (let i = 7; i < 12; i += 2) rect(ctx, pal, "stone", px + 5, py + i, 5 - (i % 3), 1);
      rect(ctx, pal, "earth_mid", px + 10, py + 11, 2, 2);
      break;
    case OBJECT.PIPE:
      rect(ctx, pal, "ink", px + 6, py, 5, T);
      rect(ctx, pal, "stone", px + 7, py, 2, T);
      rect(ctx, pal, "shadow", px + 9, py, 1, T);
      rect(ctx, pal, "ink", px + 5, py + 4, 7, 2);
      rect(ctx, pal, "ink", px + 5, py + 12, 7, 2);
      break;
    case OBJECT.DOOR:
      rect(ctx, pal, "ink", px + 2, py, 12, T);
      rect(ctx, pal, "earth_mid", px + 4, py + 2, 8, 12);
      rect(ctx, pal, "earth_dark", px + 7, py + 2, 2, 12);
      rect(ctx, pal, "accent", px + 5, py + 8, 1, 2);
      break;
    case OBJECT.WINDOW:
      rect(ctx, pal, "ink", px + 2, py + 2, 12, 12);
      rect(ctx, pal, "field", px + 3, py + 3, 10, 10);
      rect(ctx, pal, "clay", px + 3, py + 3, 10, 1);
      rect(ctx, pal, "clay", px + 7, py + 3, 1, 5);
      // The cat on the sill.
      rect(ctx, pal, "ink", px + 5, py + 9, 6, 4);
      rect(ctx, pal, "ink", px + 9, py + 6, 3, 4);
      rect(ctx, pal, "ink", px + 9, py + 5, 1, 1);
      rect(ctx, pal, "ink", px + 11, py + 5, 1, 1);
      rect(ctx, pal, "ink", px + 4, py + 8, 1, 3);
      rect(ctx, pal, "field", px + 9, py + 7, 1, 1);
      rect(ctx, pal, "field", px + 11, py + 7, 1, 1);
      break;
    case OBJECT.SHOP_WINDOW:
      // A lit shopfront: signboard, two panes, slips pinned behind the glass.
      rect(ctx, pal, "ink", px + 1, py + 1, 14, 14);
      rect(ctx, pal, "clay", px + 2, py + 2, 12, 2);
      rect(ctx, pal, "field", px + 2, py + 5, 12, 8);
      rect(ctx, pal, "ink", px + 7, py + 5, 2, 8);
      for (const y of [6, 10]) {
        rect(ctx, pal, "paper", px + 3, py + y, 2, 2);
        rect(ctx, pal, "paper", px + 10, py + y, 3, 2);
      }
      rect(ctx, pal, "clay", px + 5, py + 8, 1, 2);
      break;
    case OBJECT.BAR_SIGN:
      rect(ctx, pal, "ink", px + 1, py + 2, 14, 11);
      rect(ctx, pal, "clay", px + 2, py + 3, 12, 1);
      rect(ctx, pal, "clay", px + 2, py + 11, 12, 1);
      drawSign(ctx, pal, px, py, "bar");
      break;
    case OBJECT.ODDS_BOARD:
      rect(ctx, pal, "ink", px + 1, py, 14, T);
      rect(ctx, pal, "clay", px + 2, py + 1, 12, 1);
      drawSign(ctx, pal, px, py, "odds");
      break;
    case OBJECT.BICYCLE:
      for (const x of [2, 9]) {
        rect(ctx, pal, "ink", px + x, py + 8, 5, 5);
        rect(ctx, pal, "earth_mid", px + x + 1, py + 9, 3, 3);
      }
      rect(ctx, pal, "stone", px + 4, py + 6, 8, 1);
      rect(ctx, pal, "stone", px + 6, py + 6, 1, 5);
      rect(ctx, pal, "stone", px + 11, py + 4, 1, 6);
      rect(ctx, pal, "stone", px + 10, py + 4, 3, 1);
      rect(ctx, pal, "ink", px + 4, py + 5, 3, 1);
      break;
    case OBJECT.WASHING:
      rect(ctx, pal, "ink", px, py + 3, T, 1);
      rect(ctx, pal, "chalk", px + 2, py + 4, 5, 7);
      rect(ctx, pal, "stone", px + 2, py + 10, 5, 1);
      rect(ctx, pal, "sky", px + 9, py + 4, 5, 6);
      rect(ctx, pal, "stone", px + 9, py + 9, 5, 1);
      break;
    case OBJECT.LAMP:
      rect(ctx, pal, "ink", px + 7, py + 1, 2, 3);
      rect(ctx, pal, "ink", px + 4, py + 4, 8, 1);
      rect(ctx, pal, "ink", px + 5, py + 5, 6, 8);
      rect(ctx, pal, "field", px + 6, py + 6, 4, 6);
      rect(ctx, pal, "paper", px + 7, py + 7, 2, 3);
      rect(ctx, pal, "ink", px + 6, py + 13, 4, 1);
      break;
  }
}

// ---- Things in the scene ----

/** Simple figure: coat, head and hat. */
export function drawCharacter(ctx: Ctx, pal: Palette, px: number, py: number, facing: Direction, spriteId: string, stepping = false) {
  const s = SPRITES[spriteId] ?? DEFAULT_SPRITE;
  const lift = s.tall ? 4 : 0;
  const top = py - lift - (stepping ? 1 : 0);
  rect(ctx, pal, "ink", px + 3, py + 14, 10, 2);
  rect(ctx, pal, s.coat, px + 4, top + 7, 8, py + 15 - (top + 7));
  if (s.tall) rect(ctx, pal, s.coat, px + 3, top + 8, 10, 6);
  rect(ctx, pal, s.face ?? "shadow", px + 5, top + 2, 6, 5);
  if (facing === "up") rect(ctx, pal, s.hat, px + 5, top + 2, 6, 4);
  else if (s.face) {
    if (facing === "down") {
      rect(ctx, pal, "ink", px + 6, top + 5, 1, 1);
      rect(ctx, pal, "ink", px + 9, top + 5, 1, 1);
    } else rect(ctx, pal, "ink", px + (facing === "left" ? 5 : 10), top + 5, 1, 1);
  }
  rect(ctx, pal, s.hat, px + 5, top, 6, 3);
  if (s.brim) rect(ctx, pal, "stone", px + 5, top + 2, 6, 1);
  if (s.brim) rect(ctx, pal, s.hat, px + 3, top + 3, 10, 1);
  else if (facing !== "up") rect(ctx, pal, "ink", px + 5, top + 3, 6, 1);
  if (facing === "down") {
    rect(ctx, pal, "ink", px + 8, top + 8, 1, py + 14 - (top + 8));
    if (s.trim) {
      rect(ctx, pal, s.trim, px + 6, top + 9, 1, 1);
      rect(ctx, pal, s.trim, px + 6, top + 11, 1, 1);
    }
  }
}

/** The dead man, lying across two tiles. */
function drawBody(ctx: Ctx, pal: Palette, px: number, py: number, clue: boolean, t: number) {
  rect(ctx, pal, "earth_dark", px + 5, py + 10, 22, 5);
  rect(ctx, pal, "earth_dark", px + 9, py + 14, 12, 2);
  rect(ctx, pal, "stone", px + 9, py + 5, 15, 7);
  rect(ctx, pal, "stone", px + 12, py + 12, 7, 2);
  rect(ctx, pal, "shadow", px + 24, py + 6, 6, 2);
  rect(ctx, pal, "shadow", px + 24, py + 9, 6, 2);
  rect(ctx, pal, "paper", px + 3, py + 5, 6, 6);
  rect(ctx, pal, "ink", px + 3, py + 5, 2, 6);
  rect(ctx, pal, "shadow", px + 16, py + 5, 1, 7);
  if (clue && Math.floor(t / 450) % 2 === 0) rect(ctx, pal, "accent", px + 13, py + 7, 2, 2);
}

/** The flat's table, with the rent notice and ledger page on top. */
function drawTable(ctx: Ctx, pal: Palette, px: number, py: number, w: number, clue: boolean, t: number) {
  const width = w * T;
  rect(ctx, pal, "ink", px + 1, py + 4, width - 2, 8);
  rect(ctx, pal, "earth_mid", px + 2, py + 3, width - 4, 6);
  rect(ctx, pal, "clay", px + 3, py + 4, width - 6, 1);
  rect(ctx, pal, "earth_dark", px + 3, py + 11, 3, 5);
  rect(ctx, pal, "earth_dark", px + width - 6, py + 11, 3, 5);
  rect(ctx, pal, "paper", px + 6, py + 2, 8, 6);
  rect(ctx, pal, "stone", px + 8, py + 4, 5, 1);
  rect(ctx, pal, "chalk", px + width - 13, py + 3, 8, 5);
  rect(ctx, pal, "stone", px + width - 11, py + 5, 4, 1);
  if (clue && Math.floor(t / 450) % 2 === 0) rect(ctx, pal, "accent", px + width - 8, py + 2, 2, 2);
}

/** A wall telephone; the ringing glint doubles as its visual ring. */
function drawTelephone(ctx: Ctx, pal: Palette, px: number, py: number, clue: boolean, t: number) {
  const shake = clue && Math.floor(t / 160) % 2 === 0 ? 1 : 0;
  rect(ctx, pal, "ink", px + 4, py + 2, 8, 12);
  rect(ctx, pal, "stone", px + 5, py + 5, 6, 7);
  rect(ctx, pal, "chalk", px + 4 + shake, py + 2, 8, 3);
  rect(ctx, pal, "ink", px + 7, py + 7, 2, 2);
  rect(ctx, pal, "ink", px + 7, py + 12, 1, 4);
  if (clue && Math.floor(t / 450) % 2 === 0) {
    rect(ctx, pal, "accent", px + 2, py + 3, 1, 3);
    rect(ctx, pal, "accent", px + 13, py + 3, 1, 3);
  }
}

function drawEnvelope(ctx: Ctx, pal: Palette, px: number, py: number, clue: boolean, t: number) {
  rect(ctx, pal, "ink", px + 2, py + 6, 12, 8);
  rect(ctx, pal, "paper", px + 3, py + 6, 10, 6);
  rect(ctx, pal, "stone", px + 4, py + 7, 3, 1);
  rect(ctx, pal, "stone", px + 9, py + 7, 3, 1);
  if (clue && Math.floor(t / 450) % 2 === 0) rect(ctx, pal, "accent", px + 7, py + 9, 2, 2);
}

function lightScale(light: LightDef, i: number, t: number): number {
  if (!light.flicker) return 1;
  const phase = (t + i * 1700) % FLICKER_PERIOD_MS;
  if (phase < FLICKER_MS) return 0.55;
  if (phase > FLICKER_MS * 2 && phase < FLICKER_MS * 3) return 0.8;
  return 1;
}

/** Dithered lamplight: warm pixels scattered over whatever is underneath. */
function drawGlow(ctx: Ctx, pal: Palette, map: MapDef, camX: number, camY: number, t: number) {
  map.lights.forEach((light, i) => {
    const r = light.radius * T * lightScale(light, i, t);
    const cx = Math.round(light.x * T), cy = Math.round(light.y * T);
    for (let wy = Math.max(camY, Math.floor(cy - r)); wy <= Math.min(camY + H - 1, cy + r); wy++) {
      for (let wx = Math.max(camX, Math.floor(cx - r)); wx <= Math.min(camX + W - 1, cx + r); wx++) {
        const level = 1 - Math.hypot(wx - cx, wy - cy) / r;
        if (level <= 0 || level * GLOW_COVERAGE <= dither(wx, wy)) continue;
        const object = map.objects[Math.floor(wy / T)]?.[Math.floor(wx / T)] ?? 0;
        if (object === OBJECT.ROOF || object === OBJECT.WINDOW || object === OBJECT.SHOP_WINDOW || object === OBJECT.FLAT_WINDOW || object === OBJECT.LAMP || object === OBJECT.LANTERN || object === OBJECT.STOVE) continue;
        const role = light.tone === "cool"
          ? level > 0.8 ? "chalk" : level > 0.42 ? "sky" : "stone"
          : level > 0.8 ? "field" : level > 0.42 ? "clay" : "earth_mid";
        rect(ctx, pal, role, wx - camX, wy - camY, 1, 1);
      }
    }
  });
}

function drawRain(ctx: Ctx, pal: Palette, t: number) {
  for (let i = 0; i < RAIN_DROPS; i++) {
    const near = i % 3 === 0;
    const speed = RAIN_SPEED * (near ? 1.25 : 0.85 + hash(i, 7) * 0.2);
    const y = ((hash(i, 1) * (H + 12) + (t / 1000) * speed) % (H + 12)) - 6;
    const x = (hash(i, 2) * W + W - y * 0.3) % W;
    rect(ctx, pal, near ? "sky" : "stone", x, y, 1, near ? 3 : 2);
    rect(ctx, pal, near ? "sky" : "stone", x - 1, y + (near ? 3 : 2), 1, 2);
  }
}

/** Ordered-dither wipe to black, 0 (clear) to 1 (black). */
function drawFade(ctx: Ctx, pal: Palette, level: number) {
  if (level <= 0) return;
  if (level >= 1) return rect(ctx, pal, "ink", 0, 0, W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (dither(x, y) < level) rect(ctx, pal, "ink", x, y, 1, 1);
}

export interface ActorView {
  sprite: string;
  /** Position in pixels (fractional while moving). */
  px: number;
  py: number;
  facing: Direction;
  stepping: boolean;
}

/** An amber glint over a tile region. */
export interface GlintView {
  x: number;
  y: number;
  w: number;
  /** Draw the small blinking mark (props draw their own). */
  mark: boolean;
  /** Bracket the region: the player has been stuck a while. */
  strong: boolean;
}

function drawGlint(ctx: Ctx, pal: Palette, g: GlintView, camX: number, camY: number, t: number) {
  const px = g.x * T - camX, py = g.y * T - camY, w = g.w * T;
  if (g.mark && Math.floor(t / 450) % 2 === 0) rect(ctx, pal, "accent", px + w / 2 - 1, py + 7, 2, 2);
  if (!g.strong || Math.floor(t / 300) % 2) return;
  for (const [cx, sx] of [[px, 1], [px + w - 1, -1]] as const)
    for (const [cy, sy] of [[py, 1], [py + T - 1, -1]] as const) {
      rect(ctx, pal, "accent", Math.min(cx, cx + sx * 2), cy, 3, 1);
      rect(ctx, pal, "accent", cx, Math.min(cy, cy + sy * 2), 1, 3);
    }
}

export interface RenderView {
  map: MapDef;
  pal: Palette;
  /** The camera follows this point (the player), in pixels. */
  camPx: number;
  camPy: number;
  actors: ActorView[];
  /** Ids of props present under the current conditions. */
  visibleProps: string[];
  /** Ids of props currently showing a clue glint. */
  clues: string[];
  glints: GlintView[];
  time: number;
  fade: number;
}

export function renderWorld(ctx: Ctx, v: RenderView) {
  const { map, pal } = v;
  const mapW = map.width * T;
  const mapH = map.height * T;
  const camX = Math.round(Math.max(0, Math.min(mapW - W, v.camPx + T / 2 - W / 2)));
  const camY = Math.round(Math.max(0, Math.min(mapH - H, v.camPy + T / 2 - H / 2)));

  rect(ctx, pal, "ink", 0, 0, W, H);
  const x0 = Math.floor(camX / T), y0 = Math.floor(camY / T);
  const x1 = Math.min(map.width - 1, x0 + W / T + 1);
  const y1 = Math.min(map.height - 1, y0 + Math.ceil(H / T) + 1);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      drawGround(ctx, pal, map.ground[ty]?.[tx] ?? GROUND.VOID, tx * T - camX, ty * T - camY, tx, ty, v.time);
      const o = map.objects[ty]?.[tx] ?? 0;
      if (o) drawObject(ctx, pal, o, tx * T - camX, ty * T - camY, tx, ty);
    }
  drawGlow(ctx, pal, map, camX, camY, v.time);
  for (const p of map.props) {
    if (!v.visibleProps.includes(p.id)) continue;
    const px = p.x * T - camX, py = p.y * T - camY;
    const clue = v.clues.includes(p.id);
    if (p.sprite === "body") drawBody(ctx, pal, px, py, clue, v.time);
    else if (p.sprite === "table") drawTable(ctx, pal, px, py, p.w ?? 1, clue, v.time);
    else if (p.sprite === "telephone") drawTelephone(ctx, pal, px, py, clue, v.time);
    else if (p.sprite === "envelope") drawEnvelope(ctx, pal, px, py, clue, v.time);
  }
  for (const g of v.glints) drawGlint(ctx, pal, g, camX, camY, v.time);
  for (const a of [...v.actors].sort((a, b) => a.py - b.py))
    drawCharacter(ctx, pal, a.px - camX, a.py - camY, a.facing, a.sprite, a.stepping);
  for (const o of map.overheads ?? []) {
    const x = o.x * T - camX, y = o.y * T - camY, width = o.w * T;
    if (o.kind === "arch") {
      // A shallow stone bridge: the opening remains fully walkable underneath.
      rect(ctx, pal, "ink", x, y, width, 8);
      rect(ctx, pal, "shadow", x, y, width, 5);
      rect(ctx, pal, "stone", x, y, width, 1);
      for (let i = 8; i < width; i += 12) rect(ctx, pal, "ink", x + i, y + 1, 1, 4);
      rect(ctx, pal, "shadow", x, y + 5, 5, 5);
      rect(ctx, pal, "shadow", x + width - 5, y + 5, 5, 5);
    } else {
      for (let i = 0; i < width; i++) {
        const sag = Math.round(Math.sin(i / width * Math.PI) * 3);
        rect(ctx, pal, "stone", x + i, y + sag, 1, 1);
      }
      for (let i = 10; i < width - 8; i += 16) {
        rect(ctx, pal, "shadow", x + i + 1, y + 4, 8, 10);
        rect(ctx, pal, "stone", x + i, y + 3, 7, 8);
        rect(ctx, pal, "chalk", x + i, y + 3, 1, 7);
      }
    }
  }
  if (map.rain) drawRain(ctx, pal, v.time);
  drawFade(ctx, pal, v.fade);
}

// ---- The dog track ----

export interface RaceView {
  /** Each dog's trap, whether Ek backed it, and how far round the lap it is (0 to 1). */
  dogs: { trap: number; mine: boolean; p: number }[];
  running: boolean;
  time: number;
}

const TRACK_ROLES: ColorRole[] = ["ink", "shadow", "stone", "chalk", "paper", "grass_dark", "grass_mid"];
let trackPixels: Uint8Array | null = null;

/** The oval from above, worked out once: stands, rails, sand and infield as role indexes. */
function trackMap(): Uint8Array {
  if (trackPixels) return trackPixels;
  const k = RACE_TRACK;
  const cy = (k.yTop + k.yBottom) / 2, r = (k.yBottom - k.yTop) / 2;
  const px = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = Math.max(k.x0, Math.min(k.x1, x));
      const d = Math.hypot(x - nx, y - cy);
      const band = Math.abs(d - r);
      let role = 0;
      if (band <= k.halfWidth) role = hash(x, y) < 0.07 ? 2 : 3;
      else if (band <= k.halfWidth + 1) role = 4;
      else if (d < r) role = hash(x, y) < 0.12 ? 6 : 5;
      else if (y < cy - r - k.halfWidth - 4) role = y % 6 < 2 ? 1 : hash(x >> 1, y >> 1) < 0.3 ? 2 : 0;
      px[y * W + x] = role;
    }
  trackPixels = px;
  return px;
}

/** Where a dog is, a fraction of the lap from the traps, in a lane offset from the centre line. */
function trackPoint(p: number, lane: number): { x: number; y: number; dir: Direction } {
  const k = RACE_TRACK;
  const cy = (k.yTop + k.yBottom) / 2, r = (k.yBottom - k.yTop) / 2;
  const first = k.x1 - k.startX, bend = Math.PI * r, back = k.x1 - k.x0, home = k.finishX - k.x0;
  let d = p * (first + bend + back + bend + home);
  if (d < first) return { x: k.startX + d, y: k.yBottom + lane, dir: "right" };
  d -= first;
  if (d < bend) {
    const a = d / r;
    return { x: k.x1 + (r + lane) * Math.sin(a), y: cy + (r + lane) * Math.cos(a), dir: "up" };
  }
  d -= bend;
  if (d < back) return { x: k.x1 - d, y: k.yTop - lane, dir: "left" };
  d -= back;
  if (d < bend) {
    const a = d / r;
    return { x: k.x0 - (r + lane) * Math.sin(a), y: cy - (r + lane) * Math.cos(a), dir: "down" };
  }
  return { x: k.x0 + (d - bend), y: k.yBottom + lane, dir: "right" };
}

export function renderRace(ctx: Ctx, pal: Palette, v: RaceView) {
  const k = RACE_TRACK;
  const px = trackMap();
  for (let y = 0; y < H; y++) {
    let start = 0;
    for (let x = 1; x <= W; x++) {
      if (x < W && px[y * W + x] === px[y * W + start]) continue;
      rect(ctx, pal, TRACK_ROLES[px[y * W + start] ?? 0] ?? "ink", start, y, x - start, 1);
      start = x;
    }
  }
  // The line, then the traps.
  for (let y = k.yBottom - k.halfWidth; y <= k.yBottom + k.halfWidth; y++)
    rect(ctx, pal, y % 2 ? "ink" : "paper", k.finishX, y, 1, 1);
  const lanes = v.dogs.length;
  rect(ctx, pal, "ink", k.startX - 9, k.yBottom - k.halfWidth, 8, k.halfWidth * 2 + 1);
  v.dogs.forEach((_, i) => rect(ctx, pal, "stone", k.startX - 8, k.yBottom + (i - (lanes - 1) / 2) * k.laneGap - 1, 6, 2));
  v.dogs.forEach((dog, i) => {
    const at = trackPoint(dog.p, (i - (lanes - 1) / 2) * k.laneGap);
    const x = Math.round(at.x), y = Math.round(at.y);
    const stride = v.running && Math.floor(v.time / 90 + dog.trap) % 2 === 0 ? 1 : 0;
    const across = at.dir === "left" || at.dir === "right";
    const sign = at.dir === "right" || at.dir === "down" ? 1 : -1;
    // Nose at the point; body trails behind it.
    if (across) {
      rect(ctx, pal, "ink", Math.min(x, x - sign * (6 + stride)), y - 1, 7 + stride, 3);
      rect(ctx, pal, dog.mine ? "paper" : "stone", Math.min(x - sign * 2, x - sign * 4), y - 1, 3, 2);
      if (dog.mine) rect(ctx, pal, "ink", x - sign * 3, y - 4, 1, 2);
    } else {
      rect(ctx, pal, "ink", x - 1, Math.min(y, y - sign * (6 + stride)), 3, 7 + stride);
      rect(ctx, pal, dog.mine ? "paper" : "stone", x - 1, Math.min(y - sign * 2, y - sign * 4), 2, 3);
      if (dog.mine) rect(ctx, pal, "ink", x - 4, y - sign * 3, 2, 1);
    }
  });
}

export function renderBlank(ctx: Ctx, pal: Palette) {
  rect(ctx, pal, "ink", 0, 0, W, H);
}

/** Night skyline behind the title. */
export function renderTitle(ctx: Ctx, pal: Palette, time: number) {
  rect(ctx, pal, "shadow", 0, 0, W, H);
  // Broken cloud.
  for (let y = 30; y < 74; y++)
    for (let x = 0; x < W; x++) {
      const band = 0.5 + 0.5 * Math.sin(x / 19 + y / 7) * Math.cos(y / 11 - x / 31);
      if (band * 0.5 > dither(x, y)) rect(ctx, pal, "grass_light", x, y, 1, 1);
    }
  // Moon.
  for (let y = -9; y <= 9; y++) {
    const w = Math.round(Math.sqrt(81 - y * y));
    rect(ctx, pal, "chalk", 124 - w, 50 + y, w * 2, 1);
  }
  rect(ctx, pal, "stone", 120, 46, 3, 2);
  rect(ctx, pal, "stone", 127, 52, 2, 3);
  rect(ctx, pal, "stone", 121, 54, 2, 1);
  // Spire.
  for (let i = 0; i < 26; i++) rect(ctx, pal, "ink", 80 - Math.floor(i / 5), 44 + i, 1 + Math.floor(i / 5) * 2, 1);
  rect(ctx, pal, "ink", 74, 70, 13, 40);
  rect(ctx, pal, "clay", 79, 78, 3, 5);
  // Gabled houses.
  const houses = [[0, 30, 92], [30, 22, 84], [52, 22, 96], [87, 20, 88], [107, 26, 98], [133, 27, 86]] as const;
  houses.forEach(([x, w, top], n) => {
    rect(ctx, pal, "ink", x, top, w, H - top);
    for (let i = 1; i <= 6; i++) rect(ctx, pal, "ink", x + i * 2, top - i, Math.max(0, w - i * 4), 1);
    for (let wy = top + 6; wy < 122; wy += 9)
      for (let wx = x + 4; wx < x + w - 5; wx += 7) {
        const lit = hash(wx, wy, n);
        if (lit < 0.42) rect(ctx, pal, lit < 0.3 ? "field" : "clay", wx, wy, 3, 4);
      }
  });
  // Wet cobbles and reflections.
  rect(ctx, pal, "grass_dark", 0, 128, W, 16);
  for (let x = 0; x < W; x += 4) rect(ctx, pal, "grass_mid", x + (x % 8 ? 0 : 1), 130 + (x % 3) * 4, 3, 2);
  for (let x = 4; x < W; x += 7) if (hash(x, 3) < 0.4) rect(ctx, pal, "clay", x, 129 + Math.floor(hash(x, 5) * 3), 2, 9);
  drawRain(ctx, pal, time);
}
