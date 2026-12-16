import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import score from "@/content/loading-music.json";
import { LoadingMusic, midiToFreq, MUSIC_STEP_MS, MUSIC_LOOP_MS } from "@/game/loading-music";

const oscillators: Array<{ type: string; frequency: { setValueAtTime: ReturnType<typeof vi.fn> }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
let contexts: FakeAudio[];
class FakeAudio {
  state = "running";
  get currentTime() { return Date.now() / 1000; }
  destination = {};
  resume = vi.fn(async () => {});
  close = vi.fn(async () => { this.state = "closed"; });
  constructor() { contexts.push(this); }
  createOscillator() {
    const osc = { type: "", frequency: { setValueAtTime: vi.fn() }, start: vi.fn(), stop: vi.fn(), connect: vi.fn((gain) => gain), disconnect: vi.fn(), onended: null };
    oscillators.push(osc);
    return osc;
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  }
}

describe("title-only atmospheric score", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    contexts = [];
    oscillators.length = 0;
    vi.stubGlobal("AudioContext", FakeAudio);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("plays a sixteen-bar score with four distinct layers without browser APIs on construction", async () => {
    expect(MUSIC_STEP_MS).toBeCloseTo(416.66666667);
    expect(MUSIC_LOOP_MS).toBeCloseTo(53333.3333333);
    const music = new LoadingMusic();
    expect(contexts).toHaveLength(0);
    expect(await music.start()).toBe(true);
    expect(oscillators.map((osc) => osc.type)).toEqual(["triangle", "triangle", "triangle", "sine", "sine", "sine", "sine"]);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(64), 0.05);
    expect(oscillators[2]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(40), 0.05);
    expect(new Set(score.tracks[0]?.notes.map((note) => note[1])).size).toBeGreaterThan(10);
    music.stop();
  });

  it("wraps on the exact audio-clock beat and lets releases and echoes cross the seam", async () => {
    const music = new LoadingMusic();
    await music.start();
    const openingCount = oscillators.length;
    vi.advanceTimersByTime(MUSIC_LOOP_MS + 50);
    const seam = 0.05 + MUSIC_LOOP_MS / 1000;
    const atSeam = oscillators.filter((osc) => Math.abs((osc.start.mock.calls[0]?.[0] as number) - seam) < 1e-8);
    expect(atSeam).toHaveLength(openingCount - 1); // the lead echo starts later
    expect(atSeam[0]?.frequency.setValueAtTime.mock.calls[0]?.[0]).toBe(midiToFreq(64));
    expect(oscillators.some((osc) => (osc.start.mock.calls[0]?.[0] as number) < seam && (osc.stop.mock.calls[0]?.[0] as number) > seam)).toBe(true);
    expect(contexts).toHaveLength(1); // no context restart or silence between loops
    music.stop();
  });

  it("keeps every note inside the loop and the closing dominant leads back to E minor", () => {
    for (const track of score.tracks) {
      for (const [step, note, duration] of track.notes) {
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThan(score.loopSteps);
        expect(note).toBeGreaterThan(0);
        expect(duration).toBeGreaterThan(0);
      }
    }
    expect(score.tracks.find((track) => track.id === "bass")?.notes.at(-2)?.[1]).toBe(35);
    expect(score.tracks.find((track) => track.id === "bass")?.notes[0]?.[1]).toBe(40);
  });

  it("does not stack loops and stops active notes and future ticks when leaving the title", async () => {
    const music = new LoadingMusic();
    await music.start();
    await music.start();
    expect(contexts).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
    music.stop();
    expect(contexts[0]?.close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(oscillators).toHaveLength(7);
  });

  it("skips missed beats rather than bursting old notes after a timer stall", async () => {
    const music = new LoadingMusic();
    await music.start();
    oscillators.length = 0;
    vi.setSystemTime(2000);
    vi.advanceTimersByTime(25);
    expect(oscillators.length).toBeGreaterThan(0);
    for (const osc of oscillators) {
      expect(osc.start.mock.calls[0]?.[0]).toBeGreaterThan(2);
    }
    music.stop();
  });

  it("cannot start later if stopped while audio permission is pending", async () => {
    let resolve!: () => void;
    const pending = new Promise<void>((r) => { resolve = r; });
    vi.spyOn(FakeAudio.prototype, "createOscillator");
    class PendingAudio extends FakeAudio { override resume = vi.fn(() => pending); }
    vi.stubGlobal("AudioContext", PendingAudio);
    const music = new LoadingMusic();
    const starting = music.start();
    music.stop();
    resolve();
    expect(await starting).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(oscillators).toHaveLength(0);
  });

  it("starts from the first notes after stopping", async () => {
    const music = new LoadingMusic();
    await music.start();
    vi.advanceTimersByTime(MUSIC_STEP_MS * 4);
    music.stop();
    oscillators.length = 0;
    await music.start();
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(64), contexts.at(-1)!.currentTime + 0.05);
    music.stop();
  });

  it("asks the phone for media playback so the silent switch does not mute it", async () => {
    const session = { type: "auto" };
    vi.stubGlobal("navigator", { audioSession: session });
    const music = new LoadingMusic();
    await music.start();
    expect(session.type).toBe("playback");
    music.stop();
  });

  it("fails safely when browser sound is unavailable", async () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(await new LoadingMusic().start()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
