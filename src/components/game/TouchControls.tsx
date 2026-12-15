import { useEffect, useRef } from "react";
import type { CSSProperties, PointerEvent } from "react";
import type { Input } from "@/game/input";
import type { Action } from "@/game/types";

/** Set inline so the pad can never be picked up as text, whatever the stylesheet build keeps. */
const NO_SELECT: CSSProperties = { userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" };

function Btn({ input, action, label, className }: { input: Input; action: Action; label: string; className: string }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    input.press(action);
  };
  const up = () => input.release(action);
  return (
    <button
      type="button"
      aria-label={label}
      className={className}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      draggable={false}
      style={NO_SELECT}
      onContextMenu={(e) => e.preventDefault()}
    >
      {action === "confirm" ? "A" : action === "cancel" ? "B" : ""}
    </button>
  );
}

export function TouchControls({ input }: { input: Input }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const stop = (e: Event) => e.preventDefault();
    // Stops the browser starting a text selection, drag or long-press menu from the pad.
    const blocked = ["selectstart", "dragstart", "contextmenu"] as const;
    for (const name of blocked) el.addEventListener(name, stop);
    el.addEventListener("touchstart", stop, { passive: false });

    // A finger that lifts without the button hearing about it must not leave a direction held.
    const lifted = (e: TouchEvent) => {
      if (e.touches.length === 0) input.releaseAll();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") input.releaseAll();
    };
    const blur = () => input.releaseAll();
    window.addEventListener("touchend", lifted);
    window.addEventListener("touchcancel", lifted);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      for (const name of blocked) el.removeEventListener(name, stop);
      el.removeEventListener("touchstart", stop);
      window.removeEventListener("touchend", lifted);
      window.removeEventListener("touchcancel", lifted);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [input]);

  return (
    <div className="touch-controls" ref={root} style={NO_SELECT}>
      <div className="dpad">
        <Btn input={input} action="up" label="Up" className="dpad-btn dpad-up" />
        <Btn input={input} action="left" label="Left" className="dpad-btn dpad-left" />
        <span className="dpad-btn dpad-mid" style={NO_SELECT} />
        <Btn input={input} action="right" label="Right" className="dpad-btn dpad-right" />
        <Btn input={input} action="down" label="Down" className="dpad-btn dpad-down" />
      </div>
      <div className="ab">
        <Btn input={input} action="cancel" label="B" className="ab-btn ab-b" />
        <Btn input={input} action="confirm" label="A" className="ab-btn ab-a" />
      </div>
    </div>
  );
}
