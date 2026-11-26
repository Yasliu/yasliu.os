import cairo from 'cairo';
import Gdk from 'gi://Gdk?version=3.0';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import { Eye } from '../fx/eye.js';
import { Globe } from '../fx/globe.js';
import { dayProgress, hm } from '../logic/clock.js';
import { bytes, rate } from '../logic/system.js';
import type { Snapshot, SystemService } from '../services/system-service.js';
import type { TasksStore } from '../services/tasks-store.js';
import { clock, day, palette } from '../tokens.js';
import { animate } from './anim.js';
import { setColor } from './draw.js';
import { metaOf, panel, styled, text } from './panel.js';
import { pointerIn } from './pointer.js';

type Ctx = cairo.Context;

/** Run `fn` every `ms` while the widget is on screen. */
function whileMapped(w: Gtk.Widget, ms: number, fn: () => void): void {
  let id = 0;
  w.connect('map', () => { fn(); if (!id) id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { fn(); return GLib.SOURCE_CONTINUE; }); });
  w.connect('unmap', () => { if (id) GLib.source_remove(id); id = 0; });
}

// ───────────────────────── clock and the day ─────────────────────────
export function clockPanel(): Gtk.Box {
  const body = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 2 });
  const row = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, valign: Gtk.Align.END });
  const time = styled(text('00:00', 'display', 'time'), 'display');
  const ampm = text('', 'display', 'ampm', 'red');
  ampm.valign = Gtk.Align.END;
  row.pack_start(time, false, false, 0);
  row.pack_start(ampm, false, false, 0);
  const date = text('', 'dim2', 'bold');
  const zones = text('', 'dim', 'small');
  const bar = new Gtk.ProgressBar();
  const dayText = text('', 'dim', 'small');
  body.pack_start(row, false, false, 0);
  body.pack_start(date, false, false, 0);
  body.pack_start(zones, false, false, 2);
  body.pack_end(dayText, false, false, 0);
  body.pack_end(bar, false, false, 6);

  const zone = (id: string): GLib.DateTime => {
    const tz = GLib.TimeZone.new_identifier(id);
    return (tz ? GLib.DateTime.new_now(tz) : null) ?? GLib.DateTime.new_now_local();
  };
  const p = panel('clock.ts', 'Dhaka', body);
  whileMapped(p, 1000, () => {
    const dhaka = zone('Asia/Dhaka');
    const wuhan = zone('Asia/Shanghai');
    time.label = dhaka.format(clock.hour12 ? '%-I:%M' : '%H:%M') ?? '';
    ampm.label = clock.hour12 ? (dhaka.format('%p') ?? '') : '';
    date.label = dhaka.format('%A, %-d %B %Y') ?? '';
    const hours = (d: GLib.DateTime): number => Number(d.get_utc_offset()) / 3.6e9;
    const offset = hours(wuhan) - hours(dhaka);
    zones.label = `Dhaka UTC+${hours(dhaka)}   ·   Wuhan ${wuhan.format('%H:%M')} (${offset >= 0 ? '+' : ''}${offset}h)`;
    const d = dayProgress(new Date(), day.start, day.end);
    bar.fraction = d.pct / 100;
    bar.get_style_context()[d.late ? 'add_class' : 'remove_class']('late');
    dayText.label = d.late ? `past ${day.end}: time to wind down` : `day ${d.text} ${d.pct}% · ${hm(d.minutesLeft)} left`;
  });
  return p;
}

// ───────────────────────── tasks ─────────────────────────
export interface TasksPanel { widget: Gtk.Box; focusEntry(): void; list: Gtk.ListBox }

