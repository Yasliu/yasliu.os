import Gdk from 'gi://Gdk?version=3.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor } from '../compositor/index.js';
import { calc, formatNumber } from '../logic/calc.js';
import { fuzzy } from '../logic/fuzzy.js';
import { escapeMarkup, highlight, MODE_LABEL, parseInput, POWER, type Mode } from '../logic/launcher.js';
import { run, spawn } from '../services/proc.js';
import type { TasksStore } from '../services/tasks-store.js';
import { focusedMonitor, openOverlay, type Overlay } from './overlay.js';
import { styled, text } from './panel.js';

/**
 * The command line (Super+Space): the portfolio's ":" prompt as the launcher. Type to search apps; a letter and a
 * space picks another source (w windows, c clipboard, t a new task, p power); "=" calculates. Enter runs the top
 * result, the arrows move, Escape puts it away. Nothing here animates beyond the surface appearing.
 */
interface Result {
  label: string;
  /** Characters to highlight in the label. */
  hit: number[];
  kind: string;
  run: () => void;
  /** Ask for a second Enter first (log out, reboot, power off). */
  confirm?: boolean;
  /** Close the launcher after running (default true). */
  keepOpen?: boolean;
}

const MAX = 8;

export class Launcher {
  private open: Overlay | null = null;

  constructor(private comp: Compositor, private tasks: TasksStore, private osDir: string) {}

  get visible(): boolean { return !!this.open; }
  toggle(initial = ''): void { if (this.open) this.close(); else this.show(initial); }
  close(): void { this.open?.close(); }

