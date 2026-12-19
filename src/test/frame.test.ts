import { beforeEach, describe, expect, it } from "vitest";
import paletteData from "@/content/palette.json";
import frameContent from "@/content/frames.json";
import { SAVE_KEY } from "@/game/config";
import { getPalette, PALETTE_NAMES } from "@/game/palette";
import {
  defaultFramePreference,
  FRAME_STORAGE_KEY,
  getFrameVariables,
  loadFramePreference,
  parseFramePreference,
  saveFramePreference,
} from "@/lib/frame";

beforeEach(() => localStorage.clear());

describe("case colours", () => {
  it("starts with Classic when no case preference is saved", () => {
    expect(loadFramePreference().theme).toBe("classic");
    expect(defaultFramePreference().theme).toBe("classic");
    expect(getFrameVariables(defaultFramePreference())["--frame-body"]).toBe(paletteData.frameColours.putty);
  });

  it("offers Classic, Midnight and Custom under the Choose Case Colour label", () => {
    expect(frameContent.options.map((option) => option.id)).toEqual(["classic", "default", "custom"]);
    expect(frameContent.options.map((option) => option.label)).toEqual(["Classic", "Midnight", "Custom"]);
    expect(frameContent.title).toBe("Choose Case Colour");
  });

  it("keeps Midnight free of casing overrides and canvas palettes at 16 roles", () => {
    expect(getFrameVariables({ ...defaultFramePreference(), theme: "default" })).toEqual({});
    expect(PALETTE_NAMES).toEqual(["day", "dusk", "interior", "night", "dawn"]);
    expect(Object.keys(getPalette("night"))).toEqual(Object.keys(getPalette("day")));
    expect(Object.keys(getPalette("dawn"))).toEqual(Object.keys(getPalette("day")));
    expect(Object.keys(getPalette("day"))).toHaveLength(16);
  });

  it("saves and restores the Classic choice locally", () => {
    const preference = { ...defaultFramePreference(), theme: "classic" as const };
    saveFramePreference(preference);
    expect(loadFramePreference()).toEqual(preference);
    expect(getFrameVariables(preference)["--frame-body"]).toBe(paletteData.frameColours.putty);
    expect(getFrameVariables(preference)["--frame-accent"]).toBe(paletteData.frameColours.burgundy);
  });

  it("preserves an existing dark case choice as Midnight", () => {
    const preference = { ...defaultFramePreference(), theme: "default" as const };
    saveFramePreference(preference);
    expect(loadFramePreference()).toEqual(preference);
    expect(getFrameVariables(loadFramePreference())).toEqual({});
  });

  it("resets an applied Midnight choice to Classic", () => {
    saveFramePreference({ ...defaultFramePreference(), theme: "default" });
    saveFramePreference(defaultFramePreference());
    expect(loadFramePreference().theme).toBe("classic");
  });

  it("restores exact Custom Body, Bezel and Buttons colours", () => {
    const preference = { theme: "custom" as const, custom: { body: "plum", bezel: "river", buttons: "ochre" } };
    saveFramePreference(preference);
    expect(loadFramePreference()).toEqual(preference);
    const variables = getFrameVariables(preference);
    expect(variables["--frame-body"]).toBe(paletteData.frameColours.plum);
    expect(variables["--frame-bezel"]).toBe(paletteData.frameColours.river);
    expect(variables["--frame-button"]).toBe(paletteData.frameColours.ochre);
  });

  it("rejects malformed preferences, removed themes and colours outside the curated swatches", () => {
    const custom = { body: "atoll", bezel: "charcoal", buttons: "offwhite" };
    expect(parseFramePreference({ theme: "custom" })).toEqual(defaultFramePreference());
    expect(parseFramePreference({ theme: "classicColour", custom })).toEqual(defaultFramePreference());
    expect(parseFramePreference({ theme: "custom", custom: { body: "neon", bezel: "ink", buttons: "putty" } })).toEqual(defaultFramePreference());
    localStorage.setItem(FRAME_STORAGE_KEY, "not-json");
    expect(loadFramePreference()).toEqual(defaultFramePreference());
  });

  it("does not change the separate game progress save", () => {
    const progress = '{"mapId":"alley"}';
    localStorage.setItem(SAVE_KEY, progress);
    saveFramePreference({ ...defaultFramePreference(), theme: "custom" });
    expect(localStorage.getItem(SAVE_KEY)).toBe(progress);
  });
});
