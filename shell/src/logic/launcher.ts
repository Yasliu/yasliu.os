/** The command line's grammar. A one-letter prefix and a space picks a source; "=" is the calculator; anything else searches apps. */
export type Mode = 'apps' | 'windows' | 'clipboard' | 'task' | 'power' | 'calc';

export const MODE_LABEL: Record<Mode, string> = { apps: 'COMMAND', windows: 'WINDOWS', clipboard: 'CLIPBOARD', task: 'TASK', power: 'POWER', calc: 'CALC' };

const PREFIX: Record<string, Mode> = { w: 'windows', c: 'clipboard', t: 'task', p: 'power' };

export function parseInput(raw: string): { mode: Mode; query: string } {
  const text = raw.replace(/^\s+/, '');
  if (text.startsWith('=')) return { mode: 'calc', query: text.slice(1).trim() };
  const m = /^([wctp]) (.*)$/.exec(text);
  if (m) return { mode: PREFIX[m[1]], query: m[2] };
  return { mode: 'apps', query: text };
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeMarkup = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** Pango markup for `text` with the characters at `positions` highlighted. Everything is escaped: a window title is untrusted. */
export function highlight(text: string, positions: number[], open = '<span foreground="#FF5A4D" weight="heavy">', close = '</span>'): string {
  const on = new Set(positions);
  let out = '';
  let inside = false;
  [...text].forEach((ch, i) => {
    const want = on.has(i);
    if (want && !inside) out += open;
    if (!want && inside) out += close;
    inside = want;
    out += escapeMarkup(ch);
  });
  return inside ? out + close : out;
}

export interface PowerAction { id: 'lock' | 'suspend' | 'logout' | 'reboot' | 'poweroff'; label: string; hint: string; confirm: boolean }

export const POWER: PowerAction[] = [
  { id: 'lock', label: 'lock', hint: 'lock the screen', confirm: false },
  { id: 'suspend', label: 'suspend', hint: 'sleep', confirm: false },
  { id: 'logout', label: 'log out', hint: 'back to the login screen: pick Zorin there for GNOME', confirm: true },
  { id: 'reboot', label: 'reboot', hint: 'restart the machine', confirm: true },
  { id: 'poweroff', label: 'power off', hint: 'shut down', confirm: true },
];