  show(initial = ''): void {
    if (this.open) return;
    const apps = Gio.AppInfo.get_all().filter((a) => a.should_show());
    let results: Result[] = [];
    let pendingConfirm: Result | null = null;
    let clip: string[] = [];
    let clipLoaded = false;

    const box = styled(new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL }), 'launcher');
    box.set_size_request(660, -1);
    const bar = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
    const modeChip = styled(new Gtk.Box({ valign: Gtk.Align.CENTER }), 'cmd-mode');
    const modeLabel = text('COMMAND');
    modeChip.add(modeLabel);
    const entry = new Gtk.Entry({ hexpand: true, placeholder_text: 'type to search · w windows · c clipboard · t task · p power · = calc' });
    bar.pack_start(text(':', 'cmd-prompt'), false, false, 0);
    bar.pack_start(entry, true, true, 0);
    bar.pack_end(modeChip, false, false, 0);
    const list = new Gtk.ListBox({ selection_mode: Gtk.SelectionMode.SINGLE });
    list.get_style_context().add_class('results');
    box.pack_start(bar, false, false, 0);
    box.pack_start(list, false, false, 0);

    const row = (r: Result): Gtk.ListBoxRow => {
      const lr = new Gtk.ListBoxRow();
      const h = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
      const l = new Gtk.Label({ xalign: 0, use_markup: true, ellipsize: 3 });
      l.set_markup(highlight(r.label, r.hit));
      h.pack_start(l, true, true, 0);
      h.pack_end(text(r.kind, 'kind'), false, false, 0);
      lr.add(h);
      return lr;
    };

    const render = (): void => {
      list.get_children().forEach((c) => list.remove(c));
      results.slice(0, MAX).forEach((r) => list.add(row(r)));
      list.show_all();
      list.select_row(list.get_row_at_index(0));
      list.visible = results.length > 0;
    };

    const search = (): void => {
      const { mode, query } = parseInput(entry.get_text());
      modeLabel.label = MODE_LABEL[mode];
      pendingConfirm = null;
      results = collect(mode, query);
      render();
    };

    const collect = (mode: Mode, q: string): Result[] => {
      switch (mode) {
        case 'calc': {
          const v = calc(q);
          if (v === null) return q ? [{ label: 'keep typing…', hit: [], kind: 'calc', run: () => {}, keepOpen: true }] : [];
          const s = formatNumber(v);
          return [{ label: `${q} = ${s}`, hit: [], kind: 'enter copies', run: () => { spawn(['sh', '-c', 'printf %s "$1" | wl-copy', 'x', s]); } }];
        }
        case 'task':
          return q.trim() ? [{ label: `add task: ${q.trim()}`, hit: [], kind: 'tasks.md', run: () => this.tasks.add(q) }] : [{ label: 'type a task, then Enter', hit: [], kind: 'tasks.md', run: () => {}, keepOpen: true }];
        case 'power':
          return POWER.filter((p) => !q || fuzzy(q, p.label)).map((p) => ({ label: p.label, hit: fuzzy(q, p.label)?.positions ?? [], kind: p.hint, confirm: p.confirm, run: () => power(p.id) }));
        case 'windows':
          return rank(this.comp.windows(), (w) => `${w.app} — ${w.title}`, q).map(({ item, hit, label }) => ({ label, hit, kind: item.workspace.replace(/^\d+:/, ''), run: () => this.comp.focusWindow(item.id) }));
        case 'clipboard':
          if (!clipLoaded) {
            clipLoaded = true;
            run(['cliphist', 'list']).then((r) => { clip = r.out.split('\n').filter(Boolean); if (parseInput(entry.get_text()).mode === 'clipboard') search(); });
          }
          return rank(clip, (l) => l.replace(/^\d+\t/, ''), q).map(({ item, hit, label }) => ({ label: label.replace(/\s+/g, ' '), hit, kind: 'copy', run: () => { spawn(['sh', '-c', 'printf "%s\n" "$1" | cliphist decode | wl-copy', 'x', item]); } }));
        default:
          return rank(apps, (a) => a.get_display_name(), q).map(({ item, hit, label }) => ({ label, hit, kind: 'app', run: () => { item.launch([], null); } }));
      }
    };

    const power = (id: string): void => {
      switch (id) {
        case 'lock': spawn([`${this.osDir}/scripts/lock.sh`]); break;
        case 'suspend': spawn(['systemctl', 'suspend']); break;
        case 'logout': this.comp.exit(); break;
        case 'reboot': spawn(['systemctl', 'reboot']); break;
        case 'poweroff': spawn(['systemctl', 'poweroff']); break;
      }
    };

    const activate = (): void => {
      const idx = list.get_selected_row()?.get_index() ?? 0;
      const r = results[idx];
      if (!r) return;
      if (r.confirm && pendingConfirm !== r) {
        pendingConfirm = r;
        const l = (list.get_row_at_index(idx)?.get_child() as Gtk.Box | null)?.get_children()[0] as Gtk.Label | undefined;
        l?.set_markup(`<span foreground="#FFD34E" weight="heavy">${escapeMarkup(r.label)}: press Enter again to confirm</span>`);
        return;
      }
      r.run();
      if (!r.keepOpen) this.close();
    };

    const move = (by: number): void => {
      const n = Math.min(results.length, MAX);
      if (!n) return;
      const at = ((list.get_selected_row()?.get_index() ?? 0) + by + n) % n;
      list.select_row(list.get_row_at_index(at));
    };

    entry.connect('changed', search);
    entry.connect('activate', activate);
    list.connect('row-activated', (_l, r) => { list.select_row(r); activate(); });

    this.open = openOverlay({
      name: 'launcher', content: box, valign: Gtk.Align.START, margins: { top: Math.round((focusedMonitor(this.comp)?.get_geometry().height ?? 800) * 0.18) },
      monitor: focusedMonitor(this.comp),
      onKey: (key, ev) => {
        const ctrl = (ev.get_state()[1] & Gdk.ModifierType.CONTROL_MASK) !== 0;
        if (key === Gdk.KEY_Down || (ctrl && key === Gdk.KEY_j) || (ctrl && key === Gdk.KEY_n)) { move(1); return true; }
        if (key === Gdk.KEY_Up || (ctrl && key === Gdk.KEY_k) || (ctrl && key === Gdk.KEY_p)) { move(-1); return true; }
        return false;
      },
      onClose: () => { this.open = null; },
    });
    entry.set_text(initial);
    entry.set_position(-1);
    entry.grab_focus();
    search();
    void GLib;
  }
}

/** Fuzzy-rank `items` by their label; an empty query keeps them in order. */
function rank<T>(items: T[], label: (t: T) => string, q: string): { item: T; hit: number[]; label: string }[] {
  const out: { item: T; hit: number[]; label: string; score: number }[] = [];
  for (const item of items) {
    const l = label(item);
    const m = fuzzy(q, l);
    if (m) out.push({ item, hit: m.positions, label: l, score: m.score });
  }
  return (q ? out.sort((a, b) => b.score - a.score) : out).slice(0, MAX);
}
