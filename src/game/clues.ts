import clueData from "../content/clues.json";

export interface ClueDef {
  name: string;
  text: string;
}

const clues = clueData as Record<string, ClueDef>;

export function getClue(id: string): ClueDef | undefined {
  return clues[id];
}
