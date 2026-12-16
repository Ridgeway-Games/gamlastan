import score from "@/content/chapter-audio.json";
import {
  AUDIO_ATTACK_SECONDS, AUDIO_ENVELOPE_FLOOR, AUDIO_FADE_SECONDS, AUDIO_NOISE_SECONDS,
  MUSIC_LOOKAHEAD_SECONDS, MUSIC_POLL_MS, MUSIC_START_SECONDS, SFX_LEAD_SECONDS,
} from "./config";
import { midiToFreq, silentClip } from "./loading-music";
import type { ChapterSfx, ChapterWeather } from "./types";

export type { ChapterSfx, ChapterWeather };

/** One synthesised sound: a tone when it names a wave, filtered noise when it names a filter. */
interface Part {
  wave?: string;
  filter?: string;
  hz: number;
  toHz?: number;
  q?: number;
  /** Seconds after the trigger. */
  at?: number;
  duration: number;
  gain: number;
  attack?: number;
}
/** A weather sound and the loop steps it falls on. */
interface Layer extends Part { pattern?: string; steps?: number[] }
interface SfxDef { throttleMs?: number; alternate?: number; parts: Part[] }

const patterns: Record<string, number[]> = score.patterns;
const weatherLayers: Record<string, Layer[]> = score.weather;
const sfxDefs: Record<string, SfxDef> = score.sfx;

/** Sixteenth notes at the score's tempo; the loop is four bars. */
export const CHAPTER_STEP_MS = (60 / score.tempoBpm) * score.stepBeats * 1000;
export const CHAPTER_LOOP_MS = CHAPTER_STEP_MS * score.loopSteps;
export const CHAPTER_WEATHERS = Object.keys(score.weather) as ChapterWeather[];
export const CHAPTER_SFX = Object.keys(score.sfx) as ChapterSfx[];

// Browser audio is created only by a user gesture, never during SSR.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Music and weather share this bus; effects go straight to the master. */
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let unlock: HTMLAudioElement | null = null;
/** The one clock: a single timer schedules music and weather from one step counter. */
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let origin: number | null = null;
let weather: ChapterWeather | null = null;
let muted = false;
let stepFlip = false;
const lastSfx: Record<string, number> = {};

/** Phones mute Web Audio with the silent switch unless it plays as media. */
function useMediaChannel(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
  } catch { /* older browsers */ }
  try {
    if (unlock || typeof document === "undefined") return;
    const el = document.createElement("audio");
    el.src = silentClip();
    el.loop = true;
    el.setAttribute("playsinline", "");
    unlock = el;
    void el.play()?.catch(() => {});
  } catch { /* sound still plays where the switch is off */ }
}

/** Creates or wakes the audio context; call from a tap or key press. */
export function unlockChapterAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return null;
      useMediaChannel();
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
      master.connect(ctx.destination);
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * AUDIO_NOISE_SECONDS), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise = buffer;
    }
    if (ctx.state === "suspended" && !paused) void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}
let paused = false;

/** Schedules one part on the audio clock. Envelopes ramp from and to a small non-zero gain. */
function voice(part: Part, at: number, out: AudioNode, pitch = 1): void {
  if (!ctx) return;
  const start = at + (part.at ?? 0);
  const end = start + part.duration;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(AUDIO_ENVELOPE_FLOOR, start);
  gain.gain.exponentialRampToValueAtTime(part.gain, start + Math.min(part.attack ?? AUDIO_ATTACK_SECONDS, part.duration / 2));
  gain.gain.exponentialRampToValueAtTime(AUDIO_ENVELOPE_FLOOR, end);
  gain.connect(out);
  let source: AudioScheduledSourceNode;
  let filter: BiquadFilterNode | null = null;
  if (part.wave) {
    const osc = ctx.createOscillator();
    osc.type = part.wave as OscillatorType;
    osc.frequency.setValueAtTime(part.hz * pitch, start);
    if (part.toHz) osc.frequency.exponentialRampToValueAtTime(part.toHz * pitch, end);
    osc.connect(gain);
    source = osc;
  } else {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    filter = ctx.createBiquadFilter();
    filter.type = (part.filter ?? "highpass") as BiquadFilterType;
    filter.frequency.setValueAtTime(part.hz, start);
    if (part.toHz) filter.frequency.exponentialRampToValueAtTime(part.toHz, end);
    if (part.q) filter.Q.setValueAtTime(part.q, start);
    src.connect(filter);
    filter.connect(gain);
    source = src;
  }
  source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); };
  source.start(start);
  source.stop(end + AUDIO_FADE_SECONDS);
}

