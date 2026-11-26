import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { add, makeNow, parseTasks, remove, toggle, type Task } from '../logic/tasks.js';

/** ~/tasks.md, read and written whole. It is watched, so an edit made in VS Code shows up here at once. */
export class TasksStore {
  private listeners = new Set<() => void>();
  private monitor: Gio.FileMonitor | null = null;
  readonly path: string;

  constructor(path = GLib.build_filenamev([GLib.get_home_dir(), 'tasks.md'])) {
    this.path = path;
    try {
      this.monitor = Gio.File.new_for_path(path).monitor_file(Gio.FileMonitorFlags.NONE, null);
      this.monitor.connect('changed', () => this.listeners.forEach((l) => l()));
    } catch {
      this.monitor = null;
    }
  }

  private read(): string {
    try {
      return new TextDecoder().decode(GLib.file_get_contents(this.path)[1]);
    } catch {
      return '';
    }
  }

  private write(md: string): void {
    // replace_contents writes to a temp file and renames, so a half-written tasks.md is never seen
    Gio.File.new_for_path(this.path).replace_contents(new TextEncoder().encode(md), null, false, Gio.FileCreateFlags.NONE, null);
  }

  tasks(): Task[] { return parseTasks(this.read()); }
  add(text: string): void { this.write(add(this.read(), text)); }
  toggle(line: number): void { this.write(toggle(this.read(), line)); }
  makeNow(line: number): void { this.write(makeNow(this.read(), line)); }
  remove(line: number): void { this.write(remove(this.read(), line)); }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
