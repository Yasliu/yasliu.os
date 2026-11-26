export interface DayProgress { pct: number; minutesLeft: number; late: boolean; text: string }

const minutes = (hhmm: string): number => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** How far through the waking day it is (the same arithmetic as scripts/day-progress.sh, which the bar uses). */
export function dayProgress(now: Date, start: string, end: string): DayProgress {
  const s = minutes(start), e = minutes(end);
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const late = m >= e;
  const clamped = Math.min(e, Math.max(s, m));
  const pct = Math.round(((clamped - s) / (e - s)) * 100);
  const left = Math.max(0, Math.round(e - clamped));
  const filled = Math.round((pct * 7) / 100);
  return { pct, minutesLeft: left, late, text: `${'▰'.repeat(filled)}${'▱'.repeat(7 - filled)}` };
}

export const hm = (mins: number): string => `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}m`;