function tick(): void {
  if (!ctx || !bus || ctx.state !== "running") return;
  const seconds = CHAPTER_STEP_MS / 1000;
  origin ??= ctx.currentTime + MUSIC_START_SECONDS;
  // A stalled main thread skips missed steps instead of playing a burst.
  step = Math.max(step, Math.ceil((ctx.currentTime - origin) / seconds));
  while (origin + step * seconds < ctx.currentTime + MUSIC_LOOKAHEAD_SECONDS) {
    const at = origin + step * seconds;
    const idx = step % score.loopSteps;
    for (const track of score.tracks) {
      const note = track.notes[idx];
      if (note == null) continue;
      voice({ wave: track.wave, hz: midiToFreq(note), duration: track.steps * seconds, gain: track.gain, attack: track.attack }, at, bus);
    }
    // Weather rides the same step, so it can never drift from the music.
    for (const layer of weather ? weatherLayers[weather] ?? [] : []) {
      const hit = layer.pattern ? patterns[layer.pattern]?.[idx] === 1 : layer.steps?.includes(idx);
      if (hit) voice(layer, at, bus);
    }
    step++;
  }
}

/** Starts the music and weather loop; safe to call again while it plays. */
export async function startChapter1Audio(): Promise<boolean> {
  const audio = unlockChapterAudio();
  if (!audio || !master) return false;
  if (timer === null) {
    bus = audio.createGain();
    bus.connect(master);
    step = 0;
    origin = null;
    timer = setInterval(tick, MUSIC_POLL_MS);
  }
  try { if (!paused) await audio.resume(); } catch { /* the next tap wakes it */ }
  tick();
  return timer !== null && audio.state === "running";
}

/** Stops the loop and fades what is sounding; effects still work. */
export function stopChapter1Audio(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
  origin = null;
  if (bus && ctx) {
    const old = bus;
    try { old.gain.setTargetAtTime(0, ctx.currentTime, AUDIO_FADE_SECONDS); } catch { /* closed */ }
  }
  bus = null;
}

export function isChapterAudioPlaying(): boolean {
  return timer !== null;
}

/** Takes effect on the next step; the music carries on untouched. */
export function setChapterWeather(next: ChapterWeather | null): void {
  weather = next;
}

export function getChapterWeather(): ChapterWeather | null {
  return weather;
}

export function setMuted(next: boolean): void {
  muted = next;
  if (!ctx || !master) return;
  try { master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, AUDIO_FADE_SECONDS); } catch { /* closed */ }
}

export function isMuted(): boolean {
  return muted;
}

/** Freezes the audio clock while the page is hidden; the loop resumes where it was. */
export function setChapterAudioPaused(next: boolean): void {
  paused = next;
  if (!ctx) return;
  try { void (next ? ctx.suspend() : ctx.resume()).catch(() => {}); } catch { /* closed */ }
}

/** Releases everything; used when the game screen goes away. */
export function disposeChapterAudio(): void {
  stopChapter1Audio();
  if (unlock) {
    try { unlock.pause(); unlock.removeAttribute("src"); } catch { /* already gone */ }
    unlock = null;
  }
  const old = ctx;
  ctx = null;
  master = null;
  noise = null;
  paused = false;
  stepFlip = false;
  for (const key of Object.keys(lastSfx)) delete lastSfx[key];
  if (old && old.state !== "closed") void old.close().catch(() => {});
}

/** A one-shot effect. Never touches the loop clock; quick repeats are dropped. */
export function playSfx(name: ChapterSfx): boolean {
  const def = sfxDefs[name];
  if (!def) return false;
  const now = Date.now();
  if (now - (lastSfx[name] ?? -Infinity) < (def.throttleMs ?? 0)) return false;
  const audio = unlockChapterAudio();
  if (!audio || !master || muted || audio.state !== "running") return false;
  lastSfx[name] = now;
  let pitch = 1;
  if (def.alternate) {
    stepFlip = !stepFlip;
    pitch = stepFlip ? 1 + def.alternate : 1 - def.alternate;
  }
  for (const part of def.parts) voice(part, audio.currentTime + SFX_LEAD_SECONDS, master, pitch);
  return true;
}
