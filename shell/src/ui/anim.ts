import Gtk from 'gi://Gtk?version=3.0';
import GLib from 'gi://GLib';
import type { Ctx } from './draw.js';

/**
 * Frames for a DrawingArea, only while it is on screen. It starts when the widget is mapped and stops when it is
 * hidden, so a panel that is not showing costs nothing. `fps` caps the rate (the effects are ambient, 30 is plenty).
 */
export function animate(area: Gtk.DrawingArea, fps: number, draw: (cr: Ctx, w: number, h: number, t: number, dt: number) => void): void {
  let tick = 0;
  let t0 = 0;
  let last = 0;
  let lastDraw = 0;
  let t = 0;
  let dt = 1 / fps;

  area.connect('draw', (_w, cr) => {
    draw(cr as unknown as Ctx, area.get_allocated_width(), area.get_allocated_height(), t, dt);
    return false;
  });
  area.connect('map', () => {
    if (tick) return;
    t0 = last = lastDraw = 0;
    tick = area.add_tick_callback((_w, clock) => {
      const now = clock.get_frame_time() / 1e6;
      if (!t0) t0 = last = now;
      if (now - lastDraw >= 1 / fps - 0.004) {
        dt = Math.min(0.1, now - last);
        t = now - t0;
        last = lastDraw = now;
        area.queue_draw();
      }
      return GLib.SOURCE_CONTINUE;
    });
  });
  area.connect('unmap', () => {
    if (tick) area.remove_tick_callback(tick);
    tick = 0;
  });
}
