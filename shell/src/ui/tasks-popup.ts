import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import type { TasksStore } from '../services/tasks-store.js';
import { focusedMonitor, openOverlay, type Overlay } from './overlay.js';
import { tasksPanel } from './panels.js';

/** Super+T: just the task list, small, where you are looking. The same widget as on the dashboard. */
export class TasksPopup {
  private open: Overlay | null = null;
  constructor(private comp: Compositor, private store: TasksStore) {}
  get visible(): boolean { return !!this.open; }
  toggle(): void { if (this.open) this.open.close(); else this.show(); }

  show(): void {
    if (this.open) return;
    const t = tasksPanel(this.store);
    t.widget.set_size_request(460, 420);
    this.open = openOverlay({ name: 'tasks', content: t.widget, dim: true, monitor: focusedMonitor(this.comp), valign: Gtk.Align.CENTER, onClose: () => { this.open = null; } });
    t.list.grab_focus();
  }
}
