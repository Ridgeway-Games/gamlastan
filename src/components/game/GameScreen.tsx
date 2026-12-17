import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { PICK_ROWS, SCREEN_HEIGHT, SCREEN_WIDTH, SHELL_PALETTE } from "@/game/config";
import { Engine, type UiSnapshot } from "@/game/engine";
import { getPalette } from "@/game/palette";
import { TouchControls } from "./TouchControls";
import { NotebookMenu } from "./NotebookMenu";
import { DebugPanel } from "./DebugPanel";
import { Button } from "@/components/ui/button";
import {
  defaultFramePreference,
  getFrameVariables,
  loadFramePreference,
  saveFramePreference,
  type FramePreference,
} from "@/lib/frame";
import copy from "@/content/ui.json";
import frameCopy from "@/content/frames.json";
import { LoadingMusic } from "@/game/loading-music";
import {
  disposeChapterAudio, isMuted, setChapterAudioPaused, setMuted, startChapter1Audio, stopChapter1Audio, unlockChapterAudio,
} from "@/game/chapter-audio";

const cards = copy.cards as Record<string, { title: string; lines: string[]; prompt: string }>;

export function GameScreen({ debug = false }: { debug?: boolean }) {
  const [engine] = useState(() => new Engine());
  const [ui, setUi] = useState<UiSnapshot>(() => engine.snapshot());
  const [scale, setScale] = useState(2);
  const [touch, setTouch] = useState(false);
  const [music] = useState(() => new LoadingMusic());
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicStarting, setMusicStarting] = useState(false);
  const [musicUnavailable, setMusicUnavailable] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [frame, setFrame] = useState<FramePreference>(() => defaultFramePreference());
  const [framePreview, setFramePreview] = useState<FramePreference | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFrame(loadFramePreference());
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    engine.restore();
    const stopLoop = engine.start(ctx);
    const unsub = engine.subscribe(setUi);
    const persist = () => engine.persist();
    window.addEventListener("pagehide", persist);
    return () => {
      stopLoop();
      unsub();
      window.removeEventListener("pagehide", persist);
    };
  }, [engine]);

  useEffect(() => engine.input.attachKeyboard(window), [engine]);

  useEffect(() => {
    const silence = () => {
      music.stop();
      setMusicPlaying(false);
    };
    const visibility = () => { if (document.hidden) silence(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", silence);
    return () => {
      music.stop();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", silence);
    };
  }, [music]);

  const toggleMusic = async () => {
    if (musicPlaying) {
      music.stop();
      setMusicPlaying(false);
      return;
    }
    setMusicStarting(true);
    const playing = await music.start();
    setMusicPlaying(playing);
    setMusicUnavailable(!playing);
    setMusicStarting(false);
  };
  // The melody belongs to the title screen only; starting the game silences it.
  const onTitle = ui.scene === "title";
  useEffect(() => {
    if (onTitle) return;
    music.stop();
    setMusicPlaying(false);
  }, [music, onTitle]);

  // Chapter sound: browsers only allow audio to begin inside a tap or key press.
  useEffect(() => {
    const unlock = () => { unlockChapterAudio(); };
    const visibility = () => setChapterAudioPaused(document.hidden);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", visibility);
      disposeChapterAudio();
    };
  }, []);
  useEffect(() => {
    if (onTitle) stopChapter1Audio();
    else void startChapter1Audio();
  }, [onTitle]);
  const toggleMute = () => {
    const next = !isMuted();
    setMuted(next);
    setSoundMuted(next);
  };

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const upd = () => setTouch(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, []);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setScale(Math.max(1, Math.floor(Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const previewFrame = useCallback((preference: FramePreference | null) => setFramePreview(preference), []);
  const applyFrame = useCallback((preference: FramePreference) => {
    saveFramePreference(preference);
    setFrame(preference);
    setFramePreview(null);
  }, []);
  const closeMenu = useCallback(() => {
    setFramePreview(null);
    engine.toggleMenu();
  }, [engine]);

  // The shell and dialogue box keep one palette; in-screen overlays follow the scene.
  const activeFrame = framePreview ?? frame;
  const card = ui.card ? cards[ui.card] : undefined;
  const pick = ui.scene === "pick" ? ui.pick : null;
  // Keep the cursor in view when the notebook holds more clues than fit.
  const pickFrom = pick ? Math.max(0, Math.min(pick.cursor - PICK_ROWS + 1, pick.items.length - PICK_ROWS)) : 0;
  const inScene = ui.scene !== "title" && ui.scene !== "card" && ui.scene !== "fade" && ui.scene !== "splash";
  const vars = {
    ...Object.fromEntries(Object.entries(getPalette(SHELL_PALETTE)).map(([k, v]) => [`--pal-${k}`, v])),
    ...Object.fromEntries(Object.entries(getPalette(ui.paletteName)).map(([k, v]) => [`--scene-${k}`, v])),
    ...getFrameVariables(activeFrame),
  } as CSSProperties;

  return (
    <div className={`game-root${touch ? " is-touch" : ""}`} style={vars} data-frame={activeFrame.theme}>
      <div className="console-shell">
        <div className="screen-bezel">
          <div className="frame-status" aria-hidden="true"><span className="frame-led" /><span>{frameCopy.battery}</span></div>
          <div ref={areaRef} className="game-area">
            <div
              className="game-frame"
              style={{ width: SCREEN_WIDTH * scale, height: SCREEN_HEIGHT * scale }}
              onPointerDown={() => {
                if (ui.mode === "title" || ui.mode === "card" || ui.mode === "race" || ui.mode === "splash") engine.input.press("confirm");
              }}
            >
              <canvas
                ref={canvasRef}
                width={SCREEN_WIDTH}
                height={SCREEN_HEIGHT}
                className="game-canvas"
                style={{ width: SCREEN_WIDTH * scale, height: SCREEN_HEIGHT * scale }}
              />
              <div
                className="game-overlay"
                style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, transform: `scale(${scale})` }}
              >
                {ui.scene === "title" && (
                  <div className="title-screen">
                    <div className="title-name">{copy.title}</div>
                    <div className="title-chapter">{copy.chapter}</div>
                    <div className="title-hint">{copy.titleHint}</div>
                  </div>
                )}
                {ui.scene === "splash" && ui.splash && (
                  <div className="splash-screen">
                    <img src={ui.splash.url} alt={ui.splash.title} width={SCREEN_WIDTH} height={SCREEN_HEIGHT} fetchPriority="high" draggable={false} />
                    <h2 className="splash-title">{ui.splash.title}</h2>
                    <div className="splash-prompt">{copy.splashPrompt}</div>
                  </div>
                )}
                {ui.scene === "card" && card && (
                  <div className="card-screen">
                    <div className="card-title">{card.title}</div>
                    {card.lines.map((line) => <p key={line}>{line}</p>)}
                    <p>{copy.wallet.replace("{n}", String(ui.wallet))}</p>
                    <div className="card-prompt">{card.prompt}</div>
                  </div>
                )}
                {ui.scene === "race" && ui.race?.phase === "card" && (
                  <div className="race-card">
                    <div className="card-title">{copy.race.title}</div>
                    {ui.race.dogs.map((dog) => (
                      <p key={dog.trap} data-mine={dog.mine}>
                        <span className="choice-cursor">{dog.mine ? ">" : ""}</span>
                        <span>{dog.trap}</span>
                        <span>{dog.name}</span>
                      </p>
                    ))}
                    <div className="card-prompt">{copy.race.start}</div>
                  </div>
                )}
                {ui.scene === "race" && ui.race?.phase === "finish" && (
                  <div className="race-result" role="status">
                    {ui.race.placed.map((name, place) => <p key={name}>{copy.race.places[place]} {name}</p>)}
                    <div className="card-prompt">{copy.race.done}</div>
                  </div>
                )}
                {inScene && ui.scene !== "race" && <div className="hud-wallet">{copy.wallet.replace("{n}", String(ui.wallet))}</div>}
                {inScene && ui.toast && (
                  <div className="hud-toast" role="status">
                    <strong>{ui.toastKind === "clue" ? copy.newClue : copy.newObjective}</strong>
                    {ui.toast}
                  </div>
                )}
                {ui.scene === "dialogue" && (
                  <div className={`dialogue-box${ui.speaker ? "" : " is-narration"}`} role="dialog" aria-live="polite">
                    {ui.speaker && <span className="dialogue-speaker">{ui.speaker}</span>}
                    <p>{ui.text}</p>
                    {ui.textDone && ui.hasMore && <span className="dialogue-arrow" aria-hidden />}
                  </div>
                )}
                {pick && (
                  <div className="pick-screen" role="listbox" aria-label={pick.prompt}>
                    <div className="pick-prompt">{pick.prompt}</div>
                    <div className="pick-list">
                      {pick.items.slice(pickFrom, pickFrom + PICK_ROWS).map((item, offset) => {
                        const index = pickFrom + offset;
                        return (
                          <p key={item.name} role="option" aria-selected={index === pick.cursor} data-chosen={item.chosen}>
                            <span className="choice-cursor">{index === pick.cursor ? ">" : ""}</span>
                            <span>{item.name}</span>
                          </p>
                        );
                      })}
                    </div>
                    <p className="pick-text">{pick.items[pick.cursor]?.text}</p>
                    <div className="pick-hint">{copy.pickHint}</div>
                  </div>
                )}
                {ui.scene === "choice" && (
                  <div className="dialogue-box choice-box" role="listbox">
                    {ui.choices.map((label, index) => (
                      <p key={label} role="option" aria-selected={index === ui.choiceCursor}>
                        <span className="choice-cursor">{index === ui.choiceCursor ? ">" : ""}</span>
                        <span>{label}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="frame-band" aria-hidden="true">{frameCopy.band}</div>
        </div>
        <div className="select-row">{onTitle && (
          <Button variant="ghost" className="select-button" onClick={() => void toggleMusic()} disabled={musicStarting} aria-pressed={musicPlaying}>
            {musicUnavailable ? copy.musicUnavailable : musicPlaying ? copy.stopMusic : copy.playMusic}
          </Button>
        )}{(!onTitle || debug) && (
          <Button variant="ghost" className="select-button" onClick={toggleMute} aria-pressed={soundMuted}>
            {soundMuted ? copy.unmute : copy.mute}
          </Button>
        )}<Button variant="ghost" className="select-button" aria-label={copy.select} aria-expanded={ui.mode === "menu"} onClick={closeMenu}>{copy.select}</Button></div>
        {touch && <TouchControls input={engine.input} />}
      </div>
      {ui.mode === "menu" && <NotebookMenu
        notebook={{ objective: ui.objective, wallet: ui.wallet, notes: ui.notes, clues: ui.clues }}
        onClose={closeMenu}
        engine={engine}
        frame={frame}
        onPreview={previewFrame}
        onApply={applyFrame}
      />}
      {debug && <DebugPanel engine={engine} />}
    </div>
  );
}
