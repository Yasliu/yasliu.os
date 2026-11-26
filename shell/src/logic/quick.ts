/** Parsers for the output of the tools quick settings talks to. Each is checked against the format those tools really print. */

/** `wpctl get-volume @DEFAULT_AUDIO_SINK@`  ->  "Volume: 0.45" or "Volume: 0.45 [MUTED]" */
export function parseWpctl(out: string): { volume: number; muted: boolean } | null {
  const m = /Volume:\s*([\d.]+)/.exec(out);
  return m ? { volume: Math.min(1.5, parseFloat(m[1])), muted: /\[MUTED\]/.test(out) } : null;
}

/** `brightnessctl -m`  ->  "amdgpu_bl0,backlight,102,40%,255": the percentage is the fourth field. */
export function parseBrightness(out: string): number | null {
  const f = out.trim().split('\n')[0]?.split(',');
  const m = f && /^(\d+)%$/.exec(f[3] ?? '');
  return m ? Number(m[1]) : null;
}

export interface Network { ssid: string; signal: number; secure: boolean; inUse: boolean }

/** `nmcli -t -f IN-USE,SSID,SIGNAL,SECURITY dev wifi list`: colon separated, with colons inside names escaped as "\:". */
export function parseWifi(out: string): Network[] {
  const by = new Map<string, Network>();
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split(/(?<!\\):/).map((p) => p.replace(/\\:/g, ':').replace(/\\\\/g, '\\'));
    if (parts.length < 4) continue;
    const [use, ssid, signal, sec] = parts;
    if (!ssid) continue; // hidden network
    const n: Network = { ssid, signal: Number(signal) || 0, secure: !!sec && sec !== '--', inUse: use.trim() === '*' };
    const seen = by.get(ssid);
    if (!seen || n.inUse || (!seen.inUse && n.signal > seen.signal)) by.set(ssid, n);
  }
  return [...by.values()].sort((a, b) => Number(b.inUse) - Number(a.inUse) || b.signal - a.signal);
}

export const parseRadio = (out: string): boolean => out.trim() === 'enabled';
/** `bluetoothctl show` */
export const parseBluetooth = (out: string): boolean => /Powered:\s*yes/i.test(out);
/** `makoctl mode` lists the active modes, one per line. */
export const parseDnd = (out: string): boolean => out.split('\n').some((l) => l.trim() === 'do-not-disturb');
/** `powerprofilesctl get` */
export const parseProfile = (out: string): string | null => { const p = out.trim(); return ['power-saver', 'balanced', 'performance'].includes(p) ? p : null; };
