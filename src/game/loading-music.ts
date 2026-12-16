import melody from "@/content/loading-music.json";

// A beat fraction multiplies the beat duration (84 BPM, sixteenth notes).
export const MUSIC_STEP_MS = (60 / melody.tempoBpm) * melody.stepBeats * 1000;
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Browser audio is created only by a user gesture, never during SSR. */
export class LoadingMusic {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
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
    if (this.unlock) {
      try { this.unlock.pause(); this.unlock.removeAttribute("src"); } catch { /* already gone */ }
      this.unlock = null;
    }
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

/** Half a second of silence as a WAV data URL. */
function silentClip(): string {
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
