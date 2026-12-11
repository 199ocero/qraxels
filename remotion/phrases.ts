import type { Word } from "../server/schemas.ts";

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9ñ]/g, "");
export type Phrase = { text: string; start: number; end: number; refrain: boolean };

const MAX = 30;
// A drama's caption phrases: up to ~30 letters each, never across a sentence or a scene, the refrain always whole and on its own.
export function phrasesOf(words: Word[], refrain = ""): Phrase[] {
  const line = refrain.split(/\s+/).map(plain).filter(Boolean);
  const out: Phrase[] = [];
  const push = (ws: Word[], isRefrain = false) => ws.length && out.push({ text: ws.map((w) => w.word).join(" ").replace(/["“”]/g, ""), start: ws[0].start, end: ws.at(-1)!.end, refrain: isRefrain });
  // A part between stops that is too long is cut into parts of about the same length, so no word is left on its own.
  const letters = (ws: Word[]) => ws.reduce((n, w) => n + w.word.length + 1, -1);
  const split = (ws: Word[]) => {
    let left = Math.ceil(letters(ws) / MAX);
    const size = letters(ws) / left;
    let part: Word[] = [];
    for (const w of ws) {
      if (left > 1 && part.length && letters(part) + (w.word.length + 1) / 2 > size) push(part), (part = []), left--;
      part.push(w);
    }
    push(part);
  };
  let now: Word[] = [];
  const flush = () => (split(now), (now = []));
  for (let i = 0; i < words.length; i++) {
    if (line.length && line.every((x, k) => words[i + k]?.scene === words[i].scene && plain(words[i + k].word) === x)) {
      flush();
      push(words.slice(i, i + line.length), true);
      i += line.length - 1;
      continue;
    }
    if (now.length && now[0].scene !== words[i].scene) flush();
    now.push(words[i]);
    if (/[.!?,:;…]["”]?$/.test(words[i].word)) flush();
  }
  flush();
  return out;
}
