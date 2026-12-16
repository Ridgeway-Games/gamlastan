import melody from "@/content/loading-music.json";

// A beat fraction multiplies the beat duration (84 BPM, sixteenth notes).
export const MUSIC_STEP_MS = (60 / melody.tempoBpm) * melody.stepBeats * 1000;
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Browser audio is created only by a user gesture, never during SSR. */
export class LoadingMusic {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;

  async start(): Promise<boolean> {
    if (this.ctx) return this.ctx.state === "running";
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return false;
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
      this.tick();
      this.timer = setInterval(() => this.tick(), MUSIC_STEP_MS);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const ctx = this.ctx;
    this.ctx = null;
    // Closing stops current notes as well as the loop, including long bass tails.
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }

  private playTone(midi: number | null | undefined, type: OscillatorType, duration: number, peak: number): void {
    const ctx = this.ctx;
    if (midi == null || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private tick(): void {
    const idx = this.step % melody.lead.length;
    const seconds = MUSIC_STEP_MS / 1000;
    this.playTone(melody.lead[idx], "square", seconds * melody.leadDuration, melody.leadGain);
    this.playTone(melody.bass[idx], "triangle", seconds * melody.bassDuration, melody.bassGain);
    this.step++;
  }
}
