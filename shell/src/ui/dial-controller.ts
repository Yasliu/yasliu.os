import Gdk from 'gi://Gdk?version=3.0';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import type { Compositor, Workspace } from '../compositor/index.js';
import { roles, workspaces as sheets } from '../tokens.js';
import { DialModel } from './dial-model.js';
import { DIAL_WIDTH, drawDial, itemAt, layoutDial, STEP, type DialItem, type DialView } from './dial.js';
import { clamp } from './draw.js';
import { createSurface, headless, monitorAt, setKeyboard } from './surface.js';

/**
 * Two ways to meet the dial:
 *  - The HUD. Super + scroll (or [ and ]) rolls the workspaces one notch at a time; the dial appears at the left
 *    edge of the screen you are on, shows where you are going, and fades away 900 ms after the last notch.
 *    It never takes the keyboard or the mouse, so it cannot get in the way.
 *  - Pinned. Super+W holds it open. Then the mouse wheel, drag, click on a name, the arrow keys, j/k or a number
 *    roll it, Enter or Escape put it away. It lets itself go after 6 s of being ignored.
 */
const HUD_MS = 900;
const PIN_IDLE_MS = 6000;
const FADE_IN = 0.12;
const FADE_OUT = 0.14;

export class DialController {
  private model = new DialModel(sheets.length);
  private win: Gtk.Window | null = null;
  private area: Gtk.DrawingArea | null = null;
  private alpha = 0;
  private alphaTarget = 0;
  private hover = -1;
  private pinned = false;
  private current = 0;
  private items: DialItem[] = [];
  private hideTimer = 0;
  private tickId = 0;
  private lastFrame = 0;
  private scrollAcc = 0;
  private dragging: { y: number; pos: number } | null = null;

  constructor(private comp: Compositor) {
    comp.subscribe((e) => { if (e === 'workspace' && this.win) this.sync(false); });
  }

  /** What the compositor calls this sheet. */
  private nameOf(i: number): string { return this.comp.kind === 'sway' ? sheets[i].full : sheets[i].name; }

  private sync(snap: boolean): void {
    const list: Workspace[] = this.comp.workspaces();
    const focused = list.find((w) => w.focused && w.n > 0);
    if (focused) this.current = focused.n - 1;
    this.items = sheets.map((s) => {
      const live = list.find((w) => w.n === s.n);
      const count = live?.windows ?? 0;
      const where = roles[live?.output ?? s.home] ?? live?.output ?? s.home;
      return { label: s.name, icon: s.icon, key: String(s.n), sub: `${where} · ${count > 0 ? `${count} win` : 'empty'}`, busy: count > 0, };
    });
    if (snap) this.model.snap(this.current);
    else this.model.to(this.current);
    this.kick();
  }

  /** Super + scroll, [ and ]: one notch of the wheel is one notch of the dial. */
  roll(delta: number): void {
    if (!this.win) { this.sync(true); this.present(false); }
    else if (!this.pinned) this.scheduleHide(HUD_MS);
    this.go(this.current + Math.sign(delta));
  }

  /** Super+W. */
  toggle(): void {
    if (this.win && this.pinned) return this.hide();
    if (!this.win) { this.sync(true); this.present(true); }
    else this.pin();
  }

  get visible(): boolean { return !!this.win; }

  private go(i: number): void {
    const next = clamp(i, 0, sheets.length - 1);
    if (next === this.current) { this.kick(); return; }
    this.current = next;
    this.model.to(next);
    this.comp.focusWorkspace(this.nameOf(next));
    this.kick();
    if (this.pinned) this.scheduleHide(PIN_IDLE_MS);
  }

  // ───────── window ─────────

  private present(pinned: boolean): void {
    const out = this.comp.outputs().find((o) => o.focused) ?? this.comp.outputs()[0];
    const monitor = out ? monitorAt(out.x, out.y) : monitorAt(0, 0);
    const win = createSurface({ name: 'dial', anchor: { top: true, bottom: true, left: true }, keyboard: 'none', monitor, width: DIAL_WIDTH, height: monitor?.get_geometry().height ?? 800 });
    const area = new Gtk.DrawingArea();
    area.set_size_request(DIAL_WIDTH, -1);
    area.add_events(Gdk.EventMask.SCROLL_MASK | Gdk.EventMask.SMOOTH_SCROLL_MASK | Gdk.EventMask.POINTER_MOTION_MASK | Gdk.EventMask.BUTTON_PRESS_MASK | Gdk.EventMask.BUTTON_RELEASE_MASK | Gdk.EventMask.LEAVE_NOTIFY_MASK);
    area.connect('draw', (_w, cr) => { this.paint(cr as any); return false; });
    area.connect('scroll-event', (_w, ev) => this.onScroll(ev as unknown as Gdk.Event));
    area.connect('motion-notify-event', (_w, ev) => this.onMotion(ev as unknown as Gdk.Event));
    area.connect('button-press-event', (_w, ev) => this.onPress(ev as unknown as Gdk.Event));
    area.connect('button-release-event', () => this.onRelease());
    area.connect('leave-notify-event', () => { this.hover = -1; this.kick(); return false; });
    win.connect('key-press-event', (_w, ev) => this.onKey(ev as unknown as Gdk.Event));
    win.add(area);
    this.win = win;
    this.area = area;
    this.pinned = false;
    win.show_all();
    if (pinned) this.pin(); else this.passThrough(true);
    this.alpha = 0;
    this.alphaTarget = 1;
    this.scheduleHide(pinned ? PIN_IDLE_MS : HUD_MS);
    this.kick();
  }

