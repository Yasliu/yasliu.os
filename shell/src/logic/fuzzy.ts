/**
 * Subsequence matching with the bonuses a launcher wants: consecutive letters, the start of a word, the start
 * of the text, and a shorter text beating a longer one. Returns null when the query's letters are not all
 * there, in order. `positions` are the matched character indexes, for highlighting.
 */
export interface Match { score: number; positions: number[] }

const isStart = (t: string, i: number): boolean => i === 0 || /[\s\-_./:]/.test(t[i - 1]) || (t[i - 1] === t[i - 1].toLowerCase() && t[i] === t[i].toUpperCase() && t[i] !== t[i].toLowerCase());

export function fuzzy(query: string, text: string): Match | null {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return { score: 0, positions: [] };
  const positions: number[] = [];
  let score = 0;
  let from = 0;
  let prev = -2;
  for (const ch of q) {
    // take the best next occurrence: prefer one that starts a word or continues a run
    let best = -1;
    for (let i = from; i < t.length; i++) {
      if (t[i] !== ch) continue;
      if (best < 0) best = i;
      if (i === prev + 1 || isStart(text, i)) { best = i; break; }
    }
    if (best < 0) return null;
    score += 1;
    if (best === prev + 1) score += 5;
    if (isStart(text, best)) score += 4;
    if (best === 0) score += 3;
    positions.push(best);
    prev = best;
    from = best + 1;
  }
  score -= Math.max(0, text.length - q.length) * 0.05;
  return { score, positions };
}

export function rank<T>(query: string, items: T[], label: (t: T) => string, limit = 8): { item: T; match: Match }[] {
  const out: { item: T; match: Match }[] = [];
  for (const item of items) {
    const match = fuzzy(query, label(item));
    if (match) out.push({ item, match });
  }
  return out.sort((a, b) => b.match.score - a.match.score).slice(0, limit);
}
