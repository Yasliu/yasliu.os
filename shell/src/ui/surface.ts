import Gdk from 'gi://Gdk?version=3.0';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';

/**
 * Every summoned thing is one of these: a layer-shell surface (above windows, outside the tiling, not in
 * the taskbar). gtk-layer-shell only works on compositors that implement the protocol (Sway, Hyprland).
 * Anywhere else (GNOME, for a preview) the same thing is a plain undecorated window, so the app still runs.
 */
let LS: typeof import('gi://GtkLayerShell?version=0.1').default | null = null;
try {
  LS = (await import('gi://GtkLayerShell?version=0.1')).default;
} catch {
  LS = null; // gir1.2-gtklayershell-0.1 is not installed
}

export const hasLayerShell = (): boolean => !!LS && LS.is_supported();

export interface SurfaceSpec {
  name: string;
  anchor: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean };
  keyboard: 'none' | 'on-demand' | 'exclusive';
  layer?: 'overlay' | 'top';
  monitor?: Gdk.Monitor | null;
  /** Used for the windowed fallback, and as the requested size on layer-shell. */
  width?: number;
  height?: number;
  /** -1 (the default) means: sit over everything and reserve no space. */
  exclusive?: number;
}

const KEYBOARD = { none: 'NONE', 'on-demand': 'ON_DEMAND', exclusive: 'EXCLUSIVE' } as const;

/** Tests and the render harness set YASLIU_HEADLESS=1: surfaces then draw offscreen and never appear on a real screen. */
export const headless = (): boolean => GLib.getenv('YASLIU_HEADLESS') === '1';

export function createSurface(spec: SurfaceSpec): Gtk.Window {
  const win = headless()
    ? new Gtk.OffscreenWindow()
    : new Gtk.Window({ type: Gtk.WindowType.TOPLEVEL, decorated: false, app_paintable: true, skip_taskbar_hint: true, skip_pager_hint: true, title: `yasliu-${spec.name}`, role: `yasliu-${spec.name}` });
  const visual = win.get_screen().get_rgba_visual();
  if (visual) win.set_visual(visual);
  win.get_style_context().add_class('surface');
  if (spec.width || spec.height) win.set_default_size(spec.width ?? -1, spec.height ?? -1);

  if (headless()) return win;
  if (LS && LS.is_supported()) {
    LS.init_for_window(win);
    LS.set_namespace(win, `yasliu-${spec.name}`);
    LS.set_layer(win, spec.layer === 'top' ? LS.Layer.TOP : LS.Layer.OVERLAY);
    LS.set_exclusive_zone(win, spec.exclusive ?? -1);
    for (const [edge, on] of [[LS.Edge.TOP, spec.anchor.top], [LS.Edge.BOTTOM, spec.anchor.bottom], [LS.Edge.LEFT, spec.anchor.left], [LS.Edge.RIGHT, spec.anchor.right]] as const) LS.set_anchor(win, edge, !!on);
    setKeyboard(win, spec.keyboard);
    if (spec.monitor) LS.set_monitor(win, spec.monitor);
  } else if (spec.monitor) {
    const g = spec.monitor.get_geometry();
    win.move(g.x + (spec.anchor.right && !spec.anchor.left ? g.width - (spec.width ?? 0) : 0), g.y);
  }
  return win;
}

/** Change whether the surface takes keyboard focus (the dial's HUD must not; the pinned dial and the launcher must). */
export function setKeyboard(win: Gtk.Window, mode: SurfaceSpec['keyboard']): void {
  if (LS && LS.is_supported()) LS.set_keyboard_mode(win, LS.KeyboardMode[KEYBOARD[mode]]);
}

/** The GDK monitor whose top-left corner matches a compositor output; falls back to the primary one. */
export function monitorAt(x: number, y: number): Gdk.Monitor | null {
  const display = Gdk.Display.get_default();
  if (!display) return null;
  for (let i = 0; i < display.get_n_monitors(); i++) {
    const m = display.get_monitor(i);
    const g = m?.get_geometry();
    if (m && g && g.x === x && g.y === y) return m;
  }
  return display.get_primary_monitor() ?? display.get_monitor(0);
}