export function tasksPanel(store: TasksStore): TasksPanel {
  const body = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8 });
  const list = new Gtk.ListBox({ selection_mode: Gtk.SelectionMode.SINGLE });
  const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true });
  scroll.add(list);
  const entry = new Gtk.Entry({ placeholder_text: 'add a task, then Enter' });
  const hint = text('a add · x done · n make now · Del remove', 'dim', 'small');
  body.pack_start(scroll, true, true, 0);
  body.pack_start(entry, false, false, 0);
  body.pack_start(hint, false, false, 0);
  const p = panel('tasks.md', '', body);
  const lines = new Map<Gtk.ListBoxRow, number>();

  const refresh = (): void => {
    const keep = list.get_selected_row() ? lines.get(list.get_selected_row()!) : undefined;
    list.get_children().forEach((c) => list.remove(c));
    lines.clear();
    const tasks = store.tasks();
    const now = tasks.find((t) => !t.done);
    metaOf(p).label = `${tasks.filter((t) => !t.done).length} open`;
    if (!tasks.length) {
      const row = new Gtk.ListBoxRow({ selectable: false, activatable: false });
      row.add(text('no tasks yet: press a, type one, press Enter', 'dim'));
      list.add(row);
    }
    for (const t of tasks) {
      const row = new Gtk.ListBoxRow();
      const h = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL });
      h.pack_start(styled(text(t.done ? '[x]' : '[ ]', 'task-box'), ...(t === now ? ['red-2'] : [])), false, false, 0);
      const l = text(t.text, ...(t.done ? ['dim'] : []));
      l.ellipsize = 3; // end
      h.pack_start(l, true, true, 0);
      if (t === now) h.pack_end(text('now', 'tag'), false, false, 0);
      row.add(h);
      if (t.done) row.get_style_context().add_class('task-done');
      list.add(row);
      lines.set(row, t.line);
      if (keep === t.line) list.select_row(row);
    }
    list.show_all();
    // nothing chosen yet: start on the task you are on, not on whatever is at the top
    if (!list.get_selected_row()) { for (const [row, ln] of lines) if (ln === now?.line) list.select_row(row); }
  };

  const selectedLine = (): number | undefined => { const r = list.get_selected_row(); return r ? lines.get(r) : undefined; };
  list.connect('row-activated', (_l, row) => { const ln = lines.get(row); if (ln !== undefined) store.toggle(ln); });
  list.connect('key-press-event', (_l, ev) => {
    const [, key] = (ev as unknown as Gdk.Event).get_keyval();
    const ln = selectedLine();
    if (key === Gdk.KEY_x && ln !== undefined) { store.toggle(ln); return true; }
    if (key === Gdk.KEY_n && ln !== undefined) { store.makeNow(ln); return true; }
    if (key === Gdk.KEY_Delete && ln !== undefined) { store.remove(ln); return true; }
    if (key === Gdk.KEY_a) { entry.grab_focus(); return true; }
    return false;
  });
  entry.connect('activate', () => { store.add(entry.get_text()); entry.set_text(''); });
  entry.connect('key-press-event', (_e, ev) => { if ((ev as unknown as Gdk.Event).get_keyval()[1] === Gdk.KEY_Escape && entry.get_text() === '') { list.grab_focus(); return true; } return false; });
  store.onChange(refresh);
  refresh();
  return { widget: p, focusEntry: () => entry.grab_focus(), list };
}

