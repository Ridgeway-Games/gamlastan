import { useEffect, useState } from "react";
import type { DebugInfo, Engine } from "@/game/engine";
import copy from "@/content/ui.json";

/** Development aid at ?debug=1: the only place hidden values are shown. */
export function DebugPanel({ engine }: { engine: Engine }) {
  const [info, setInfo] = useState<DebugInfo>(() => engine.debugInfo());

  useEffect(() => {
    const timer = window.setInterval(() => setInfo(engine.debugInfo()), 250);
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
      <h2>{labels.jump}</h2>
      {info.scenes.map((id) => (
        <button key={id} type="button" onClick={() => engine.jumpToScene(id)}>{id}</button>
      ))}
      <div>
        <button type="button" onClick={() => engine.restart()}>{labels.reset}</button>
      </div>
    </aside>
  );
}
