import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { workspaces as sheets } from '../tokens.js';
import type { Compositor, CompositorEvent, OutputRect, ToplevelInfo, Workspace } from './types.js';

/**
 * Hyprland has two unix sockets in $XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/: .socket.sock takes
 * "j/<command>" requests and answers with JSON (it must be closed after each request, or Hyprland waits
 * on it), and .socket2.sock streams "EVENT>>DATA" lines.
 */
const dec = new TextDecoder();
const enc = new TextEncoder();
const sheetNumber = (name: string): number => sheets.find((s) => s.name === name)?.n ?? -1;

export class Hyprland implements Compositor {
  readonly kind = 'hyprland' as const;
  private dir: string;
  private events: Gio.SocketConnection | null = null;

  constructor(dir?: string) {
    this.dir = dir ?? `${GLib.getenv('XDG_RUNTIME_DIR')}/hypr/${GLib.getenv('HYPRLAND_INSTANCE_SIGNATURE')}`;
  }

  private request(cmd: string): string {
    const conn = new Gio.SocketClient().connect(new Gio.UnixSocketAddress({ path: `${this.dir}/.socket.sock` }), null);
    try {
      conn.get_output_stream().write_all(enc.encode(cmd), null);
      let out = '';
      for (;;) {
        const chunk = conn.get_input_stream().read_bytes(65536, null).toArray();
        if (!chunk.length) break;
        out += dec.decode(chunk);
        if (chunk.length < 65536) break;
      }
      return out;
    } finally {
      conn.close(null);
    }
  }

  workspaces(): Workspace[] {
    const active = JSON.parse(this.request('j/activeworkspace')) as any;
    const list = JSON.parse(this.request('j/workspaces')) as any[];
    const mons = JSON.parse(this.request('j/monitors')) as any[];
    const shown = new Set(mons.map((m) => m.activeWorkspace?.id));
    return list
      .filter((w) => w.id > 0)
      .map((w) => ({ name: w.name, n: sheetNumber(w.name), output: w.monitor, focused: w.id === active.id, visible: shown.has(w.id), urgent: false, windows: w.windows ?? 0 }));
  }

  outputs(): OutputRect[] {
    return (JSON.parse(this.request('j/monitors')) as any[]).map((m) => {
      const scale = m.scale ?? 1;
      return { name: m.name, x: m.x, y: m.y, w: Math.round(m.width / scale), h: Math.round(m.height / scale), scale, focused: !!m.focused };
    });
  }

  windows(): ToplevelInfo[] {
    return (JSON.parse(this.request('j/clients')) as any[])
      .filter((c) => c.mapped)
      .map((c) => ({ id: c.address, title: c.title ?? '', app: c.class ?? '', workspace: c.workspace?.name ?? '' }));
  }

  private dispatch(lua: string): void { this.request(`dispatch ${lua}`); }
  focusWorkspace(name: string): void { this.dispatch(`hl.dsp.focus({ workspace = ${JSON.stringify('name:' + name)} })`); }
  focusWindow(id: string): void { this.dispatch(`hl.dsp.focus({ window = ${JSON.stringify('address:' + id)} })`); }
  exit(): void { this.dispatch('hl.dsp.exit()'); }

  subscribe(cb: (e: CompositorEvent) => void): void {
    const conn = new Gio.SocketClient().connect(new Gio.UnixSocketAddress({ path: `${this.dir}/.socket2.sock` }), null);
    this.events = conn;
    const stream = new Gio.DataInputStream({ base_stream: conn.get_input_stream() });
    const map: Record<string, CompositorEvent> = {
      workspacev2: 'workspace', focusedmonv2: 'workspace', createworkspacev2: 'workspace', destroyworkspacev2: 'workspace', moveworkspacev2: 'workspace',
      openwindow: 'window', closewindow: 'window', movewindowv2: 'window', activewindowv2: 'window', windowtitlev2: 'window',
      submap: 'mode', monitoraddedv2: 'output', monitorremovedv2: 'output', configreloaded: 'output',
    };
    const next = () => stream.read_line_async(GLib.PRIORITY_DEFAULT, null, (_s, res) => {
      let line: Uint8Array | null;
      try { [line] = stream.read_line_finish(res); } catch { return; }
      if (line === null) return;
      const name = dec.decode(line).split('>>')[0];
      if (map[name]) cb(map[name]);
      next();
    });
    next();
  }

  close(): void { this.events?.close(null); this.events = null; }
}
