import scriptData from "../content/scripts.json";
import type { ScriptDef } from "./types";

const scripts = scriptData as Record<string, ScriptDef>;

export function getScript(id: string): ScriptDef | undefined {
  return scripts[id];
}

export function scriptIds(): string[] {
  return Object.keys(scripts);
}
