import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { workspaces as sheets } from '../tokens.js';
import type { Compositor, CompositorEvent, OutputRect, ToplevelInfo, Workspace } from './types.js';

/**
 * Sway speaks the i3 IPC protocol over a unix socket: the 6 bytes "i3-ipc", a uint32 payload length,
 * a uint32 message type (native byte order), then the payload. Replies use the same framing. Events
 * come back on a connection that has subscribed, with the high bit set in the type.
 */
const MAGIC = 'i3-ipc';
const T = { RUN_COMMAND: 0, GET_WORKSPACES: 1, SUBSCRIBE: 2, GET_OUTPUTS: 3, GET_TREE: 4 } as const;
const EVENT_BIT = 0x80000000;
const EVENTS: Record<number, CompositorEvent> = { 0: 'workspace', 1: 'output', 2: 'mode', 3: 'window' };
const enc = new TextEncoder();
const dec = new TextDecoder();

export function frame(type: number, payload = ''): Uint8Array {
  const body = enc.encode(payload);
  const out = new Uint8Array(14 + body.length);
  out.set(enc.encode(MAGIC), 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(6, body.length, true);
  dv.setUint32(10, type, true);
  out.set(body, 14);
  return out;
}

/** Splits a byte stream into whole messages. Returns the messages and whatever is left over. */
export function unframe(buf: Uint8Array): { msgs: { type: number; payload: string }[]; rest: Uint8Array } {
  const msgs: { type: number; payload: string }[] = [];
  let at = 0;
  while (buf.length - at >= 14) {
    if (dec.decode(buf.subarray(at, at + 6)) !== MAGIC) throw new Error('sway ipc: bad magic');
    const dv = new DataView(buf.buffer, buf.byteOffset + at);
    const len = dv.getUint32(6, true);
    const type = dv.getUint32(10, true);
    if (buf.length - at - 14 < len) break;
    msgs.push({ type, payload: dec.decode(buf.subarray(at + 14, at + 14 + len)) });
    at += 14 + len;
  }
  return { msgs, rest: buf.slice(at) };
}

const sheetNumber = (name: string): number => sheets.find((s) => s.full === name)?.n ?? -1;

export class Sway implements Compositor {
  readonly kind = 'sway' as const;
  private path: string;
  private events: Gio.SocketConnection | null = null;

  constructor(path = GLib.getenv('SWAYSOCK') ?? '') {
    if (!path) throw new Error('SWAYSOCK is not set');
    this.path = path;
  }

  /** One request on its own short connection: simple, and a slow reader can never wedge the event stream. */
  private request(type: number, payload = ''): string {
    const conn = new Gio.SocketClient().connect(new Gio.UnixSocketAddress({ path: this.path }), null);
    try {
      conn.get_output_stream().write_all(frame(type, payload), null);
      const head = conn.get_input_stream().read_bytes(14, null).toArray();
      if (head.length < 14) throw new Error('sway ipc: short reply');
      const len = new DataView(head.buffer, head.byteOffset).getUint32(6, true);
      let body = new Uint8Array(0);
      while (body.length < len) {
        const chunk = conn.get_input_stream().read_bytes(len - body.length, null).toArray();
        if (!chunk.length) break;
        const next = new Uint8Array(body.length + chunk.length);
        next.set(body); next.set(chunk, body.length); body = next;
      }
      return dec.decode(body);
    } finally {
      conn.close(null);
    }
  }

  private countWindows(): Map<string, number> {
    const counts = new Map<string, number>();
    const walk = (node: any, ws: string | null) => {
      if (node.type === 'workspace') ws = node.name;
      const leaf = (!node.nodes?.length && !node.floating_nodes?.length) && (node.pid || node.app_id);
      if (leaf && ws && ws !== '__i3_scratch') counts.set(ws, (counts.get(ws) ?? 0) + 1);
      for (const c of [...(node.nodes ?? []), ...(node.floating_nodes ?? [])]) walk(c, ws);
    };
    walk(JSON.parse(this.request(T.GET_TREE)), null);
    return counts;
  }

  workspaces(): Workspace[] {
    const counts = this.countWindows();
    const list = JSON.parse(this.request(T.GET_WORKSPACES)) as any[];
    return list.map((w) => ({ name: w.name, n: sheetNumber(w.name), output: w.output, focused: !!w.focused, visible: !!w.visible, urgent: !!w.urgent, windows: counts.get(w.name) ?? 0 }));
  }

  outputs(): OutputRect[] {
    return (JSON.parse(this.request(T.GET_OUTPUTS)) as any[])
      .filter((o) => o.active)
      .map((o) => ({ name: o.name, x: o.rect.x, y: o.rect.y, w: o.rect.width, h: o.rect.height, scale: o.scale ?? 1, focused: !!o.focused }));
  }

  windows(): ToplevelInfo[] {
    const out: ToplevelInfo[] = [];
    const walk = (node: any, ws: string) => {
      if (node.type === 'workspace') ws = node.name;
      if (!node.nodes?.length && !node.floating_nodes?.length && (node.pid || node.app_id) && ws !== '__i3_scratch') {
        out.push({ id: String(node.id), title: node.name ?? '', app: node.app_id ?? node.window_properties?.class ?? '', workspace: ws });
      }
      for (const c of [...(node.nodes ?? []), ...(node.floating_nodes ?? [])]) walk(c, ws);
    };
    walk(JSON.parse(this.request(T.GET_TREE)), '');
    return out;
  }

  focusWorkspace(name: string): void { this.request(T.RUN_COMMAND, `workspace "${name.replace(/"/g, '\\"')}"`); }
  focusWindow(id: string): void { this.request(T.RUN_COMMAND, `[con_id=${Number(id)}] focus`); }
  exit(): void { this.request(T.RUN_COMMAND, 'exit'); }

  subscribe(cb: (e: CompositorEvent) => void): void {
    const conn = new Gio.SocketClient().connect(new Gio.UnixSocketAddress({ path: this.path }), null);
    this.events = conn;
    conn.get_output_stream().write_all(frame(T.SUBSCRIBE, JSON.stringify(['workspace', 'window', 'mode', 'output'])), null);
    const input = conn.get_input_stream();
    let pending: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
    const pump = () => input.read_bytes_async(4096, GLib.PRIORITY_DEFAULT, null, (_s, res) => {
      let bytes: Uint8Array;
      try { bytes = input.read_bytes_finish(res).toArray(); } catch { return; }
      if (!bytes.length) return;
      const joined = new Uint8Array(pending.length + bytes.length);
      joined.set(pending); joined.set(bytes, pending.length);
      const { msgs, rest } = unframe(joined);
      pending = rest;
      for (const m of msgs) {
        if ((m.type & EVENT_BIT) === 0) continue;
        const ev = EVENTS[m.type & ~EVENT_BIT];
        if (ev) cb(ev);
      }
      pump();
    });
    pump();
  }

  close(): void { this.events?.close(null); this.events = null; }
}
