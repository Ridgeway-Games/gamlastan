import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadingMusic, midiToFreq, MUSIC_STEP_MS } from "@/game/loading-music";

const oscillators: Array<{ type: string; frequency: { setValueAtTime: ReturnType<typeof vi.fn> }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
let contexts: FakeAudio[];
class FakeAudio {
  state = "running";
  currentTime = 0;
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

describe("loading-only synthesized melody", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    contexts = [];
    oscillators.length = 0;
    vi.stubGlobal("AudioContext", FakeAudio);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("uses 84 BPM sixteenth notes and the supplied first lead and bass notes", async () => {
    expect(MUSIC_STEP_MS).toBeCloseTo(178.57142857);
    const music = new LoadingMusic();
    expect(contexts).toHaveLength(0); // no browser API during construction / SSR
    expect(await music.start()).toBe(true);
    expect(oscillators.map((osc) => osc.type)).toEqual(["square", "triangle"]);
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(64), 0);
    expect(oscillators[1]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(40), 0);
    vi.advanceTimersByTime(MUSIC_STEP_MS + 1);
    expect(oscillators).toHaveLength(2); // both next entries are rests
    vi.advanceTimersByTime(MUSIC_STEP_MS);
    expect(oscillators).toHaveLength(3);
    expect(oscillators[2]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(62), 0);
    music.stop();
  });

  it("does not stack loops and stops active notes and future ticks on Continue", async () => {
    const music = new LoadingMusic();
    await music.start();
    await music.start();
    expect(contexts).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
    music.stop();
    expect(contexts[0]?.close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(oscillators).toHaveLength(2);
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
    expect(oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(midiToFreq(64), 0);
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
