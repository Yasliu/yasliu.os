import Gdk from 'gi://Gdk?version=3.0';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import type { SystemService } from '../services/system-service.js';
import type { TasksStore } from '../services/tasks-store.js';
import { layout } from '../tokens.js';
import { clockPanel, eyePanel, globePanel, systemPanel, tasksPanel, type TasksPanel } from './panels.js';
import { styled } from './panel.js';
import { createSurface, monitorAt } from './surface.js';

/** The home sheet of the portfolio, with live data: clock and the day, tasks, system, the eye, and the globe. */
export function buildDashboard(tasks: TasksStore, system: SystemService, size: [number, number] = [layout.dashboard[0], layout.dashboard[1]]): { root: Gtk.Grid; tasks: TasksPanel } {
  const grid = new Gtk.Grid({ column_spacing: 12, row_spacing: 12, column_homogeneous: true, row_homogeneous: false });
  // the top row (clock, tasks, eye) is shorter than the bottom (system, globe), so neither has dead space
  const top = Math.round(size[1] * 0.41);
  grid.set_size_request(size[0], size[1]);
  const t = tasksPanel(tasks);
  const place = (w: Gtk.Widget, x: number, y: number, cols: number, h: number): void => { w.set_size_request(-1, h); grid.attach(w, x, y, cols, 1); };
  place(clockPanel(), 0, 0, 1, top);
  place(t.widget, 1, 0, 1, top);
  place(eyePanel(), 2, 0, 1, top);
  place(systemPanel(system), 0, 1, 2, size[1] - top - 12);
  place(globePanel(), 2, 1, 1, size[1] - top - 12);
  return { root: grid, tasks: t };
}

export class Dashboard {
  private win: Gtk.Window | null = null;

  constructor(private comp: Compositor, private tasks: TasksStore, private system: SystemService) {}

  get visible(): boolean { return !!this.win; }
  toggle(): void { if (this.win) this.hide(); else this.show(); }

  show(): void {
    if (this.win) return;
    const out = this.comp.outputs().find((o) => o.focused) ?? this.comp.outputs()[0];
    const monitor = out ? monitorAt(out.x, out.y) : monitorAt(0, 0);
    const g = monitor?.get_geometry();
    const size: [number, number] = g ? [Math.min(layout.dashboard[0], Math.floor(g.width * 0.94)), Math.min(layout.dashboard[1], Math.floor(g.height * 0.92))] : [layout.dashboard[0], layout.dashboard[1]];
    const win = createSurface({ name: 'dashboard', anchor: { top: true, bottom: true, left: true, right: true }, keyboard: 'exclusive', monitor, width: g?.width, height: g?.height });
    const { root, tasks } = buildDashboard(this.tasks, this.system, size);
    root.halign = Gtk.Align.CENTER;
    root.valign = Gtk.Align.CENTER;
    const scrim = styled(new Gtk.EventBox(), 'scrim');
    scrim.add(root);
    // a click on the dimmed area outside the panels puts it away
    scrim.connect('button-press-event', (_w, ev) => {
      const [, x, y] = (ev as unknown as Gdk.Event).get_coords();
      const a = root.get_allocation();
      if (x < a.x || x > a.x + a.width || y < a.y || y > a.y + a.height) this.hide();
      return false;
    });
    win.connect('key-press-event', (_w, ev) => {
      const [, key] = (ev as unknown as Gdk.Event).get_keyval();
      const focus = win.get_focus();
      if (key === Gdk.KEY_Escape) { this.hide(); return true; }
      if (key === Gdk.KEY_a && !(focus instanceof Gtk.Entry)) { tasks.focusEntry(); return true; }
      return false;
    });
    win.add(scrim);
    this.win = win;
    win.show_all();
    tasks.list.grab_focus();
  }

  hide(): void {
    this.win?.destroy();
    this.win = null;
  }
}
