import { useEffect, useState } from "react";
import type { DebugInfo, Engine } from "@/game/engine";
import copy from "@/content/ui.json";
import {
  CHAPTER_SFX, CHAPTER_WEATHERS, getChapterWeather, isChapterAudioPlaying, playSfx,
  setChapterWeather, startChapter1Audio, stopChapter1Audio,
} from "@/game/chapter-audio";

/** Development aid at ?debug=1: the only place hidden values are shown. */
export function DebugPanel({ engine }: { engine: Engine }) {
  const [info, setInfo] = useState<DebugInfo>(() => engine.debugInfo());
  const [sound, setSound] = useState({ playing: false, weather: getChapterWeather() });

  useEffect(() => {
    const read = () => {
      setInfo(engine.debugInfo());
      setSound({ playing: isChapterAudioPlaying(), weather: getChapterWeather() });
    };
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [engine]);

  const labels = copy.debug;
  return (
    <aside className="debug-panel" aria-label={labels.title}>
      <h2>{labels.title}</h2>
      <dl>
        <dt>{labels.scene}</dt><dd>{info.mapId}</dd>
        <dt>{labels.wallet}</dt><dd>{info.wallet}</dd>
        <dt>{labels.integrity}</dt><dd>{info.integrity}</dd>
        <dt>{labels.leverage}</dt><dd>{info.leverage}</dd>
      </dl>
      <h2>{labels.flags}</h2>
      <dl>
        {Object.entries(info.flags).map(([name, on]) => (
          <div key={name} style={{ display: "contents" }} data-on={on}>
            <dt>{name}</dt><dd>{String(on)}</dd>
          </div>
        ))}
      </dl>
      <h2>{labels.counts}</h2>
      <dl>
        {Object.entries(info.counts).map(([name, n]) => (
          <div key={name} style={{ display: "contents" }}>
            <dt>{name}</dt><dd>{n}</dd>
          </div>
        ))}
      </dl>
      <h2>{labels.clues}</h2>
      <p style={{ margin: "0 0 8px" }}>{info.clues.join(", ") || "-"}</p>
      <h2>{labels.seen}</h2>
      <p style={{ margin: "0 0 8px" }}>{info.seen.join(", ") || "-"}</p>
      <h2>{labels.sound}</h2>
      <div>
        <button type="button" data-on={sound.playing} onClick={() => { if (sound.playing) stopChapter1Audio(); else void startChapter1Audio(); }}>
          {sound.playing ? labels.soundStop : labels.soundStart}
        </button>
      </div>
      <h2 style={{ marginTop: 8 }}>{labels.weather}</h2>
      {CHAPTER_WEATHERS.map((id) => (
        <button key={id} type="button" data-on={sound.weather === id} aria-pressed={sound.weather === id} onClick={() => setChapterWeather(id)}>{id}</button>
      ))}
      <button type="button" data-on={sound.weather === null} aria-pressed={sound.weather === null} onClick={() => setChapterWeather(null)}>{labels.weatherOff}</button>
      <h2 style={{ marginTop: 8 }}>{labels.sfx}</h2>
      {CHAPTER_SFX.map((id) => (
        <button key={id} type="button" onClick={() => playSfx(id)}>{id}</button>
      ))}
      <h2 style={{ marginTop: 8 }}>{labels.jump}</h2>
      {info.scenes.map((id) => (
        <button key={id} type="button" onClick={() => engine.jumpToScene(id)}>{id}</button>
      ))}
      <div>
        <button type="button" onClick={() => engine.restart()}>{labels.reset}</button>
      </div>
    </aside>
  );
}
