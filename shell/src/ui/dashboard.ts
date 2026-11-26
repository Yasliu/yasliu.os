import Gdk from 'gi://Gdk?version=3.0';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import type { SystemService } from '../services/system-service.js';
import type { TasksStore } from '../services/tasks-store.js';
import { layout } from '../tokens.js';
import { focusedMonitor, openOverlay, type Overlay } from './overlay.js';
import { clockPanel, eyePanel, globePanel, systemPanel, tasksPanel, type TasksPanel } from './panels.js';

/** The home sheet of the portfolio, with live data: clock and the day, tasks, system, the eye, and the globe. */
export function buildDashboard(tasks: TasksStore, system: SystemService, size: [number, number] = [layout.dashboard[0], layout.dashboard[1]]): { root: Gtk.Grid; tasks: TasksPanel } {
  const grid = new Gtk.Grid({ column_spacing: 12, row_spacing: 12, column_homogeneous: true, row_homogeneous: false });
  grid.set_size_request(size[0], size[1]);
  // the top row (clock, tasks, eye) is shorter than the bottom (system, globe), so neither has dead space
  const top = Math.round(size[1] * 0.41);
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
  private open: Overlay | null = null;

  constructor(private comp: Compositor, private tasks: TasksStore, private system: SystemService) {}

  get visible(): boolean { return !!this.open; }
  toggle(): void { if (this.open) this.hide(); else this.show(); }

  show(): void {
    if (this.open) return;
    const monitor = focusedMonitor(this.comp);
    const g = monitor?.get_geometry();
    const size: [number, number] = g ? [Math.min(layout.dashboard[0], Math.floor(g.width * 0.94)), Math.min(layout.dashboard[1], Math.floor(g.height * 0.92))] : [layout.dashboard[0], layout.dashboard[1]];
    const { root, tasks } = buildDashboard(this.tasks, this.system, size);
    const o = openOverlay({
      name: 'dashboard', content: root, dim: true, monitor,
      onKey: (key) => {
        if (key === Gdk.KEY_a && !(o.win.get_focus() instanceof Gtk.Entry)) { tasks.focusEntry(); return true; }
        return false;
      },
      onClose: () => { this.open = null; },
    });
    this.open = o;
    tasks.list.grab_focus();
  }

  hide(): void { this.open?.close(); }
}
