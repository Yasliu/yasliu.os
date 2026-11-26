// Draws pieces of the shell UI offscreen into .shots/*.png, composited over the real wallpaper and a stand-in window,
// so they can be looked at without a compositor. Run: npm run render [-- name ...]   (in shell/)
import cairo from 'cairo';
import Gdk from 'gi://Gdk?version=3.0';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';
import Gio from 'gi://Gio';
import { SystemService } from '../../shell/src/services/system-service.js';
import { TasksStore } from '../../shell/src/services/tasks-store.js';
import { buildDashboard } from '../../shell/src/ui/dashboard.js';
import { DIAL_WIDTH, drawDial, type DialItem } from '../../shell/src/ui/dial.js';
import { workspaces } from '../../shell/src/tokens.js';

Gtk.init_check([]);
const OUT = GLib.getenv('SHOTS') ?? '.shots';
GLib.mkdir_with_parents(OUT, 0o755);
const WALL = GLib.getenv('WALLPAPER') ?? 'assets/wallpaper.png';

function pump(ms = 60): void {
  const end = GLib.get_monotonic_time() + ms * 1000;
  while (GLib.get_monotonic_time() < end) { while (Gtk.events_pending()) Gtk.main_iteration(); GLib.usleep(2000); }
}

/** Renders `paint` into a w x h image over the wallpaper; `window` draws a stand-in app window so legibility over content shows. */
function shot(name: string, w: number, h: number, paint: (cr: cairo.Context) => void, opts: { fakeWindow?: boolean } = {}): void {
  const win = new Gtk.OffscreenWindow();
  const area = new Gtk.DrawingArea();
  area.set_size_request(w, h);
  area.connect('draw', (_a, cr: cairo.Context) => {
    try {
      const bg = cairo.ImageSurface.createFromPNG(WALL);
      cr.save(); cr.scale(w / bg.getWidth(), h / bg.getHeight()); cr.setSourceSurface(bg, 0, 0); cr.paint(); cr.restore();
    } catch { cr.setSourceRGB(0.016, 0.016, 0.016); cr.paint(); }
    if (opts.fakeWindow) {
      // a stand-in app window, so the dial is judged over something busy
      cr.rectangle(w * 0.1, 60, w * 0.8, h - 120); cr.setSourceRGB(0.03, 0.03, 0.03); cr.fill();
      for (let y = 90; y < h - 80; y += 22) { cr.rectangle(w * 0.1 + 24, y, (w * 0.8 - 60) * (0.3 + 0.6 * Math.abs(Math.sin(y))), 9); cr.setSourceRGBA(0.93, 0.91, 0.89, 0.55); cr.fill(); }
      cr.rectangle(w * 0.1, 60, w * 0.8, h - 120); cr.setSourceRGB(0.14, 0.14, 0.14); cr.setLineWidth(1); cr.stroke();
    }
    paint(cr);
    return false;
  });
  win.add(area);
  win.show_all();
  pump();
  const pb = win.get_pixbuf();
  pb?.savev(`${OUT}/${name}.png`, 'png', [], []);
  console.log(`${OUT}/${name}.png`);
  win.destroy();
}

const items: DialItem[] = workspaces.map((s) => ({ label: s.name, icon: s.icon, key: String(s.n), sub: `${{ 'HDMI-A-1': 'stage', 'DP-2': 'terminal', 'eDP-1': 'comms' }[s.home] ?? s.home} · ${[2, 1, 0, 0, 0][s.n - 1] ? `${[2, 1, 0, 0, 0][s.n - 1]} win` : 'empty'}`, busy: [2, 1, 0, 0, 0][s.n - 1] > 0 }));
/** Draws a widget tree over the wallpaper, like a layer-shell surface over a desktop. */
function widgetShot(name: string, w: number, h: number, build: () => Gtk.Widget, settleMs = 1600): void {
  const win = new Gtk.OffscreenWindow();
  const overlay = new Gtk.Overlay();
  const bg = new Gtk.DrawingArea();
  bg.set_size_request(w, h);
  bg.connect('draw', (_a, cr: cairo.Context) => {
    try { const s = cairo.ImageSurface.createFromPNG(WALL); cr.save(); cr.scale(w / s.getWidth(), h / s.getHeight()); cr.setSourceSurface(s, 0, 0); cr.paint(); cr.restore(); } catch { cr.setSourceRGB(0.016, 0.016, 0.016); cr.paint(); }
    return false;
  });
  overlay.add(bg);
  overlay.add_overlay(build());
  win.add(overlay);
  win.show_all();
  pump(settleMs);
  win.get_pixbuf()?.savev(`${OUT}/${name}.png`, 'png', [], []);
  console.log(`${OUT}/${name}.png`);
  win.destroy();
}

function loadCss(): string[] {
  const errs: string[] = [];
  const css = new Gtk.CssProvider();
  css.connect('parsing-error', (_p, sec, e) => { errs.push(`line ${sec.get_start_line() + 1}: ${e.message}`); });
  css.load_from_file(Gio.File.new_for_path(GLib.getenv('STYLE') ?? 'shell/data/style.css'));
  Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default()!, css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
  return errs;
}

const scenes: Record<string, () => void> = {
  dashboard: () => {
    const errs = loadCss();
    if (errs.length) console.error(`CSS errors: ${errs.join('; ')}`);
    const dir = GLib.dir_make_tmp('yasliu-render-XXXXXX');
    const file = `${dir}/tasks.md`;
    GLib.file_set_contents(file, '# today\n\n- [x] merge the redesign\n- [ ] fix the arrow line on phones\n- [ ] write the AGS-free shell app\n- [ ] reply to the Datavvy thread\n- [x] push the spec\n');
    const dash = buildDashboard(new TasksStore(file), new SystemService(), [1200, 720]);
    widgetShot('dashboard', 1440, 860, () => {
      const scrim = new Gtk.EventBox();
      scrim.get_style_context().add_class('scrim');
      dash.root.halign = Gtk.Align.CENTER; dash.root.valign = Gtk.Align.CENTER;
      scrim.add(dash.root);
      return scrim;
    }, 2600);
  },
  dial: () => {
    loadCss();
    for (const [tag, pos] of [['0', 0], ['2', 2], ['mid', 1.45], ['4', 4]] as const) shot(`dial-${tag}`, DIAL_WIDTH, 864, (cr) => drawDial(cr, DIAL_WIDTH, 864, { items, pos, hover: -1, alpha: 1 }), { fakeWindow: false });
    shot('dial-over-window', 900, 864, (cr) => { cr.save(); drawDial(cr, DIAL_WIDTH, 864, { items, pos: 1, hover: 3, alpha: 1 }); cr.restore(); }, { fakeWindow: true });
  },
};
const want = (GLib.getenv('RENDER') ?? Object.keys(scenes).join(',')).split(',');
for (const n of want) (scenes[n] ?? (() => console.error(`no scene ${n}`)))();
void Gdk;
