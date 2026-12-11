import { DIALOGUE_COLS, DIALOGUE_ROWS } from "./config";

/** Greedy word wrap to a fixed number of characters per line. */
export function wrap(text: string, cols = DIALOGUE_COLS): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > cols) {
      if (line) lines.push(line);
      lines.push(word.slice(0, cols));
      word = word.slice(cols);
      line = "";
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= cols) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function sentences(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    cur = cur ? `${cur} ${word}` : word;
    if (/[.!?]["”’]?$/.test(word)) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Splits a line into dialogue-box pages. Pages break between sentences where
 * possible; each page is returned as its lines joined with "\n".
 */
export function paginate(text: string, cols = DIALOGUE_COLS, rows = DIALOGUE_ROWS): string[] {
  const pages: string[][] = [];
  let cur = "";
  for (const s of sentences(text)) {
    const joined = cur ? `${cur} ${s}` : s;
    if (wrap(joined, cols).length <= rows) {
      cur = joined;
      continue;
    }
    if (cur) pages.push(wrap(cur, cols));
    const lines = wrap(s, cols);
    while (lines.length > rows) pages.push(lines.splice(0, rows));
    cur = lines.join(" ");
  }
  if (cur) pages.push(wrap(cur, cols));
  return pages.map((lines) => lines.join("\n"));
}
