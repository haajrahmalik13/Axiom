/** Each answer is a literal selection from the student's notes. */
export interface RecallPrompt { front: string; back: string }

export const sampleNotes = "A metaphor compares two things directly. A simile uses like or as to make a comparison. Personification gives human qualities to something nonhuman.";

export function noteLines(notes: string) {
  return notes.split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}\d])/u)
    .map(line => line.trim().replace(/^[-•*]\s+/, ""))
    .filter(line => line.length > 0);
}

export function noteTokens(line: string) {
  return line.split(/([-−+]?\d+(?:[.,]\d+)*%?|[\p{L}\p{M}][\p{L}\p{M}\d’'-]*)/gu);
}

// Suggest the term in a definition, otherwise a longer word. Students control the final blanks.
export function suggestedBlank(line: string) {
  const tokens = noteTokens(line);
  let best = -1;
  for (let i = 1; i < tokens.length; i += 2) {
    const word = tokens[i];
    if (/^(the|an?|to|or|of|on|for|is|are|and|with|from|that|this|when|where|which|what|how|uses?|gives?|makes?|into)$/i.test(word)) continue;
    if (best < 0 || word.length > tokens[best].length) best = i;
    if (/^\s*(?:[:=–—]|\s-\s)/.test(tokens[i+1]) || /^(is|are|means|uses|gives|compares)$/i.test(tokens[i+2])) return i;
  }
  return best;
}

export function makePrompt(line: string, index: number): RecallPrompt | null {
  const tokens = noteTokens(line);
  if (index < 1 || index % 2 === 0 || !tokens[index] || line.length > 980) return null;
  const back = tokens[index];
  const front = tokens.map((part, i) => i % 2 && part.toLowerCase() === back.toLowerCase() ? "____" : part).join("");
  return /[\p{L}\d]/u.test(front) ? { front, back } : null;
}
