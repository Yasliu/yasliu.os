import Gdk from 'gi://Gdk?version=3.0';
import type Gtk from 'gi://Gtk?version=3.0';

/**
 * Where the mouse is, in a widget's own pixels. A Wayland client can only see the pointer over its own
 * surface, which is fine here: the dashboard covers the whole screen, so the eye can follow the mouse
 * anywhere on it without asking the compositor.
 */
export function pointerIn(widget: Gtk.Widget): { x: number; y: number } | null {
  const top = widget.get_toplevel();
  const win = top?.get_window();
  const seat = Gdk.Display.get_default()?.get_default_seat();
  const dev = seat?.get_pointer();
  if (!win || !dev) return null;
  const [, px, py] = win.get_device_position(dev);
  // not over this surface (or no pointer at all, as in the offscreen tests): nothing to look at
  if (px < 0 || py < 0 || px > win.get_width() || py > win.get_height()) return null;
  const [ok, ox, oy] = widget.translate_coordinates(top, 0, 0);
  if (!ok) return null;
  return { x: px - ox, y: py - oy };
}
