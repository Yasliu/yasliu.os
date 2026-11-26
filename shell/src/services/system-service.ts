import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { cpuPercent, parseCpu, parseMem, parseNet, topByMemory, type CpuTimes, type Mem, type Proc } from '../logic/system.js';
import { run } from './proc.js';

export interface Snapshot {
  cpu: number;
  cpuHistory: number[];
  mem: Mem | null;
  disk: { used: number; total: number } | null;
  net: { down: number; up: number };
  battery: { percent: number; charging: boolean; full: boolean } | null;
  tempC: number | null;
  top: { comm: string; bytes: number }[];
  profile: string | null;
  uptimeS: number;
}

const read = (p: string): string => {
  try { return new TextDecoder().decode(GLib.file_get_contents(p)[1]); } catch { return ''; }
};

/** Real numbers from /proc and /sys, sampled only while something is looking (start/stop). */
export class SystemService {
  snap: Snapshot = { cpu: 0, cpuHistory: Array(60).fill(0), mem: null, disk: null, net: { down: 0, up: 0 }, battery: null, tempC: null, top: [], profile: null, uptimeS: 0 };
  private timer = 0;
  private ticks = 0;
  private prevCpu: CpuTimes | null = null;
  private prevNet: { rx: number; tx: number; at: number } | null = null;
  private listeners = new Set<(s: Snapshot) => void>();
  private tempFile: string | null | undefined;

  onUpdate(cb: (s: Snapshot) => void): () => void { this.listeners.add(cb); return () => this.listeners.delete(cb); }

  start(): void {
    if (this.timer) return;
    this.sample();
    this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => { this.sample(); return GLib.SOURCE_CONTINUE; });
  }

  stop(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
    this.prevCpu = null;
    this.prevNet = null;
  }

  private sample(): void {
    const s = this.snap;
    const cpu = parseCpu(read('/proc/stat'));
    if (cpu && this.prevCpu) { s.cpu = cpuPercent(this.prevCpu, cpu); s.cpuHistory.push(s.cpu); s.cpuHistory.shift(); }
    if (cpu) this.prevCpu = cpu;
    s.mem = parseMem(read('/proc/meminfo'));

    const net = parseNet(read('/proc/net/dev'));
    const now = GLib.get_monotonic_time() / 1e6;
    if (this.prevNet && now > this.prevNet.at) s.net = { down: Math.max(0, (net.rx - this.prevNet.rx) / (now - this.prevNet.at)), up: Math.max(0, (net.tx - this.prevNet.tx) / (now - this.prevNet.at)) };
    this.prevNet = { ...net, at: now };

    const up = read('/proc/uptime').split(' ')[0];
    s.uptimeS = up ? parseFloat(up) : 0;
    s.battery = this.battery();
    s.tempC = this.temp();

    // slower things: the disk and the process table are not worth reading every second
    if (this.ticks % 5 === 0) { this.disk(); this.processes(); }
    if (this.ticks % 20 === 0) run(['powerprofilesctl', 'get']).then((r) => { s.profile = r.ok ? r.out.trim() : null; });
    this.ticks++;
    this.listeners.forEach((l) => l(s));
  }

  private battery(): Snapshot['battery'] {
    const dir = '/sys/class/power_supply/BAT0';
    const cap = read(`${dir}/capacity`).trim();
    if (!cap) return null;
    const status = read(`${dir}/status`).trim();
    return { percent: Number(cap), charging: status === 'Charging', full: status === 'Full' };
  }

  private temp(): number | null {
    if (this.tempFile === undefined) {
      this.tempFile = null;
      for (let i = 0; i < 12; i++) {
        const name = read(`/sys/class/hwmon/hwmon${i}/name`).trim();
        if (name === 'k10temp' || name === 'coretemp' || name === 'zenpower') { this.tempFile = `/sys/class/hwmon/hwmon${i}/temp1_input`; break; }
      }
      if (!this.tempFile && read('/sys/class/thermal/thermal_zone0/temp')) this.tempFile = '/sys/class/thermal/thermal_zone0/temp';
    }
    const v = this.tempFile ? read(this.tempFile).trim() : '';
    return v ? Number(v) / 1000 : null;
  }

  private disk(): void {
    try {
      const info = Gio.File.new_for_path('/').query_filesystem_info('filesystem::size,filesystem::free', null);
      const total = info.get_attribute_uint64('filesystem::size');
      this.snap.disk = { total, used: total - info.get_attribute_uint64('filesystem::free') };
    } catch { this.snap.disk = null; }
  }

  private processes(): void {
    const procs: Proc[] = [];
    try {
      const en = Gio.File.new_for_path('/proc').enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
      for (let info = en.next_file(null); info; info = en.next_file(null)) {
        const name = info.get_name();
        if (!/^\d+$/.test(name)) continue;
        const st = read(`/proc/${name}/status`);
        const rss = /^VmRSS:\s+(\d+)/m.exec(st);
        const comm = /^Name:\s+(.+)$/m.exec(st);
        if (rss && comm) procs.push({ comm: comm[1], rssKb: Number(rss[1]) });
      }
    } catch { /* a process can vanish while we read it */ }
    this.snap.top = topByMemory(procs, 3);
  }
}
