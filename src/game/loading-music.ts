import melody from "@/content/loading-music.json";
import { MUSIC_LOOKAHEAD_SECONDS, MUSIC_POLL_MS, MUSIC_START_SECONDS } from "./config";

// The score is sixteen bars of eighth notes; all timestamps use the audio clock.
export const MUSIC_STEP_MS = (60 / melody.tempoBpm) * melody.stepBeats * 1000;
export const MUSIC_LOOP_MS = MUSIC_STEP_MS * melody.loopSteps;
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Browser audio is created only by a user gesture, never during SSR. */
export class LoadingMusic {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private origin = 0;
  private unlock: HTMLAudioElement | null = null;

  /**
   * Phones send Web Audio to the ringer channel, which the silent switch mutes.
   * Asking for media playback, and looping a silent clip, moves it to the media channel.
   * Must run inside the tap, before anything is awaited.
   */
  private useMediaChannel(): void {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "playback";
    } catch { /* older browsers */ }
    try {
      if (this.unlock || typeof document === "undefined") return;
      const el = document.createElement("audio");
      el.src = silentClip();
      el.loop = true;
      el.setAttribute("playsinline", "");
      this.unlock = el;
      void el.play()?.catch(() => {});
    } catch { /* the melody still plays where the switch is off */ }
  }

  async start(): Promise<boolean> {
    if (this.ctx) return this.ctx.state === "running";
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return false;
    this.useMediaChannel();
    let ctx: AudioContext;
    try {
      ctx = new Audio();
      this.ctx = ctx;
      await ctx.resume();
      // Continue/unmount may have stopped us while resume was pending.
      if (this.ctx !== ctx) return false;
      if (ctx.state !== "running") {
        this.stop();
        return false;
      }
      this.step = 0;
      this.origin = ctx.currentTime + MUSIC_START_SECONDS;
      this.tick();
      this.timer = setInterval(() => this.tick(), MUSIC_POLL_MS);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    if (this.unlock) {
      try { this.unlock.pause(); this.unlock.removeAttribute("src"); } catch { /* already gone */ }
      this.unlock = null;
    }
    const ctx = this.ctx;
    this.ctx = null;
    // Closing stops current notes as well as the loop, including long bass tails.
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }

  private playTone(midi: number, type: OscillatorType, duration: number, peak: number, at: number, attack: number, release: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), at);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + Math.min(attack, duration / 2));
    gain.gain.setValueAtTime(peak, at + duration);
    gain.gain.linearRampToValueAtTime(0, at + duration + release);
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(at);
    osc.stop(at + duration + release);
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const seconds = MUSIC_STEP_MS / 1000;
    // A stalled main thread skips missed events instead of playing a burst.
    this.step = Math.max(this.step, Math.ceil((ctx.currentTime - this.origin) / seconds));
    while (this.origin + this.step * seconds < ctx.currentTime + MUSIC_LOOKAHEAD_SECONDS) {
      const at = this.origin + this.step * seconds;
      const index = this.step % melody.loopSteps;
      for (const track of melody.tracks) {
        for (const [start, note, length] of track.notes) {
          if (start !== index || note === undefined || length === undefined) continue;
          this.playTone(note, track.wave as OscillatorType, length * seconds, track.gain, at, track.attack, track.release);
          if (track.id === "lead") {
            // The echo and chord releases spill across the wrap; no restart or fade-out.
            this.playTone(note, track.wave as OscillatorType, length * seconds, track.gain * melody.echoGain,
              at + (60 / melody.tempoBpm) * melody.echoBeats, track.attack, track.release);
          }
        }
      }
      this.step++;
    }
  }
}

/** Half a second of silence as a WAV data URL. */
export function silentClip(): string {
  const rate = 8000;
  const samples = rate / 2;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i); };
  text(0, "RIFF"); view.setUint32(4, 36 + samples, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, "data"); view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(binary)}`;
}
