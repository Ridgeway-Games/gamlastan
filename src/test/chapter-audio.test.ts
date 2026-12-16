import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import score from "@/content/chapter-audio.json";
import {
  CHAPTER_LOOP_MS, CHAPTER_STEP_MS, disposeChapterAudio, isMuted, playSfx, setChapterWeather, setMuted,
  startChapter1Audio, stopChapter1Audio,
} from "@/game/chapter-audio";
import { midiToFreq } from "@/game/loading-music";

type Param = { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> };
const param = (): Param => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
type Source = { kind: "osc" | "noise"; type: string; frequency: Param; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
let sources: Source[];
let filters: Array<{ type: string; frequency: Param; Q: Param }>;
let gains: Array<{ gain: Param }>;
let contexts: FakeAudio[];

class FakeAudio {
  state = "running";
  sampleRate = 8000;
  destination = {};
  get currentTime() { return Date.now() / 1000; }
  resume = vi.fn(async () => { this.state = "running"; });
  suspend = vi.fn(async () => { this.state = "suspended"; });
  close = vi.fn(async () => { this.state = "closed"; });
  constructor() { contexts.push(this); }
  private source(kind: "osc" | "noise") {
    const s = { kind, type: "", frequency: param(), start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), onended: null, buffer: null, loop: false };
    sources.push(s);
    return s;
  }
  createOscillator() { return this.source("osc"); }
  createBufferSource() { return this.source("noise"); }
  createBiquadFilter() {
    const f = { type: "", frequency: param(), Q: param(), connect: vi.fn(), disconnect: vi.fn() };
    filters.push(f);
    return f;
  }
  createGain() {
    const g = { gain: param(), connect: vi.fn(), disconnect: vi.fn() };
    gains.push(g);
    return g;
  }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
}

const startOf = (s: Source) => s.start.mock.calls[0]?.[0] as number;

