import Gdk from 'gi://Gdk?version=3.0';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import { styled } from './panel.js';
import { createSurface, monitorAt, type SurfaceSpec } from './surface.js';

/**
 * Everything summoned is a full-screen layer surface with one thing placed on it. The surface is transparent
 * (or dimmed), so a click anywhere outside the thing puts it away, and Escape does too. It exists only while
 * it is open: the shell holds no windows at rest.
 */
export interface OverlayOptions {
  name: string;
  content: Gtk.Widget;
  halign?: Gtk.Align;
  valign?: Gtk.Align;
  margins?: { top?: number; right?: number; bottom?: number; left?: number };
  dim?: boolean;
  keyboard?: SurfaceSpec['keyboard'];
  monitor: Gdk.Monitor | null;
  /** First look at a key; return true if it was used. Escape is handled before this. */
  onKey?: (key: number, ev: Gdk.Event) => boolean;
  onClose?: () => void;
}

export interface Overlay { win: Gtk.Window; close(): void }

export function focusedMonitor(comp: Compositor): Gdk.Monitor | null {
  const out = comp.outputs().find((o) => o.focused) ?? comp.outputs()[0];
  return out ? monitorAt(out.x, out.y) : monitorAt(0, 0);
}

export function openOverlay(o: OverlayOptions): Overlay {
  const g = o.monitor?.get_geometry();
  const win = createSurface({ name: o.name, anchor: { top: true, bottom: true, left: true, right: true }, keyboard: o.keyboard ?? 'exclusive', monitor: o.monitor, width: g?.width, height: g?.height });
  const scrim = styled(new Gtk.EventBox(), ...(o.dim ? ['scrim'] : []));
  scrim.set_above_child(false);
  o.content.halign = o.halign ?? Gtk.Align.CENTER;
  o.content.valign = o.valign ?? Gtk.Align.CENTER;
  if (o.margins) {
    o.content.margin_top = o.margins.top ?? 0;
    o.content.margin_end = o.margins.right ?? 0;
    o.content.margin_bottom = o.margins.bottom ?? 0;
    o.content.margin_start = o.margins.left ?? 0;
  }
  scrim.add(o.content);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    win.destroy();
    o.onClose?.();
  };
  scrim.connect('button-press-event', (_w, ev) => {
    const [, x, y] = (ev as unknown as Gdk.Event).get_coords();
    const a = o.content.get_allocation();
    if (x < a.x || x > a.x + a.width || y < a.y || y > a.y + a.height) close();
    return false;
  });
  win.connect('key-press-event', (_w, ev) => {
    const e = ev as unknown as Gdk.Event;
    const key = e.get_keyval()[1];
    if (key === Gdk.KEY_Escape) { close(); return true; }
    return o.onKey?.(key, e) ?? false;
  });
  win.add(scrim);
  win.show_all();
  return { win, close };
}
