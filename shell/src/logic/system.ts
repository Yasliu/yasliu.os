/** Parsers and arithmetic for the numbers the system panel shows. Pure, so they can be tested against real /proc text. */
export interface CpuTimes { idle: number; total: number }

/** The first line of /proc/stat. idle counts idle + iowait. */
export function parseCpu(stat: string): CpuTimes | null {
  const line = stat.split('\n').find((l) => l.startsWith('cpu '));
  if (!line) return null;
  const n = line.trim().split(/\s+/).slice(1).map(Number);
  if (n.length < 5 || n.some(Number.isNaN)) return null;
  const idle = n[3] + (n[4] ?? 0);
  return { idle, total: n.slice(0, 8).reduce((a, b) => a + b, 0) };
}

export function cpuPercent(prev: CpuTimes, cur: CpuTimes): number {
  const dt = cur.total - prev.total;
  if (dt <= 0) return 0;
  return Math.min(100, Math.max(0, (1 - (cur.idle - prev.idle) / dt) * 100));
}

export interface Mem { total: number; used: number; swapTotal: number; swapUsed: number }

/** /proc/meminfo, in bytes. "Used" is total - available, which is what people mean. */
export function parseMem(info: string): Mem | null {
  const kb = (key: string): number | null => { const m = new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(info); return m ? Number(m[1]) * 1024 : null; };
  const total = kb('MemTotal'), avail = kb('MemAvailable'), st = kb('SwapTotal'), sf = kb('SwapFree');
  if (total === null || avail === null) return null;
  return { total, used: total - avail, swapTotal: st ?? 0, swapUsed: (st ?? 0) - (sf ?? 0) };
}

/** /proc/net/dev: total bytes received and sent, ignoring loopback. */
export function parseNet(dev: string): { rx: number; tx: number } {
  let rx = 0, tx = 0;
  for (const l of dev.split('\n').slice(2)) {
    const [iface, rest] = l.split(':');
    if (!rest || iface.trim() === 'lo') continue;
    const n = rest.trim().split(/\s+/).map(Number);
    rx += n[0] || 0;
    tx += n[8] || 0;
  }
  return { rx, tx };
}

export interface Proc { comm: string; rssKb: number }

/** Group processes by name (a browser is dozens of them) and take the biggest few. */
export function topByMemory(procs: Proc[], n = 3): { comm: string; bytes: number }[] {
  const by = new Map<string, number>();
  for (const p of procs) by.set(p.comm, (by.get(p.comm) ?? 0) + p.rssKb * 1024);
  return [...by.entries()].map(([comm, bytes]) => ({ comm, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, n);
}

export function bytes(n: number): string {
  const u = ['B', 'K', 'M', 'G', 'T'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)}${u[i]}`;
}

export const rate = (n: number): string => `${bytes(n)}/s`;