describe("Chapter 1 music, weather and effects", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100000);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    contexts = []; sources = []; filters = []; gains = [];
    vi.stubGlobal("AudioContext", FakeAudio);
    setMuted(false);
    setChapterWeather(null);
  });
  afterEach(() => { disposeChapterAudio(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("runs sixteenth notes at 72 BPM over a 64-step, four-bar loop", () => {
    expect(CHAPTER_STEP_MS).toBeCloseTo(208.3333333);
    expect(score.loopSteps).toBe(64);
    expect(CHAPTER_LOOP_MS).toBeCloseTo(13333.33333);
    for (const track of score.tracks) expect(track.notes).toHaveLength(64);
    for (const pattern of Object.values(score.patterns)) expect(pattern).toHaveLength(64);
  });

  it("drives music and weather from one timer on the same step", async () => {
    setChapterWeather("light_rain");
    expect(await startChapter1Audio()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    // Step 0: lead D, bass D and a rain tick, all at the same instant.
    expect(sources.map((s) => s.kind)).toEqual(["osc", "osc", "noise"]);
    expect(new Set(sources.map(startOf)).size).toBe(1);
    expect(sources[0]?.type).toBe("square");
    expect(sources[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBeCloseTo(midiToFreq(62));
    expect(sources[1]?.type).toBe("triangle");
    expect(filters[0]?.type).toBe("highpass");
    expect(filters[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(2600);
  });

  it("changes weather mid-loop without restarting or shifting the music", async () => {
    setChapterWeather("light_rain");
    await startChapter1Audio();
    const origin = startOf(sources[0]!);
    vi.advanceTimersByTime(CHAPTER_STEP_MS * 20);
    setChapterWeather("fog");
    sources.length = 0; filters.length = 0;
    vi.advanceTimersByTime(CHAPTER_LOOP_MS);
    expect(contexts).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
    expect(filters.every((f) => f.type === "bandpass")).toBe(true);
    const seam = origin + CHAPTER_LOOP_MS / 1000;
    const lead = sources.find((s) => s.type === "square" && Math.abs(startOf(s) - seam) < 1e-6);
    expect(lead?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBeCloseTo(midiToFreq(62));
    // Fog drifts in on steps 0, 16, 32 and 48 only.
    const fogSteps = sources.filter((s) => s.kind === "noise").map((s) => Math.round(((startOf(s) - origin) * 1000) / CHAPTER_STEP_MS) % 64);
    expect([...new Set(fogSteps)].sort((a, b) => a - b)).toEqual([0, 16, 32, 48]);
  });

  it("adds two thunder rumbles to heavy rain in a thunderstorm", async () => {
    setChapterWeather("thunderstorms");
    await startChapter1Audio();
    const origin = startOf(sources[0]!);
    vi.advanceTimersByTime(CHAPTER_LOOP_MS - CHAPTER_STEP_MS);
    const thunder = sources.filter((s) => s.kind === "noise" && (s.stop.mock.calls[0]?.[0] as number) - startOf(s) > 1);
    expect(thunder.map((s) => Math.round(((startOf(s) - origin) * 1000) / CHAPTER_STEP_MS))).toEqual([8, 40]);
    const sweeps = filters.filter((f) => f.type === "lowpass");
    expect(sweeps).toHaveLength(2);
    expect(sweeps[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(190);
    expect(sweeps[0]?.frequency.exponentialRampToValueAtTime.mock.calls[0]?.[0]).toBe(65);
  });

  it("triggers nothing on the last step, so the loop wraps cleanly", () => {
    for (const track of score.tracks) expect(track.notes[63]).toBeNull();
    for (const pattern of Object.values(score.patterns)) expect(pattern[63]).toBe(0);
    for (const layers of Object.values(score.weather)) {
      for (const layer of layers) if ("steps" in layer) expect(layer.steps).not.toContain(63);
    }
  });

  it("ramps every envelope from 0.0001 and never to zero", async () => {
    setChapterWeather("thunderstorms");
    await startChapter1Audio();
    vi.advanceTimersByTime(CHAPTER_LOOP_MS);
    for (const name of ["step", "interact_object", "interact_person", "clue_found"] as const) playSfx(name);
    const voices = gains.filter((g) => g.gain.exponentialRampToValueAtTime.mock.calls.length > 0);
    expect(voices.length).toBeGreaterThan(50);
    for (const g of voices) {
      expect(g.gain.setValueAtTime.mock.calls[0]?.[0]).toBe(0.0001);
      for (const [value] of g.gain.exponentialRampToValueAtTime.mock.calls) expect(value).toBeGreaterThan(0);
      expect(g.gain.exponentialRampToValueAtTime.mock.calls.at(-1)?.[0]).toBe(0.0001);
    }
  });

  it("throttles footsteps to one every 180 ms and alternates their pitch", async () => {
    await startChapter1Audio();
    sources.length = 0;
    expect(playSfx("step")).toBe(true);
    vi.advanceTimersByTime(100);
    expect(playSfx("step")).toBe(false);
    vi.advanceTimersByTime(80);
    expect(playSfx("step")).toBe(true);
    const thuds = sources.filter((s) => s.kind === "osc" && s.type === "triangle" && s.frequency.exponentialRampToValueAtTime.mock.calls.length > 0);
    const pitches = thuds.map((s) => s.frequency.setValueAtTime.mock.calls[0]?.[0] as number).sort((a, b) => a - b);
    expect(pitches[0]).toBeCloseTo(135 * 0.94);
    expect(pitches[1]).toBeCloseTo(135 * 1.06);
  });

  it("plays effects without the music and without disturbing its clock", async () => {
    expect(playSfx("interact_person")).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await startChapter1Audio();
    const origin = startOf(sources.find((s) => s.type === "square")!);
    vi.advanceTimersByTime(CHAPTER_STEP_MS * 5);
    playSfx("clue_found");
    playSfx("interact_object");
    sources.length = 0;
    vi.advanceTimersByTime(CHAPTER_STEP_MS * 6);
    // Lead F still lands exactly on step 10.
    const f = sources.find((s) => s.type === "square");
    expect(startOf(f!)).toBeCloseTo(origin + (10 * CHAPTER_STEP_MS) / 1000, 8);
    expect(vi.getTimerCount()).toBe(1);
    expect(contexts).toHaveLength(1);
  });

  it("mutes and unmutes, and stops the loop while leaving effects available", async () => {
    await startChapter1Audio();
    setMuted(true);
    expect(isMuted()).toBe(true);
    expect(gains[0]?.gain.setTargetAtTime.mock.calls.at(-1)?.[0]).toBe(0);
    expect(playSfx("interact_object")).toBe(false);
    setMuted(false);
    expect(gains[0]?.gain.setTargetAtTime.mock.calls.at(-1)?.[0]).toBe(1);
    stopChapter1Audio();
    expect(vi.getTimerCount()).toBe(0);
    const count = sources.length;
    vi.advanceTimersByTime(CHAPTER_LOOP_MS);
    expect(sources).toHaveLength(count);
    expect(playSfx("interact_object")).toBe(true);
  });

  it("fails safely where browser sound is unavailable", async () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(await startChapter1Audio()).toBe(false);
    expect(playSfx("step")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