  private pin(): void {
    this.pinned = true;
    if (this.win) { setKeyboard(this.win, 'exclusive'); this.passThrough(false); if (!headless()) this.win.present(); }
    this.scheduleHide(PIN_IDLE_MS);
  }

  /** In HUD mode every click goes straight through the dial to what is under it. */
  private passThrough(on: boolean): void { this.win?.get_window()?.set_pass_through(on); }

  private scheduleHide(ms: number): void {
    if (this.hideTimer) GLib.source_remove(this.hideTimer);
    this.hideTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { this.hideTimer = 0; this.hide(); return GLib.SOURCE_REMOVE; });
  }

  hide(): void {
    if (this.hideTimer) { GLib.source_remove(this.hideTimer); this.hideTimer = 0; }
    this.alphaTarget = 0;
    this.pinned = false;
    if (this.win) setKeyboard(this.win, 'none');
    this.passThrough(true);
    this.kick();
  }

  private destroy(): void {
    if (this.tickId && this.area) this.area.remove_tick_callback(this.tickId);
    this.tickId = 0;
    this.win?.destroy();
    this.win = null;
    this.area = null;
  }

  // ───────── frames ─────────

  /** Run frames only while something is moving: the dial costs nothing at rest. */
  private kick(): void {
    if (!this.area || this.tickId) { this.area?.queue_draw(); return; }
    this.lastFrame = 0;
    this.tickId = this.area.add_tick_callback((_w, clock) => {
      const now = clock.get_frame_time();
      const dt = this.lastFrame ? (now - this.lastFrame) / 1e6 : 1 / 60;
      this.lastFrame = now;
      this.model.step(dt);
      const dir = Math.sign(this.alphaTarget - this.alpha);
      if (dir) {
        this.alpha = clamp(this.alpha + (dir * dt) / (dir > 0 ? FADE_IN : FADE_OUT), 0, 1);
        if (dir > 0 ? this.alpha >= this.alphaTarget : this.alpha <= this.alphaTarget) this.alpha = this.alphaTarget;
      }
      this.area?.queue_draw();
      const busy = this.model.moving || this.alpha !== this.alphaTarget || !!this.dragging;
      if (!busy) {
        this.tickId = 0;
        // Not here: destroying a widget from inside its own tick callback crashes GTK when the callback returns.
        if (this.alphaTarget === 0) GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => { if (this.alphaTarget === 0) this.destroy(); return GLib.SOURCE_REMOVE; });
        return GLib.SOURCE_REMOVE;
      }
      return GLib.SOURCE_CONTINUE;
    });
  }

  private paint(cr: Parameters<typeof drawDial>[0]): void {
    if (!this.area) return;
    const view: DialView = { items: this.items, pos: this.model.pos, hover: this.hover, alpha: this.alpha };
    drawDial(cr, this.area.get_allocated_width(), this.area.get_allocated_height(), view);
  }

  // ───────── input (only reaches us while pinned) ─────────

  private onScroll(ev: Gdk.Event): boolean {
    const [ok, dir] = ev.get_scroll_direction();
    let notches = 0;
    if (ok && dir === Gdk.ScrollDirection.UP) notches = -1;
    else if (ok && dir === Gdk.ScrollDirection.DOWN) notches = 1;
    else {
      const [, , dy] = ev.get_scroll_deltas();
      this.scrollAcc += dy;
      if (Math.abs(this.scrollAcc) >= 1) { notches = Math.sign(this.scrollAcc); this.scrollAcc = 0; }
    }
    if (notches) this.go(this.current + notches);
    return true;
  }

  private geometry() { return layoutDial(this.area!.get_allocated_width(), this.area!.get_allocated_height(), sheets.length, this.model.pos); }

  private onMotion(ev: Gdk.Event): boolean {
    const [, x, y] = ev.get_coords();
    if (this.dragging) {
      const g = this.geometry();
      this.model.pos = clamp(this.dragging.pos - (y - this.dragging.y) / (g.R * STEP), -0.3, sheets.length - 0.7);
      this.kick();
      this.scheduleHide(PIN_IDLE_MS);
      return true;
    }
    const over = itemAt(this.geometry(), x, y);
    if (over !== this.hover) { this.hover = over; this.kick(); }
    return false;
  }

  private onPress(ev: Gdk.Event): boolean {
    const [, x, y] = ev.get_coords();
    const over = itemAt(this.geometry(), x, y);
    if (over >= 0 && over !== this.current) { this.go(over); GLib.timeout_add(GLib.PRIORITY_DEFAULT, 260, () => { this.hide(); return GLib.SOURCE_REMOVE; }); return true; }
    this.dragging = { y, pos: this.model.pos };
    return true;
  }

  private onRelease(): boolean {
    if (!this.dragging) return false;
    this.dragging = null;
    const snapped = clamp(Math.round(this.model.pos), 0, sheets.length - 1);
    this.model.target = snapped;
    this.go(snapped);
    this.kick();
    return true;
  }

  private onKey(ev: Gdk.Event): boolean {
    const [, key] = ev.get_keyval();
    const K = Gdk;
    switch (key) {
      case K.KEY_Escape: case K.KEY_Return: case K.KEY_KP_Enter: case K.KEY_q: this.hide(); return true;
      case K.KEY_Up: case K.KEY_Left: case K.KEY_k: case K.KEY_h: this.go(this.current - 1); return true;
      case K.KEY_Down: case K.KEY_Right: case K.KEY_j: case K.KEY_l: this.go(this.current + 1); return true;
      case K.KEY_Home: this.go(0); return true;
      case K.KEY_End: this.go(sheets.length - 1); return true;
    }
    const digit = key - K.KEY_1;
    if (digit >= 0 && digit < sheets.length) { this.go(digit); return true; }
    return false;
  }
}
