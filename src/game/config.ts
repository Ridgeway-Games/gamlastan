/** All tunable engine constants live here. */
export const SCREEN_WIDTH = 160;
export const SCREEN_HEIGHT = 144;
export const TILE_SIZE = 16;
/** Milliseconds for the player to walk one tile. Unhurried on purpose. */
export const MOVE_DURATION_MS = 240;
/** Milliseconds for a scripted character to walk one tile. */
export const ACTOR_MOVE_DURATION_MS = 420;
/** Typewriter speed, characters per second. */
export const TEXT_SPEED_CPS = 32;
/** Dialogue box size in characters; the pixel font is one em wide. */
export const DIALOGUE_COLS = 24;
export const DIALOGUE_ROWS = 2;
export const START_MAP_ID = "alley";
export const SAVE_KEY = "gamla-stan-save-v1";
/** The console shell and dialogue box keep this palette whatever the scene uses. */
export const SHELL_PALETTE = "day";
export const TOAST_MS = 2800;
export const FADE_MS = 900;
/** Rain overlay. */
export const RAIN_DROPS = 44;
export const RAIN_SPEED = 170;
/** A flickering lamp dims for FLICKER_MS once every FLICKER_PERIOD_MS. */
export const FLICKER_PERIOD_MS = 6400;
export const FLICKER_MS = 110;
/** How much of a lamp's core is covered by light pixels (0 to 1). */
export const GLOW_COVERAGE = 0.5;
/** With no progress in a scene for this long, vital clue glints grow stronger. */
export const HINT_ASSIST_MS = 25000;
/** Most clues listed at once when picking from the notebook. */
export const PICK_ROWS = 6;
/** How long the dogs run, in milliseconds. */
export const RACE_MS = 8000;
/** The dog track seen from above: centre line of the oval, in screen pixels. */
export const RACE_TRACK = { x0: 44, x1: 116, yTop: 46, yBottom: 102, laneGap: 4, startX: 58, finishX: 106, halfWidth: 13 };
/** How far a dog drifts ahead of or behind its pace mid-race, as a fraction of the lap. */
export const RACE_WOBBLE = 0.012;

/** Audio-clock scheduling keeps the title score continuous across its loop. */
export const MUSIC_POLL_MS = 25;
export const MUSIC_LOOKAHEAD_SECONDS = 0.15;
export const MUSIC_START_SECONDS = 0.05;

/** Chapter music, weather and effects: envelopes never start or end at zero. */
export const AUDIO_ENVELOPE_FLOOR = 0.0001;
/** Attack for a sound that names none, in seconds. */
export const AUDIO_ATTACK_SECONDS = 0.004;
/** Fade when the loop stops or the sound is muted, in seconds. */
export const AUDIO_FADE_SECONDS = 0.03;
/** Length of the shared noise buffer, in seconds. */
export const AUDIO_NOISE_SECONDS = 2;
/** One-shot effects start this far ahead of the audio clock. */
export const SFX_LEAD_SECONDS = 0.005;