// ───────────────────────── system ─────────────────────────
export function systemPanel(system: SystemService): Gtk.Box {
  const body = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
  const spark = new Gtk.DrawingArea();
  spark.set_size_request(-1, 90);
  spark.vexpand = true;
  const grid = new Gtk.Grid({ column_spacing: 18, row_spacing: 5, column_homogeneous: false });
  const rows = ['cpu', 'mem', 'swap', 'disk', 'net', 'power', 'temp', 'top'].map((k, i) => {
    const key = text(k, 'red-2', 'small');
    const val = text('…', 'dim2');
    val.ellipsize = 3;
    // two columns of key/value pairs
    grid.attach(key, (i % 2) * 2, Math.floor(i / 2), 1, 1);
    grid.attach(val, (i % 2) * 2 + 1, Math.floor(i / 2), 1, 1);
    return val;
  });
  body.pack_start(spark, true, true, 0);
  body.pack_start(grid, false, false, 6);
  const p = panel('system', 'live', body);
  let snap: Snapshot = system.snap;

  spark.connect('draw', (_w, cr: unknown) => {
    const c = cr as Ctx;
    const w = spark.get_allocated_width(), h = spark.get_allocated_height();
    c.setLineWidth(1);
    setColor(c, palette.line, 1);
    for (const f of [0.25, 0.5, 0.75]) { c.moveTo(0, h * f); c.lineTo(w, h * f); }
    c.stroke();
    const hist = snap.cpuHistory;
    const step = w / (hist.length - 1);
    c.moveTo(0, h);
    hist.forEach((v, i) => c.lineTo(i * step, h - (v / 100) * (h - 4) - 2));
    c.lineTo(w, h); c.closePath();
    setColor(c, palette.red, 0.16); c.fill();
    hist.forEach((v, i) => (i ? c.lineTo(i * step, h - (v / 100) * (h - 4) - 2) : c.moveTo(0, h - (v / 100) * (h - 4) - 2)));
    setColor(c, palette.red, 1); c.setLineWidth(1.6); c.stroke();
    return false;
  });
  const render = (s: Snapshot): void => {
    snap = s;
    const m = s.mem;
    rows[0].label = `${s.cpu.toFixed(0)}%`;
    rows[1].label = m ? `${bytes(m.used)} / ${bytes(m.total)}` : '…';
    rows[2].label = m ? `${bytes(m.swapUsed)} / ${bytes(m.swapTotal)}` : '…';
    rows[3].label = s.disk ? `${Math.round((s.disk.used / s.disk.total) * 100)}% of ${bytes(s.disk.total)}` : '…';
    rows[4].label = `↓ ${rate(s.net.down)}   ↑ ${rate(s.net.up)}`;
    const b = s.battery;
    rows[5].label = [b ? `${b.percent}%${b.charging ? ' ⚡' : b.full ? ' full' : ''}` : 'no battery', s.profile ?? ''].filter(Boolean).join(' · ');
    rows[6].label = s.tempC !== null ? `${s.tempC.toFixed(0)}°C` : '…';
    rows[7].label = s.top.map((t) => `${t.comm} ${bytes(t.bytes)}`).join(' · ') || '…';
    metaOf(p).label = `up ${hm(Math.floor(s.uptimeS / 60))}`;
    spark.queue_draw();
  };
  let off: (() => void) | null = null;
  p.connect('map', () => { system.start(); off = system.onUpdate(render); render(system.snap); });
  p.connect('unmap', () => { off?.(); off = null; system.stop(); });
  return p;
}

// ───────────────────────── eye and globe ─────────────────────────
export function eyePanel(): Gtk.Box {
  const eye = new Eye();
  const area = new Gtk.DrawingArea();
  area.set_size_request(280, 200);
  const p = panel('eye.ascii', 'gaze +0.00 +0.00', area);
  animate(area, 30, (cr, w, h, t, dt) => {
    eye.draw(cr, w, h, t, dt, pointerIn(area), Math.min(1, t * 1.6));
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) metaOf(p).label = `gaze ${eye.gx >= 0 ? '+' : ''}${eye.gx.toFixed(2)} ${eye.gy >= 0 ? '+' : ''}${eye.gy.toFixed(2)} · blinks ${eye.blinks}`;
  });
  return p;
}

export function globePanel(): Gtk.Box {
  const globe = new Globe();
  const area = new Gtk.DrawingArea();
  area.set_size_request(280, 200);
  area.add_events(Gdk.EventMask.BUTTON_PRESS_MASK | Gdk.EventMask.BUTTON_RELEASE_MASK | Gdk.EventMask.POINTER_MOTION_MASK);
  let lastX = 0;
  area.connect('button-press-event', (_w, ev) => { globe.dragging = true; lastX = (ev as unknown as Gdk.Event).get_coords()[1]; globe.vel = 0; return true; });
  area.connect('button-release-event', () => { globe.dragging = false; return true; });
  area.connect('motion-notify-event', (_w, ev) => {
    if (!globe.dragging) return false;
    const x = (ev as unknown as Gdk.Event).get_coords()[1];
    globe.vel = (x - lastX) * 0.006; globe.lon0 -= globe.vel; lastX = x;
    return true;
  });
  const p = panel('globe.gl', 'wuhan ⇄ dhaka', area);
  animate(area, 30, (cr, w, h, t, dt) => globe.draw(cr, w, h, t, dt, new Date()));
  return p;
}
